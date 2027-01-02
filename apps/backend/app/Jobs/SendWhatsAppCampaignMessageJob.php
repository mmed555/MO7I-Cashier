<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\Jobs\SyncJob;
use Illuminate\Queue\SerializesModels;

class SendWhatsAppCampaignMessageJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Unlimited queue attempts bounded by retryUntil() so hourly/daily anti-ban
     * rate-limit deferrals never fail campaign messages prematurely.
     */
    public int $tries = 0;

    public function __construct(
        public readonly int $campaignId,
        public readonly int $sessionId,
        public readonly ?int $tenantId,
        public readonly string $recipientPhone,
        public readonly ?string $recipientName,
        public readonly string $messageBody,
    ) {}

    public function retryUntil(): \DateTimeInterface
    {
        return now()->addHours(36);
    }

    public function handle(WhatsAppProviderFactory $providers): void
    {
        $hadTenant = app()->bound('current_tenant_id');
        $previousTenant = $hadTenant ? app('current_tenant_id') : null;

        try {
            if ($this->tenantId) {
                app()->instance('current_tenant_id', $this->tenantId);
            } else {
                app()->forgetInstance('current_tenant_id');
            }

            $campaign = WhatsAppCampaign::withoutGlobalScopes()->find($this->campaignId);
            if (! $campaign || $campaign->status === 'cancelled') {
                return;
            }

            $session = WhatsAppSession::withoutGlobalScopes()->find($this->sessionId);
            if (! $session || $session->status !== 'connected') {
                $this->recordFailure($campaign, $session?->id, 'الجلسة غير متصلة أثناء تنفيذ الحملة');

                return;
            }

            $planGate = app(\App\Services\WhatsApp\WhatsAppPlanGate::class);
            if (! $planGate->canSendInBackground($campaign->tenant_id)) {
                $this->recordFailure($campaign, $session->id, 'تم إيقاف الإرسال: تجاوز الحصة أو تعطيل الخدمة إدارياً');

                return;
            }

            if ($this->recipientPhone === '') {
                $this->recordFailure($campaign, $session->id, 'رقم الهاتف غير صالح');

                return;
            }

            if (\Illuminate\Support\Facades\Schema::hasTable('whatsapp_opt_outs')
                && \App\Models\WhatsAppOptOut::isOptedOut($campaign->tenant_id, $this->recipientPhone)
            ) {
                $this->recordFailure($campaign, $session->id, 'العميل ضمن قائمة إلغاء الاشتراك (Opt-out)');

                return;
            }

            $antiBan = app(\App\Services\WhatsApp\WhatsAppAntiBanGuard::class);
            $limit = $antiBan->checkRateLimit($session, $campaign->tenant_id ? (int) $campaign->tenant_id : null);
            if (! $limit['allowed']) {
                if ($this->job && ! ($this->job instanceof SyncJob)) {
                    $delay = max(60, min((int) ($limit['retry_after_seconds'] ?? 300), 86400 + 600));
                    $this->release($delay);

                    return;
                }
                $this->recordFailure($campaign, $session->id, $limit['reason'] ?? 'تم تجاوز حد الإرسال لحماية الرقم');

                return;
            }

            try {
                $dispatch = $providers->forSession($session)->sendText(
                    $session,
                    $this->recipientPhone,
                    $this->messageBody,
                );

                WhatsAppMessageLog::withoutGlobalScopes()->create([
                    'tenant_id' => $campaign->tenant_id,
                    'session_id' => $session->id,
                    'campaign_id' => $campaign->id,
                    'recipient_phone' => $this->recipientPhone,
                    'recipient_name' => $this->recipientName,
                    'message_body' => $this->messageBody,
                    'message_type' => 'campaign',
                    'status' => $dispatch['status'],
                    'external_message_id' => $dispatch['external_message_id'],
                    'sent_at' => Carbon::now(),
                ]);

                $campaign->increment('sent_count');
                $this->markCompletedIfDone($campaign);
            } catch (WhatsAppProviderException $e) {
                // Re-queue rate-limited messages on real async queues instead of failing immediately.
                if ($e->isRateLimited() && $this->job && ! ($this->job instanceof SyncJob)) {
                    $minInterval = app(\App\Services\WhatsApp\WhatsAppConfigService::class)->wasenderMinIntervalSeconds();
                    $delay = max(5, min((int) ($e->retryAfter ?? $minInterval), 3600));
                    $this->release($delay);

                    return;
                }

                $this->recordFailure($campaign, $session->id, $e->getMessage());
            }
        } finally {
            if ($hadTenant) {
                app()->instance('current_tenant_id', $previousTenant);
            } else {
                app()->forgetInstance('current_tenant_id');
            }
        }
    }

    public function failed(?\Throwable $exception = null): void
    {
        $campaign = WhatsAppCampaign::withoutGlobalScopes()->find($this->campaignId);
        if (! $campaign || $campaign->status === 'cancelled') {
            return;
        }

        $this->recordFailure(
            $campaign,
            $this->sessionId,
            $exception?->getMessage() ?: 'انتهت مهلة الانتظار لإرسال رسالة الحملة.',
        );
    }

    private function recordFailure(WhatsAppCampaign $campaign, ?int $sessionId, string $error): void
    {
        WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $campaign->tenant_id,
            'session_id' => $sessionId,
            'campaign_id' => $campaign->id,
            'recipient_phone' => $this->recipientPhone,
            'recipient_name' => $this->recipientName,
            'message_body' => $this->messageBody,
            'message_type' => 'campaign',
            'status' => 'failed',
            'error_message' => $error,
            'sent_at' => Carbon::now(),
        ]);

        $campaign->increment('failed_count');
        $this->markCompletedIfDone($campaign);
    }

    private function markCompletedIfDone(WhatsAppCampaign $campaign): void
    {
        $fresh = $campaign->fresh();
        if (! $fresh || $fresh->status === 'cancelled') {
            return;
        }

        if (($fresh->sent_count + $fresh->failed_count) >= $fresh->total_recipients) {
            $fresh->update(['status' => 'completed']);
        }
    }
}

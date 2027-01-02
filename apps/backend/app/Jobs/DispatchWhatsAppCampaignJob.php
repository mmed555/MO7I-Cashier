<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\Customer;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppSession;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class DispatchWhatsAppCampaignJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public readonly int $campaignId,
        public readonly int $sessionId,
        public readonly ?int $tenantId = null,
    ) {}

    public static function segmentQuery(string $segment): Builder
    {
        $query = Customer::query()->where(function (Builder $q) {
            $q->whereNotNull('phone_1')->orWhereNotNull('phone_2');
        });

        if ($segment === 'debtors') {
            $query->where('current_balance', '>', 0);
        } elseif ($segment === 'high_balance') {
            $query->where('current_balance', '>=', 1000);
        } elseif ($segment === 'vip') {
            $query->where('loyalty_points', '>=', 500);
        } elseif ($segment === 'inactive_30_days') {
            $query->whereDoesntHave('salesInvoices', function (Builder $inv) {
                $inv->where('created_at', '>=', Carbon::now()->subDays(30));
            });
        } elseif ($segment === 'inactive_60_days') {
            $query->whereDoesntHave('salesInvoices', function (Builder $inv) {
                $inv->where('created_at', '>=', Carbon::now()->subDays(60));
            });
        } elseif ($segment === 'top_spenders') {
            $query->withSum('salesInvoices as total_spent', 'total_net')
                ->whereHas('salesInvoices')
                ->orderByDesc('total_spent')
                ->limit(50);
        }

        return $query;
    }

    public function handle(): void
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

            if ($campaign->tenant_id) {
                app()->instance('current_tenant_id', $campaign->tenant_id);
            }

            $session = WhatsAppSession::withoutGlobalScopes()->find($this->sessionId);
            if (! $session || $session->status !== 'connected') {
                $campaign->update([
                    'status' => 'cancelled',
                ]);

                return;
            }

            $config = app(\App\Services\WhatsApp\WhatsAppConfigService::class);
            $planGate = app(\App\Services\WhatsApp\WhatsAppPlanGate::class);

            if (! $planGate->canSendInBackground($campaign->tenant_id)) {
                $campaign->update(['status' => 'cancelled']);
                return;
            }

            $customers = self::segmentQuery((string) $campaign->target_segment)->get();
            $optedOutPhones = [];
            if (\Illuminate\Support\Facades\Schema::hasTable('whatsapp_opt_outs')) {
                $optedOutPhones = \App\Models\WhatsAppOptOut::withoutGlobalScopes()
                    ->where('tenant_id', $campaign->tenant_id)
                    ->pluck('phone')
                    ->flip()
                    ->all();
            }

            $recipients = [];
            foreach ($customers as $customer) {
                $rawPhone = $customer->phone_1 ?: $customer->phone_2;
                $phone = PhoneNormalizer::toE164($rawPhone, $campaign->tenant_id);
                if ($phone === '' || isset($optedOutPhones[$phone])) {
                    continue;
                }
                $recipients[] = ['customer' => $customer, 'phone' => $phone];
            }

            $total = count($recipients);

            if ($total === 0) {
                $campaign->update([
                    'status' => 'completed',
                    'total_recipients' => 0,
                    'sent_count' => 0,
                    'failed_count' => 0,
                ]);

                return;
            }

            $campaign->update([
                'status' => 'running',
                'session_id' => $session->id,
                'total_recipients' => $total,
                'sent_count' => 0,
                'failed_count' => 0,
            ]);

            $composer = app(\App\Services\WhatsApp\WhatsAppMessageComposer::class);
            $antiBan = app(\App\Services\WhatsApp\WhatsAppAntiBanGuard::class);
            $storeCtx = $composer->resolveStoreContext($campaign->tenant_id ? (int) $campaign->tenant_id : null);

            $perMinute = max(1, (int) ($campaign->rate_limit_per_minute ?: 12));
            $intervalSeconds = max(1, (int) ceil(60 / $perMinute));

            if ($session->provider === 'wasender' && $config->wasenderAccountProtection()) {
                $minInterval = $config->wasenderMinIntervalSeconds();
                $intervalSeconds = max($intervalSeconds, $minInterval);
            }

            $baseTime = $config->nextAllowedSendTime() ?? Carbon::now();
            $cumulativeDelay = 0;

            foreach ($recipients as $index => $entry) {
                $customer = $entry['customer'];
                $phone = $entry['phone'];

                $personalized = strtr((string) $campaign->message_body, [
                    '{client_name}' => (string) ($customer->name ?? ''),
                    '{amount}' => (string) ($customer->current_balance ?? '0'),
                    '{date}' => Carbon::now()->format('Y-m-d'),
                    '{store_name}' => $storeCtx['store_name'],
                    '{store_url}' => $storeCtx['store_url'],
                    '{support_phone}' => $storeCtx['support_phone'],
                ]);

                $targetSession = $campaign->session_id
                    ? $session
                    : ($antiBan->pickSessionForPurpose($campaign->tenant_id ? (int) $campaign->tenant_id : null, 'marketing') ?? $session);

                $decorated = $composer->decorate(
                    $composer->pruneEmptyLabelLines($personalized),
                    $targetSession,
                    $campaign->tenant_id ? (int) $campaign->tenant_id : null,
                    'campaign',
                );

                $job = new SendWhatsAppCampaignMessageJob(
                    campaignId: $campaign->id,
                    sessionId: $targetSession->id,
                    tenantId: $campaign->tenant_id,
                    recipientPhone: $phone,
                    recipientName: $customer->name,
                    messageBody: $decorated,
                );

                if ($index > 0) {
                    $randomGap = $antiBan->recommendedDelaySeconds($targetSession, $campaign->tenant_id ? (int) $campaign->tenant_id : null);
                    $cumulativeDelay += max($intervalSeconds, $randomGap);
                }

                $sendAt = $baseTime->copy()->addSeconds($cumulativeDelay);
                if ($sendAt->isFuture()) {
                    $job->delay($sendAt);
                }

                dispatch($job);
            }
        } finally {
            if ($hadTenant) {
                app()->instance('current_tenant_id', $previousTenant);
            } else {
                app()->forgetInstance('current_tenant_id');
            }
        }
    }
}

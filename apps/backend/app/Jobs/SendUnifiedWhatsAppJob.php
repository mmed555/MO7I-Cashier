<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\WhatsAppMessageLog;
use App\Services\WhatsApp\WhatsAppAutomationService;
use App\Services\WhatsApp\WhatsAppProviderException;
use Carbon\Carbon;
use DateTimeInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\Jobs\SyncJob;
use Illuminate\Queue\SerializesModels;

class SendUnifiedWhatsAppJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Unlimited queue attempts bounded by retryUntil() so rate-limit deferrals
     * never exhaust provider failure retries. Real provider failures are tracked
     * separately via `$providerAttempts` up to `$maxProviderAttempts`.
     */
    public int $tries = 0;

    public int $maxProviderAttempts = 3;

    /** @var array<int, int> */
    public array $backoff = [15, 45];

    public function __construct(
        public readonly int $tenantId,
        public readonly string $phone,
        public readonly ?string $recipientName,
        public readonly string $message,
        public readonly string $messageType,
        public readonly ?string $mediaUrl = null,
        public readonly ?int $logId = null,
        public readonly int $providerAttempts = 0,
        public readonly bool $alreadyDecorated = false,
    ) {
        $this->afterCommit();
    }

    public function retryUntil(): DateTimeInterface
    {
        return now()->addHours(36);
    }

    public function handle(WhatsAppAutomationService $whatsapp): void
    {
        $hadTenant = app()->bound('current_tenant_id');
        $previousTenant = $hadTenant ? app('current_tenant_id') : null;
        app()->instance('current_tenant_id', $this->tenantId);

        try {
            if ($this->logId !== null) {
                $existing = WhatsAppMessageLog::withoutGlobalScopes()->find($this->logId);
                if ($existing && $existing->status !== 'queued') {
                    return;
                }
            }

            try {
                $result = $whatsapp->dispatchAutomatedMessage(
                    tenantId: $this->tenantId,
                    rawPhone: $this->phone,
                    recipientName: $this->recipientName,
                    body: $this->message,
                    messageType: $this->messageType,
                    mediaUrl: $this->mediaUrl,
                    logId: $this->logId,
                    deferViaJob: false,
                    rethrowProviderFailure: true,
                    alreadyDecorated: $this->alreadyDecorated,
                );
            } catch (WhatsAppProviderException $e) {
                if ($e->isRateLimited()) {
                    if ($this->isAsyncJob()) {
                        $delay = max(10, min((int) ($e->retryAfter ?? 60), 3600));
                        $this->release($delay);
                    } else {
                        $this->markLogFailed($e->getMessage());
                    }

                    return;
                }

                $this->handleProviderFailure($e);

                return;
            } catch (\Throwable $e) {
                $this->handleProviderFailure($e);

                return;
            }

            if ($result['outcome'] === 'queued') {
                if (! $this->isAsyncJob()) {
                    return;
                }

                $delay = max(60, min((int) ($result['retry_after_seconds'] ?? 60), 86400 + 600));

                if ($this->logId !== null) {
                    $this->release($delay);

                    return;
                }

                // First deferral created the log row; dispatch a continuation carrying logId
                // so retries update the same row instead of creating duplicates.
                if ($result['log_id'] !== null) {
                    self::dispatch(
                        tenantId: $this->tenantId,
                        phone: $this->phone,
                        recipientName: $this->recipientName,
                        message: $result['message_body'],
                        messageType: $this->messageType,
                        mediaUrl: $this->mediaUrl,
                        logId: $result['log_id'],
                        providerAttempts: $this->providerAttempts,
                        alreadyDecorated: true,
                    )->delay(Carbon::now()->addSeconds($delay));
                }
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
        if ($this->logId === null) {
            return;
        }

        $log = WhatsAppMessageLog::withoutGlobalScopes()->find($this->logId);
        if ($log && $log->status === 'queued') {
            $log->update([
                'status' => 'failed',
                'error_message' => $exception?->getMessage()
                    ?: 'انتهت مهلة الانتظار لإرسال الرسالة المؤجلة.',
            ]);
        }
    }

    private function handleProviderFailure(\Throwable $e): void
    {
        $nextAttempt = $this->providerAttempts + 1;

        if (! $this->isAsyncJob() || $nextAttempt >= $this->maxProviderAttempts) {
            $this->markLogFailed($e->getMessage());

            if ($this->isAsyncJob()) {
                $this->fail($e);
            }

            return;
        }

        if ($this->logId !== null) {
            WhatsAppMessageLog::withoutGlobalScopes()
                ->where('id', $this->logId)
                ->where('status', 'queued')
                ->update(['error_message' => $e->getMessage()]);
        }

        $delay = $this->backoff[$this->providerAttempts] ?? 60;

        self::dispatch(
            tenantId: $this->tenantId,
            phone: $this->phone,
            recipientName: $this->recipientName,
            message: $this->message,
            messageType: $this->messageType,
            mediaUrl: $this->mediaUrl,
            logId: $this->logId,
            providerAttempts: $nextAttempt,
            alreadyDecorated: $this->alreadyDecorated,
        )->delay(Carbon::now()->addSeconds($delay));
    }

    private function markLogFailed(string $error): void
    {
        if ($this->logId !== null) {
            $existing = WhatsAppMessageLog::withoutGlobalScopes()->find($this->logId);
            if ($existing) {
                if ($existing->status === 'queued') {
                    $existing->update([
                        'status' => 'failed',
                        'error_message' => $error,
                    ]);
                }

                return;
            }
        }

        WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenantId,
            'recipient_phone' => $this->phone,
            'recipient_name' => $this->recipientName,
            'message_body' => $this->message,
            'media_url' => $this->mediaUrl,
            'message_type' => $this->messageType,
            'status' => 'failed',
            'error_message' => $error,
            'sent_at' => null,
        ]);
    }

    private function isAsyncJob(): bool
    {
        return $this->job !== null && ! ($this->job instanceof SyncJob);
    }
}

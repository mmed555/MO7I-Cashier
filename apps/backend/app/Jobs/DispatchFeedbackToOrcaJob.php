<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Enums\FeedbackWebhookStatus;
use App\Models\CustomerFeedback;
use App\Models\FeedbackWebhookEvent;
use App\Models\SystemSetting;
use App\Services\Feedback\SafeWebhookUrlValidator;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

class DispatchFeedbackToOrcaJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public const ALLOWED_EVENTS = [
        'feedback.created',
        'feedback.reopened',
        'feedback.escalated',
    ];

    public const MAX_PAYLOAD_BYTES = 4096;

    public int $tries = 3;

    /**
     * @var list<int>
     */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly int $feedbackId,
        public readonly string $eventType,
        public readonly string $eventId = '',
    ) {}

    public static function resolveWebhookUrl(): ?string
    {
        $fromSettings = SystemSetting::getDecrypted('orca_webhook_url');
        if (is_string($fromSettings) && trim($fromSettings) !== '') {
            return trim($fromSettings);
        }

        $fromConfig = config('services.orca.webhook_url');
        if (is_string($fromConfig) && trim($fromConfig) !== '') {
            return trim($fromConfig);
        }

        return null;
    }

    public function handle(SafeWebhookUrlValidator $urlValidator): void
    {
        if (! in_array($this->eventType, self::ALLOWED_EVENTS, true)) {
            Log::info('DispatchFeedbackToOrcaJob ignored disallowed event type', [
                'feedback_id' => $this->feedbackId,
                'event_type' => $this->eventType,
            ]);

            return;
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()
            ->withCount('attachments')
            ->find($this->feedbackId);

        if (! $feedback) {
            return;
        }

        $webhookUrl = self::resolveWebhookUrl();
        if ($webhookUrl === null) {
            $feedback->update([
                'webhook_status' => FeedbackWebhookStatus::SKIPPED->value,
                'webhook_last_error' => null,
            ]);

            return;
        }

        try {
            $urlValidator->assertSafe($webhookUrl);
        } catch (InvalidArgumentException $e) {
            $feedback->update([
                'webhook_status' => FeedbackWebhookStatus::FAILED->value,
                'webhook_last_error' => $this->redactError('URL validation blocked: '.$e->getMessage()),
            ]);

            Log::warning('Orca feedback webhook URL rejected by SSRF guard', [
                'feedback_id' => $feedback->id,
                'reason' => $this->redactError($e->getMessage()),
            ]);

            return;
        }

        $effectiveEventId = $this->eventId !== '' ? $this->eventId : ('fb-'.Str::uuid()->toString());
        $timestamp = now()->toIso8601String();
        $payload = $this->buildCompactPayload($feedback, $effectiveEventId, $timestamp);
        $encoded = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
        $payloadHash = hash('sha256', $encoded);

        $attempt = ((int) $feedback->webhook_attempts) + 1;
        $feedback->update([
            'webhook_status' => FeedbackWebhookStatus::PENDING->value,
            'webhook_attempts' => $attempt,
        ]);

        try {
            $response = Http::withOptions(['allow_redirects' => false])
                ->connectTimeout(3)
                ->timeout(8)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'Accept' => 'application/json',
                    'X-MO7I-Event' => $this->eventType,
                    'X-MO7I-Timestamp' => $timestamp,
                    'X-MO7I-Idempotency-Key' => $effectiveEventId,
                ])
                ->withBody($encoded, 'application/json')
                ->post($webhookUrl);

            if ($response->successful()) {
                $feedback->update([
                    'webhook_status' => FeedbackWebhookStatus::SENT->value,
                    'webhook_last_error' => null,
                    'webhook_last_sent_at' => now(),
                ]);

                $this->recordOutboundEvent($feedback->id, $effectiveEventId, $payloadHash, 'processed');

                return;
            }

            $status = $response->status();
            $summary = $this->redactError("HTTP {$status} from Orca webhook");
            $feedback->update([
                'webhook_status' => FeedbackWebhookStatus::FAILED->value,
                'webhook_last_error' => $summary,
            ]);

            $this->recordOutboundEvent($feedback->id, $effectiveEventId, $payloadHash, 'failed');

            if ($status >= 500 || $status === 429) {
                throw new \RuntimeException($summary);
            }
        } catch (Throwable $e) {
            $rawMessage = $e->getMessage();
            $prefixed = str_starts_with($rawMessage, 'HTTP ') || str_starts_with($rawMessage, 'Delivery error:')
                ? $rawMessage
                : 'Delivery error: '.$rawMessage;
            $summary = $this->redactError($prefixed);
            $feedback->update([
                'webhook_status' => FeedbackWebhookStatus::FAILED->value,
                'webhook_last_error' => $summary,
            ]);

            throw $e;
        }
    }

    public function failed(Throwable $exception): void
    {
        $feedback = CustomerFeedback::withoutGlobalScopes()->find($this->feedbackId);
        if (! $feedback) {
            return;
        }

        $feedback->update([
            'webhook_status' => FeedbackWebhookStatus::FAILED->value,
            'webhook_last_error' => $this->redactError('Exhausted retries: '.$exception->getMessage()),
        ]);
    }

    /**
     * Compact payload compatible with Orca `pick` and <= 4096 bytes.
     * Contains ZERO PII (no email, phone, tokens, or attachment URLs).
     *
     * @return array<string, mixed>
     */
    private function buildCompactPayload(CustomerFeedback $feedback, string $eventId, string $timestamp): array
    {
        $payload = [
            'event_id' => $eventId,
            'event_type' => $this->eventType,
            'timestamp' => $timestamp,
            'feedback' => [
                'id' => (int) $feedback->id,
                'type' => (string) $feedback->type,
                'severity' => $feedback->severity !== null ? (string) $feedback->severity : null,
                'priority' => (string) ($feedback->priority ?? 'medium'),
                'priority_score' => (float) ($feedback->priority_score ?? 0),
                'impact_area' => (string) ($feedback->impact_area ?? 'other'),
                'title' => mb_substr((string) $feedback->title, 0, 160),
                'description' => mb_substr((string) $feedback->description, 0, 1500),
                'visibility' => (string) ($feedback->visibility ?? 'private'),
                'status' => (string) $feedback->status,
                'votes_count' => (int) ($feedback->votes_count ?? 0),
                'unique_tenants_count' => (int) ($feedback->unique_tenants_count ?? 0),
                'tenant_id' => $feedback->tenant_id !== null ? (int) $feedback->tenant_id : null,
                'has_attachments' => ((int) ($feedback->attachments_count ?? 0)) > 0,
                'context' => is_array($feedback->context_json) ? $feedback->context_json : null,
            ],
        ];

        $encoded = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        if (strlen($encoded) > self::MAX_PAYLOAD_BYTES) {
            $payload['feedback']['description'] = mb_substr((string) $feedback->description, 0, 400);
            $payload['feedback']['context'] = null;
        }

        return $payload;
    }

    private function recordOutboundEvent(int $feedbackId, string $eventId, string $payloadHash, string $status): void
    {
        FeedbackWebhookEvent::query()->updateOrCreate(
            [
                'direction' => 'outbound',
                'event_id' => $eventId,
            ],
            [
                'idempotency_key' => $eventId,
                'feedback_id' => $feedbackId,
                'payload_hash' => $payloadHash,
                'status' => $status,
            ],
        );
    }

    private function redactError(string $message): string
    {
        $cleaned = preg_replace('#https?://[^\s]+#i', '[URL_REDACTED]', $message) ?? $message;
        $cleaned = preg_replace('/\b(bearer\s+[^\s]+|sk-[A-Za-z0-9_-]+)/i', '[REDACTED]', $cleaned) ?? $cleaned;

        return mb_substr(trim($cleaned), 0, 500);
    }
}

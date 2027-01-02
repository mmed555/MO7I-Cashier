<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\SystemSetting;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Durable queued job to expire superseded Stripe Checkout Sessions
 * outside any database lock (ADR-0034 Rev 2.2.2).
 */
class ExpireStripeCheckoutSessionJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 5;

    /** @var array<int, int> */
    public array $backoff = [10, 30, 120, 300];

    public function __construct(public readonly string $sessionId) {}

    public function handle(): void
    {
        $secretKey = SystemSetting::getDecrypted('stripe_secret_key')
            ?: config('services.stripe.secret_key');

        if (! is_string($secretKey) || $secretKey === '') {
            Log::warning('billing.stripe_expire.missing_secret_key', [
                'session_id' => $this->sessionId,
            ]);
            return;
        }

        $response = Http::withoutRedirecting()
            ->timeout(10)
            ->withBasicAuth($secretKey, '')
            ->asForm()
            ->post("https://api.stripe.com/v1/checkout/sessions/{$this->sessionId}/expire");

        if ($response->successful()) {
            return;
        }

        if ($response->status() === 400) {
            $message = strtolower((string) $response->json('error.message', ''));
            if (
                str_contains($message, 'already expired')
                || str_contains($message, 'only open checkout sessions')
                || str_contains($message, 'complete')
            ) {
                Log::info('billing.stripe_expire.already_terminal', [
                    'session_id' => $this->sessionId,
                ]);
                return;
            }

            Log::error('billing.stripe_expire.unexpected_400', [
                'session_id' => $this->sessionId,
                'error_code' => $response->json('error.code'),
            ]);
            return;
        }

        if ($response->status() === 429 || $response->serverError()) {
            throw new RuntimeException("Transient Stripe expire error HTTP {$response->status()}.");
        }

        Log::warning('billing.stripe_expire.failed', [
            'session_id' => $this->sessionId,
            'status' => $response->status(),
        ]);
    }
}

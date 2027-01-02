<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\SystemSetting;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Paymob Transaction Inquiry Client (ADR-0034 Rev 2.2.2).
 *
 * Always called OUTSIDE DB::transaction() / row locks.
 * Uses Authorization: Bearer <auth_token> and Http::withoutRedirecting().
 * Evicts & refreshes auth_token ONCE on HTTP 401.
 * Throws RuntimeException on 429/5xx/timeout so caller returns 503 RETRY_LATER.
 */
class PaymobInquiryClient
{
    private const AUTH_TOKEN_CACHE_KEY = 'billing:paymob:auth_token';

    private const AUTH_TOKEN_TTL_MINUTES = 45;

    /**
     * @return array<string, mixed>
     */
    public function fetchTransaction(string $transactionId): array
    {
        $baseUrl = $this->resolveAllowedBaseUrl();
        $txId = trim($transactionId);

        if ($txId === '' || ! ctype_digit($txId)) {
            throw new RuntimeException('Invalid Paymob transaction ID for inquiry.');
        }

        $token = $this->getAuthToken($baseUrl);

        try {
            $response = Http::withoutRedirecting()
                ->timeout(10)
                ->withToken($token)
                ->acceptJson()
                ->get("{$baseUrl}/api/acceptance/transactions/{$txId}");
        } catch (ConnectionException $e) {
            Log::warning('billing.paymob_inquiry.connection_error', ['transaction_id' => $txId]);
            throw new RuntimeException('Paymob inquiry connection timeout.', 503, $e);
        }

        if ($response->status() === 401) {
            Cache::forget(self::AUTH_TOKEN_CACHE_KEY);
            $token = $this->getAuthToken($baseUrl, forceRefresh: true);

            try {
                $response = Http::withoutRedirecting()
                    ->timeout(10)
                    ->withToken($token)
                    ->acceptJson()
                    ->get("{$baseUrl}/api/acceptance/transactions/{$txId}");
            } catch (ConnectionException $e) {
                Log::warning('billing.paymob_inquiry.retry_connection_error', ['transaction_id' => $txId]);
                throw new RuntimeException('Paymob inquiry retry connection timeout.', 503, $e);
            }
        }

        if ($response->status() === 429 || $response->serverError()) {
            Log::warning('billing.paymob_inquiry.transient_error', [
                'transaction_id' => $txId,
                'status' => $response->status(),
            ]);
            throw new RuntimeException("Paymob inquiry transient HTTP {$response->status()}.", 503);
        }

        if (! $response->successful()) {
            Log::warning('billing.paymob_inquiry.rejected', [
                'transaction_id' => $txId,
                'status' => $response->status(),
            ]);
            throw new RuntimeException("Paymob inquiry failed with HTTP {$response->status()}.", $response->status());
        }

        $data = $response->json();
        if (! is_array($data) || ! isset($data['id'])) {
            throw new RuntimeException('Paymob inquiry returned incomplete payload.', 502);
        }

        return $data;
    }

    public function getAuthToken(string $baseUrl, bool $forceRefresh = false): string
    {
        if (! $forceRefresh) {
            $cached = Cache::get(self::AUTH_TOKEN_CACHE_KEY);
            if (is_string($cached) && $cached !== '') {
                return $cached;
            }
        }

        $apiKey = $this->resolveApiKey();
        if ($apiKey === null || $apiKey === '') {
            throw new RuntimeException('Paymob API key is not configured.', 503);
        }

        try {
            $response = Http::withoutRedirecting()
                ->timeout(10)
                ->acceptJson()
                ->post("{$baseUrl}/api/auth/tokens", [
                    'api_key' => $apiKey,
                ]);
        } catch (ConnectionException $e) {
            Log::warning('billing.paymob_auth.connection_error');
            throw new RuntimeException('Paymob auth token request timed out.', 503, $e);
        }

        if (! $response->successful()) {
            Log::warning('billing.paymob_auth.failed', ['status' => $response->status()]);
            throw new RuntimeException("Paymob auth token failed with HTTP {$response->status()}.", 503);
        }

        $token = $response->json('token');
        if (! is_string($token) || $token === '') {
            throw new RuntimeException('Paymob auth token missing from response.', 503);
        }

        Cache::put(self::AUTH_TOKEN_CACHE_KEY, $token, now()->addMinutes(self::AUTH_TOKEN_TTL_MINUTES));

        return $token;
    }

    private function resolveAllowedBaseUrl(): string
    {
        $configured = rtrim((string) config('services.paymob.base_url', 'https://accept.paymob.com'), '/');
        $allowed = array_map(
            static fn (string $url): string => rtrim($url, '/'),
            (array) config('services.paymob.allowed_base_urls', [
                'https://accept.paymob.com',
                'https://ksa.paymob.com',
                'https://uae.paymob.com',
                'https://oman.paymob.com',
            ]),
        );

        if (! str_starts_with($configured, 'https://') || ! in_array($configured, $allowed, true)) {
            Log::alert('billing.paymob_inquiry.disallowed_base_url', ['base_url' => $configured]);
            throw new RuntimeException('Paymob base URL is not in the regional allowlist.', 500);
        }

        return $configured;
    }

    private function resolveApiKey(): ?string
    {
        $dbKey = SystemSetting::getDecrypted('paymob_api_key');
        if (is_string($dbKey) && $dbKey !== '') {
            return $dbKey;
        }

        $configKey = config('services.paymob.api_key');
        return is_string($configKey) && $configKey !== '' ? $configKey : null;
    }
}

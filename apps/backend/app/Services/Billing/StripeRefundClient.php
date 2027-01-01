<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\SystemSetting;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Fetches authoritative cumulative succeeded Stripe refund totals via paginated
 * GET /v1/refunds?charge={ch_id}&limit=100 (ADR-0034 Rev 2.2.2).
 *
 * MUST always be invoked OUTSIDE DB::transaction() / row locks.
 */
class StripeRefundClient
{
    public function fetchCumulativeSucceededRefundCents(string $chargeId): int
    {
        $chId = trim($chargeId);
        if ($chId === '') {
            throw new RuntimeException('Missing Stripe charge ID for refund recomputation.', 503);
        }

        $secretKey = SystemSetting::getDecrypted('stripe_secret_key')
            ?: config('services.stripe.secret_key');

        if (! is_string($secretKey) || $secretKey === '') {
            Log::warning('billing.stripe_refunds.missing_secret_key', ['charge_id' => $chId]);
            throw new RuntimeException('Stripe secret key is not configured.', 503);
        }

        $totalSucceededCents = 0;
        $startingAfter = null;
        $pages = 0;

        do {
            $pages++;
            if ($pages > 50) {
                Log::alert('billing.stripe_refunds.pagination_limit_exceeded', ['charge_id' => $chId]);
                throw new RuntimeException('Stripe refunds pagination exceeded safety limit.', 503);
            }

            $query = [
                'charge' => $chId,
                'limit' => 100,
            ];
            if ($startingAfter !== null) {
                $query['starting_after'] = $startingAfter;
            }

            try {
                $response = Http::withoutRedirecting()
                    ->timeout(10)
                    ->withBasicAuth($secretKey, '')
                    ->acceptJson()
                    ->get('https://api.stripe.com/v1/refunds', $query);
            } catch (ConnectionException $e) {
                Log::warning('billing.stripe_refunds.connection_error', ['charge_id' => $chId]);
                throw new RuntimeException('Stripe refunds request timed out.', 503, $e);
            }

            if ($response->status() === 429 || $response->serverError()) {
                Log::warning('billing.stripe_refunds.transient_error', [
                    'charge_id' => $chId,
                    'status' => $response->status(),
                ]);
                throw new RuntimeException("Stripe refunds transient HTTP {$response->status()}.", 503);
            }

            if (! $response->successful()) {
                Log::warning('billing.stripe_refunds.rejected', [
                    'charge_id' => $chId,
                    'status' => $response->status(),
                ]);
                throw new RuntimeException("Stripe refunds failed with HTTP {$response->status()}.", 503);
            }

            $data = $response->json('data');
            $hasMore = $response->json('has_more');
            if (! is_array($data) || ! is_bool($hasMore)) {
                Log::warning('billing.stripe_refunds.truncated_payload', ['charge_id' => $chId]);
                throw new RuntimeException('Stripe refunds returned incomplete or truncated page.', 503);
            }

            $lastId = null;
            foreach ($data as $refund) {
                if (! is_array($refund)) {
                    throw new RuntimeException('Malformed refund item in Stripe response.', 503);
                }
                if (($refund['status'] ?? null) === 'succeeded') {
                    $totalSucceededCents += max(0, (int) ($refund['amount'] ?? 0));
                }
                if (is_string($refund['id'] ?? null) && $refund['id'] !== '') {
                    $lastId = $refund['id'];
                }
            }

            if ($hasMore && $lastId === null) {
                throw new RuntimeException('Stripe refunds pagination missing starting_after cursor.', 503);
            }

            $startingAfter = $hasMore ? $lastId : null;
        } while ($hasMore);

        return $totalSucceededCents;
    }
}

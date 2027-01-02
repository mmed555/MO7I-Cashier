<?php

declare(strict_types=1);

namespace App\Services\Billing\Webhooks;

use App\Models\SystemSetting;
use Illuminate\Http\Request;

/**
 * Fail-closed Stripe webhook signature verifier (ADR-0034 Rev 2.2.2).
 *
 * Enforces unmodified raw body, positive timestamp tolerance (default 300s),
 * multiple v1 rotation support, and constant-time comparison.
 */
final class StripeWebhookVerifier
{
    public const DEFAULT_TOLERANCE_SECONDS = 300;

    public function verify(Request $request, ?string $secretOverride = null): bool
    {
        $secret = $this->resolveSecret($secretOverride);
        if ($secret === null || $secret === '') {
            return false; // Fail-closed in ALL environments
        }

        $header = $request->header('Stripe-Signature');
        if (! is_string($header) || trim($header) === '') {
            return false;
        }

        $timestamp = null;
        $v1Signatures = [];

        foreach (explode(',', $header) as $part) {
            $kv = explode('=', trim($part), 2);
            if (count($kv) !== 2) {
                continue;
            }
            $key = trim($kv[0]);
            $value = trim($kv[1]);

            if ($key === 't' && ctype_digit($value)) {
                $timestamp = (int) $value;
            } elseif ($key === 'v1' && preg_match('/^[a-f0-9]{64}$/i', $value) === 1) {
                $v1Signatures[] = strtolower($value);
            }
        }

        if ($timestamp === null || $v1Signatures === []) {
            return false;
        }

        $tolerance = (int) config('services.stripe.tolerance_seconds', self::DEFAULT_TOLERANCE_SECONDS);
        if ($tolerance <= 0) {
            $tolerance = self::DEFAULT_TOLERANCE_SECONDS;
        }

        if (abs(time() - $timestamp) > $tolerance) {
            return false;
        }

        $rawBody = $request->getContent();
        $expected = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $secret);

        foreach ($v1Signatures as $candidate) {
            if (hash_equals($expected, $candidate)) {
                return true;
            }
        }

        return false;
    }

    private function resolveSecret(?string $override): ?string
    {
        if ($override !== null) {
            return $override !== '' ? $override : null;
        }

        $dbSecret = SystemSetting::getDecrypted('stripe_webhook_secret');
        if (is_string($dbSecret) && $dbSecret !== '') {
            return $dbSecret;
        }

        $configSecret = config('services.stripe.webhook_secret');
        return is_string($configSecret) && $configSecret !== '' ? $configSecret : null;
    }
}

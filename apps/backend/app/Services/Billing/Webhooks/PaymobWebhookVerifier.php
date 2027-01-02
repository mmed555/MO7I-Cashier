<?php

declare(strict_types=1);

namespace App\Services\Billing\Webhooks;

use App\Models\SystemSetting;
use App\Services\Billing\Exceptions\MalformedWebhookPayloadException;
use Illuminate\Http\Request;

/**
 * Fail-closed Paymob Transaction Processed Callback HMAC-SHA-512 verifier
 * (ADR-0034 Rev 2.2.2).
 *
 * Accepts hmac EXCLUSIVELY from query string (?hmac=...), computes exact
 * official 20-field concatenation, and rejects raw-body SHA-512 fallback.
 */
final class PaymobWebhookVerifier
{
    public function verify(Request $request, ?string $secretOverride = null): bool
    {
        $secret = $this->resolveSecret($secretOverride);
        if ($secret === null || $secret === '') {
            return false; // Fail-closed in ALL environments
        }

        $hmacParam = $request->query('hmac');
        if (! is_string($hmacParam)) {
            return false; // Reject missing or array ?hmac[]=...
        }

        $providedHmac = strtolower(trim($hmacParam));
        if (preg_match('/^[a-f0-9]{128}$/', $providedHmac) !== 1) {
            return false;
        }

        $payload = json_decode($request->getContent(), true);
        if (! is_array($payload)) {
            throw new MalformedWebhookPayloadException('Invalid JSON payload from Paymob.');
        }

        $obj = $payload['obj'] ?? null;
        if (! is_array($obj)) {
            throw new MalformedWebhookPayloadException('Missing obj payload from Paymob.');
        }

        $concatenated = $this->build20FieldConcatenation($obj);
        $expected = hash_hmac('sha512', $concatenated, $secret);

        return hash_equals($expected, $providedHmac);
    }

    /**
     * Exact official Paymob 20-field lexicographical concatenation order.
     *
     * @param array<string, mixed> $obj
     */
    public function build20FieldConcatenation(array $obj): string
    {
        $order = is_array($obj['order'] ?? null) ? $obj['order'] : [];
        $sourceData = is_array($obj['source_data'] ?? null) ? $obj['source_data'] : [];

        $fields = [
            $obj['amount_cents'] ?? null,
            $obj['created_at'] ?? null,
            $obj['currency'] ?? null,
            $obj['error_occured'] ?? null,
            $obj['has_parent_transaction'] ?? null,
            $obj['id'] ?? null,
            $obj['integration_id'] ?? null,
            $obj['is_3d_secure'] ?? null,
            $obj['is_auth'] ?? null,
            $obj['is_capture'] ?? null,
            $obj['is_refunded'] ?? null,
            $obj['is_standalone_payment'] ?? null,
            $obj['is_voided'] ?? null,
            $order['id'] ?? null,
            $obj['owner'] ?? null,
            $obj['pending'] ?? null,
            $sourceData['pan'] ?? null,
            $sourceData['sub_type'] ?? null,
            $sourceData['type'] ?? null,
            $obj['success'] ?? null,
        ];

        $out = '';
        foreach ($fields as $value) {
            if (is_array($value) || is_object($value)) {
                throw new MalformedWebhookPayloadException('Non-scalar value in Paymob HMAC field.');
            }
            if (is_bool($value)) {
                $out .= $value ? 'true' : 'false';
            } elseif ($value === null) {
                $out .= '';
            } else {
                $out .= (string) $value;
            }
        }

        return $out;
    }

    public function isAllowedIntegrationId(mixed $integrationId): bool
    {
        $allowed = config('services.paymob.allowed_integration_ids', []);
        if (! is_array($allowed) || $allowed === []) {
            return false; // Fail-closed if allowlist is empty
        }

        $id = is_scalar($integrationId) ? trim((string) $integrationId) : '';
        if ($id === '' || ! ctype_digit($id)) {
            return false;
        }

        return in_array($id, array_map('strval', $allowed), true);
    }

    /**
     * Unified Paymob success predicate (ADR-0034 Rev 2.2.2).
     *
     * @param array<string, mixed> $payload
     */
    public function isSuccessfulPayment(array $payload): bool
    {
        if (($payload['type'] ?? null) !== 'TRANSACTION') {
            return false;
        }

        $obj = $payload['obj'] ?? null;
        if (! is_array($obj)) {
            return false;
        }

        return ($obj['success'] ?? null) === true
            && ($obj['pending'] ?? null) === false
            && ($obj['error_occured'] ?? null) === false
            && ($obj['is_voided'] ?? null) === false
            && ($obj['is_refunded'] ?? null) === false
            && ($obj['is_auth'] ?? null) === false
            && (($obj['is_standalone_payment'] ?? null) === true || ($obj['is_capture'] ?? null) === true)
            && $this->isAllowedIntegrationId($obj['integration_id'] ?? null);
    }

    private function resolveSecret(?string $override): ?string
    {
        if ($override !== null) {
            return $override !== '' ? $override : null;
        }

        $dbSecret = SystemSetting::getDecrypted('paymob_hmac_secret');
        if (is_string($dbSecret) && $dbSecret !== '') {
            return $dbSecret;
        }

        $configSecret = config('services.paymob.hmac_secret');
        return is_string($configSecret) && $configSecret !== '' ? $configSecret : null;
    }
}

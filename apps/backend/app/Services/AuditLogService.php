<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

class AuditLogService
{
    private const REDACTED_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'token',
        'plain_text_token',
        'access_token',
        'auth_token',
        'client_secret',
        'authorization',
        'otp',
        'otp_code',
        'secret',
        'secret_key',
        'private_key',
        'api_key',
        'webhook_secret',
        'pin_code',
        'hmac',
        'signature',
        'stripe-signature',
        'x-paymob-hmac',
        'pan',
        'card',
        'card_number',
        'masked_pan',
        'cvv',
        'reset_url',
        'setup_url',
    ];

    public function record(
        string $action,
        ?User $actor = null,
        ?string $targetType = null,
        string|int|null $targetId = null,
        ?int $tenantId = null,
        array $metadata = [],
        ?Request $request = null,
    ): AuditLog {
        $request = $request ?? (app()->bound('request') ? request() : null);
        $actor = $actor ?? ($request ? ($request->user('sanctum') ?? $request->user()) : null);

        $actorRole = null;
        if ($actor) {
            $actorRole = $actor->platform_role ?: $actor->user_type;
        }

        return AuditLog::create([
            'actor_id' => $actor?->id,
            'actor_role' => $actorRole,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId !== null ? (string) $targetId : null,
            'tenant_id' => $tenantId ?? $actor?->tenant_id,
            'metadata_json' => !empty($metadata) ? $this->sanitizeMetadata($metadata) : null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
        ]);
    }

    private function sanitizeMetadata(array $metadata): array
    {
        $sanitized = [];

        foreach ($metadata as $key => $value) {
            $lowerKey = strtolower((string) $key);
            if (in_array($lowerKey, self::REDACTED_KEYS, true)) {
                $sanitized[$key] = '[REDACTED]';
                continue;
            }

            if (is_array($value)) {
                $sanitized[$key] = $this->sanitizeMetadata($value);
            } else {
                $sanitized[$key] = $value;
            }
        }

        return $sanitized;
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use App\Services\QuotaGuardService;
use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Http\Exceptions\HttpResponseException;

class RegisteredDevice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'tenant_id' => 'integer',
            'user_id' => 'integer',
            'is_approved' => 'boolean',
            'is_revoked' => 'boolean',
            'last_seen_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function isRevoked(): bool
    {
        return (bool) $this->is_revoked || $this->status === 'revoked';
    }

    public static function assertCanAuthenticate(int $tenantId, string $fingerprint, ?QuotaGuardService $quotaGuard = null): ?self
    {
        $existing = self::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('device_fingerprint', $fingerprint)
            ->first();

        if ($existing) {
            if ($existing->isRevoked()) {
                throw new HttpResponseException(response()->json([
                    'message' => 'تم إلغاء صلاحية هذا الجهاز من قبل إدارة المنصة.',
                    'code' => 'DEVICE_REVOKED',
                ], 403));
            }

            return $existing;
        }

        ($quotaGuard ?? app(QuotaGuardService::class))->ensureWithinLimit($tenantId, 'devices');

        return null;
    }

    public static function bindOrTouch(
        int $tenantId,
        string $fingerprint,
        ?int $userId = null,
        ?string $deviceName = null,
        ?string $platform = null,
        ?string $appVersion = null,
        ?QuotaGuardService $quotaGuard = null,
    ): self {
        $existing = self::assertCanAuthenticate($tenantId, $fingerprint, $quotaGuard);

        if ($existing) {
            $updates = ['last_seen_at' => now()];
            if ($userId !== null) {
                $updates['user_id'] = $userId;
            }
            if ($deviceName !== null && $deviceName !== '' && $deviceName !== 'default_client') {
                $updates['device_name'] = $deviceName;
            }
            if ($platform !== null && $platform !== '') {
                $updates['platform'] = $platform;
            }
            if ($appVersion !== null && $appVersion !== '') {
                $updates['app_version'] = $appVersion;
            }
            $existing->update($updates);

            return $existing;
        }

        return self::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'device_name' => ($deviceName !== null && $deviceName !== '') ? $deviceName : 'POS Terminal',
            'device_fingerprint' => $fingerprint,
            'platform' => $platform,
            'app_version' => $appVersion,
            'status' => 'pending',
            'is_approved' => false,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);
    }

    /**
     * Require an already-approved, non-revoked RegisteredDevice for offline POS synchronization.
     * Unknown devices within quota are created in `pending` state (is_approved = false) and rejected
     * with 403 DEVICE_PENDING_APPROVAL until explicitly approved by an administrator.
     */
    public static function assertApprovedForSync(
        int $tenantId,
        string $fingerprint,
        ?int $userId = null,
        ?string $deviceName = null,
        ?string $platform = null,
        ?string $appVersion = null,
        ?QuotaGuardService $quotaGuard = null,
    ): self {
        $existing = self::assertCanAuthenticate($tenantId, $fingerprint, $quotaGuard);

        if ($existing) {
            if (!$existing->is_approved || $existing->status !== 'approved') {
                throw new HttpResponseException(response()->json([
                    'message' => 'هذا الجهاز بانتظار اعتماد الإدارة قبل السماح بالمزامنة.',
                    'code' => 'DEVICE_PENDING_APPROVAL',
                    'device_id' => $existing->id,
                ], 403));
            }

            $updates = ['last_seen_at' => now()];
            if ($userId !== null) {
                $updates['user_id'] = $userId;
            }
            if ($deviceName !== null && $deviceName !== '' && $deviceName !== 'default_client') {
                $updates['device_name'] = $deviceName;
            }
            if ($platform !== null && $platform !== '') {
                $updates['platform'] = $platform;
            }
            if ($appVersion !== null && $appVersion !== '') {
                $updates['app_version'] = $appVersion;
            }
            $existing->update($updates);

            return $existing;
        }

        $pending = self::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'device_name' => ($deviceName !== null && $deviceName !== '') ? $deviceName : 'POS Terminal',
            'device_fingerprint' => $fingerprint,
            'platform' => $platform,
            'app_version' => $appVersion,
            'status' => 'pending',
            'is_approved' => false,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);

        throw new HttpResponseException(response()->json([
            'message' => 'تم تسجيل الجهاز بحالة قيد الاعتماد. يرجى اعتماد الجهاز من لوحة الإدارة قبل المزامنة.',
            'code' => 'DEVICE_PENDING_APPROVAL',
            'device_id' => $pending->id,
        ], 403));
    }
}


<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\RegisteredDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\QuotaGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class RegisteredDeviceController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly QuotaGuardService $quotaGuard,
    ) {
    }

    public function index(int $tenantId): JsonResponse
    {
        Tenant::findOrFail($tenantId);

        $devices = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderByDesc('last_seen_at')
            ->orderByDesc('id')
            ->get();

        return response()->json($devices);
    }

    public function approve(Request $request, int $tenantId, int $deviceId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $device = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($deviceId);

        if ($device->isRevoked()) {
            $this->quotaGuard->ensureWithinLimit($tenant->id, 'devices');
        }

        $device->update([
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
        ]);

        $this->auditLogService->record(
            action: 'device.approved',
            targetType: 'registered_device',
            targetId: $device->id,
            tenantId: $tenant->id,
            metadata: [
                'device_name' => $device->device_name,
                'device_fingerprint' => $device->device_fingerprint,
            ],
            request: $request,
        );

        return response()->json($device->fresh());
    }

    public function revoke(Request $request, int $tenantId, int $deviceId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $device = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($deviceId);

        $device->update([
            'status' => 'revoked',
            'is_approved' => false,
            'is_revoked' => true,
        ]);

        $revokedTokensCount = $this->revokeMatchingTokens($tenant->id, $device);

        $this->auditLogService->record(
            action: 'device.revoked',
            targetType: 'registered_device',
            targetId: $device->id,
            tenantId: $tenant->id,
            metadata: [
                'device_name' => $device->device_name,
                'device_fingerprint' => $device->device_fingerprint,
                'revoked_tokens_count' => $revokedTokensCount,
            ],
            request: $request,
        );

        return response()->json($device->fresh());
    }

    public function destroy(Request $request, int $tenantId, int $deviceId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $device = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($deviceId);

        $revokedTokensCount = $this->revokeMatchingTokens($tenant->id, $device);

        $snapshot = [
            'id' => $device->id,
            'device_name' => $device->device_name,
            'device_fingerprint' => $device->device_fingerprint,
            'revoked_tokens_count' => $revokedTokensCount,
        ];

        $device->delete();

        $this->auditLogService->record(
            action: 'device.deleted',
            targetType: 'registered_device',
            targetId: $snapshot['id'],
            tenantId: $tenant->id,
            metadata: $snapshot,
            request: $request,
        );

        return response()->json(null, 204);
    }

    private function revokeMatchingTokens(int $tenantId, RegisteredDevice $device): int
    {
        $tenantUserIds = User::where('tenant_id', $tenantId)->pluck('id')->all();
        if (empty($tenantUserIds)) {
            return 0;
        }

        $fingerprintAbility = 'device:' . $device->device_fingerprint;
        $tokens = PersonalAccessToken::where('tokenable_type', User::class)
            ->whereIn('tokenable_id', $tenantUserIds)
            ->get();

        $deleted = 0;
        foreach ($tokens as $token) {
            $abilities = is_array($token->abilities) ? $token->abilities : [];
            $matchesFingerprint = in_array($fingerprintAbility, $abilities, true);
            $matchesUserAndName = $device->user_id !== null
                && (int) $token->tokenable_id === (int) $device->user_id
                && $device->device_name !== 'default_client'
                && $token->name === $device->device_name;

            if ($matchesFingerprint || $matchesUserAndName) {
                $token->delete();
                $deleted++;
            }
        }

        return $deleted;
    }
}

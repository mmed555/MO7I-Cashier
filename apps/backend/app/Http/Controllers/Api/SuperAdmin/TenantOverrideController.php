<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TenantOverrideController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function index(int $tenantId): JsonResponse
    {
        Tenant::findOrFail($tenantId);

        $overrides = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->latest('id')
            ->get();

        return response()->json($overrides);
    }

    public function store(Request $request, int $tenantId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $validated = $request->validate([
            'key' => ['nullable', 'string', 'max:100', 'required_without_all:limit_key,feature_key'],
            'limit_key' => ['nullable', 'string', 'max:100', 'required_without_all:key,feature_key'],
            'feature_key' => ['nullable', 'string', 'max:100', 'required_without_all:key,limit_key'],
            'value' => ['present'],
            'reason' => ['nullable', 'string', 'max:1000'],
            'expires_at' => ['nullable', 'date'],
        ]);

        $key = trim((string) ($validated['key'] ?? $validated['limit_key'] ?? $validated['feature_key']));
        $storedValue = $this->serializeOverrideValue($request->input('value'));

        $override = TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'key' => $key,
            'value' => $storedValue,
            'reason' => $validated['reason'] ?? null,
            'expires_at' => $validated['expires_at'] ?? null,
            'created_by' => $request->user()?->id,
        ]);

        $this->auditLogService->record(
            action: 'tenant_override.created',
            targetType: 'tenant_override',
            targetId: $override->id,
            tenantId: $tenant->id,
            metadata: [
                'key' => $override->key,
                'value' => $storedValue,
                'reason' => $override->reason,
                'expires_at' => $override->expires_at?->toIso8601String(),
            ],
            request: $request,
        );

        return response()->json($override, 201);
    }

    public function destroy(Request $request, int $tenantId, int $overrideId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);

        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($overrideId);

        $snapshot = [
            'id' => $override->id,
            'key' => $override->key,
            'value' => $override->getRawOriginal('value'),
        ];

        $override->delete();

        $this->auditLogService->record(
            action: 'tenant_override.deleted',
            targetType: 'tenant_override',
            targetId: $snapshot['id'],
            tenantId: $tenant->id,
            metadata: $snapshot,
            request: $request,
        );

        return response()->json(null, 204);
    }

    private function serializeOverrideValue(mixed $value): string
    {
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }
        if ($value === null) {
            return 'unlimited';
        }

        return trim((string) $value);
    }
}

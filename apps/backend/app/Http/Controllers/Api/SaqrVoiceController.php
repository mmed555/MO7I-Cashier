<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Saqr\SaqrVoiceSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SaqrVoiceController extends Controller
{
    public function __construct(
        private readonly SaqrVoiceSessionService $voiceService,
    ) {}

    public function status(Request $request): JsonResponse
    {
        if ($this->isDirectSuperAdmin($request)) {
            return response()->json([
                'success' => true,
                'data' => $this->voiceService->statusForSuperAdmin(),
            ]);
        }

        $tenantId = $this->resolveTenantId($request);
        if (! $tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'لم يتم تحديد المتجر الحالي.',
                'code' => 'TENANT_REQUIRED',
            ], 422);
        }

        return response()->json([
            'success' => true,
            'data' => $this->voiceService->statusForTenant($tenantId),
        ]);
    }

    public function startSession(Request $request): JsonResponse
    {
        $isDirectSuperAdmin = $this->isDirectSuperAdmin($request);
        $tenantId = $this->resolveTenantId($request);
        if (! $tenantId && ! $isDirectSuperAdmin) {
            return response()->json([
                'success' => false,
                'message' => 'لم يتم تحديد المتجر الحالي.',
                'code' => 'TENANT_REQUIRED',
            ], 422);
        }

        $validated = $request->validate([
            'page_context' => ['nullable', 'string', 'max:160'],
        ]);

        $data = $this->voiceService->startSession(
            tenantId: $tenantId,
            userId: $request->user()?->id ? (int) $request->user()->id : null,
            pageContext: $validated['page_context'] ?? null,
            bypassPlanGate: $isDirectSuperAdmin,
        );

        return response()->json([
            'success' => true,
            'data' => $data,
        ], 201);
    }

    public function finishSession(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (! $tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'لم يتم تحديد المتجر الحالي.',
                'code' => 'TENANT_REQUIRED',
            ], 422);
        }

        $validated = $request->validate([
            'duration_seconds' => ['nullable', 'integer', 'min:0', 'max:7200'],
            'status' => ['nullable', 'string', 'in:completed,failed'],
        ]);

        $data = $this->voiceService->finishSession(
            tenantId: $tenantId,
            sessionId: $id,
            clientDurationSeconds: isset($validated['duration_seconds']) ? (int) $validated['duration_seconds'] : null,
            status: (string) ($validated['status'] ?? 'completed'),
        );

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (! $tenantId && $request->user()?->tenant_id) {
            $tenantId = $request->user()->tenant_id;
        }

        if (! $tenantId) {
            return null;
        }

        $tenantId = (int) $tenantId;
        if (! app()->bound('current_tenant_id')) {
            app()->instance('current_tenant_id', $tenantId);
        }

        return $tenantId;
    }

    private function isDirectSuperAdmin(Request $request): bool
    {
        $user = $request->user();

        return $user !== null
            && $user->user_type === 'super_admin'
            && (bool) $user->is_active
            && ! $request->attributes->get('impersonation_session');
    }
}

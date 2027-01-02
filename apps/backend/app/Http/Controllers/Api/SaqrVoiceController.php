<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\Saqr\SaqrVoicePlanGate;
use App\Services\Saqr\SaqrVoiceSessionService;
use App\Services\Saqr\SaqrVoiceToolService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SaqrVoiceController extends Controller
{
    public function __construct(
        private readonly SaqrVoiceSessionService $voiceService,
        private readonly SaqrVoiceToolService $toolService,
        private readonly SaqrVoicePlanGate $planGate,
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
            userId: $request->user()?->id ? (int) $request->user()->id : null,
        );

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    public function executeTool(Request $request): JsonResponse
    {
        $isDirectSuperAdmin = $this->isDirectSuperAdmin($request);
        $tenantId = $this->resolveTenantId($request, allowSuperAdminFallback: $isDirectSuperAdmin);
        if (! $tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'لم يتم تحديد المتجر الحالي.',
                'code' => 'TENANT_REQUIRED',
            ], 422);
        }

        if (! $isDirectSuperAdmin) {
            $plan = $this->planGate->status($tenantId);
            if (! $plan['feature_enabled']) {
                return response()->json([
                    'success' => false,
                    'message' => 'ميزة التحدث الصوتي الحي غير مفعلة في باقة اشتراكك الحالية.',
                    'code' => 'SAQR_VOICE_PLAN_DISABLED',
                ], 403);
            }
        }

        $validated = $request->validate([
            'action' => ['required', 'string', 'in:' . implode(',', SaqrVoiceToolService::VALID_ACTIONS)],
            'period' => ['nullable', 'string', 'in:today,yesterday,week,month'],
            'query' => ['nullable', 'string', 'max:160'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:15'],
        ]);

        if (! $isDirectSuperAdmin) {
            $requiredPermission = SaqrVoiceToolService::requiredPermission((string) $validated['action']);
            if ($requiredPermission !== null && ! $this->userHasActionPermission($request, $tenantId, $requiredPermission)) {
                return response()->json([
                    'success' => false,
                    'message' => 'غير مصرح لك بتنفيذ هذه الأداة.',
                    'code' => 'ACTION_PERMISSION_DENIED',
                    'action_code' => $requiredPermission,
                ], 403);
            }
        }

        $result = $this->toolService->execute(
            tenantId: $tenantId,
            action: (string) $validated['action'],
            params: $validated,
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    private function userHasActionPermission(Request $request, int $tenantId, string $actionCode): bool
    {
        $user = $request->user();
        if (! $user || ! $user->is_active) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        if (! empty($user->role_id)) {
            $role = \App\Models\Role::find($user->role_id);

            return $role !== null
                && $role->is_active
                && ($role->tenant_id === null || (int) $role->tenant_id === $tenantId)
                && $role->hasActionPermission($actionCode);
        }

        return in_array($user->user_type, ['admin', 'owner', 'tenant_admin'], true);
    }

    private function resolveTenantId(Request $request, bool $allowSuperAdminFallback = false): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (! $tenantId && $request->user()?->tenant_id) {
            $tenantId = $request->user()->tenant_id;
        }

        if (! $tenantId && $allowSuperAdminFallback) {
            $tenantId = Tenant::where('is_active', true)->orderBy('id')->value('id');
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

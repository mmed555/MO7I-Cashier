<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ActionPermission;
use App\Models\Role;
use App\Models\SupervisorOverride;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryAccessService
{
    /**
     * Granular inventory RBAC action codes with Arabic labels.
     */
    public const ACTIONS = [
        'inventory_create_transfer' => 'إنشاء طلب تحويل مخزني',
        'inventory_approve_transfer' => 'اعتماد واستلام ورفض التحويلات المخزنية',
        'inventory_create_audit' => 'بدء جلسة جرد وتحديث العدّ',
        'inventory_approve_audit' => 'اعتماد وتسوية الجرد مالياً',
        'inventory_zero_audit' => 'تصفير الأصناف غير المجرودة أثناء الجرد',
        'inventory_record_waste' => 'تسجيل واعتماد وعكس الهالك والتالف',
        'inventory_manage_batches' => 'إدارة الدُفعات وتواريخ الصلاحية والجرد الدوري',
    ];

    /**
     * Check whether the current request actor is permitted to execute an inventory action.
     * Backward-compatible: owners, store/super admins, and legacy users without a granular role_id are allowed.
     */
    public function can(Request $request, string $actionCode): bool
    {
        // 1. Supervisor override token (same pattern as ActionPermissionMiddleware)
        $overrideToken = $request->header('X-Supervisor-Override-Token')
            ?? $request->input('override_token')
            ?? $request->input('supervisor_override_token');

        if ($overrideToken) {
            $override = SupervisorOverride::where('override_token', $overrideToken)->first();
            if ($override && in_array($override->status, ['approved', 'flagged'], true)) {
                $isNotExpired = $override->authorized_at
                    ? Carbon::parse($override->authorized_at)->addMinutes(15)->isFuture()
                    : true;

                if ($isNotExpired && ($override->action_code === $actionCode || $override->action_name === $actionCode)) {
                    $request->attributes->set('supervisor_override', $override);
                    return true;
                }
            }
        }

        $user = $request->user();
        if (!$user instanceof User) {
            return false;
        }

        // 2. Super admins / owners / store admins always allowed
        if (
            in_array($user->user_type, ['super_admin', 'owner', 'admin'], true)
            || in_array($user->role, ['super_admin', 'owner', 'admin'], true)
            || in_array($user->platform_role ?? null, ['super_admin', 'platform_owner'], true)
        ) {
            return true;
        }

        // 3. Legacy accounts without a granular role_id retain store_manager access
        if (empty($user->role_id)) {
            return true;
        }

        $role = Role::find($user->role_id);
        if (!$role) {
            return true;
        }

        if (in_array($role->name_en, ['Super Admin', 'Store Admin'], true)) {
            return true;
        }

        // If the tenant's role has not yet been seeded with this new action code,
        // keep backward-compatible access until an admin explicitly configures it.
        $hasExplicitRow = ActionPermission::withoutGlobalScopes()
            ->where('role_id', $role->id)
            ->where('action_code', $actionCode)
            ->exists();

        if (!$hasExplicitRow) {
            return true;
        }

        return (bool) $role->hasActionPermission($actionCode);
    }

    /**
     * Enforce an inventory action permission, returning a 403 JSON response when denied.
     */
    public function authorize(Request $request, string $actionCode): ?JsonResponse
    {
        if ($this->can($request, $actionCode)) {
            return null;
        }

        $nameAr = self::ACTIONS[$actionCode] ?? $actionCode;

        return response()->json([
            'status' => 'error',
            'success' => false,
            'code' => 'ACTION_PERMISSION_DENIED',
            'action_code' => $actionCode,
            'action_name' => $nameAr,
            'requires_supervisor_override' => true,
            'message' => "غير مصرح لك بتنفيذ هذا الإجراء ({$nameAr}). يتطلب صلاحية إدارية أو موافقة المشرف.",
        ], 403);
    }

    /**
     * Return effective boolean map of all granular inventory permissions for the current actor.
     *
     * @return array<string, bool>
     */
    public function permissionsMap(Request $request): array
    {
        $map = [];
        foreach (array_keys(self::ACTIONS) as $code) {
            $map[$code] = $this->can($request, $code);
        }

        return $map;
    }
}

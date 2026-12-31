<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks cashier/driver/restricted-role accounts from store administration APIs
 * (reports, settings, inventory, purchases, accounting, destructive customer actions).
 */
class EnsureStoreManager
{
    private const MANAGER_USER_TYPES = ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager', 'accountant'];

    private const MANAGER_ROLE_NAMES = ['super admin', 'store admin', 'manager', 'supervisor', 'accountant'];

    private const RESTRICTED_ROLE_NAMES = ['cashier', 'driver', 'courier'];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (!$user) {
            return $next($request);
        }

        if (!$user->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'حساب المستخدم غير نشط.',
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        $boundTenantId = app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null;
        $impersonationSession = $request->attributes->get('impersonation_session');

        // Defense-in-depth: evaluate impersonation binding BEFORE any SuperAdmin early return.
        if ($impersonationSession) {
            if ($boundTenantId === null || (int) $impersonationSession->tenant_id !== $boundTenantId) {
                return response()->json([
                    'success' => false,
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }

            if ($user->isSuperAdmin()) {
                return $next($request);
            }
        } elseif ($user->isSuperAdmin()) {
            return $next($request);
        }

        // Defense-in-depth: non-super-admin store actors MUST have an authoritative tenant_id
        // matching the bound tenant context.
        if (empty($user->tenant_id)) {
            if ($boundTenantId !== null) {
                return response()->json([
                    'success' => false,
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }

            return response()->json([
                'success' => false,
                'message' => 'سياق المتجر مطلوب لتنفيذ هذا الإجراء.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if ($boundTenantId !== null && (int) $user->tenant_id !== $boundTenantId) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                'code' => 'TENANT_MISMATCH',
            ], 403);
        }

        $userType = strtolower((string) ($user->user_type ?? ''));
        $role = null;
        if (!empty($user->role_id)) {
            $role = $user->relationLoaded('role') ? $user->role : Role::find($user->role_id);
        }

        $roleNameEn = strtolower(trim((string) ($role?->name_en ?? '')));

        if ($role) {
            if (!$role->is_active) {
                return $this->deny();
            }

            if ($role->tenant_id !== null && (!$user->tenant_id || (int) $role->tenant_id !== (int) $user->tenant_id)) {
                return $this->deny();
            }

            // Explicit restricted role blocks access even if user_type is stale (e.g. tenant_user/manager).
            if (in_array($roleNameEn, self::RESTRICTED_ROLE_NAMES, true)) {
                return $this->deny();
            }

            if (in_array($roleNameEn, self::MANAGER_ROLE_NAMES, true)) {
                return $next($request);
            }
        }

        if (in_array($userType, self::MANAGER_USER_TYPES, true)) {
            return $next($request);
        }

        return $this->deny();
    }

    private function deny(): Response
    {
        return response()->json([
            'success' => false,
            'message' => 'غير مصرح لك بالوصول إلى هذه الصفحة. هذه الصلاحية مخصصة لمدير المتجر والمشرفين فقط.',
            'code' => 'CASHIER_ACCESS_DENIED',
        ], 403);
    }
}
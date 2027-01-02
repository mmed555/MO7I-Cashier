<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Role;
use App\Models\SupervisorOverride;
use App\Support\PermissionCatalog;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ActionPermissionMiddleware
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string $actionCode): Response
    {
        $user = $request->user();
        $boundTenantId = app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null;
        $impersonationSession = $request->attributes->get('impersonation_session');

        if ($user) {
            if (!$user->is_active) {
                return response()->json([
                    'success' => false,
                    'message' => 'حساب المستخدم غير نشط.',
                    'code' => 'ACCOUNT_INACTIVE',
                ], 403);
            }

            if ($impersonationSession) {
                if ($boundTenantId === null || (int) $impersonationSession->tenant_id !== $boundTenantId) {
                    return response()->json([
                        'success' => false,
                        'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                        'code' => 'TENANT_MISMATCH',
                    ], 403);
                }
            } elseif (!$user->isSuperAdmin()) {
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
            }
        }

        $tenantId = $boundTenantId ?? ($user?->tenant_id ? (int) $user->tenant_id : null);

        // 1. Check if supervisor override token is present, valid, tenant-scoped, and unused (consumed atomically once)
        $overrideToken = $request->header('X-Supervisor-Override-Token')
            ?? $request->input('override_token')
            ?? $request->input('supervisor_override_token');

        if ($overrideToken && $tenantId !== null) {
            $override = SupervisorOverride::consumeToken(
                token: is_string($overrideToken) ? $overrideToken : null,
                allowedActions: $actionCode,
                tenantId: $tenantId,
                consumedByUserId: $user?->id,
                consumedAction: $actionCode,
            );

            if ($override) {
                $request->attributes->set('supervisor_override', $override);
                return $next($request);
            }
        }

        // 2. Identify the active authenticated actor (User)
        if ($user) {
            if ($user->isSuperAdmin() && $user->is_active) {
                return $next($request);
            }

            // Explicit role_id matrix is strictly honored when assigned.
            if (!empty($user->role_id)) {
                $role = Role::find($user->role_id);
                if (
                    $role
                    && $role->is_active
                    && ($role->tenant_id === null || ($tenantId !== null && (int) $role->tenant_id === $tenantId))
                    && $role->hasActionPermission($actionCode)
                ) {
                    return $next($request);
                }
            } elseif (
                !$request->hasHeader('X-Employee-ID')
                && in_array($user->user_type, ['admin', 'owner', 'tenant_admin'], true)
                && in_array($actionCode, [
                    'storefront.themes',
                    'hr_manage_employees',
                    'hr_manage_attendance',
                    'hr_manage_advances',
                    'hr_manage_payroll',
                    'reports_view_financial',
                    'settings_manage_roles',
                    'sales_create_invoice',
                    'sales_process_return',
                    'customers_manage',
                    'treasury_manage',
                    'accounting_view',
                    'accounting_post',
                    'purchases_manage',
                    'settings_general',
                    'delivery_manage',
                    'marketing_manage',
                    'maintenance_manage',
                    'kds_manage',
                    'digital_services_manage',
                ], true)
            ) {
                // Transitional safety: existing store owners/admins without role_id yet are not locked out
                // of back-office management routes, while granular POS actions remain strictly enforced.
                return $next($request);
            }
        }

        // 3. Explicit Role actor via header is restricted strictly to automated tests
        if (app()->environment('testing')) {
            $roleId = $request->header('X-Role-ID') ?? $request->input('role_id');
            if ($roleId) {
                $role = Role::find($roleId);
                if ($role && $role->hasActionPermission($actionCode)) {
                    return $next($request);
                }
            }
        }

        // 4. Look up human-readable Arabic action name from single source of truth
        $actionNames = PermissionCatalog::arabicNames();
        $nameAr = $actionNames[$actionCode] ?? $actionCode;

        return response()->json([
            'success' => false,
            'message' => "غير مصرح لك بتنفيذ هذا الإجراء ({$nameAr}). يتطلب موافقة المشرف.",
            'code' => 'ACTION_PERMISSION_DENIED',
            'action_code' => $actionCode,
            'action_name' => $nameAr,
            'requires_supervisor_override' => true,
        ], 403);
    }
}

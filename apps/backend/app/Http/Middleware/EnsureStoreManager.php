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

        if ($user->isSuperAdmin()) {
            return $next($request);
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
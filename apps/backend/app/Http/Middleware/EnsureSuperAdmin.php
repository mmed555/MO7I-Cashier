<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureSuperAdmin
{
    /**
     * Handle an incoming request.
     *
     * Supports optional platform role restrictions, e.g. `super_admin:owner`
     * or `super_admin:owner,billing`.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user('sanctum') ?? $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
                'code' => 'UNAUTHENTICATED',
            ], 401);
        }

        if (!$user->is_active) {
            return response()->json([
                'message' => 'الحساب موقوف أو غير نشط.',
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        if (!$user->isSuperAdmin()) {
            return response()->json([
                'message' => 'غير مصرح. يتطلب صلاحيات مدير المنصة.',
                'code' => 'SUPER_ADMIN_REQUIRED',
            ], 403);
        }

        if ($this->isImpersonationContext($request, $user) && !$this->isAllowedImpersonationEndRoute($request)) {
            return response()->json([
                'message' => 'غير مصرح باستخدام توكن جلسة الانتحال للوصول إلى لوحة إدارة المنصة.',
                'code' => 'IMPERSONATION_SUPER_ADMIN_FORBIDDEN',
            ], 403);
        }

        $userRole = is_string($user->platform_role) ? strtolower(trim($user->platform_role)) : '';
        if ($userRole === '' || !in_array($userRole, \App\Models\User::PLATFORM_ROLES, true)) {
            return response()->json([
                'message' => 'غير مصرح. دور المنصة غير صالح أو غير مخصص.',
                'code' => 'INSUFFICIENT_PLATFORM_ROLE',
            ], 403);
        }

        // Normalize explicit middleware role parameters; deny-by-default to owner-only if empty/blank/malformed.
        $allowedRoles = [];
        foreach ($roles as $roleGroup) {
            foreach (preg_split('/[,|]/', $roleGroup) ?: [] as $part) {
                $normalized = strtolower(trim((string) $part));
                if ($normalized !== '' && in_array($normalized, \App\Models\User::PLATFORM_ROLES, true)) {
                    $allowedRoles[] = $normalized;
                }
            }
        }

        $effectiveRoles = !empty($allowedRoles) ? array_values(array_unique($allowedRoles)) : ['owner'];

        if (!in_array($userRole, $effectiveRoles, true)) {
            return response()->json([
                'message' => 'غير مصرح. دور المنصة غير كافٍ لتنفيذ هذا الإجراء.',
                'code' => 'INSUFFICIENT_PLATFORM_ROLE',
            ], 403);
        }

        return $next($request);
    }

    private function isImpersonationContext(Request $request, object $user): bool
    {
        if ($request->attributes->has('impersonation_session')) {
            return true;
        }

        $token = method_exists($user, 'currentAccessToken') ? $user->currentAccessToken() : null;
        if (!$token) {
            return false;
        }

        $abilities = is_array($token->abilities ?? null) ? $token->abilities : [];
        if (
            in_array('impersonation', $abilities, true)
            || in_array('tenant:impersonate', $abilities, true)
        ) {
            return true;
        }

        if (is_string($token->name ?? null) && str_starts_with($token->name, 'impersonation:')) {
            return true;
        }

        $tokenId = $token->id ?? null;
        if ($tokenId !== null && \App\Models\ImpersonationSession::where('token_id', $tokenId)->exists()) {
            return true;
        }

        return false;
    }

    private function isAllowedImpersonationEndRoute(Request $request): bool
    {
        if (!$request->isMethod('POST')) {
            return false;
        }

        $actionName = $request->route()?->getActionName();

        return $actionName === \App\Http\Controllers\Api\SuperAdmin\ImpersonationController::class.'@end';
    }
}

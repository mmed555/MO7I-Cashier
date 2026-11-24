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

        if (!empty($roles) && !$user->hasPlatformRole($roles)) {
            return response()->json([
                'message' => 'غير مصرح. دور المنصة غير كافٍ لتنفيذ هذا الإجراء.',
                'code' => 'INSUFFICIENT_PLATFORM_ROLE',
            ], 403);
        }

        return $next($request);
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks cashier-only accounts from store administration APIs (reports, roles, settings).
 */
class EnsureStoreManager
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && in_array($user->user_type, ['cashier', 'driver', 'courier'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح لك بالوصول إلى هذه الصفحة. هذه الصلاحية مخصصة لمدير المتجر فقط.',
                'code' => 'CASHIER_ACCESS_DENIED',
            ], 403);
        }

        return $next($request);
    }
}
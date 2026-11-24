<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use App\Models\Tenant;
use Symfony\Component\HttpFoundation\Response;
use Carbon\Carbon;

class IdentifyTenant
{
    /**
     * Handle an incoming request and resolve the tenant context.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $tenant = null;
        $user = $request->user() ?? $request->user('sanctum');
        $isSuperAdmin = $user && $user->user_type === 'super_admin' && $user->is_active;

        // 1. Check explicit X-Tenant-ID header (used by Desktop POS, Mobile App, and inter-service calls)
        $headerTenantId = $request->header('X-Tenant-ID');
        if (!empty($headerTenantId)) {
            if ($user && !$isSuperAdmin && (string) $user->tenant_id !== (string) $headerTenantId) {
                return response()->json([
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }
            $tenant = Tenant::find($headerTenantId);
        }

        // 2. If not found by header, check subdomain or custom domain from Host header
        if (!$tenant) {
            $host = $request->getHost();
            $subdomain = $this->extractSubdomain($host);

            if ($subdomain && !in_array($subdomain, ['app', 'admin', 'api', 'www', 'localhost'])) {
                $tenant = Tenant::where('slug', $subdomain)->first();
            }

            // Check custom domain mapping
            if (!$tenant && !in_array($host, ['localhost', '127.0.0.1'])) {
                $tenant = Tenant::where('domain', $host)->first();
            }

            if ($tenant && $user && !$isSuperAdmin && (int) $user->tenant_id !== (int) $tenant->id) {
                return response()->json([
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }
        }

        // 3. Fallback: If user is authenticated with a tenant_id, use user's tenant
        if (!$tenant && $user && $user->tenant_id) {
            $tenant = Tenant::find($user->tenant_id);
        }

        // If a tenant was identified, validate status and bind to container
        if ($tenant) {
            if (!$tenant->is_active) {
                return response()->json([
                    'message' => 'هذا المتجر موقوف حالياً. يرجى التواصل مع إدارة النظام.',
                    'code' => 'TENANT_INACTIVE'
                ], 403);
            }

            // Check subscription expiration & grace period
            if ($tenant->subscription_expires_at) {
                $expiresAt = Carbon::parse($tenant->subscription_expires_at);
                $graceExpiresAt = $tenant->grace_period_expires_at 
                    ? Carbon::parse($tenant->grace_period_expires_at) 
                    : $expiresAt->copy()->addDays(3);

                if (Carbon::now()->isAfter($graceExpiresAt)) {
                    return response()->json([
                        'message' => 'انتهت فترة الاشتراك وفترة السماح لهذا المتجر. يرجى تجديد الاشتراك للمتابعة.',
                        'code' => 'SUBSCRIPTION_EXPIRED'
                    ], 402);
                }
            }

            // Bind to Laravel Service Container and Config
            app()->instance('current_tenant', $tenant);
            app()->instance('current_tenant_id', $tenant->id);
            config(['tenant.current_id' => $tenant->id]);
            config(['tenant.current' => $tenant]);

            $request->attributes->set('tenant', $tenant);
        }

        return $next($request);
    }

    /**
     * Extract subdomain from the current host.
     */
    protected function extractSubdomain(string $host): ?string
    {
        $parts = explode('.', $host);
        
        // e.g. store.casher.app (3 parts) -> 'store'
        // e.g. store.localhost (2 parts) -> 'store'
        if (count($parts) >= 2) {
            if (end($parts) === 'localhost' && count($parts) === 2) {
                return $parts[0];
            }
            if (count($parts) >= 3) {
                return $parts[0];
            }
        }

        return null;
    }
}

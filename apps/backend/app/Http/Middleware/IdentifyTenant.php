<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\ImpersonationSession;
use App\Models\KillSwitch;
use App\Models\Tenant;
use Carbon\Carbon;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\Response;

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
        $impersonationSession = null;

        // 0. Resolve and validate ImpersonationSession if token carries impersonation ability or session binding
        $token = $user?->currentAccessToken();
        if ($token) {
            $abilities = is_array($token->abilities ?? null) ? $token->abilities : [];
            $hasImpersonationAbility = in_array('impersonation', $abilities, true);
            $tokenId = $token->id ?? null;
            $sessionByToken = $tokenId
                ? ImpersonationSession::with('tenant')->where('token_id', $tokenId)->first()
                : null;

            if ($hasImpersonationAbility || $sessionByToken) {
                $session = $sessionByToken;
                if (!$session && $hasImpersonationAbility && !$tokenId) {
                    $session = ImpersonationSession::with('tenant')
                        ->where('actor_id', $user->id)
                        ->whereNull('ended_at')
                        ->where('expires_at', '>', Carbon::now())
                        ->latest('id')
                        ->first();
                }

                if (!$session || $session->ended_at !== null || !$session->expires_at || !$session->expires_at->isFuture()) {
                    return response()->json([
                        'message' => 'انتهت صلاحية جلسة الانتحال أو تم إنهاؤها.',
                        'code' => 'IMPERSONATION_EXPIRED',
                    ], 401);
                }

                $impersonationSession = $session;
                $request->attributes->set('impersonation_session', $session);
            }
        }

        // Check user-scoped KillSwitch immediately for authenticated user
        if ($user) {
            $userKillSwitch = KillSwitch::where('is_active', true)
                ->where('scope', 'user')
                ->where(function ($query) use ($user) {
                    $query->where('user_id', $user->id)
                        ->orWhere('target_id', (string) $user->id);
                })
                ->first();

            if ($userKillSwitch) {
                return response()->json([
                    'message' => $userKillSwitch->reason ?: 'تم إيقاف حساب المستخدم مؤقتاً.',
                    'code' => 'KILL_SWITCH_ACTIVE',
                    'scope' => 'user',
                ], 403);
            }
        }

        // 1. If impersonating, bind the impersonated session's tenant
        if ($impersonationSession) {
            $headerTenantId = $request->header('X-Tenant-ID');
            if (!empty($headerTenantId) && (string) $headerTenantId !== (string) $impersonationSession->tenant_id) {
                return response()->json([
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }
            $tenant = $impersonationSession->tenant ?? Tenant::find($impersonationSession->tenant_id);
        }

        // 2. Check explicit X-Tenant-ID header (used by Desktop POS, Mobile App, and inter-service calls)
        if (!$tenant) {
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
        }

        // 2b. Check X-Tenant-Slug header (passed from Next.js Edge Middleware)
        if (!$tenant) {
            $headerSlug = $request->header('X-Tenant-Slug');
            if (!empty($headerSlug) && !in_array($headerSlug, ['app', 'admin', 'api', 'www', 'localhost', 'landing'], true)) {
                $tenant = Tenant::where('slug', $headerSlug)->orWhere('subdomain', $headerSlug)->first();
            }
        }

        // 2c. Check X-Tenant-Custom-Domain header (passed from Next.js Edge Middleware)
        if (!$tenant) {
            $headerDomain = $request->header('X-Tenant-Custom-Domain');
            if (!empty($headerDomain) && !in_array($headerDomain, ['localhost', '127.0.0.1'], true)) {
                $tenant = Tenant::where('domain', $headerDomain)->first();
            }
        }

        // 3. If not found by header, check subdomain or custom domain from Host header
        if (!$tenant) {
            $host = $request->getHost();
            $subdomain = $this->extractSubdomain($host);

            if ($subdomain && !in_array($subdomain, ['app', 'admin', 'api', 'www', 'localhost', 'landing'], true)) {
                $tenant = Tenant::where('slug', $subdomain)->orWhere('subdomain', $subdomain)->first();
            }

            // Check custom domain mapping
            if (!$tenant && !in_array($host, ['localhost', '127.0.0.1'], true)) {
                $tenant = Tenant::where('domain', $host)->first();
            }

            if ($tenant && $user && !$isSuperAdmin && (int) $user->tenant_id !== (int) $tenant->id) {
                return response()->json([
                    'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }
        }

        // 4. Fallback: If user is authenticated with a tenant_id, use user's tenant
        if (!$tenant && $user && $user->tenant_id) {
            $tenant = Tenant::find($user->tenant_id);
        }

        // 5. Global KillSwitch check (allows non-impersonating SuperAdmin & auth login/OTP endpoints)
        if (
            (!$isSuperAdmin || $impersonationSession !== null)
            && ($user || $tenant)
            && !$request->is('api/auth/login', 'api/auth/verify-otp')
        ) {
            $globalKillSwitch = KillSwitch::where('is_active', true)
                ->where('scope', 'global')
                ->first();

            if ($globalKillSwitch) {
                return response()->json([
                    'message' => $globalKillSwitch->reason ?: 'النظام في وضع الإيقاف الفوري الشامل.',
                    'code' => 'KILL_SWITCH_ACTIVE',
                    'scope' => 'global',
                ], 403);
            }
        }

        // 6. Device KillSwitch & RegisteredDevice revocation check
        $deviceFingerprint = $request->header('X-Device-Fingerprint') ?: $request->input('device_fingerprint');
        if (
            is_string($deviceFingerprint)
            && $deviceFingerprint !== ''
            && (!$isSuperAdmin || $impersonationSession !== null)
        ) {
            $device = null;

            if (Schema::hasTable('registered_devices')) {
                $deviceQuery = DB::table('registered_devices')->where('device_fingerprint', $deviceFingerprint);
                if ($tenant) {
                    $deviceQuery->where('tenant_id', $tenant->id);
                }
                $device = $deviceQuery->first();

                if ($device) {
                    $isRevoked = ($device->status ?? null) === 'revoked'
                        || (property_exists($device, 'is_revoked') && (bool) $device->is_revoked);
                    if ($isRevoked) {
                        return response()->json([
                            'message' => 'تم إلغاء صلاحية هذا الجهاز. يرجى التواصل مع الإدارة.',
                            'code' => 'DEVICE_REVOKED',
                        ], 403);
                    }
                }
            }

            $deviceKillSwitch = KillSwitch::where('is_active', true)
                ->where('scope', 'device')
                ->where(function ($query) use ($deviceFingerprint, $device) {
                    $query->where('target_id', $deviceFingerprint);
                    if ($device) {
                        $query->orWhere('device_id', $device->id)
                            ->orWhere('target_id', (string) $device->id);
                    }
                })
                ->first();

            if ($deviceKillSwitch) {
                return response()->json([
                    'message' => $deviceKillSwitch->reason ?: 'تم إيقاف هذا الجهاز عبر مفتاح الإيقاف الفوري.',
                    'code' => 'KILL_SWITCH_ACTIVE',
                    'scope' => 'device',
                ], 403);
            }
        }

        // 7. If a tenant was identified, validate KillSwitch, status, demo & subscription expiration, and bind to container
        if ($tenant) {
            if (!$isSuperAdmin || $impersonationSession !== null) {
                $tenantKillSwitch = KillSwitch::where('is_active', true)
                    ->where('scope', 'tenant')
                    ->where(function ($query) use ($tenant) {
                        $query->where('tenant_id', $tenant->id)
                            ->orWhere('target_id', (string) $tenant->id);
                    })
                    ->first();

                if ($tenantKillSwitch) {
                    return response()->json([
                        'message' => $tenantKillSwitch->reason ?: 'تم إيقاف هذا المتجر مؤقتاً عبر مفتاح الإيقاف الفوري.',
                        'code' => 'KILL_SWITCH_ACTIVE',
                        'scope' => 'tenant',
                    ], 403);
                }
            }

            if (!$tenant->is_active) {
                return response()->json([
                    'message' => 'هذا المتجر موقوف حالياً. يرجى التواصل مع إدارة النظام.',
                    'code' => 'TENANT_INACTIVE',
                ], 403);
            }

            if ($tenant->is_demo && $tenant->demo_expires_at && Carbon::now()->isAfter(Carbon::parse($tenant->demo_expires_at))) {
                return response()->json([
                    'message' => 'انتهت مدة الحساب التجريبي لهذا المتجر.',
                    'code' => 'TENANT_INACTIVE',
                ], 403);
            }

            // Check subscription expiration & grace period (non-demo tenants)
            if (!$tenant->is_demo && $tenant->subscription_expires_at) {
                $expiresAt = Carbon::parse($tenant->subscription_expires_at);
                $graceExpiresAt = $tenant->grace_period_expires_at
                    ? Carbon::parse($tenant->grace_period_expires_at)
                    : $expiresAt->copy()->addDays(3);

                if (Carbon::now()->isAfter($graceExpiresAt)) {
                    return response()->json([
                        'message' => 'انتهت فترة الاشتراك وفترة السماح لهذا المتجر. يرجى تجديد الاشتراك للمتابعة.',
                        'code' => 'SUBSCRIPTION_EXPIRED',
                    ], 402);
                }
            }

            // Bind to Laravel Service Container and Config
            app()->instance('current_tenant', $tenant);
            app()->instance('current_tenant_id', $tenant->id);
            config(['tenant.current_id' => $tenant->id]);
            config(['tenant.current' => $tenant]);

            $request->attributes->set('tenant', $tenant);

            // Optional multi-branch session context via X-Branch-ID header (validated per tenant)
            $headerBranchId = $request->header('X-Branch-ID');
            if ($headerBranchId !== null && $headerBranchId !== '' && ctype_digit((string) $headerBranchId)) {
                $branchId = (int) $headerBranchId;
                if ($branchId > 0 && Schema::hasTable('branches')) {
                    $branchExists = DB::table('branches')
                        ->where('id', $branchId)
                        ->where('tenant_id', $tenant->id)
                        ->where('is_active', true)
                        ->exists();
                    if ($branchExists) {
                        app()->instance('current_branch_id', $branchId);
                        config(['tenant.current_branch_id' => $branchId]);
                        $request->attributes->set('branch_id', $branchId);
                    }
                }
            }
        }

        return $next($request);
    }

    /**
     * Extract subdomain from the current host.
     */
    protected function extractSubdomain(string $host): ?string
    {
        $parts = explode('.', $host);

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

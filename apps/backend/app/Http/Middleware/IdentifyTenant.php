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
    private const RESERVED_SUBDOMAINS = ['app', 'admin', 'api', 'www', 'localhost', 'landing'];

    private const RESERVED_DOMAINS = ['localhost', '127.0.0.1'];

    /**
     * Handle an incoming request and resolve the tenant context.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Always reset container/config tenant context at request start to prevent cross-request leakage.
        app()->forgetInstance('current_tenant');
        app()->forgetInstance('current_tenant_id');
        app()->forgetInstance('current_branch_id');
        config([
            'tenant.current_id' => null,
            'tenant.current' => null,
            'tenant.current_branch_id' => null,
        ]);

        // Payment provider & Orca triage webhooks bypass tenant resolution and blocking (ADR-0034 Rev 2.2.2, ADR-0035).
        // Authentication is enforced strictly via fail-closed HMAC signature verification.
        if ($request->is('api/webhooks/stripe', 'api/webhooks/paymob', 'api/integrations/orca/feedback-callback')) {
            return $next($request);
        }

        $tenant = null;
        $user = $request->user() ?? $request->user('sanctum');

        // Reject deactivated authenticated accounts immediately before any tenant binding or scope bypass.
        if ($user && !$user->is_active) {
            return response()->json([
                'message' => 'حساب المستخدم غير نشط.',
                'code' => 'ACCOUNT_INACTIVE',
            ], 403);
        }

        $isSuperAdmin = $user && $user->user_type === 'super_admin' && $user->is_active;
        $impersonationSession = null;

        // 0. Resolve and validate ImpersonationSession if token carries impersonation ability or session binding
        $token = $user?->currentAccessToken();
        if ($token) {
            $abilities = is_array($token->abilities ?? null) ? $token->abilities : [];
            $hasImpersonationAbility = in_array('impersonation', $abilities, true)
                || in_array('tenant:impersonate', $abilities, true)
                || (is_string($token->name ?? null) && str_starts_with($token->name, 'impersonation:'));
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

                $tokenExpiresAt = $token->expires_at ?? null;
                $tokenExpired = $tokenExpiresAt instanceof Carbon
                    ? !$tokenExpiresAt->isFuture()
                    : ($tokenExpiresAt !== null && !Carbon::parse($tokenExpiresAt)->isFuture());

                if (
                    !$session
                    || $session->ended_at !== null
                    || !$session->expires_at
                    || !$session->expires_at->isFuture()
                    || $tokenExpired
                ) {
                    return response()->json([
                        'message' => 'انتهت صلاحية جلسة الانتحال أو تم إنهاؤها.',
                        'code' => 'IMPERSONATION_EXPIRED',
                    ], 401);
                }

                $impersonationSession = $session;
                $request->attributes->set('impersonation_session', $session);
            }
        }

        // Check user-scoped KillSwitch immediately for authenticated user (platform owners are exempt from lockout)
        $isPlatformOwner = $user && $user->isSuperAdmin() && $user->is_active && $user->platform_role === 'owner';
        if ($user && !$isPlatformOwner) {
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

        // 1. Authoritative tenant binding for impersonation sessions and authenticated non-super-admin users.
        // Client-controlled headers (X-Tenant-ID, X-Tenant-Slug, X-Tenant-Custom-Domain, Host) can NEVER
        // switch an authenticated tenant user or impersonated session into another tenant.
        if ($impersonationSession) {
            $expectedTenantId = (int) $impersonationSession->tenant_id;
            $tenant = $impersonationSession->tenant ?? Tenant::find($expectedTenantId);
            if (!$tenant) {
                return response()->json([
                    'message' => 'المتجر المرتبط بجلسة الانتحال غير موجود.',
                    'code' => 'TENANT_MISMATCH',
                ], 403);
            }
            if ($mismatch = $this->rejectMismatchedTenantSelectors($request, $expectedTenantId)) {
                return $mismatch;
            }
        } elseif ($user && !$isSuperAdmin) {
            $expectedTenantId = $user->tenant_id ? (int) $user->tenant_id : null;
            if ($mismatch = $this->rejectMismatchedTenantSelectors($request, $expectedTenantId)) {
                return $mismatch;
            }
            if ($expectedTenantId) {
                $tenant = Tenant::find($expectedTenantId);
            }
        } else {
            // 2. Unauthenticated requests (e.g. Public Storefront) or authorized non-impersonating SuperAdmin:
            // resolve tenant from explicit headers or Host.
            $headerTenantId = $this->normalizedHeader($request, 'X-Tenant-ID');
            if ($headerTenantId !== null && ctype_digit($headerTenantId)) {
                $tenant = Tenant::find((int) $headerTenantId);
            }

            if (!$tenant) {
                $headerSlug = $this->normalizedHeader($request, 'X-Tenant-Slug', true);
                if ($headerSlug !== null && !in_array($headerSlug, self::RESERVED_SUBDOMAINS, true)) {
                    $tenant = Tenant::where('slug', $headerSlug)->orWhere('subdomain', $headerSlug)->first();
                }
            }

            if (!$tenant) {
                $headerDomain = $this->normalizeHost($this->normalizedHeader($request, 'X-Tenant-Custom-Domain', true));
                if ($headerDomain !== null && !in_array($headerDomain, self::RESERVED_DOMAINS, true)) {
                    $tenant = Tenant::where('domain', $headerDomain)->first();
                }
            }

            if (!$tenant) {
                $tenant = $this->resolveTenantFromHost($request);
            }

            if (!$tenant && $user && $user->tenant_id) {
                $tenant = Tenant::find($user->tenant_id);
            }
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
     * Validate every client-supplied tenant selector (including duplicate or comma-separated header values)
     * against the authoritative tenant ID.
     */
    private function rejectMismatchedTenantSelectors(Request $request, ?int $expectedTenantId): ?Response
    {
        $tenantIdValues = $this->normalizedHeaderValues($request, 'X-Tenant-ID');
        if ($tenantIdValues === false) {
            return $this->tenantMismatchResponse();
        }
        foreach ($tenantIdValues as $headerTenantId) {
            if (!$expectedTenantId || !ctype_digit($headerTenantId) || (int) $headerTenantId !== $expectedTenantId) {
                return $this->tenantMismatchResponse();
            }
        }

        $slugValues = $this->normalizedHeaderValues($request, 'X-Tenant-Slug', true);
        if ($slugValues === false) {
            return $this->tenantMismatchResponse();
        }
        foreach ($slugValues as $headerSlug) {
            if (in_array($headerSlug, self::RESERVED_SUBDOMAINS, true)) {
                continue;
            }
            $matchesExpected = $expectedTenantId !== null
                && Tenant::where('id', $expectedTenantId)
                    ->where(function ($query) use ($headerSlug) {
                        $query->where('slug', $headerSlug)
                            ->orWhere('subdomain', $headerSlug);
                    })
                    ->exists();
            if (!$matchesExpected) {
                return $this->tenantMismatchResponse();
            }
        }

        $domainValues = $this->normalizedHeaderValues($request, 'X-Tenant-Custom-Domain', true);
        if ($domainValues === false) {
            return $this->tenantMismatchResponse();
        }
        foreach ($domainValues as $rawDomain) {
            $headerDomain = $this->normalizeHost($rawDomain);
            if ($headerDomain === null || in_array($headerDomain, self::RESERVED_DOMAINS, true)) {
                continue;
            }
            $matchesExpected = $expectedTenantId !== null
                && Tenant::where('id', $expectedTenantId)
                    ->where('domain', $headerDomain)
                    ->exists();
            if (!$matchesExpected) {
                return $this->tenantMismatchResponse();
            }
        }

        $hostTenant = $this->resolveTenantFromHost($request);
        if ($hostTenant && (!$expectedTenantId || (int) $hostTenant->id !== $expectedTenantId)) {
            return $this->tenantMismatchResponse();
        }

        return null;
    }

    private function resolveTenantFromHost(Request $request): ?Tenant
    {
        $host = $this->normalizeHost($request->getHost());
        if ($host === null) {
            return null;
        }

        // Exact custom domain takes precedence over subdomain extraction to avoid label collisions.
        if (!in_array($host, self::RESERVED_DOMAINS, true)) {
            $domainTenant = Tenant::where('domain', $host)->first();
            if ($domainTenant) {
                return $domainTenant;
            }
        }

        $subdomain = $this->extractSubdomain($host);
        if ($subdomain && !in_array($subdomain, self::RESERVED_SUBDOMAINS, true)) {
            return Tenant::where('slug', $subdomain)->orWhere('subdomain', $subdomain)->first();
        }

        return null;
    }

    private function normalizeHost(?string $host): ?string
    {
        if ($host === null) {
            return null;
        }

        $normalized = strtolower(trim($host));
        if ($normalized === '') {
            return null;
        }

        // Strip optional :port suffix (IPv4/hostname) and trailing DNS dot.
        if (!str_starts_with($normalized, '[') && str_contains($normalized, ':')) {
            $normalized = explode(':', $normalized, 2)[0];
        }
        $normalized = rtrim($normalized, '.');

        return $normalized !== '' ? $normalized : null;
    }

    /**
     * Return all non-empty header values for $headerName (splitting comma-coalesced values),
     * or false if malformed (non-string).
     *
     * @return list<string>|false
     */
    private function normalizedHeaderValues(Request $request, string $headerName, bool $lowercase = false): array|false
    {
        $rawValues = $request->headers->all(strtolower($headerName));
        $normalized = [];

        foreach ($rawValues as $value) {
            if ($value === null) {
                continue;
            }
            if (!is_string($value)) {
                return false;
            }
            foreach (explode(',', $value) as $part) {
                $trimmed = trim($part);
                if ($trimmed === '') {
                    continue;
                }
                $normalized[] = $lowercase ? strtolower($trimmed) : $trimmed;
            }
        }

        return $normalized;
    }

    private function normalizedHeader(Request $request, string $headerName, bool $lowercase = false): ?string
    {
        $values = $this->normalizedHeaderValues($request, $headerName, $lowercase);
        if ($values === false || $values === []) {
            return null;
        }

        return $values[0];
    }

    private function tenantMismatchResponse(): Response
    {
        return response()->json([
            'message' => 'غير مصرح بالوصول إلى بيانات متجر آخر.',
            'code' => 'TENANT_MISMATCH',
        ], 403);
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


<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\KillSwitch;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class SuperAdminRoleMatrixTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(?string $platformRole, array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'Platform '.($platformRole ?? 'null'),
            'email' => ($platformRole ?? 'null').'-'.uniqid('', true).'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $platformRole,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ], $overrides));
    }

    private function createTenant(string $slug = 'matrix-store'): Tenant
    {
        return Tenant::create([
            'name' => 'Matrix Store '.$slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'Store Owner',
            'email' => $slug.'@store.test',
            'is_active' => true,
        ]);
    }

    private function createPlan(string $slug = 'starter'): SubscriptionPlan
    {
        return SubscriptionPlan::create([
            'name' => ucfirst($slug),
            'slug' => $slug,
            'monthly_price' => 99,
            'yearly_price' => 990,
            'max_employees' => 10,
            'max_branches' => 2,
            'max_products' => 500,
            'max_warehouses' => 2,
            'max_invoices' => 1000,
            'max_devices' => 3,
            'is_active' => true,
        ]);
    }

    private function asToken(string $token): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeader('Authorization', 'Bearer '.$token);
    }

    public function test_every_super_admin_route_declares_explicit_platform_roles(): void
    {
        $unscopedRoutes = [];

        foreach (Route::getRoutes() as $route) {
            $uri = $route->uri();
            $middlewares = $route->gatherMiddleware();
            $isSuperAdminPrefix = str_starts_with($uri, 'api/super-admin');
            $hasSuperAdmin = false;
            $hasAuthSanctum = in_array('auth:sanctum', $middlewares, true);
            $hasValidExplicitRole = false;
            $invalidTokens = [];

            foreach ($middlewares as $middleware) {
                if ($middleware === 'super_admin') {
                    $hasSuperAdmin = true;
                } elseif (str_starts_with($middleware, 'super_admin:')) {
                    $hasSuperAdmin = true;
                    $rolesParam = trim(substr($middleware, strlen('super_admin:')));
                    $parts = array_values(array_filter(
                        array_map(static fn ($r) => strtolower(trim((string) $r)), preg_split('/[,|]/', $rolesParam) ?: []),
                        static fn ($r) => $r !== ''
                    ));

                    if (!empty($parts)) {
                        $allValid = true;
                        foreach ($parts as $part) {
                            if (!in_array($part, User::PLATFORM_ROLES, true)) {
                                $allValid = false;
                                $invalidTokens[] = $part;
                            }
                        }
                        if ($allValid) {
                            $hasValidExplicitRole = true;
                        }
                    }
                }
            }

            if ($isSuperAdminPrefix || $hasSuperAdmin) {
                if (!$hasAuthSanctum || !$hasValidExplicitRole || !empty($invalidTokens)) {
                    $unscopedRoutes[] = implode('|', $route->methods()).' '.$uri;
                }
            }
        }

        $this->assertSame(
            [],
            $unscopedRoutes,
            'Found super_admin routes missing auth:sanctum or valid explicit platform roles: '.implode(', ', $unscopedRoutes)
        );
    }

    public function test_support_role_is_denied_all_owner_and_billing_only_endpoints(): void
    {
        $support = $this->createSuperAdmin('support');
        $token = $support->createToken('support-session')->plainTextToken;
        $tenant = $this->createTenant('sup-deny');
        $plan = $this->createPlan('sup-plan');

        $forbiddenEndpoints = [
            // Ops / Backups / Queue / Logs
            ['GET', '/api/super-admin/backups'],
            ['POST', '/api/super-admin/backups'],
            ['GET', '/api/super-admin/backups/dummy.sql/download'],
            ['GET', '/api/super-admin/queue/failed-jobs'],
            ['POST', '/api/super-admin/queue/failed-jobs/retry-all'],
            ['POST', '/api/super-admin/queue/failed-jobs/1/retry'],
            ['DELETE', '/api/super-admin/queue/failed-jobs'],
            ['GET', '/api/super-admin/error-logs'],
            ['GET', '/api/super-admin/audit-logs'],

            // System Settings (canonical + legacy + Nova test)
            ['GET', '/api/super-admin/settings'],
            ['POST', '/api/super-admin/settings', ['enforce_super_admin_2fa' => false]],
            ['GET', '/api/settings'],
            ['POST', '/api/settings', ['enforce_super_admin_2fa' => false]],
            ['POST', '/api/super-admin/settings/nova/test-voice'],
            ['POST', '/api/super-admin/settings/nova/test-text'],
            ['POST', '/api/super-admin/settings/nova/sync-elevenlabs'],

            // Kill Switches & Staff
            ['GET', '/api/super-admin/kill-switches'],
            ['POST', '/api/super-admin/kill-switches', ['scope' => 'tenant', 'tenant_id' => $tenant->id, 'reason' => 'test']],
            ['POST', '/api/super-admin/kill-switches/1/deactivate'],
            ['GET', '/api/super-admin/staff'],
            ['POST', '/api/super-admin/staff'],

            // Billing Invoices & Plans
            ['GET', '/api/super-admin/invoices'],
            ['POST', '/api/super-admin/invoices'],
            ['POST', '/api/super-admin/invoices/manual-payment'],
            ['GET', '/api/super-admin/plans'],
            ['POST', '/api/super-admin/plans'],
            ['PUT', "/api/super-admin/plans/{$plan->id}"],
            ['DELETE', "/api/super-admin/plans/{$plan->id}"],
            ['GET', '/api/plans'],
            ['POST', '/api/plans'],

            // Tenant Mutations & Quota Overrides
            ['POST', '/api/super-admin/tenants/demo'],
            ['POST', '/api/super-admin/tenants'],
            ['PUT', "/api/super-admin/tenants/{$tenant->id}"],
            ['DELETE', "/api/super-admin/tenants/{$tenant->id}"],
            ['POST', '/api/tenants'],
            ['PUT', "/api/tenants/{$tenant->id}"],
            ['DELETE', "/api/tenants/{$tenant->id}"],
            ['GET', "/api/super-admin/tenants/{$tenant->id}/overrides"],
            ['POST', "/api/super-admin/tenants/{$tenant->id}/overrides"],
            ['DELETE', "/api/super-admin/tenants/{$tenant->id}/overrides/1"],

            // CMS writes, Themes, Catalog owner-only actions, WhatsApp Settings/Central Sessions, Tours writes
            ['POST', '/api/super-admin/system-pages'],
            ['PUT', '/api/system-pages/1'],
            ['DELETE', '/api/system-pages/1'],
            ['POST', '/api/super-admin/page-sections'],
            ['PUT', '/api/page-sections/1'],
            ['DELETE', '/api/page-sections/1'],
            ['GET', '/api/super-admin/themes'],
            ['POST', '/api/super-admin/themes'],
            ['PUT', '/api/themes/1'],
            ['DELETE', '/api/themes/1'],
            ['GET', '/api/super-admin/catalog-themes'],
            ['POST', '/api/super-admin/catalog-themes/publish'],
            ['POST', '/api/super-admin/catalog/import-image-url'],
            ['DELETE', '/api/super-admin/catalog/1'],
            ['GET', '/api/super-admin/whatsapp/settings'],
            ['POST', '/api/super-admin/whatsapp/settings'],
            ['GET', '/api/super-admin/whatsapp/sessions'],
            ['POST', '/api/super-admin/whatsapp/test-send'],
            ['POST', '/api/super-admin/tours'],
        ];

        foreach ($forbiddenEndpoints as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $response = $this->asToken($token)->json($method, $uri, $payload);
            $response->assertStatus(
                403,
                "Expected 403 for support on {$method} {$uri}, got {$response->getStatusCode()}"
            );
            $response->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');
        }
    }

    public function test_billing_role_is_denied_all_owner_and_support_only_endpoints(): void
    {
        $billing = $this->createSuperAdmin('billing');
        $token = $billing->createToken('billing-session')->plainTextToken;
        $tenant = $this->createTenant('bil-deny');
        $plan = $this->createPlan('bil-plan');

        $forbiddenEndpoints = [
            // Ops / Backups / Queue / Logs / Health
            ['GET', '/api/super-admin/backups'],
            ['POST', '/api/super-admin/backups'],
            ['GET', '/api/super-admin/queue/failed-jobs'],
            ['GET', '/api/super-admin/error-logs'],
            ['GET', '/api/super-admin/audit-logs'],
            ['GET', '/api/super-admin/system-health'],
            ['GET', '/api/system-health'],

            // System Settings (canonical + legacy)
            ['GET', '/api/super-admin/settings'],
            ['POST', '/api/super-admin/settings', ['enforce_super_admin_2fa' => false]],
            ['GET', '/api/settings'],
            ['POST', '/api/settings', ['enforce_super_admin_2fa' => false]],

            // Impersonation (support/owner only — never billing)
            ['POST', "/api/super-admin/tenants/{$tenant->id}/impersonate"],
            ['POST', '/api/super-admin/impersonation/end'],

            // Kill Switches & Staff
            ['GET', '/api/super-admin/kill-switches'],
            ['POST', '/api/super-admin/kill-switches', ['scope' => 'tenant', 'tenant_id' => $tenant->id, 'reason' => 'test']],
            ['GET', '/api/super-admin/staff'],

            // Plan mutations (owner only)
            ['POST', '/api/super-admin/plans'],
            ['PUT', "/api/super-admin/plans/{$plan->id}"],
            ['DELETE', "/api/super-admin/plans/{$plan->id}"],
            ['POST', '/api/plans'],

            // Tenant mutations, overrides, devices, domains
            ['POST', '/api/super-admin/tenants'],
            ['DELETE', "/api/super-admin/tenants/{$tenant->id}"],
            ['GET', "/api/super-admin/tenants/{$tenant->id}/overrides"],
            ['GET', "/api/super-admin/tenants/{$tenant->id}/devices"],
            ['POST', "/api/super-admin/tenants/{$tenant->id}/devices/1/approve"],
            ['PUT', "/api/super-admin/tenants/{$tenant->id}/domain"],

            // Support/Ops modules: Feedbacks, Catalog, WhatsApp, Tours, Themes, CMS
            ['GET', '/api/super-admin/feedbacks'],
            ['GET', '/api/super-admin/catalog'],
            ['GET', '/api/super-admin/whatsapp/overview'],
            ['POST', "/api/super-admin/whatsapp/tenants/{$tenant->id}/toggle"],
            ['GET', '/api/super-admin/tours'],
            ['GET', '/api/super-admin/themes'],
            ['GET', '/api/super-admin/catalog-themes'],
            ['GET', '/api/super-admin/system-pages'],
        ];

        foreach ($forbiddenEndpoints as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $response = $this->asToken($token)->json($method, $uri, $payload);
            $response->assertStatus(
                403,
                "Expected 403 for billing on {$method} {$uri}, got {$response->getStatusCode()}"
            );
            $response->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');
        }
    }

    public function test_null_or_unknown_platform_role_is_denied_everywhere(): void
    {
        $nullAdmin = $this->createSuperAdmin(null);
        $unknownAdmin = $this->createSuperAdmin('admin');

        $nullToken = $nullAdmin->createToken('null-role')->plainTextToken;
        $unknownToken = $unknownAdmin->createToken('unknown-role')->plainTextToken;

        foreach ([$nullToken, $unknownToken] as $token) {
            foreach ([
                '/api/tenants',
                '/api/super-admin/tenants',
                '/api/super-admin/analytics',
                '/api/super-admin/backups',
                '/api/super-admin/settings',
                '/api/settings',
            ] as $uri) {
                $this->asToken($token)
                    ->getJson($uri)
                    ->assertStatus(403)
                    ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');
            }
        }
    }

    public function test_kill_switch_cannot_target_platform_owner_or_cause_self_lockout(): void
    {
        $owner1 = $this->createSuperAdmin('owner');
        $owner2 = $this->createSuperAdmin('owner');
        $support = $this->createSuperAdmin('support');

        $owner1Token = $owner1->createToken('owner1-session')->plainTextToken;
        $owner2Token = $owner2->createToken('owner2-session')->plainTextToken;
        $supportToken = $support->createToken('support-session')->plainTextToken;

        // 1. Support cannot activate a kill switch against owner
        $this->asToken($supportToken)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'user',
                'user_id' => $owner1->id,
                'reason' => 'malicious lockout',
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        $this->assertSame(1, $owner1->tokens()->count());

        // 2. Even an owner cannot target another owner via user KillSwitch
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'user',
                'user_id' => $owner2->id,
                'reason' => 'cross-owner lockout attempt',
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'OWNER_KILL_SWITCH_FORBIDDEN');

        $this->assertSame(1, $owner2->tokens()->count());

        // 3. Even an owner cannot lock themselves out (via user_id or target_id)
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'user',
                'target_id' => (string) $owner1->id,
                'reason' => 'self lockout attempt',
            ])
            ->assertStatus(403);

        $this->assertSame(1, $owner1->tokens()->count());

        // 4. Defense-in-depth: even if an active user KillSwitch row exists in DB for an owner, IdentifyTenant does not lock out owner
        KillSwitch::create([
            'scope' => 'user',
            'user_id' => $owner1->id,
            'target_id' => (string) $owner1->id,
            'reason' => 'stale db row',
            'is_active' => true,
            'activated_at' => now(),
        ]);

        $this->asToken($owner1Token)
            ->getJson('/api/super-admin/kill-switches')
            ->assertStatus(200);

        // 5. Positive control: Owner CAN still kill-switch a non-owner (e.g. support staff)
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'user',
                'user_id' => $support->id,
                'reason' => 'compromised support account',
            ])
            ->assertStatus(201);

        $this->assertSame(0, $support->tokens()->count());
    }

    public function test_legitimate_role_scoped_endpoints_remain_accessible(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $billing = $this->createSuperAdmin('billing');
        $support = $this->createSuperAdmin('support');

        $ownerToken = $owner->createToken('owner')->plainTextToken;
        $billingToken = $billing->createToken('billing')->plainTextToken;
        $supportToken = $support->createToken('support')->plainTextToken;

        $tenant = $this->createTenant('legit-store');
        $this->createPlan('legit-plan');

        // Owner accesses privileged routes
        $this->asToken($ownerToken)->getJson('/api/super-admin/backups')->assertStatus(200);
        $this->asToken($ownerToken)->getJson('/api/super-admin/settings')->assertStatus(200);
        $this->asToken($ownerToken)->getJson('/api/super-admin/kill-switches')->assertStatus(200);
        $this->asToken($ownerToken)->getJson('/api/super-admin/staff')->assertStatus(200);

        // Billing accesses invoices, plans (read), tenants (read), analytics
        $this->asToken($billingToken)->getJson('/api/super-admin/invoices')->assertStatus(200);
        $this->asToken($billingToken)->getJson('/api/super-admin/plans')->assertStatus(200);
        $this->asToken($billingToken)->getJson('/api/super-admin/tenants')->assertStatus(200);
        $this->asToken($billingToken)->getJson('/api/super-admin/analytics')->assertStatus(200);

        // Support accesses tenants (read), feedbacks, devices, whatsapp overview, system health, analytics, impersonation
        $this->asToken($supportToken)->getJson('/api/super-admin/tenants')->assertStatus(200);
        $this->asToken($supportToken)->getJson('/api/super-admin/feedbacks')->assertStatus(200);
        $this->asToken($supportToken)->getJson("/api/super-admin/tenants/{$tenant->id}/devices")->assertStatus(200);
        $this->asToken($supportToken)->getJson('/api/super-admin/whatsapp/overview')->assertStatus(200);
        $this->asToken($supportToken)->getJson('/api/super-admin/system-health')->assertStatus(200);
        $this->asToken($supportToken)->getJson('/api/super-admin/analytics')->assertStatus(200);
        $this->asToken($supportToken)->postJson("/api/super-admin/tenants/{$tenant->id}/impersonate")->assertStatus(200);
    }

    public function test_ensure_super_admin_defaults_to_owner_on_empty_or_malformed_role_parameters(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $support = $this->createSuperAdmin('support');
        $billing = $this->createSuperAdmin('billing');

        $middleware = new \App\Http\Middleware\EnsureSuperAdmin();
        $next = static fn () => response()->json(['ok' => true], 200);

        foreach ([[], [''], ['   '], [',|'], ['invalid_role']] as $roleParams) {
            foreach ([$support, $billing] as $nonOwner) {
                $req = \Illuminate\Http\Request::create('/api/super-admin/test', 'GET');
                $req->setUserResolver(static fn () => $nonOwner);
                $res = $middleware->handle($req, $next, ...$roleParams);
                $this->assertSame(403, $res->getStatusCode());
            }

            $ownerReq = \Illuminate\Http\Request::create('/api/super-admin/test', 'GET');
            $ownerReq->setUserResolver(static fn () => $owner);
            $ownerRes = $middleware->handle($ownerReq, $next, ...$roleParams);
            $this->assertSame(200, $ownerRes->getStatusCode());
        }
    }

    public function test_kill_switch_rejects_conflicting_target_id_and_preserves_owner_tokens_in_tenant_and_device_scopes(): void
    {
        $owner1 = $this->createSuperAdmin('owner');
        $tenantA = $this->createTenant('ks-tenant-a');
        $tenantB = $this->createTenant('ks-tenant-b');
        $owner2 = $this->createSuperAdmin('owner', ['tenant_id' => $tenantA->id]);
        $support = $this->createSuperAdmin('support');

        $owner1Token = $owner1->createToken('web-shared-name')->plainTextToken;
        $owner2TokenModel = $owner2->createToken('owner2-device-fp');
        $support->createToken('support-session');

        // 1. Conflicting user_id + target_id is rejected (prevents dual-user poisoning / owner target_id smuggling)
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'user',
                'user_id' => $support->id,
                'target_id' => (string) $owner2->id,
                'reason' => 'poison attempt',
            ])
            ->assertStatus(422);

        // 2. Conflicting tenant_id + target_id is rejected
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'tenant',
                'tenant_id' => $tenantA->id,
                'target_id' => (string) $tenantB->id,
                'reason' => 'dual tenant attempt',
            ])
            ->assertStatus(422);

        // 3. Tenant-scope kill switch must NOT revoke an owner's tokens even if owner has tenant_id set
        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'tenant',
                'tenant_id' => $tenantA->id,
                'reason' => 'suspend tenant A',
            ])
            ->assertStatus(201);

        $this->assertSame(1, $owner2->tokens()->count());

        // 4. Device-scope kill switch matching owner's token name or registered_device row must NOT revoke owner's tokens
        \App\Models\RegisteredDevice::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'user_id' => $owner2->id,
            'device_name' => 'owner2-device-fp',
            'device_fingerprint' => 'owner2-device-fp',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
        ]);

        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'device',
                'target_id' => 'owner2-device-fp',
                'reason' => 'device check',
            ])
            ->assertStatus(201);

        $this->assertDatabaseHas('personal_access_tokens', ['id' => $owner2TokenModel->accessToken->id]);

        $this->asToken($owner1Token)
            ->postJson('/api/super-admin/kill-switches', [
                'scope' => 'device',
                'target_id' => 'web-shared-name',
                'reason' => 'token name collision check',
            ])
            ->assertStatus(201);

        $this->assertSame(1, $owner1->tokens()->count());
    }
}

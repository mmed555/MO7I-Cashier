<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ActionPermission;
use App\Models\AuditLog;
use App\Models\ImpersonationSession;
use App\Models\KillSwitch;
use App\Models\Product;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use Carbon\Carbon;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class SuperAdminTenantLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        Safe::flushEventListeners();
        parent::tearDown();
    }

    private function asBearer(string $token, array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders(array_merge([
            'Authorization' => 'Bearer ' . $token,
        ], $headers));
    }

    private function asGuest(array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders($headers);
    }

    private function createSuperAdmin(string $role = 'owner', array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'Platform ' . ucfirst($role),
            'email' => $role . '-' . uniqid() . '@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ], $overrides));
    }

    private function createPlan(string $name = 'Pro Plan', float $monthly = 199.00): SubscriptionPlan
    {
        return SubscriptionPlan::create([
            'name' => $name,
            'slug' => \Illuminate\Support\Str::slug($name) . '-' . uniqid(),
            'monthly_price' => $monthly,
            'yearly_price' => $monthly * 10,
            'max_employees' => 25,
            'max_branches' => 5,
            'max_invoices' => null,
            'features_json' => ['pos' => true, 'inventory' => true],
            'is_active' => true,
        ]);
    }

    public function test_super_admin_provisions_tenant_transactionally_with_defaults_and_audit_log(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;
        $plan = $this->createPlan('Enterprise');

        $response = $this->asBearer($superAdminToken)->postJson('/api/super-admin/tenants', [
            'name' => 'Al Noor Market',
            'slug' => 'al-noor',
            'plan_id' => $plan->id,
            'owner_name' => 'Tariq Al Noor',
            'owner_email' => 'owner@alnoor.test',
            'owner_password' => 'Pass@1234',
            'owner_phone' => '0551112233',
            'currency' => 'SAR',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('name', 'Al Noor Market')
            ->assertJsonPath('slug', 'al-noor')
            ->assertJsonPath('subdomain', 'al-noor')
            ->assertJsonPath('plan_id', $plan->id)
            ->assertJsonPath('plan.name', 'Enterprise')
            ->assertJsonPath('is_active', true)
            ->assertJsonPath('is_demo', false);

        $tenantId = (int) $response->json('id');

        $owner = User::where('email', 'owner@alnoor.test')->first();
        $this->assertNotNull($owner);
        $this->assertSame($tenantId, (int) $owner->tenant_id);
        $this->assertSame('admin', $owner->user_type);
        $this->assertTrue(Hash::check('Pass@1234', $owner->password));

        $warehouse = Warehouse::where('tenant_id', $tenantId)->first();
        $this->assertNotNull($warehouse);
        $this->assertSame('WH-MAIN-' . $tenantId, $warehouse->code);
        $this->assertSame($owner->id, (int) $warehouse->keeper_id);

        $safe = Safe::where('code', 'SAFE-MAIN-' . $tenantId)->first();
        $this->assertNotNull($safe);
        $this->assertSame($owner->id, (int) $safe->custodian_id);
        $this->assertSame('SAR', $safe->currency_code);

        $roles = Role::where('tenant_id', $tenantId)->pluck('name_en')->all();
        $this->assertEqualsCanonicalizing(['Store Admin', 'Supervisor', 'Cashier', 'Accountant'], $roles);

        $storeAdminRole = Role::where('tenant_id', $tenantId)->where('name_en', 'Store Admin')->firstOrFail();
        $this->assertGreaterThan(0, ActionPermission::where('tenant_id', $tenantId)->where('role_id', $storeAdminRole->id)->where('is_allowed', true)->count());

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.created',
            'actor_id' => $superAdmin->id,
            'target_type' => 'tenant',
            'target_id' => (string) $tenantId,
            'tenant_id' => $tenantId,
        ]);
    }

    public function test_provisioning_rolls_back_transaction_when_step_fails(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;
        $plan = $this->createPlan('Basic');

        Safe::creating(function (): void {
            throw new \RuntimeException('Simulated Safe provisioning failure');
        });

        try {
            $response = $this->asBearer($superAdminToken)->postJson('/api/super-admin/tenants', [
                'name' => 'Rollback Store',
                'slug' => 'rollback-store',
                'plan_id' => $plan->id,
                'owner_name' => 'Rollback Owner',
                'owner_email' => 'rollback@store.test',
                'owner_password' => 'Pass@1234',
            ]);

            $response->assertStatus(500);
        } finally {
            Safe::flushEventListeners();
        }

        $this->assertDatabaseMissing('tenants', ['slug' => 'rollback-store']);
        $this->assertDatabaseMissing('users', ['email' => 'rollback@store.test']);
        $this->assertDatabaseCount('warehouses', 0);
        $this->assertDatabaseCount('roles', 0);
    }

    public function test_tenant_index_filtering_pagination_and_counts(): void
    {
        $superAdmin = $this->createSuperAdmin('support');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;

        $planA = $this->createPlan('Starter', 99);
        $planB = $this->createPlan('Growth', 299);

        $activeTenant = Tenant::create([
            'name' => 'Active Bakery',
            'slug' => 'active-bakery',
            'subdomain' => 'active-bakery',
            'owner_name' => 'Omar',
            'email' => 'omar@bakery.test',
            'plan_id' => $planA->id,
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'active',
        ]);
        User::create([
            'tenant_id' => $activeTenant->id,
            'name' => 'Cashier 1',
            'email' => 'cashier1@bakery.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        Product::create([
            'tenant_id' => $activeTenant->id,
            'name' => 'Croissant',
            'price' => 12.50,
            'stock_quantity' => 20,
        ]);

        Tenant::create([
            'name' => 'Suspended Mart',
            'slug' => 'suspended-mart',
            'subdomain' => 'suspended-mart',
            'owner_name' => 'Ali',
            'email' => 'ali@mart.test',
            'plan_id' => $planB->id,
            'is_active' => false,
            'is_demo' => false,
            'subscription_status' => 'suspended',
        ]);

        Tenant::create([
            'name' => 'Expired Demo Cafe',
            'slug' => 'expired-demo-cafe',
            'subdomain' => 'expired-demo-cafe',
            'owner_name' => 'Demo',
            'email' => 'demo@cafe.test',
            'plan_id' => $planB->id,
            'is_active' => true,
            'is_demo' => true,
            'demo_expires_at' => Carbon::now()->subHour(),
            'subscription_status' => 'trialing',
        ]);

        $searchRes = $this->asBearer($superAdminToken)
            ->getJson('/api/super-admin/tenants?search=bakery&status=active&plan_id=' . $planA->id);

        $searchRes->assertStatus(200)
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.id', $activeTenant->id)
            ->assertJsonPath('data.0.plan.name', 'Starter')
            ->assertJsonPath('data.0.users_count', 1)
            ->assertJsonPath('data.0.products_count', 1)
            ->assertJsonPath('data.0.invoices_count', 0);

        $demoRes = $this->asBearer($superAdminToken)->getJson('/api/super-admin/tenants?status=demo');
        $demoRes->assertStatus(200)->assertJsonPath('total', 1)->assertJsonPath('data.0.slug', 'expired-demo-cafe');

        $inactiveRes = $this->asBearer($superAdminToken)->getJson('/api/super-admin/tenants?status=inactive');
        $inactiveRes->assertStatus(200)->assertJsonPath('total', 1)->assertJsonPath('data.0.slug', 'suspended-mart');

        $expiredRes = $this->asBearer($superAdminToken)->getJson('/api/super-admin/tenants?status=expired');
        $expiredRes->assertStatus(200)->assertJsonPath('total', 2);
    }

    public function test_tenant_update_and_delete_revoke_tokens_and_record_audit_logs(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;
        $plan1 = $this->createPlan('Basic', 99);
        $plan2 = $this->createPlan('Scale', 499);

        $tenant = Tenant::create([
            'name' => 'Updateable Store',
            'slug' => 'updateable-store',
            'subdomain' => 'updateable-store',
            'owner_name' => 'Huda',
            'email' => 'huda@store.test',
            'plan_id' => $plan1->id,
            'is_active' => true,
            'subscription_status' => 'active',
        ]);

        $tenantUser = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Huda',
            'email' => 'huda@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
        $tenantUser->createToken('pos-terminal');

        $impToken = $superAdmin->createToken('impersonation:tenant:' . $tenant->id, ['impersonation'], Carbon::now()->addMinutes(30));
        ImpersonationSession::create([
            'actor_id' => $superAdmin->id,
            'tenant_id' => $tenant->id,
            'token_id' => $impToken->accessToken->id,
            'started_at' => Carbon::now(),
            'expires_at' => Carbon::now()->addMinutes(30),
        ]);

        $updateRes = $this->asBearer($superAdminToken)->putJson("/api/super-admin/tenants/{$tenant->id}", [
            'plan_id' => $plan2->id,
            'is_active' => false,
            'domain' => 'shop.huda.test',
        ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('plan_id', $plan2->id)
            ->assertJsonPath('is_active', false)
            ->assertJsonPath('domain', 'shop.huda.test');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.updated',
            'target_id' => (string) $tenant->id,
            'tenant_id' => $tenant->id,
        ]);

        $deleteRes = $this->asBearer($superAdminToken)->deleteJson("/api/super-admin/tenants/{$tenant->id}");
        $deleteRes->assertStatus(204);

        $this->assertDatabaseMissing('tenants', ['id' => $tenant->id]);
        $this->assertSame(0, PersonalAccessToken::where('tokenable_id', $tenantUser->id)->count());
        $this->assertSame(0, PersonalAccessToken::where('id', $impToken->accessToken->id)->count());
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.deleted',
            'target_id' => (string) $tenant->id,
        ]);
    }

    public function test_demo_provisioning_and_automatic_expiration_without_grace_period(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-11-24 12:00:00'));

        $superAdmin = $this->createSuperAdmin('owner');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;

        SystemSetting::create([
            'setting_key' => 'demo_default_hours',
            'setting_value' => '12',
        ]);

        $demoDefaultRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/tenants/demo', [
            'name' => 'Quick Demo Store',
        ]);

        $demoDefaultRes->assertStatus(201)
            ->assertJsonPath('is_demo', true)
            ->assertJsonPath('subscription_status', 'trialing');

        $defaultDemo = Tenant::findOrFail($demoDefaultRes->json('id'));
        $this->assertSame('2026-11-25 00:00:00', $defaultDemo->demo_expires_at->format('Y-m-d H:i:s'));

        $demoCustomRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/tenants/demo', [
            'name' => 'Custom 48h Demo',
            'duration_hours' => 48,
        ]);

        $demoCustomRes->assertStatus(201);
        $customDemo = Tenant::findOrFail($demoCustomRes->json('id'));
        $this->assertSame('2026-11-26 12:00:00', $customDemo->demo_expires_at->format('Y-m-d H:i:s'));

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.demo_created',
            'target_id' => (string) $customDemo->id,
        ]);

        // Also seed a non-demo active expired tenant (must enter 3-day grace period) and a trialing tenant
        $paidExpired = Tenant::create([
            'name' => 'Paid Expired',
            'slug' => 'paid-expired',
            'subdomain' => 'paid-expired',
            'owner_name' => 'Paid',
            'email' => 'paid@expired.test',
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'active',
            'subscription_expires_at' => Carbon::now()->subHour(),
        ]);

        $trialExpired = Tenant::create([
            'name' => 'Trial Expired',
            'slug' => 'trial-expired',
            'subdomain' => 'trial-expired',
            'owner_name' => 'Trial',
            'email' => 'trial@expired.test',
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'trialing',
            'subscription_expires_at' => Carbon::now()->subMinute(),
        ]);

        // Advance time 13 hours: defaultDemo is now expired (12h elapsed), customDemo still active (48h)
        Carbon::setTestNow(Carbon::parse('2026-11-25 01:00:00'));

        // IdentifyTenant immediately blocks expired demo even before cron runs
        $demoUser = User::where('tenant_id', $defaultDemo->id)->firstOrFail();
        $demoUserToken = $demoUser->createToken('demo-web')->plainTextToken;

        $this->asBearer($demoUserToken)
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_INACTIVE');

        // Run subscription check command
        $this->artisan('tenants:check-subscriptions')->assertExitCode(0);

        $defaultDemo->refresh();
        $customDemo->refresh();
        $paidExpired->refresh();
        $trialExpired->refresh();

        $this->assertFalse($defaultDemo->is_active);
        $this->assertSame('suspended', $defaultDemo->subscription_status);

        $this->assertTrue($customDemo->is_active);
        $this->assertSame('trialing', $customDemo->subscription_status);

        $this->assertTrue($paidExpired->is_active);
        $this->assertSame('grace_period', $paidExpired->subscription_status);
        $this->assertNotNull($paidExpired->grace_period_expires_at);

        $this->assertFalse($trialExpired->is_active);
        $this->assertSame('suspended', $trialExpired->subscription_status);
    }

    public function test_impersonation_session_lifecycle_scoping_and_expiration(): void
    {
        $superAdmin = $this->createSuperAdmin('support', ['name' => 'Support Agent']);
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;

        $tenantA = Tenant::create([
            'name' => 'Tenant Alpha',
            'slug' => 'tenant-alpha',
            'subdomain' => 'tenant-alpha',
            'owner_name' => 'Alpha',
            'email' => 'alpha@test.local',
            'is_active' => true,
        ]);
        $tenantB = Tenant::create([
            'name' => 'Tenant Beta',
            'slug' => 'tenant-beta',
            'subdomain' => 'tenant-beta',
            'owner_name' => 'Beta',
            'email' => 'beta@test.local',
            'is_active' => true,
        ]);

        Product::create([
            'tenant_id' => $tenantA->id,
            'name' => 'Alpha Coffee',
            'price' => 15,
            'stock_quantity' => 10,
        ]);
        Product::create([
            'tenant_id' => $tenantB->id,
            'name' => 'Beta Tea',
            'price' => 10,
            'stock_quantity' => 10,
        ]);

        // Start impersonation
        $startRes = $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate");

        $startRes->assertStatus(200)
            ->assertJsonStructure(['token', 'user', 'tenant', 'impersonation' => ['session_id', 'tenant_id', 'expires_at']])
            ->assertJsonPath('tenant.id', $tenantA->id)
            ->assertJsonPath('impersonation.tenant_id', $tenantA->id);

        $impToken = (string) $startRes->json('token');
        $sessionId = (int) $startRes->json('impersonation.session_id');

        $this->assertDatabaseHas('impersonation_sessions', [
            'id' => $sessionId,
            'actor_id' => $superAdmin->id,
            'tenant_id' => $tenantA->id,
            'ended_at' => null,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'impersonation.started',
            'actor_id' => $superAdmin->id,
            'tenant_id' => $tenantA->id,
        ]);

        // /api/auth/me returns impersonation context & impersonated tenant
        $meRes = $this->asBearer($impToken)->getJson('/api/auth/me');
        $meRes->assertStatus(200)
            ->assertJsonPath('tenant.id', $tenantA->id)
            ->assertJsonPath('impersonation.session_id', $sessionId)
            ->assertJsonPath('impersonation.tenant_name', 'Tenant Alpha');

        // /api/products is scoped strictly to tenantA
        $productsRes = $this->asBearer($impToken)->getJson('/api/products');
        $productsRes->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.name', 'Alpha Coffee');

        // Cross-tenant X-Tenant-ID override while impersonating is rejected
        $this->asBearer($impToken, ['X-Tenant-ID' => (string) $tenantB->id])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // End impersonation cleanly
        $endRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/impersonation/end', [
            'session_id' => $sessionId,
        ]);
        $endRes->assertStatus(200);

        $session = ImpersonationSession::findOrFail($sessionId);
        $this->assertNotNull($session->ended_at);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $session->token_id]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'impersonation.ended',
            'actor_id' => $superAdmin->id,
            'tenant_id' => $tenantA->id,
        ]);

        // Ended token is rejected
        $this->asBearer($impToken)->getJson('/api/auth/me')->assertStatus(401);

        // Start a second session to verify IdentifyTenant rejects expired ImpersonationSession with IMPERSONATION_EXPIRED
        $secondStart = $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate")
            ->assertStatus(200);
        $secondToken = (string) $secondStart->json('token');
        $secondSessionId = (int) $secondStart->json('impersonation.session_id');

        ImpersonationSession::whereKey($secondSessionId)->update([
            'expires_at' => Carbon::now()->subSecond(),
        ]);

        $this->asBearer($secondToken)
            ->getJson('/api/products')
            ->assertStatus(401)
            ->assertJsonPath('code', 'IMPERSONATION_EXPIRED');
    }

    public function test_kill_switch_multi_scope_token_revocation_enforcement_and_deactivation(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $superAdminToken = $superAdmin->createToken('super-admin-ui')->plainTextToken;

        $tenant = Tenant::create([
            'name' => 'Target Store',
            'slug' => 'target-store',
            'subdomain' => 'target-store',
            'owner_name' => 'Target Owner',
            'email' => 'owner@target.test',
            'is_active' => true,
        ]);

        $tenantUser = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Target Cashier',
            'email' => 'cashier@target.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Target Item',
            'price' => 25,
            'stock_quantity' => 5,
        ]);

        // 1. Tenant-scoped KillSwitch revokes tenant tokens & active impersonation sessions
        $userToken = $tenantUser->createToken('pos-1')->plainTextToken;
        $impStart = $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/tenants/{$tenant->id}/impersonate")
            ->assertStatus(200);
        $impToken = (string) $impStart->json('token');

        $tenantKsRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/kill-switches', [
            'scope' => 'tenant',
            'tenant_id' => $tenant->id,
            'reason' => 'Fraud investigation',
        ]);
        $tenantKsRes->assertStatus(201)->assertJsonPath('scope', 'tenant')->assertJsonPath('is_active', true);
        $tenantKsId = (int) $tenantKsRes->json('id');

        $this->assertSame(0, PersonalAccessToken::where('tokenable_id', $tenantUser->id)->count());
        $this->asBearer($userToken)->getJson('/api/auth/me')->assertStatus(401);
        $this->asBearer($impToken)->getJson('/api/auth/me')->assertStatus(401);
        $blockedProbeToken = $tenantUser->createToken('pos-probe')->plainTextToken;
        $this->asBearer($blockedProbeToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'KILL_SWITCH_ACTIVE')
            ->assertJsonPath('scope', 'tenant');

        // Deactivate tenant KillSwitch restores authenticated access (GET /api/products requires auth per MO7I-SEC-012)
        $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/kill-switches/{$tenantKsId}/deactivate")
            ->assertStatus(200)
            ->assertJsonPath('is_active', false);

        $restoredToken = $tenantUser->createToken('pos-restored')->plainTextToken;
        $this->asBearer($restoredToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->getJson('/api/products')
            ->assertStatus(200);

        // 2. User-scoped KillSwitch revokes user's tokens and blocks new requests
        $userToken2 = $tenantUser->createToken('pos-2')->plainTextToken;
        $userKsRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/kill-switches', [
            'scope' => 'user',
            'user_id' => $tenantUser->id,
            'reason' => 'Compromised employee credentials',
        ]);
        $userKsRes->assertStatus(201)->assertJsonPath('scope', 'user');
        $userKsId = (int) $userKsRes->json('id');

        $this->assertSame(0, PersonalAccessToken::where('tokenable_id', $tenantUser->id)->count());
        $this->asBearer($userToken2)->getJson('/api/auth/me')->assertStatus(401);

        // Even with a fresh token created after kill switch, IdentifyTenant blocks user
        $userToken3 = $tenantUser->createToken('pos-3')->plainTextToken;
        $this->asBearer($userToken3)
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'KILL_SWITCH_ACTIVE')
            ->assertJsonPath('scope', 'user');

        $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/kill-switches/{$userKsId}/deactivate")
            ->assertStatus(200);

        // 3. Device-scoped KillSwitch and RegisteredDevice revocation
        $deviceToken = $tenantUser->createToken('fp-device-01');
        $deviceId = DB::table('registered_devices')->insertGetId([
            'tenant_id' => $tenant->id,
            'user_id' => $tenantUser->id,
            'device_fingerprint' => 'fp-device-01',
            'device_name' => 'POS Counter 1',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
            'created_at' => Carbon::now(),
            'updated_at' => Carbon::now(),
        ]);

        $deviceKsRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/kill-switches', [
            'scope' => 'device',
            'device_id' => $deviceId,
            'target_id' => 'fp-device-01',
            'reason' => 'Lost POS tablet',
        ]);
        $deviceKsRes->assertStatus(201)->assertJsonPath('scope', 'device');
        $deviceKsId = (int) $deviceKsRes->json('id');

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $deviceToken->accessToken->id]);

        $freshTenantToken = $tenantUser->createToken('pos-web')->plainTextToken;
        $this->asBearer($freshTenantToken, ['X-Device-Fingerprint' => 'fp-device-01'])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'KILL_SWITCH_ACTIVE')
            ->assertJsonPath('scope', 'device');

        $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/kill-switches/{$deviceKsId}/deactivate")
            ->assertStatus(200);

        DB::table('registered_devices')->where('id', $deviceId)->update([
            'status' => 'revoked',
            'is_revoked' => true,
        ]);
        $this->asBearer($freshTenantToken, ['X-Device-Fingerprint' => 'fp-device-01'])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'DEVICE_REVOKED');

        // 4. Global KillSwitch revokes non-superadmin tokens, preserves SuperAdmin control plane access
        $globalKsRes = $this->asBearer($superAdminToken)->postJson('/api/super-admin/kill-switches', [
            'scope' => 'global',
            'reason' => 'Emergency platform maintenance',
        ]);
        $globalKsRes->assertStatus(201)->assertJsonPath('scope', 'global');
        $globalKsId = (int) $globalKsRes->json('id');

        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $tenantUser->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['tokenable_id' => $superAdmin->id]);

        // Tenant request blocked by global kill switch
        $globalProbeToken = $tenantUser->createToken('global-probe')->plainTextToken;
        $this->asBearer($globalProbeToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'KILL_SWITCH_ACTIVE')
            ->assertJsonPath('scope', 'global');

        // SuperAdmin can list and deactivate global kill switch
        $this->asBearer($superAdminToken)
            ->getJson('/api/super-admin/kill-switches?is_active=1')
            ->assertStatus(200)
            ->assertJsonCount(1);

        $this->asBearer($superAdminToken)
            ->postJson("/api/super-admin/kill-switches/{$globalKsId}/deactivate")
            ->assertStatus(200)
            ->assertJsonPath('is_active', false);

        $restoredGlobalToken = $tenantUser->createToken('global-restored')->plainTextToken;
        $this->asBearer($restoredGlobalToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->getJson('/api/products')
            ->assertStatus(200);

        $this->assertDatabaseHas('audit_logs', ['action' => 'kill_switch.activated']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'kill_switch.deactivated']);
    }

    public function test_non_super_admin_cannot_access_tenant_lifecycle_or_kill_switch_routes(): void
    {
        $tenant = Tenant::create([
            'name' => 'Regular Tenant',
            'slug' => 'regular-tenant',
            'subdomain' => 'regular-tenant',
            'owner_name' => 'Regular Owner',
            'email' => 'regular@tenant.test',
            'is_active' => true,
        ]);

        $tenantAdmin = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Tenant Admin',
            'email' => 'admin@tenant.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
        $token = $tenantAdmin->createToken('tenant-web')->plainTextToken;

        $this->asBearer($token)
            ->postJson('/api/super-admin/tenants/demo', ['name' => 'Unauthorized Demo'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'SUPER_ADMIN_REQUIRED');

        $this->asBearer($token)
            ->postJson("/api/super-admin/tenants/{$tenant->id}/impersonate")
            ->assertStatus(403)
            ->assertJsonPath('code', 'SUPER_ADMIN_REQUIRED');

        $this->asBearer($token)
            ->postJson('/api/super-admin/kill-switches', ['scope' => 'global', 'reason' => 'Nope'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'SUPER_ADMIN_REQUIRED');
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Http\Controllers\Api\SuperAdmin\CustomDomainController;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\OtpVerification;
use App\Models\Product;
use App\Models\RegisteredDevice;
use App\Models\SalesInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\OtpDispatcher;
use App\Services\QuotaGuardService;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class SuperAdminPlansAndDevicesTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        CustomDomainController::resolveCnameUsing(null);
        OtpDispatcher::viaWhatsAppUsing(null);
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

    private function createTenant(string $slug = 'store-a', array $overrides = []): Tenant
    {
        return Tenant::create(array_merge([
            'name' => 'Store ' . $slug,
            'slug' => $slug,
            'owner_name' => 'Owner ' . $slug,
            'email' => $slug . '@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ], $overrides));
    }

    private function createTenantUser(Tenant $tenant, array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'Tenant User ' . uniqid(),
            'email' => 'tenant-user-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'tenant_admin',
            'platform_role' => null,
            'tenant_id' => $tenant->id,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ], $overrides));
    }

    private function issueToken(User $user, string $deviceName = 'TestClient'): string
    {
        return $user->createToken($deviceName, ['*'])->plainTextToken;
    }

    public function test_subscription_plan_seeder_is_idempotent_and_tenants_plan_fk_sets_null_on_delete(): void
    {
        $seeder = new SubscriptionPlanSeeder();
        $seeder->run();
        $seeder->run();

        $this->assertSame(3, SubscriptionPlan::whereIn('slug', ['starter', 'growth', 'enterprise'])->count());

        $customPlan = SubscriptionPlan::create([
            'name' => 'Temporary Tier',
            'slug' => 'temp-tier',
            'monthly_price' => 49,
            'max_employees' => 2,
            'is_active' => true,
        ]);

        $tenant = $this->createTenant('fk-null-store', [
            'is_active' => false,
            'plan_id' => $customPlan->id,
        ]);

        $customPlan->delete();

        $this->assertDatabaseHas('tenants', [
            'id' => $tenant->id,
            'plan_id' => null,
        ]);
    }

    public function test_plan_crud_requires_super_admin_and_blocks_deleting_plan_with_active_tenants(): void
    {
        $tenant = $this->createTenant('plan-tenant');
        $merchant = $this->createTenantUser($tenant);
        $merchantToken = $this->issueToken($merchant);

        $this->asGuest()->getJson('/api/super-admin/plans')->assertStatus(401);
        $this->asBearer($merchantToken)->getJson('/api/super-admin/plans')->assertStatus(403);

        $superAdmin = $this->createSuperAdmin('owner');
        $adminToken = $this->issueToken($superAdmin);

        $listRes = $this->asBearer($adminToken)->getJson('/api/super-admin/plans');
        $listRes->assertStatus(200)
            ->assertJsonStructure([
                ['id', 'name', 'slug', 'monthly_price', 'tenants_count'],
            ]);

        $createRes = $this->asBearer($adminToken)->postJson('/api/super-admin/plans', [
            'name' => 'Scale Pro',
            'monthly_price' => 399.50,
            'yearly_price' => 3990.00,
            'max_employees' => 40,
            'max_branches' => 8,
            'max_products' => 8000,
            'max_warehouses' => 12,
            'max_invoices' => 20000,
            'max_devices' => 15,
            'features_json' => ['ai' => true, 'whatsapp' => true],
        ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('slug', 'scale-pro')
            ->assertJsonPath('max_devices', 15)
            ->assertJsonPath('tenants_count', 0);

        $planId = (int) $createRes->json('id');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'plan.created',
            'target_type' => 'subscription_plan',
            'target_id' => $planId,
        ]);

        $updateRes = $this->asBearer($adminToken)->putJson("/api/super-admin/plans/{$planId}", [
            'max_devices' => 20,
            'monthly_price' => 449.00,
        ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('max_devices', 20);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'plan.updated',
            'target_type' => 'subscription_plan',
            'target_id' => $planId,
        ]);

        // Attach an active tenant -> delete must be rejected with 422 PLAN_IN_USE
        $activeTenant = $this->createTenant('active-on-scale', [
            'plan_id' => $planId,
            'is_active' => true,
        ]);

        $this->asBearer($adminToken)
            ->deleteJson("/api/super-admin/plans/{$planId}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'PLAN_IN_USE');

        // Deactivate tenant -> deletion succeeds and sets tenant.plan_id to null via FK
        $activeTenant->update(['is_active' => false]);

        $this->asBearer($adminToken)
            ->deleteJson("/api/super-admin/plans/{$planId}")
            ->assertStatus(204);

        $this->assertDatabaseMissing('subscription_plans', ['id' => $planId]);
        $this->assertDatabaseHas('tenants', ['id' => $activeTenant->id, 'plan_id' => null]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'plan.deleted',
            'target_type' => 'subscription_plan',
            'target_id' => $planId,
        ]);
    }

    public function test_tenant_override_crud_supports_key_aliases_and_audit_logging(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $adminToken = $this->issueToken($superAdmin);
        $tenant = $this->createTenant('override-store');

        $limitRes = $this->asBearer($adminToken)->postJson("/api/super-admin/tenants/{$tenant->id}/overrides", [
            'limit_key' => 'max_products',
            'value' => 15,
            'reason' => 'Seasonal expansion',
        ]);

        $limitRes->assertStatus(201)
            ->assertJsonPath('key', 'max_products')
            ->assertJsonPath('limit_key', 'max_products')
            ->assertJsonPath('feature_key', null)
            ->assertJsonPath('value', 15);

        $featureRes = $this->asBearer($adminToken)->postJson("/api/super-admin/tenants/{$tenant->id}/overrides", [
            'feature_key' => 'ai',
            'value' => true,
            'reason' => 'Beta pilot',
        ]);

        $featureRes->assertStatus(201)
            ->assertJsonPath('key', 'ai')
            ->assertJsonPath('limit_key', null)
            ->assertJsonPath('feature_key', 'ai')
            ->assertJsonPath('value', true);

        $overrideId = (int) $limitRes->json('id');

        $this->asBearer($adminToken)
            ->getJson("/api/super-admin/tenants/{$tenant->id}/overrides")
            ->assertStatus(200)
            ->assertJsonCount(2);

        $this->assertTrue(app(QuotaGuardService::class)->hasFeature($tenant->id, 'ai'));

        $this->asBearer($adminToken)
            ->deleteJson("/api/super-admin/tenants/{$tenant->id}/overrides/{$overrideId}")
            ->assertStatus(204);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant_override.created',
            'target_type' => 'tenant_override',
            'tenant_id' => $tenant->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant_override.deleted',
            'target_type' => 'tenant_override',
            'target_id' => $overrideId,
            'tenant_id' => $tenant->id,
        ]);
    }

    public function test_quota_guard_enforces_plan_limits_across_resources_and_respects_active_overrides(): void
    {
        $restrictedPlan = SubscriptionPlan::create([
            'name' => 'Micro Quota',
            'slug' => 'micro-quota',
            'monthly_price' => 29,
            'max_employees' => 1,
            'max_branches' => 1,
            'max_products' => 1,
            'max_warehouses' => 1,
            'max_invoices' => 1,
            'max_devices' => 1,
            'is_active' => true,
        ]);

        $tenant = $this->createTenant('quota-store', ['plan_id' => $restrictedPlan->id]);
        $merchant = $this->createTenantUser($tenant);
        $merchantToken = $this->issueToken($merchant);
        $superAdmin = $this->createSuperAdmin('owner');
        $adminToken = $this->issueToken($superAdmin);

        // 1. Employees quota (max 1)
        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/employees', [
                'name' => 'Cashier One',
                'base_salary' => 3000,
            ])
            ->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/employees', [
                'name' => 'Cashier Two',
                'base_salary' => 3000,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'employees')
            ->assertJsonPath('limit', 1)
            ->assertJsonPath('current', 1);

        // 2. Products quota (max 1) + active override bypass + expired override ignored
        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/products', [
                'name' => 'Item One',
                'price' => 10,
            ])
            ->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/products', [
                'name' => 'Item Two',
                'price' => 15,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'products')
            ->assertJsonPath('limit', 1)
            ->assertJsonPath('current', 1);

        // Expired override should be ignored
        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'key' => 'max_products',
            'value' => '10',
            'expires_at' => now()->subDay(),
        ]);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/products', [
                'name' => 'Item Still Blocked',
                'price' => 15,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED');

        // Active override raises max_products to 2
        $this->asBearer($adminToken)->postJson("/api/super-admin/tenants/{$tenant->id}/overrides", [
            'key' => 'max_products',
            'value' => 2,
            'reason' => 'Promo slot',
        ])->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/products', [
                'name' => 'Item Two Allowed',
                'price' => 15,
            ])
            ->assertStatus(201);

        // Unlimited override allows further creation
        $this->asBearer($adminToken)->postJson("/api/super-admin/tenants/{$tenant->id}/overrides", [
            'key' => 'max_products',
            'value' => null,
            'reason' => 'Unlimited catalog',
        ])->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/products', [
                'name' => 'Item Three Unlimited',
                'price' => 25,
            ])
            ->assertStatus(201);

        // 3. Warehouses quota (max 1)
        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/inventory/warehouses', ['name' => 'Main Warehouse'])
            ->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/inventory/warehouses', ['name' => 'Second Warehouse'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'warehouses')
            ->assertJsonPath('limit', 1)
            ->assertJsonPath('current', 1);

        // 4. Monthly invoices quota (max 1)
        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 10,
                'items' => [
                    ['product_name' => 'Item One', 'quantity' => 1, 'unit_price' => 10],
                ],
            ])
            ->assertStatus(201);

        $this->asBearer($merchantToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 10,
                'items' => [
                    ['product_name' => 'Item One', 'quantity' => 1, 'unit_price' => 10],
                ],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'monthly_invoices')
            ->assertJsonPath('limit', 1)
            ->assertJsonPath('current', 1);

        // 5. Branches quota check via QuotaGuardService
        $quotaGuard = app(QuotaGuardService::class);
        $branchCheck = $quotaGuard->checkLimit($tenant->id, 'branches');
        $this->assertTrue($branchCheck['allowed']);
        $this->assertSame(1, $branchCheck['limit']);
        if (Schema::hasTable('branches')) {
            DB::table('branches')->insert([
                'tenant_id' => $tenant->id,
                'name' => 'Main Branch',
                'code' => 'MAIN',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $afterBranch = $quotaGuard->checkLimit($tenant->id, 'branches');
            $this->assertFalse($afterBranch['allowed']);
            $this->assertSame(1, $afterBranch['current']);
        }
    }

    public function test_registered_device_seat_limits_and_revocation_across_login_otp_and_sync(): void
    {
        $plan = SubscriptionPlan::create([
            'name' => 'One Seat Plan',
            'slug' => 'one-seat',
            'monthly_price' => 99,
            'max_devices' => 1,
            'is_active' => true,
        ]);

        $tenant = $this->createTenant('device-store', ['plan_id' => $plan->id]);
        $cashier = $this->createTenantUser($tenant, ['email' => 'cashier@device-store.test']);
        $superAdmin = $this->createSuperAdmin('owner');
        $adminToken = $this->issueToken($superAdmin);

        // 1. Login binds device 1
        $login1 = $this->asGuest()->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_name' => 'Front Desk POS',
            'device_fingerprint' => 'fp-pos-001',
            'platform' => 'tauri-windows',
            'app_version' => '2.1.0',
        ]);
        $login1->assertStatus(200);
        $posToken = (string) $login1->json('token');

        $this->assertDatabaseHas('registered_devices', [
            'tenant_id' => $tenant->id,
            'device_fingerprint' => 'fp-pos-001',
            'device_name' => 'Front Desk POS',
            'platform' => 'tauri-windows',
            'is_revoked' => false,
            'is_approved' => false,
            'status' => 'pending',
        ]);

        // Re-login with same fingerprint touches existing seat instead of failing
        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_name' => 'Front Desk POS',
            'device_fingerprint' => 'fp-pos-001',
        ])->assertStatus(200);

        // 2. Second fingerprint exceeds max_devices=1
        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_name' => 'Back Office POS',
            'device_fingerprint' => 'fp-pos-002',
        ])->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'devices')
            ->assertJsonPath('limit', 1)
            ->assertJsonPath('current', 1);

        // 3. Sync batch with a second fingerprint is also blocked by device quota
        $this->asBearer($posToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'term-2',
                'device_fingerprint' => 'fp-pos-002',
                'events' => [
                    [
                        'event_id' => (string) Str::uuid(),
                        'event_type' => 'sale_created',
                        'payload' => ['items' => [['product_name' => 'Tea', 'quantity' => 1, 'unit_price' => 5]], 'total' => 5],
                        'timestamp' => now()->toIso8601String(),
                    ],
                ],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED')
            ->assertJsonPath('resource', 'devices');

        // Pending device cannot sync until approved by administrator
        $this->asBearer($posToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'term-1',
                'device_fingerprint' => 'fp-pos-001',
                'events' => [
                    [
                        'event_id' => (string) Str::uuid(),
                        'event_type' => 'sale_created',
                        'payload' => ['items' => [['product_name' => 'Tea', 'quantity' => 1, 'unit_price' => 5]], 'total' => 5],
                        'timestamp' => now()->toIso8601String(),
                    ],
                ],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'DEVICE_PENDING_APPROVAL');

        // Approve device 1 via RegisteredDevice update, then sync succeeds
        \App\Models\RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('device_fingerprint', 'fp-pos-001')
            ->update(['status' => 'approved', 'is_approved' => true]);

        // Sync batch with approved fingerprint succeeds and touches device
        $this->asBearer($posToken, ['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'term-1',
                'device_fingerprint' => 'fp-pos-001',
                'events' => [
                    [
                        'event_id' => (string) Str::uuid(),
                        'event_type' => 'sale_created',
                        'payload' => ['items' => [['product_name' => 'Tea', 'quantity' => 1, 'unit_price' => 5]], 'total' => 5],
                        'timestamp' => now()->toIso8601String(),
                    ],
                ],
            ])
            ->assertStatus(200);

        // 4. SuperAdmin lists devices & revokes device 1 -> Sanctum token purged
        $devicesRes = $this->asBearer($adminToken)
            ->getJson("/api/super-admin/tenants/{$tenant->id}/devices");
        $devicesRes->assertStatus(200)->assertJsonCount(1);
        $deviceId = (int) $devicesRes->json('0.id');

        $this->asBearer($adminToken)
            ->postJson("/api/super-admin/tenants/{$tenant->id}/devices/{$deviceId}/revoke")
            ->assertStatus(200)
            ->assertJsonPath('is_revoked', true)
            ->assertJsonPath('status', 'revoked');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'device.revoked',
            'target_type' => 'registered_device',
            'target_id' => $deviceId,
            'tenant_id' => $tenant->id,
        ]);

        // Token bound to fp-pos-001 must have been deleted
        $this->assertNull(PersonalAccessToken::findToken($posToken));
        $this->asBearer($posToken)->getJson('/api/auth/me')->assertStatus(401);

        // Login with revoked fingerprint returns 403 DEVICE_REVOKED
        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_fingerprint' => 'fp-pos-001',
        ])->assertStatus(403)->assertJsonPath('code', 'DEVICE_REVOKED');

        // 5. Re-approve device 1 (since revoked device freed seat, approve succeeds)
        $this->asBearer($adminToken)
            ->postJson("/api/super-admin/tenants/{$tenant->id}/devices/{$deviceId}/approve")
            ->assertStatus(200)
            ->assertJsonPath('is_revoked', false)
            ->assertJsonPath('is_approved', true)
            ->assertJsonPath('status', 'approved');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'device.approved',
            'target_type' => 'registered_device',
            'target_id' => $deviceId,
            'tenant_id' => $tenant->id,
        ]);

        // Login works again
        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_fingerprint' => 'fp-pos-001',
        ])->assertStatus(200);

        // 6. Delete device purges its token and frees the seat
        $this->asBearer($adminToken)
            ->deleteJson("/api/super-admin/tenants/{$tenant->id}/devices/{$deviceId}")
            ->assertStatus(204);

        $this->assertDatabaseMissing('registered_devices', ['id' => $deviceId]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'device.deleted',
            'target_type' => 'registered_device',
            'target_id' => $deviceId,
            'tenant_id' => $tenant->id,
        ]);

        // 7. 2FA OTP verification binds device seat on verify-otp
        $twoFaUser = $this->createTenantUser($tenant, [
            'email' => '2fa@device-store.test',
            'two_factor_enabled' => true,
            'two_factor_type' => 'email',
        ]);

        $otpLogin = $this->asGuest()->postJson('/api/auth/login', [
            'email' => $twoFaUser->email,
            'password' => 'secret1234',
            'device_fingerprint' => 'fp-otp-001',
        ]);
        $otpLogin->assertStatus(200)->assertJsonPath('requires_otp', true);

        // Seat is not bound until OTP is verified
        $this->assertDatabaseMissing('registered_devices', [
            'tenant_id' => $tenant->id,
            'device_fingerprint' => 'fp-otp-001',
        ]);

        $otpCode = OtpVerification::where('user_id', $twoFaUser->id)
            ->where('is_used', false)
            ->latest('id')
            ->value('otp_code');

        $verifyRes = $this->asGuest()->postJson('/api/auth/verify-otp', [
            'email' => $twoFaUser->email,
            'otp' => $otpCode,
            'device_name' => 'Manager Tablet',
            'device_fingerprint' => 'fp-otp-001',
            'platform' => 'ios',
        ]);
        $verifyRes->assertStatus(200);

        $this->assertDatabaseHas('registered_devices', [
            'tenant_id' => $tenant->id,
            'device_fingerprint' => 'fp-otp-001',
            'device_name' => 'Manager Tablet',
            'platform' => 'ios',
        ]);
    }

    public function test_custom_domain_update_normalization_uniqueness_and_cname_verification(): void
    {
        $superAdmin = $this->createSuperAdmin('owner');
        $adminToken = $this->issueToken($superAdmin);

        $tenantA = $this->createTenant('domain-a');
        $tenantB = $this->createTenant('domain-b', ['domain' => 'taken.example.com']);

        // Uniqueness check
        $this->asBearer($adminToken)
            ->putJson("/api/super-admin/tenants/{$tenantA->id}/domain", [
                'domain' => 'https://TAKEN.example.com/',
            ])
            ->assertStatus(422);

        // Verify before domain is set returns 422
        $this->asBearer($adminToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/domain/verify")
            ->assertStatus(422)
            ->assertJsonPath('verified', false);

        // Update & normalize domain
        $updateRes = $this->asBearer($adminToken)
            ->putJson("/api/super-admin/tenants/{$tenantA->id}/domain", [
                'domain' => 'HTTPS://POS.AlphaStore.SA./',
            ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('domain', 'pos.alphastore.sa')
            ->assertJsonPath('domain_verified_at', null);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.domain_updated',
            'target_type' => 'tenant',
            'target_id' => $tenantA->id,
            'tenant_id' => $tenantA->id,
        ]);

        // CNAME mismatch returns 200 with verified=false
        CustomDomainController::resolveCnameUsing(fn (string $domain): array => [
            ['target' => 'wrong-target.example.net'],
        ]);

        $mismatchRes = $this->asBearer($adminToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/domain/verify");

        $mismatchRes->assertStatus(200)
            ->assertJsonPath('domain', 'pos.alphastore.sa')
            ->assertJsonPath('verified', false)
            ->assertJsonPath('domain_verified_at', null);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.domain_verification_failed',
            'target_type' => 'tenant',
            'target_id' => $tenantA->id,
        ]);

        // CNAME match verifies and timestamps domain_verified_at
        $expectedCname = (string) (config('app.cname_target') ?: env('APP_CNAME_TARGET', 'app.mo7i-cashier.com'));
        CustomDomainController::resolveCnameUsing(fn (string $domain): array => [
            ['target' => strtoupper($expectedCname) . '.'],
        ]);

        $matchRes = $this->asBearer($adminToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/domain/verify");

        $matchRes->assertStatus(200)
            ->assertJsonPath('domain', 'pos.alphastore.sa')
            ->assertJsonPath('verified', true);

        $this->assertNotNull($matchRes->json('domain_verified_at'));
        $this->assertNotNull($tenantA->fresh()->domain_verified_at);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'tenant.domain_verified',
            'target_type' => 'tenant',
            'target_id' => $tenantA->id,
        ]);

        // Updating domain resets domain_verified_at
        $this->asBearer($adminToken)
            ->putJson("/api/super-admin/tenants/{$tenantA->id}/domain", [
                'domain' => 'shop2.alphastore.sa',
            ])
            ->assertStatus(200)
            ->assertJsonPath('domain', 'shop2.alphastore.sa')
            ->assertJsonPath('domain_verified_at', null);

        // Keep unused $tenantB reference clean
        $this->assertSame('taken.example.com', $tenantB->domain);
    }
}

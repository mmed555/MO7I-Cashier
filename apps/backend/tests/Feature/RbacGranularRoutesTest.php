<?php

namespace Tests\Feature;

use App\Models\ActionPermission;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RbacGranularRoutesTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private Role $storeAdminRole;
    private Role $supervisorRole;
    private Role $cashierRole;
    private User $adminUser;
    private User $cashierUser;
    private User $tenantUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'RBAC V2 Market',
            'slug' => 'rbac-v2-market',
            'owner_name' => 'Owner',
            'email' => 'owner-v2@example.com',
            'phone' => '01099990000',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        EnsureTenantDefaultsService::ensure($this->tenant);

        $this->storeAdminRole = Role::where('tenant_id', $this->tenant->id)->where('name_en', 'Store Admin')->firstOrFail();
        $this->supervisorRole = Role::where('tenant_id', $this->tenant->id)->where('name_en', 'Supervisor')->firstOrFail();
        $this->cashierRole = Role::where('tenant_id', $this->tenant->id)->where('name_en', 'Cashier')->firstOrFail();

        $this->adminUser = User::create([
            'tenant_id' => $this->tenant->id,
            'role_id' => $this->storeAdminRole->id,
            'name' => 'مدير المتجر',
            'email' => 'admin-v2@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->cashierUser = User::create([
            'tenant_id' => $this->tenant->id,
            'role_id' => $this->cashierRole->id,
            'name' => 'كاشير المتجر',
            'email' => 'cashier-v2@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        $this->tenantUser = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'مستخدم بدون دور',
            'email' => 'limited-v2@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'tenant_user',
            'is_active' => true,
        ]);
    }

    private function asUser(User $user)
    {
        return $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant->id]);
    }

    public function test_cashier_and_tenant_user_are_blocked_from_newly_guarded_admin_endpoints(): void
    {
        $requests = [
            ['POST', '/api/promotions', ['name' => 'Test Promo']],
            ['POST', '/api/coupons', ['code' => 'TEST10']],
            ['POST', '/api/loyalty/adjust', ['customer_id' => 1, 'points' => 10]],
            ['GET', '/api/quotations'],
            ['GET', '/api/delivery/agents'],
            ['GET', '/api/maintenance-tickets'],
            ['GET', '/api/warranties'],
            ['GET', '/api/digital-wallets'],
            ['POST', '/api/digital-services', ['name' => 'Topup']],
            ['GET', '/api/accounting/chart-of-accounts'],
            ['POST', '/api/accounting/journal-entries', []],
            ['POST', '/api/treasury/safes', ['name' => 'Safe']],
            ['GET', '/api/purchases/invoices'],
            ['GET', '/api/suppliers'],
            ['PUT', '/api/store/settings', ['store_name' => 'Hacked']],
        ];

        foreach ([$this->cashierUser, $this->tenantUser] as $restricted) {
            foreach ($requests as $req) {
                [$method, $uri] = $req;
                $payload = $req[2] ?? [];
                $res = $this->asUser($restricted)->json($method, $uri, $payload);
                $this->assertSame(
                    403,
                    $res->status(),
                    "Expected 403 for {$restricted->email} on {$method} {$uri}, got {$res->status()}"
                );
            }
        }
    }

    public function test_cashier_retains_operational_pos_and_default_kds_endpoints(): void
    {
        $opsRequests = [
            ['POST', '/api/promotions/evaluate', ['items' => []]],
            ['POST', '/api/coupons/validate', ['code' => 'NONE', 'subtotal' => 100]],
            ['GET', '/api/delivery/driver/orders'],
            ['GET', '/api/kds/orders'],
            ['POST', '/api/digital-services/transactions/execute', []],
            ['POST', '/api/sales/returns', []],
        ];

        foreach ($opsRequests as $req) {
            [$method, $uri] = $req;
            $payload = $req[2] ?? [];
            $res = $this->asUser($this->cashierUser)->json($method, $uri, $payload);
            $this->assertNotSame(
                403,
                $res->status(),
                "Operational endpoint {$method} {$uri} should not return 403 for default Cashier"
            );
        }
    }

    public function test_revoking_kds_permission_blocks_cashier_revokes_tokens_and_logs_audit(): void
    {
        $this->cashierUser->createToken('pos-tablet');
        $this->assertSame(1, $this->cashierUser->tokens()->count());

        $this->asUser($this->adminUser)
            ->postJson('/api/rbac/toggle', [
                'role_id' => $this->cashierRole->id,
                'action_code' => 'kds_manage',
                'is_allowed' => false,
            ])
            ->assertStatus(200);

        $this->assertSame(0, $this->cashierUser->tokens()->count());

        $this->asUser($this->cashierUser)
            ->getJson('/api/kds/orders')
            ->assertStatus(403)
            ->assertJsonPath('action_code', 'kds_manage');

        $log = AuditLog::where('action', 'rbac.role_permission_toggled')
            ->where('target_id', (string) $this->cashierRole->id)
            ->latest('id')
            ->first();

        $this->assertNotNull($log);
        $this->assertSame('kds_manage', $log->metadata_json['action_code'] ?? null);
        $this->assertSame(1, $log->metadata_json['tokens_revoked'] ?? null);
    }

    public function test_matrix_revocation_and_role_deactivation_revoke_tokens_and_log_audit(): void
    {
        $this->cashierUser->createToken('device-1');
        $this->cashierUser->createToken('device-2');

        $this->asUser($this->adminUser)
            ->postJson('/api/rbac/matrix', [
                'role_id' => $this->cashierRole->id,
                'permissions' => [
                    ['action_code' => 'sales_process_return', 'is_allowed' => false],
                ],
            ])
            ->assertStatus(200);

        $this->assertSame(0, $this->cashierUser->tokens()->count());
        $matrixLog = AuditLog::where('action', 'rbac.role_permissions_updated')
            ->where('target_id', (string) $this->cashierRole->id)
            ->latest('id')
            ->first();
        $this->assertNotNull($matrixLog);
        $this->assertContains('sales_process_return', $matrixLog->metadata_json['revoked'] ?? []);

        $this->cashierUser->createToken('device-3');
        $this->asUser($this->adminUser)
            ->putJson("/api/rbac/roles/{$this->cashierRole->id}", [
                'is_active' => false,
            ])
            ->assertStatus(200);

        $this->assertSame(0, $this->cashierUser->tokens()->count());
        $this->assertTrue(
            AuditLog::where('action', 'rbac.role_deactivated')
                ->where('target_id', (string) $this->cashierRole->id)
                ->exists()
        );
    }

    public function test_employee_demotion_and_suspension_revoke_tokens_while_promotion_keeps_them(): void
    {
        $employeeUser = User::create([
            'tenant_id' => $this->tenant->id,
            'role_id' => $this->cashierRole->id,
            'name' => 'أحمد موظف',
            'email' => 'emp-lifecycle@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        $employee = Employee::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'EMP-LIFE',
            'name' => 'أحمد موظف',
            'base_salary' => 5000,
            'role_id' => $this->cashierRole->id,
            'user_id' => $employeeUser->id,
            'status' => 'active',
        ]);

        $employeeUser->createToken('session-before-promotion');

        // Promotion: Cashier -> Supervisor (tokens MUST NOT be revoked)
        $this->asUser($this->adminUser)
            ->putJson("/api/employees/{$employee->id}", [
                'role_id' => $this->supervisorRole->id,
            ])
            ->assertStatus(200);

        $this->assertSame(1, $employeeUser->tokens()->count());
        $this->assertTrue(
            AuditLog::where('action', 'rbac.user_role_changed')
                ->where('target_id', (string) $employeeUser->id)
                ->exists()
        );

        // Downgrade: Supervisor -> Cashier (tokens MUST be revoked)
        $this->asUser($this->adminUser)
            ->putJson("/api/employees/{$employee->id}", [
                'role_id' => $this->cashierRole->id,
            ])
            ->assertStatus(200);

        $this->assertSame(0, $employeeUser->tokens()->count());
        $this->assertTrue(
            AuditLog::where('action', 'rbac.user_demoted')
                ->where('target_id', (string) $employeeUser->id)
                ->exists()
        );

        // Suspension: active -> suspended (tokens MUST be revoked)
        $employeeUser->createToken('session-before-suspend');
        $this->asUser($this->adminUser)
            ->putJson("/api/employees/{$employee->id}", [
                'status' => 'suspended',
            ])
            ->assertStatus(200);

        $this->assertSame(0, $employeeUser->tokens()->count());
        $this->assertTrue(
            AuditLog::where('action', 'rbac.user_suspended')
                ->where('target_id', (string) $employeeUser->id)
                ->exists()
        );
    }

    public function test_self_downgrade_preserves_actors_current_token(): void
    {
        $secondAdmin = User::create([
            'tenant_id' => $this->tenant->id,
            'role_id' => $this->storeAdminRole->id,
            'name' => 'مدير ثاني',
            'email' => 'admin2-v2@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $secondEmployee = Employee::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'EMP-ADM2',
            'name' => 'مدير ثاني',
            'base_salary' => 8000,
            'role_id' => $this->storeAdminRole->id,
            'user_id' => $secondAdmin->id,
            'status' => 'active',
        ]);

        $currentToken = $secondAdmin->createToken('current-browser');
        $otherToken = $secondAdmin->createToken('old-mobile');

        $this->withHeader('Authorization', 'Bearer ' . $currentToken->plainTextToken)
            ->withHeader('X-Tenant-ID', $this->tenant->id)
            ->putJson("/api/employees/{$secondEmployee->id}", [
                'role_id' => $this->cashierRole->id,
            ])
            ->assertStatus(200);

        $remainingIds = $secondAdmin->tokens()->pluck('id')->all();
        $this->assertContains($currentToken->accessToken->id, $remainingIds);
        $this->assertNotContains($otherToken->accessToken->id, $remainingIds);
    }
}

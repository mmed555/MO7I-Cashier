<?php

namespace Tests\Feature;

use App\Models\ActionPermission;
use App\Models\Employee;
use App\Models\FraudAlert;
use App\Models\Role;
use App\Models\SupervisorOverride;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class GranularPermissionsSupervisorOverridesTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected Role $cashierRole;
    protected Role $supervisorRole;
    protected Employee $cashier1;
    protected Employee $supervisor1;
    protected User $adminUser;
    protected User $adminUser2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Market Al-Noor',
            'slug' => 'al-noor',
            'owner_name' => 'Noor Owner',
            'email' => 'noor@example.com',
            'phone' => '01011112222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Store Al-Fajr',
            'slug' => 'al-fajr',
            'owner_name' => 'Fajr Owner',
            'email' => 'fajr@example.com',
            'phone' => '01033334444',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        // Default system roles
        $this->cashierRole = Role::create([
            'name_ar' => 'كاشير مبيعات',
            'name_en' => 'Cashier',
            'is_active' => true,
        ]);

        $this->supervisorRole = Role::create([
            'name_ar' => 'مشرف وردية',
            'name_en' => 'Supervisor',
            'is_active' => true,
        ]);

        // Cashier employee in Tenant 1
        app()->instance('current_tenant_id', $this->tenant1->id);

        $this->cashier1 = Employee::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'EMP-0001',
            'name' => 'أحمد كاشير',
            'username' => 'ahmed_pos',
            'base_salary' => 4500,
            'role_id' => $this->cashierRole->id,
            'status' => 'active',
            'pin_code_hash' => Hash::make('1234'),
        ]);

        // Supervisor employee in Tenant 1
        $this->supervisor1 = Employee::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'EMP-0002',
            'name' => 'محمود مشرف',
            'username' => 'mahmoud_sup',
            'base_salary' => 7500,
            'role_id' => $this->supervisorRole->id,
            'job_title' => 'Shift Supervisor',
            'status' => 'active',
            'pin_code_hash' => Hash::make('9988'),
            'password_hash' => Hash::make('superSecret123'),
        ]);

        // Store Admin user
        $this->adminUser = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'مدير المتجر',
            'email' => 'manager@alnoor.com',
            'password' => Hash::make('adminPass123'),
            'user_type' => 'admin',
            'pin_code' => '5555',
            'is_active' => true,
        ]);

        $this->adminUser2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'مدير الفجر',
            'email' => 'manager@alfajr.com',
            'password' => Hash::make('adminPass123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
    }

    protected function asStoreAdmin(?User $user = null, ?int $tenantId = null): self
    {
        $user = $user ?? $this->adminUser;
        $tenantId = $tenantId ?? $this->tenant1->id;

        return $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $tenantId]);
    }

    public function test_can_list_action_definitions_with_all_required_fine_grained_actions(): void
    {
        $response = $this->asStoreAdmin()
            ->getJson('/api/rbac/actions');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $codes = collect($response->json('data'))->pluck('code')->all();

        $requiredActions = [
            'void_item_after_print',
            'reprint_receipt',
            'open_cash_drawer_manual',
            'apply_custom_discount',
            'view_cost_price',
            'edit_completed_invoice',
            'override_credit_limit',
            'delete_transaction',
        ];

        foreach ($requiredActions as $action) {
            $this->assertContains($action, $codes, "Expected action {$action} to be defined.");
        }
    }

    public function test_roles_management_and_matrix_permissions(): void
    {
        // 1. Create a custom role for Tenant 1
        $createRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/roles', [
                'name_ar' => 'رئيس الحسابات',
                'name_en' => 'Chief Accountant',
                'description' => 'إشراف كامل على الخزينة والحركات المالية',
                'is_active' => true,
            ]);

        $createRes->assertStatus(201);
        $roleId = $createRes->json('data.id');

        // 2. Fetch role permissions matrix
        $matrixRes = $this->asStoreAdmin()
            ->getJson("/api/rbac/roles/{$roleId}/permissions");

        $matrixRes->assertStatus(200)
            ->assertJson(['success' => true]);

        // 3. Bulk update permissions matrix for this role
        $updateRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/matrix', [
                'role_id' => $roleId,
                'permissions' => [
                    ['action_code' => 'view_cost_price', 'is_allowed' => true],
                    ['action_code' => 'edit_completed_invoice', 'is_allowed' => true],
                    ['action_code' => 'delete_transaction', 'is_allowed' => false],
                ],
            ]);

        $updateRes->assertStatus(200)
            ->assertJson(['success' => true]);

        // 4. Check single action check endpoint
        $checkRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/check', [
                'role_id' => $roleId,
                'action_code' => 'view_cost_price',
            ]);

        $checkRes->assertStatus(200)
            ->assertJsonPath('data.is_allowed', true);

        // 5. Toggle single permission
        $toggleRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/toggle', [
                'role_id' => $roleId,
                'action_code' => 'delete_transaction',
                'is_allowed' => true,
            ]);

        $toggleRes->assertStatus(200)
            ->assertJsonPath('data.is_allowed', true);
    }

    public function test_middleware_blocks_unauthorized_actions_and_returns_supervisor_override_challenge(): void
    {
        // Cashier attempts void_item_after_print without permission
        $response = $this->actingAs($this->adminUser, 'sanctum')->withHeaders([
            'X-Tenant-ID' => $this->tenant1->id,
            'X-Employee-ID' => $this->cashier1->id,
        ])->postJson('/api/rbac-test/void-item', [
            'item_id' => 12,
            'reason' => 'Customer changed mind',
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'success' => false,
                'code' => 'ACTION_PERMISSION_DENIED',
                'action_code' => 'void_item_after_print',
                'requires_supervisor_override' => true,
            ]);
    }

    public function test_supervisor_pin_authorization_and_override_execution(): void
    {
        // 1. Wrong PIN is rejected
        $failAuth = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '0000',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'void_item_after_print',
            ]);

        $failAuth->assertStatus(401);

        // 2. Correct Supervisor PIN is approved
        $authRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '9988',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'void_item_after_print',
                'reason' => 'إلغاء صنف بالخطأ بطلب من العميل',
            ]);

        $authRes->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonPath('data.override.status', 'approved')
            ->assertJsonPath('data.override.supervisor_name', 'محمود مشرف');

        $overrideToken = $authRes->json('data.override_token');
        $this->assertNotEmpty($overrideToken);

        // 3. Now re-try the protected action using the supervisor override token
        $executeRes = $this->actingAs($this->adminUser, 'sanctum')->withHeaders([
            'X-Tenant-ID' => $this->tenant1->id,
            'X-Employee-ID' => $this->cashier1->id,
            'X-Supervisor-Override-Token' => $overrideToken,
        ])->postJson('/api/rbac-test/void-item', [
            'item_id' => 12,
        ]);

        $executeRes->assertStatus(200)
            ->assertJson(['success' => true, 'message' => 'تم إلغاء الصنف بنجاح']);

        // 4. Verify audit log entry was created (cashier_id derived from auth user per MO7I-SEC-016)
        $this->assertDatabaseHas('supervisor_overrides', [
            'tenant_id' => $this->tenant1->id,
            'cashier_id' => $this->adminUser->id,
            'action_code' => 'void_item_after_print',
            'override_token' => $overrideToken,
            'status' => 'approved',
        ]);
    }

    public function test_fraud_guard_detects_excessive_overrides_and_triggers_shift_lockout(): void
    {
        // Execute 5 rapid supervisor overrides for the cashier
        for ($i = 1; $i <= 4; $i++) {
            $res = $this->asStoreAdmin()
                ->postJson('/api/rbac/supervisor-overrides/authorize', [
                    'pin_code' => '9988',
                    'cashier_id' => $this->cashier1->id,
                    'action_code' => 'open_cash_drawer_manual',
                    'reason' => "صرف فكة إضافية {$i}",
                ]);

            $res->assertStatus(200);
            if ($i >= 3) {
                // Fraud guard flags suspicious frequency
                $this->assertTrue($res->json('data.fraud_guard.is_suspicious'));
            }
        }

        // 5th override crosses the shift lockout threshold
        $lockoutRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '9988',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'open_cash_drawer_manual',
                'reason' => 'محاولة فتح درج خامسة',
            ]);

        $lockoutRes->assertStatus(200);
        $this->assertTrue($lockoutRes->json('data.fraud_guard.shift_locked'));

        // Next override attempt should be rejected with 423 SHIFT_LOCKED
        $blockedRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '9988',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'open_cash_drawer_manual',
            ]);

        $blockedRes->assertStatus(423)
            ->assertJson([
                'success' => false,
                'code' => 'SHIFT_LOCKED',
            ]);

        // Check active fraud alerts list
        $alertsRes = $this->asStoreAdmin()
            ->getJson('/api/rbac/fraud-alerts?resolved=false');

        $alertsRes->assertStatus(200);
        $this->assertNotEmpty($alertsRes->json('data'));

        // Unlock shift (lockout is tracked against authenticated user per MO7I-SEC-016)
        $unlockRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/shift-lockout/unlock', [
                'cashier_id' => $this->adminUser->id,
                'unlocked_by' => 'مدير النظام الرئيسي',
            ]);

        $unlockRes->assertStatus(200)
            ->assertJson(['success' => true]);

        // Cashier can now receive supervisor override again
        $afterUnlockRes = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '9988',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'reprint_receipt',
                'reason' => 'طباعة إيصال بعد فك القفل',
            ]);

        $afterUnlockRes->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_tenant_isolation_on_overrides_and_roles(): void
    {
        // Create override in Tenant 1
        $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '9988',
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'apply_custom_discount',
                'reason' => 'خصم ترويجي',
            ]);

        // Tenant 2 queries overrides
        $tenant2Res = $this->asStoreAdmin($this->adminUser2, $this->tenant2->id)
            ->getJson('/api/rbac/supervisor-overrides');

        $tenant2Res->assertStatus(200);
        $this->assertEmpty($tenant2Res->json('data'), 'Tenant 2 should not see Tenant 1 supervisor overrides');
    }

    public function test_user_role_id_grants_action_permission_through_middleware(): void
    {
        $role = Role::create([
            'tenant_id' => $this->tenant1->id,
            'name_ar' => 'مشرف معتمد',
            'name_en' => 'Approved Lead',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant1->id);
        ActionPermission::create([
            'tenant_id' => $this->tenant1->id,
            'role_id' => $role->id,
            'action_code' => 'void_item_after_print',
            'is_allowed' => true,
        ]);

        $userWithRole = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'سالم مشرف',
            'email' => 'salem@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'role_id' => $role->id,
            'is_active' => true,
        ]);

        $this->actingAs($userWithRole, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson('/api/rbac-test/void-item', ['item_id' => 99])
            ->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_regular_cashier_pin_cannot_authorize_supervisor_override_even_with_supervisor_id(): void
    {
        // Even if client passes supervisor_id pointing to the cashier themselves,
        // a regular cashier without supervisor role or action permission must be rejected.
        $res = $this->asStoreAdmin()
            ->postJson('/api/rbac/supervisor-overrides/authorize', [
                'pin_code' => '1234',
                'supervisor_id' => $this->cashier1->id,
                'cashier_id' => $this->cashier1->id,
                'action_code' => 'void_item_after_print',
            ]);

        $res->assertStatus(401);
    }

    public function test_raci_endpoint_reports_dynamic_matrix_honestly(): void
    {
        $res = $this->asStoreAdmin()->getJson('/api/rbac/raci');

        $res->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'has_native_raci_table' => true,
                ],
            ])
            ->assertJsonStructure([
                'data' => [
                    'has_native_raci_table',
                    'note_ar',
                    'roles',
                    'rows' => [
                        '*' => ['action_code', 'action_name_ar', 'category', 'enforcement', 'has_accountable', 'assignments'],
                    ],
                ],
            ]);
    }

    public function test_raci_update_enforces_accountable_rule_and_persists_overrides(): void
    {
        $initial = $this->asStoreAdmin()->getJson('/api/rbac/raci')->assertStatus(200);
        $roles = $initial->json('data.roles');
        $this->assertNotEmpty($roles);

        // Removing Accountable (A) from all roles on an action must fail with 422
        $noAccountablePayload = array_map(fn ($r) => [
            'action_code' => 'void_item_after_print',
            'role_id' => $r['id'],
            'raci' => 'I',
        ], $roles);

        $this->asStoreAdmin()
            ->putJson('/api/rbac/raci', ['assignments' => $noAccountablePayload])
            ->assertStatus(422)
            ->assertJsonPath('code', 'RACI_ACCOUNTABLE_REQUIRED');

        // Valid assignment: first role is A, second (if present) is R
        $validPayload = [];
        foreach ($roles as $idx => $r) {
            $validPayload[] = [
                'action_code' => 'void_item_after_print',
                'role_id' => $r['id'],
                'raci' => $idx === 0 ? 'A' : ($idx === 1 ? 'R' : 'C'),
            ];
        }

        $saved = $this->asStoreAdmin()
            ->putJson('/api/rbac/raci', ['assignments' => $validPayload])
            ->assertStatus(200)
            ->assertJsonPath('data.has_native_raci_table', true);

        $row = collect($saved->json('data.rows'))->firstWhere('action_code', 'void_item_after_print');
        $this->assertNotNull($row);
        $this->assertTrue($row['has_accountable']);
        $firstRoleId = (string) $roles[0]['id'];
        $this->assertSame('A', $row['assignments'][$firstRoleId]['raci']);
        $this->assertTrue($row['assignments'][$firstRoleId]['is_override']);

        // Reset restores derived values and clears is_override flags
        $reset = $this->asStoreAdmin()
            ->postJson('/api/rbac/raci/reset')
            ->assertStatus(200);

        $resetRow = collect($reset->json('data.rows'))->firstWhere('action_code', 'void_item_after_print');
        $this->assertFalse($resetRow['assignments'][$firstRoleId]['is_override']);
    }

    public function test_my_permissions_and_granular_hr_route_enforcement(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $hrAttendanceRole = Role::create([
            'tenant_id' => $this->tenant1->id,
            'name_ar' => 'منسق حضور',
            'name_en' => 'Attendance Coordinator',
            'is_active' => true,
        ]);

        ActionPermission::create([
            'tenant_id' => $this->tenant1->id,
            'role_id' => $hrAttendanceRole->id,
            'action_code' => 'hr_manage_attendance',
            'is_allowed' => true,
        ]);

        ActionPermission::create([
            'tenant_id' => $this->tenant1->id,
            'role_id' => $hrAttendanceRole->id,
            'action_code' => 'hr_manage_payroll',
            'is_allowed' => false,
        ]);

        $promotedCashier = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'ليلى حضور',
            'email' => 'layla@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'role_id' => $hrAttendanceRole->id,
            'is_active' => true,
        ]);

        $meRes = $this->actingAs($promotedCashier, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/rbac/my-permissions')
            ->assertStatus(200)
            ->assertJsonPath('data.is_full_admin', false)
            ->assertJsonPath('data.permissions.hr_manage_attendance', true)
            ->assertJsonPath('data.permissions.hr_manage_payroll', false);

        $this->assertSame($hrAttendanceRole->id, $meRes->json('data.role.id'));

        $this->actingAs($promotedCashier, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/attendance')
            ->assertStatus(200);

        $this->actingAs($promotedCashier, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/payroll')
            ->assertStatus(403);
    }

    public function test_cannot_delete_role_assigned_to_employee_or_user(): void
    {
        $deleteRes = $this->asStoreAdmin()
            ->deleteJson("/api/rbac/roles/{$this->cashierRole->id}");

        $deleteRes->assertStatus(422)
            ->assertJson(['success' => false]);
    }

    public function test_ensure_store_manager_blocks_tenant_user_and_stale_manager_with_cashier_role(): void
    {
        $tenantUser = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'مستخدم محدود',
            'email' => 'limited@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'tenant_user',
            'is_active' => true,
        ]);

        $staleManager = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'مشرف سابق كاشير',
            'email' => 'stale-manager@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'manager',
            'role_id' => $this->cashierRole->id,
            'is_active' => true,
        ]);

        foreach ([$tenantUser, $staleManager] as $restricted) {
            $this->actingAs($restricted, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/accounting/chart-of-accounts')
                ->assertStatus(403)
                ->assertJsonPath('code', 'CASHIER_ACCESS_DENIED');

            $this->actingAs($restricted, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/treasury/dashboard')
                ->assertStatus(403)
                ->assertJsonPath('code', 'CASHIER_ACCESS_DENIED');

            $this->actingAs($restricted, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->deleteJson('/api/customers/999')
                ->assertStatus(403)
                ->assertJsonPath('code', 'CASHIER_ACCESS_DENIED');

            $this->actingAs($restricted, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->postJson('/api/customers/999/payout', ['amount' => 10])
                ->assertStatus(403)
                ->assertJsonPath('code', 'CASHIER_ACCESS_DENIED');
        }
    }

    public function test_employee_link_and_update_sync_user_type_with_role(): void
    {
        $existingUser = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'سامي موظف',
            'email' => 'sami@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'tenant_user',
            'is_active' => true,
        ]);

        $createRes = $this->asStoreAdmin()
            ->postJson('/api/employees', [
                'name' => 'سامي موظف',
                'base_salary' => 4200,
                'role_id' => $this->cashierRole->id,
                'user_id' => $existingUser->id,
            ])
            ->assertStatus(201);

        $employeeId = (int) $createRes->json('data.id');
        $existingUser->refresh();
        $this->assertSame($this->cashierRole->id, $existingUser->role_id);
        $this->assertSame('cashier', $existingUser->user_type);

        $this->asStoreAdmin()
            ->putJson("/api/employees/{$employeeId}", [
                'role_id' => $this->supervisorRole->id,
            ])
            ->assertStatus(200);

        $existingUser->refresh();
        $this->assertSame($this->supervisorRole->id, $existingUser->role_id);
        $this->assertSame('manager', $existingUser->user_type);
    }

    public function test_employee_update_protects_sole_admin_from_user_type_downgrade(): void
    {
        $emp = Employee::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'EMP-SOLE',
            'name' => 'مدير وحيد',
            'base_salary' => 9000,
            'role_id' => $this->supervisorRole->id,
            'user_id' => $this->adminUser->id,
            'status' => 'active',
        ]);

        $this->asStoreAdmin()
            ->putJson("/api/employees/{$emp->id}", [
                'role_id' => $this->cashierRole->id,
            ])
            ->assertStatus(200);

        $this->adminUser->refresh();
        $this->assertSame('admin', $this->adminUser->user_type);
    }

    public function test_auth_me_loads_role_and_user_has_action_permission_honors_role_id(): void
    {
        $scopedAdmin = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'مدير بصلاحية كاشير',
            'email' => 'scoped-admin@alnoor.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'role_id' => $this->cashierRole->id,
            'is_active' => true,
        ]);

        $this->assertFalse($scopedAdmin->hasActionPermission('hr_manage_payroll'));

        $this->actingAs($scopedAdmin, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('user.role.id', $this->cashierRole->id)
            ->assertJsonPath('user.role.name_en', 'Cashier');
    }
}

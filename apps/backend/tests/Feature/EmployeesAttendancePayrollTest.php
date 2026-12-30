<?php

namespace Tests\Feature;

use App\Models\AttendanceLog;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\PayrollRecord;
use App\Models\Role;
use App\Models\Safe;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class EmployeesAttendancePayrollTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected Safe $safe1;
    protected Safe $safe2;
    protected User $user1;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Al-Amal Market',
            'slug' => 'al-amal',
            'owner_name' => 'Amal Owner',
            'email' => 'amal@example.com',
            'phone' => '01011112222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Al-Nour Store',
            'slug' => 'al-nour',
            'owner_name' => 'Nour Owner',
            'email' => 'nour@example.com',
            'phone' => '01033334444',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Amal Admin',
            'email' => 'admin@alamal.example.com',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->actingAs($this->user1, 'sanctum');

        // Safes
        app()->instance('current_tenant_id', $this->tenant1->id);
        $this->safe1 = Safe::create([
            'code' => 'SAFE-MAIN-01',
            'name_ar' => 'الخزينة الرئيسية - الأمل',
            'name_en' => 'Main Safe - Amal',
            'type' => 'main_safe',
            'status' => 'active',
            'opening_balance' => 50000.00,
            'current_balance' => 50000.00,
            'allow_overdraft' => false,
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $this->safe2 = Safe::create([
            'code' => 'SAFE-MAIN-02',
            'name_ar' => 'الخزينة الرئيسية - النور',
            'name_en' => 'Main Safe - Nour',
            'type' => 'main_safe',
            'status' => 'active',
            'opening_balance' => 20000.00,
            'current_balance' => 20000.00,
            'allow_overdraft' => false,
        ]);
    }

    /**
     * Test tenant isolation on employees directory
     */
    public function test_tenant_scope_isolates_employees()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $emp1 = Employee::create([
            'name' => 'Mohamed Mostafa',
            'code' => 'EMP-001',
            'base_salary' => 6000.00,
            'status' => 'active',
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $emp2 = Employee::create([
            'name' => 'Khaled Ibrahim',
            'code' => 'EMP-002',
            'base_salary' => 7500.00,
            'status' => 'active',
        ]);

        // Query under Tenant 1
        app()->instance('current_tenant_id', $this->tenant1->id);
        $t1Employees = Employee::all();
        $this->assertCount(1, $t1Employees);
        $this->assertEquals('Mohamed Mostafa', $t1Employees->first()->name);

        // Query under Tenant 2
        app()->instance('current_tenant_id', $this->tenant2->id);
        $t2Employees = Employee::all();
        $this->assertCount(1, $t2Employees);
        $this->assertEquals('Khaled Ibrahim', $t2Employees->first()->name);

        // API HTTP test with X-Tenant-ID header
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->getJson('/api/employees');
        $response->assertStatus(200);
        $response->assertJsonFragment(['name' => 'Mohamed Mostafa']);
        $response->assertJsonMissing(['name' => 'Khaled Ibrahim']);
    }

    /**
     * Test employee creation and fast PIN verification
     */
    public function test_employee_creation_and_pin_code_verification()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $role = Role::create([
            'name_ar' => 'كاشير رئيسي',
            'name_en' => 'Head Cashier',
            'is_active' => true,
        ]);

        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employees', [
            'name' => 'Tarek Zaki',
            'phone' => '01099887766',
            'national_id' => '29501011234567', // 14 digits
            'hire_date' => '2026-01-15',
            'base_salary' => 8000.00,
            'role_id' => $role->id,
            'pin_code' => '1234',
            'status' => 'active',
            'department' => 'المبيعات',
            'job_title' => 'كاشير أول',
        ]);

        $response->assertStatus(201);
        $employeeId = $response->json('data.id');

        // Test PIN verification success
        $verifyRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employees/verify-pin', [
            'employee_id' => $employeeId,
            'pin_code' => '1234',
        ]);
        $verifyRes->assertStatus(200);
        $verifyRes->assertJsonFragment(['name' => 'Tarek Zaki']);

        // Test PIN verification failure
        $failRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employees/verify-pin', [
            'employee_id' => $employeeId,
            'pin_code' => '9999',
        ]);
        $failRes->assertStatus(401);
    }

    /**
     * Test attendance clock-in, late calculation, and clock-out
     */
    public function test_attendance_clock_in_late_minutes_and_work_hours()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Hassan Salem',
            'base_salary' => 6000.00,
            'status' => 'active',
        ]);

        $date = '2026-11-20';
        $clockInTime = '2026-11-20 09:35:00'; // 35 minutes late compared to 09:00

        // Clock In
        $inRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/attendance/clock-in', [
            'employee_id' => $employee->id,
            'date' => $date,
            'clock_in' => $clockInTime,
            'shift_start' => '09:00',
        ]);

        $inRes->assertStatus(200);
        $this->assertEquals(35, $inRes->json('data.late_minutes'));
        $this->assertEquals('late', $inRes->json('data.status'));

        // Clock Out 9.5 hours later (09:35 to 19:05 = 9.5 hours -> 1.5 hours overtime = 90 mins)
        $clockOutTime = '2026-11-20 19:05:00';
        $outRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/attendance/clock-out', [
            'employee_id' => $employee->id,
            'date' => $date,
            'clock_out' => $clockOutTime,
        ]);

        $outRes->assertStatus(200);
        $this->assertEquals(9.5, (float) $outRes->json('data.work_hours'));
        $this->assertEquals(90, $outRes->json('data.overtime_minutes'));
    }

    /**
     * Test employee advance disbursement with safe balance deduction
     */
    public function test_employee_advance_disbursement_deducts_safe_balance()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Omar Farouk',
            'base_salary' => 5000.00,
            'status' => 'active',
        ]);

        $initialSafeBalance = (float) $this->safe1->fresh()->current_balance; // 50000

        // Store and auto-disburse advance of 1500 EGP
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employee-advances', [
            'employee_id' => $employee->id,
            'safe_id' => $this->safe1->id,
            'amount' => 1500.00,
            'deduction_month' => '2026-11',
            'auto_disburse' => true,
            'notes' => 'سلفة طارئة لمصاريف دراسية',
        ]);

        $response->assertStatus(201);
        $advanceData = $response->json('data');
        $this->assertEquals('disbursed', $advanceData['status']);
        $this->assertEquals(1500.00, (float) $advanceData['amount']);

        // Assert safe balance was deducted by 1500
        $updatedSafe = $this->safe1->fresh();
        $this->assertEquals($initialSafeBalance - 1500.00, (float) $updatedSafe->current_balance);

        // Assert safe transaction was created
        $this->assertDatabaseHas('safe_transactions', [
            'safe_id' => $this->safe1->id,
            'transaction_type' => 'employee_advance',
            'type' => 'credit',
            'amount' => 1500.00,
        ]);
    }

    /**
     * Test monthly payroll generation, advance deduction, and payout workflow
     */
    public function test_monthly_payroll_generation_and_payout_with_advances()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Yasser Hamdy',
            'base_salary' => 6000.00, // 6000 / 240 hrs = 25 EGP/hr
            'status' => 'active',
        ]);

        // Record attendance with late minutes and overtime in Nov 2026
        AttendanceLog::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'date' => '2026-11-05',
            'clock_in' => '2026-11-05 09:30:00',
            'clock_out' => '2026-11-05 17:30:00',
            'work_hours' => 8.0,
            'late_minutes' => 30, // Late 30 mins: 30 * (25/60) = 12.5 EGP penalty
            'overtime_minutes' => 0,
            'status' => 'late',
        ]);

        AttendanceLog::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'date' => '2026-11-06',
            'clock_in' => '2026-11-06 09:00:00',
            'clock_out' => '2026-11-06 19:00:00',
            'work_hours' => 10.0,
            'late_minutes' => 0,
            'overtime_minutes' => 120, // 2 hrs overtime: 2 * 25 * 1.5 = 75 EGP overtime
            'status' => 'present',
        ]);

        // Disbursed advance for Nov 2026: 1000 EGP
        $advance = EmployeeAdvance::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'safe_id' => $this->safe1->id,
            'advance_number' => 'ADV-202611-TEST',
            'amount' => 1000.00,
            'deduction_month' => '2026-11',
            'status' => 'disbursed',
            'request_date' => '2026-11-01',
            'disbursed_at' => now(),
        ]);

        // 1. Generate payroll for month 11, year 2026
        $genRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/payroll/generate', [
            'month' => 11,
            'year' => 2026,
            'employee_ids' => [$employee->id],
        ]);

        $genRes->assertStatus(200);
        $payroll = $genRes->json('data.0');

        $this->assertEquals(6000.00, (float) $payroll['base_salary']);
        $this->assertEquals(12.50, (float) $payroll['late_penalties']);
        $this->assertEquals(75.00, (float) $payroll['overtime_amount']);
        $this->assertEquals(1000.00, (float) $payroll['advances_deducted']);

        // Expected Net: 6000 + 75 - 12.50 - 1000 = 5062.50
        $this->assertEquals(5062.50, (float) $payroll['net_salary']);
        $this->assertEquals('draft', $payroll['payment_status']);

        // 2. Approve payroll
        $appRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson("/api/payroll/{$payroll['id']}/approve");
        $appRes->assertStatus(200);
        $this->assertEquals('approved', $appRes->json('data.payment_status'));

        // 3. Pay from safe
        $safeBalanceBefore = (float) $this->safe1->fresh()->current_balance;
        $payRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson("/api/payroll/{$payroll['id']}/pay", [
            'safe_id' => $this->safe1->id,
        ]);

        $payRes->assertStatus(200);
        $this->assertEquals('paid', $payRes->json('data.payment_status'));

        // Assert safe balance was deducted by net salary (5062.50)
        $this->assertEquals($safeBalanceBefore - 5062.50, (float) $this->safe1->fresh()->current_balance);

        // Assert advance was updated to 'deducted'
        $this->assertEquals('deducted', $advance->fresh()->status);
        $this->assertNotNull($advance->fresh()->deducted_at);
    }

    /**
     * Test employee statement of account (كشف حساب الموظف)
     */
    public function test_employee_statement_endpoint()
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Nader Samy',
            'base_salary' => 7000.00,
            'status' => 'active',
        ]);

        // Disbursed advance
        EmployeeAdvance::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'safe_id' => $this->safe1->id,
            'advance_number' => 'ADV-TEST-STMT',
            'amount' => 2000.00,
            'deduction_month' => '2026-11',
            'status' => 'disbursed',
            'request_date' => '2026-11-02',
        ]);

        // Paid payroll
        PayrollRecord::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'payroll_number' => 'PAY-202610-001',
            'month' => 10,
            'year' => 2026,
            'base_salary' => 7000.00,
            'allowances' => 500.00,
            'overtime_amount' => 0.00,
            'deductions' => 0.00,
            'late_penalties' => 0.00,
            'advances_deducted' => 0.00,
            'net_salary' => 7500.00,
            'payment_status' => 'paid',
            'safe_id' => $this->safe1->id,
            'paid_at' => now(),
        ]);

        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->getJson("/api/employees/{$employee->id}/statement");
        $response->assertStatus(200);

        $summary = $response->json('data.summary');
        $this->assertEquals(7000.00, (float) $summary['base_salary']);
        $this->assertEquals(7500.00, (float) $summary['total_salaries_paid']);
        $this->assertEquals(2000.00, (float) $summary['total_advances_disbursed']);
        $this->assertEquals(2000.00, (float) $summary['outstanding_advances']);
    }

    /**
     * Test store_manager blocks cashiers and drivers from HR routes while allowing POS verify-pin
     */
    public function test_store_manager_blocks_cashier_and_driver_from_hr_but_allows_verify_pin(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'POS Cashier Emp',
            'base_salary' => 4500.00,
            'pin_code_hash' => Hash::make('4321'),
            'status' => 'active',
        ]);

        foreach (['cashier', 'driver', 'courier'] as $restrictedType) {
            $restrictedUser = User::create([
                'tenant_id' => $this->tenant1->id,
                'name' => "Restricted {$restrictedType}",
                'email' => "{$restrictedType}@alamal.example.com",
                'password' => bcrypt('password'),
                'user_type' => $restrictedType,
                'is_active' => true,
            ]);

            $this->actingAs($restrictedUser, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/employees')
                ->assertStatus(403);

            $this->actingAs($restrictedUser, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/payroll')
                ->assertStatus(403);

            $this->actingAs($restrictedUser, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/employee-advances')
                ->assertStatus(403);

            $this->actingAs($restrictedUser, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->getJson('/api/attendance')
                ->assertStatus(403);

            // POS quick switch verify-pin remains accessible
            $this->actingAs($restrictedUser, 'sanctum')
                ->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
                ->postJson('/api/employees/verify-pin', [
                    'employee_id' => $employee->id,
                    'pin_code' => '4321',
                ])
                ->assertStatus(200);
        }
    }

    /**
     * Test payroll caps advances_deducted to gross payable and returns safe labels & stats without SQL errors
     */
    public function test_payroll_caps_advances_and_keeps_safe_eager_load_and_stats(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Salma Adel',
            'base_salary' => 3000.00,
            'status' => 'active',
        ]);

        // Advance exceeds monthly base salary
        $adv1 = EmployeeAdvance::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'safe_id' => $this->safe1->id,
            'advance_number' => 'ADV-CAP-001',
            'amount' => 2500.00,
            'deduction_month' => '2026-12',
            'status' => 'disbursed',
            'request_date' => '2026-12-01',
            'disbursed_at' => now(),
        ]);

        $adv2 = EmployeeAdvance::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'safe_id' => $this->safe1->id,
            'advance_number' => 'ADV-CAP-002',
            'amount' => 1500.00,
            'deduction_month' => '2026-12',
            'status' => 'disbursed',
            'request_date' => '2026-12-02',
            'disbursed_at' => now(),
        ]);

        $genRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/payroll/generate', [
            'month' => 12,
            'year' => 2026,
            'employee_ids' => [$employee->id],
        ]);
        $genRes->assertStatus(200);
        $payroll = $genRes->json('data.0');

        // Capped to gross payable (3000), net = 0
        $this->assertEquals(3000.00, (float) $payroll['advances_deducted']);
        $this->assertEquals(0.00, (float) $payroll['net_salary']);

        // Listing advances & payroll should return stats and safe name_ar without selecting non-existent safe.name
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/employee-advances')
            ->assertStatus(200)
            ->assertJsonPath('data.data.0.safe.name_ar', 'الخزينة الرئيسية - الأمل')
            ->assertJsonStructure(['stats']);

        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson('/api/payroll?month=12&year=2026')
            ->assertStatus(200)
            ->assertJsonStructure(['stats']);

        // Approve & pay: only fully covered advance (adv1 = 2500 <= 3000) should be marked deducted; adv2 remains disbursed
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/payroll/{$payroll['id']}/approve")
            ->assertStatus(200);

        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/payroll/{$payroll['id']}/pay", [
                'safe_id' => $this->safe1->id,
            ])
            ->assertStatus(200);

        $this->assertEquals('deducted', $adv1->fresh()->status);
        $this->assertEquals(0.00, (float) $adv1->fresh()->remaining_amount);

        $adv2Fresh = $adv2->fresh();
        $this->assertEquals('partially_deducted', $adv2Fresh->status);
        $this->assertEquals(500.00, (float) $adv2Fresh->deducted_amount);
        $this->assertEquals(1000.00, (float) $adv2Fresh->remaining_amount);

        $this->assertDatabaseHas('employee_advance_deductions', [
            'advance_id' => $adv1->id,
            'payroll_record_id' => $payroll['id'],
            'amount' => 2500.00,
        ]);
        $this->assertDatabaseHas('employee_advance_deductions', [
            'advance_id' => $adv2->id,
            'payroll_record_id' => $payroll['id'],
            'amount' => 500.00,
        ]);

        // Second-month payroll automatically carries over remaining 1000 EGP balance
        $genNext = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/payroll/generate', [
            'month' => 1,
            'year' => 2027,
            'employee_ids' => [$employee->id],
        ]);
        $genNext->assertStatus(200);
        $nextPayroll = $genNext->json('data.0');
        $this->assertEquals(1000.00, (float) $nextPayroll['advances_deducted']);
        $this->assertEquals(2000.00, (float) $nextPayroll['net_salary']);

        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/payroll/{$nextPayroll['id']}/approve")
            ->assertStatus(200);
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/payroll/{$nextPayroll['id']}/pay", ['safe_id' => $this->safe1->id])
            ->assertStatus(200);

        $this->assertEquals('deducted', $adv2->fresh()->status);
        $this->assertEquals(0.00, (float) $adv2->fresh()->remaining_amount);
    }

    /**
     * Test overnight attendance shift crossing midnight calculates positive hours & overtime
     */
    public function test_overnight_attendance_shift_calculates_positive_hours(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Night Guard',
            'base_salary' => 5000.00,
            'status' => 'active',
        ]);

        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/attendance/manual', [
            'employee_id' => $employee->id,
            'date' => '2026-12-10',
            'clock_in' => '2026-12-10 22:00:00',
            'clock_out' => '2026-12-11 07:00:00',
            'status' => 'present',
        ]);

        $res->assertStatus(200);
        $this->assertEquals(9.0, (float) $res->json('data.work_hours'));
        $this->assertEquals(60, (int) $res->json('data.overtime_minutes'));
    }

    /**
     * Test employee advance approve endpoint transitions pending -> approved and allows nullable safe_id until disburse
     */
    public function test_employee_advance_approve_endpoint(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Karim Samir',
            'base_salary' => 6000.00,
            'status' => 'active',
        ]);

        $createRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employee-advances', [
            'employee_id' => $employee->id,
            'amount' => 800.00,
            'deduction_month' => '2026-12',
            'auto_disburse' => false,
        ]);

        $createRes->assertStatus(201);
        $advId = $createRes->json('data.id');
        $this->assertEquals('pending', $createRes->json('data.status'));
        $this->assertNull($createRes->json('data.safe_id'));

        $approveRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/employee-advances/{$advId}/approve");
        $approveRes->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        // Disbursing without safe_id must return 422
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/employee-advances/{$advId}/disburse", [])
            ->assertStatus(422);

        // Disbursing with safe_id succeeds and updates balance
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/employee-advances/{$advId}/disburse", ['safe_id' => $this->safe1->id])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'disbursed')
            ->assertJsonPath('data.safe_id', $this->safe1->id);
    }

    /**
     * Test non-EGP tenant accepts national_id longer than 14 characters
     */
    public function test_sar_tenant_accepts_20_char_national_id(): void
    {
        $sarTenant = Tenant::create([
            'name' => 'Riyadh Market',
            'slug' => 'riyadh-market',
            'owner_name' => 'Fahad Owner',
            'email' => 'fahad@example.com',
            'phone' => '0501234567',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $sarUser = User::create([
            'tenant_id' => $sarTenant->id,
            'name' => 'Fahad Admin',
            'email' => 'admin@riyadh.example.com',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $res = $this->actingAs($sarUser, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $sarTenant->id])
            ->postJson('/api/employees', [
                'name' => 'Saud Al-Harbi',
                'base_salary' => 9500.00,
                'national_id' => '10987654321098765432',
                'status' => 'active',
            ]);

        $res->assertStatus(201)
            ->assertJsonPath('data.national_id', '10987654321098765432');
    }

    /**
     * Test atomic bulk payroll payout settles multiple approved records in one batch
     */
    public function test_bulk_payroll_payout_is_atomic(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $emp1 = Employee::create(['name' => 'Emp One', 'base_salary' => 4000.00, 'status' => 'active']);
        $emp2 = Employee::create(['name' => 'Emp Two', 'base_salary' => 3500.00, 'status' => 'active']);

        $p1 = PayrollRecord::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $emp1->id,
            'payroll_number' => 'PAY-BULK-001',
            'month' => 12,
            'year' => 2026,
            'base_salary' => 4000.00,
            'net_salary' => 4000.00,
            'payment_status' => 'approved',
        ]);
        $p2 = PayrollRecord::create([
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $emp2->id,
            'payroll_number' => 'PAY-BULK-002',
            'month' => 12,
            'year' => 2026,
            'base_salary' => 3500.00,
            'net_salary' => 3500.00,
            'payment_status' => 'approved',
        ]);

        $safeBefore = (float) $this->safe1->fresh()->current_balance;

        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson('/api/payroll/pay-bulk', [
                'payroll_ids' => [$p1->id, $p2->id],
                'safe_id' => $this->safe1->id,
                'notes' => 'صرف جماعي اختباري',
            ]);

        $res->assertStatus(200)
            ->assertJsonPath('data.count', 2)
            ->assertJsonPath('data.total_net', 7500);

        $this->assertEquals('paid', $p1->fresh()->payment_status);
        $this->assertEquals('paid', $p2->fresh()->payment_status);
        $this->assertEquals($safeBefore - 7500.00, (float) $this->safe1->fresh()->current_balance);
    }

    /**
     * Test work shift template controls start time, grace period, and overtime threshold
     */
    public function test_work_shift_template_controls_late_grace_and_overtime(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $shiftRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/work-shifts', [
            'name_ar' => 'وردية مسائية',
            'start_time' => '14:00',
            'end_time' => '23:00',
            'grace_minutes' => 25,
            'overtime_after_hours' => 9,
            'is_active' => true,
        ]);
        $shiftRes->assertStatus(201);
        $shiftId = $shiftRes->json('data.id');

        $empRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employees', [
            'name' => 'Evening Cashier',
            'base_salary' => 6000.00,
            'work_shift_id' => $shiftId,
            'status' => 'active',
        ]);
        $empRes->assertStatus(201)->assertJsonPath('data.work_shift_id', $shiftId);
        $empId = $empRes->json('data.id');

        // 20 minutes after 14:00 is within grace_minutes (25) -> status remains present
        $inRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/attendance/clock-in', [
            'employee_id' => $empId,
            'date' => '2026-12-15',
            'clock_in' => '2026-12-15 14:20:00',
        ]);
        $inRes->assertStatus(200)
            ->assertJsonPath('data.late_minutes', 20)
            ->assertJsonPath('data.status', 'present');

        // 10 hours worked vs 9-hour overtime threshold -> 60 overtime minutes (not 120)
        $outRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/attendance/clock-out', [
            'employee_id' => $empId,
            'date' => '2026-12-15',
            'clock_out' => '2026-12-16 00:20:00',
        ]);
        $outRes->assertStatus(200);
        $this->assertEquals(10.0, (float) $outRes->json('data.work_hours'));
        $this->assertEquals(60, (int) $outRes->json('data.overtime_minutes'));
    }

    /**
     * Test approved unpaid leave marks attendance excused and deducts base_salary/30 in payroll without double counting
     */
    public function test_approved_unpaid_leave_marks_attendance_excused_and_deducts_payroll(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Leave Employee',
            'base_salary' => 6000.00, // daily rate = 200 EGP/day
            'status' => 'active',
        ]);

        // 3 days unpaid leave (2026-12-20 .. 2026-12-22)
        $leaveRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employee-leaves', [
            'employee_id' => $employee->id,
            'leave_type' => 'unpaid',
            'start_date' => '2026-12-20',
            'end_date' => '2026-12-22',
            'notes' => 'ظروف شخصية',
        ]);
        $leaveRes->assertStatus(201)->assertJsonPath('data.days_count', 3);
        $leaveId = $leaveRes->json('data.id');

        // Overlapping leave request must be rejected with 422
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/employee-leaves', [
            'employee_id' => $employee->id,
            'leave_type' => 'annual',
            'start_date' => '2026-12-21',
            'end_date' => '2026-12-23',
        ])->assertStatus(422);

        // Approve leave -> creates 3 excused attendance logs
        $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/employee-leaves/{$leaveId}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        $this->assertEquals(
            3,
            AttendanceLog::where('employee_id', $employee->id)->where('status', 'excused')->count()
        );

        // Generate payroll twice -> deducts 3 * 200 = 600 EGP cleanly without double-counting
        for ($i = 0; $i < 2; $i++) {
            $genRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/payroll/generate', [
                'month' => 12,
                'year' => 2026,
                'employee_ids' => [$employee->id],
            ]);
            $genRes->assertStatus(200);
            $payroll = $genRes->json('data.0');
            $this->assertEquals(3, (int) $payroll['unpaid_leave_days']);
            $this->assertEquals(600.00, (float) $payroll['unpaid_leave_deduction']);
            $this->assertEquals(5400.00, (float) $payroll['net_salary']);
        }
    }
}

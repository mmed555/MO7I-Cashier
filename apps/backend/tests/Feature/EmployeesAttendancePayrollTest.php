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
}

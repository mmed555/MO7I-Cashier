<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\JournalEntry;
use App\Models\PayrollRecord;
use App\Models\PriceQuotation;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\AccountingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FinancialIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private Tenant $otherTenant;
    private User $admin;
    private Safe $safe;
    private Employee $employee;
    private Supplier $supplier;
    private Warehouse $warehouse;
    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Financial Lock Store',
            'slug' => 'financial-lock-store',
            'currency' => 'SAR',
            'is_active' => true,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Other Store',
            'slug' => 'other-store-fin',
            'currency' => 'SAR',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->admin = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Finance Admin',
            'email' => 'fin-admin@example.test',
            'password' => bcrypt('StrongPass!234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SAFE-FIN-01',
            'name_ar' => 'الخزينة الرئيسية',
            'type' => 'main_safe',
            'opening_balance' => 10000.00,
            'current_balance' => 10000.00,
            'allow_overdraft' => false,
            'status' => 'active',
        ]);

        $this->employee = Employee::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'EMP-FIN-01',
            'name' => 'Ahmed Employee',
            'base_salary' => 5000.00,
            'status' => 'active',
        ]);

        $this->supplier = Supplier::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SUP-FIN-01',
            'name' => 'Primary Supplier',
            'opening_balance' => 2000.00,
            'current_balance' => 2000.00,
            'balance_type' => 'credit',
            'status' => 'active',
        ]);

        $this->warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-FIN-01',
            'name' => 'Main Warehouse',
        ]);

        $this->product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Test Item',
            'price' => 100.00,
            'selling_price' => 100.00,
            'purchase_price' => 60.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->product->id,
            'quantity' => 50,
        ]);

        Sanctum::actingAs($this->admin);
    }

    public function test_employee_advance_cannot_be_disbursed_or_approved_twice(): void
    {
        $advance = EmployeeAdvance::create([
            'tenant_id' => $this->tenant->id,
            'employee_id' => $this->employee->id,
            'safe_id' => $this->safe->id,
            'advance_number' => 'ADV-TEST-0001',
            'amount' => 1000.00,
            'deducted_amount' => 0.00,
            'remaining_amount' => 1000.00,
            'deduction_month' => '2027-01',
            'status' => 'pending',
            'request_date' => '2027-01-01',
        ]);

        $this->postJson("/api/employee-advances/{$advance->id}/approve")
            ->assertStatus(200);

        $this->postJson("/api/employee-advances/{$advance->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->postJson("/api/employee-advances/{$advance->id}/disburse", ['safe_id' => $this->safe->id])
            ->assertStatus(200);

        $this->assertEquals(9000.00, (float) $this->safe->fresh()->current_balance);

        // Replay disbursement must be rejected and NOT double-deduct the safe
        $this->postJson("/api/employee-advances/{$advance->id}/disburse", ['safe_id' => $this->safe->id])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertEquals(9000.00, (float) $this->safe->fresh()->current_balance);

        // Rejecting an already-disbursed advance must fail
        $this->postJson("/api/employee-advances/{$advance->id}/reject")
            ->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_payroll_record_cannot_be_paid_twice(): void
    {
        $record = PayrollRecord::create([
            'tenant_id' => $this->tenant->id,
            'employee_id' => $this->employee->id,
            'payroll_number' => 'PAY-202701-0001',
            'month' => 1,
            'year' => 2027,
            'base_salary' => 5000.00,
            'allowances' => 0.00,
            'overtime_amount' => 0.00,
            'deductions' => 0.00,
            'late_penalties' => 0.00,
            'advances_deducted' => 0.00,
            'net_salary' => 3000.00,
            'payment_status' => 'approved',
        ]);

        $this->postJson("/api/payroll/{$record->id}/pay", ['safe_id' => $this->safe->id])
            ->assertStatus(200);

        $this->assertEquals(7000.00, (float) $this->safe->fresh()->current_balance);

        // Replay payout must be rejected and NOT double-deduct the safe
        $this->postJson("/api/payroll/{$record->id}/pay", ['safe_id' => $this->safe->id])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertEquals(7000.00, (float) $this->safe->fresh()->current_balance);
    }

    public function test_quotation_cannot_be_converted_to_sales_invoice_twice(): void
    {
        $customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-FIN-01',
            'name' => 'Quotation Customer',
            'phone_1' => '0501112222',
        ]);

        $createRes = $this->postJson('/api/quotations', [
            'quote_number' => 'QUO-IDEMP-01',
            'customer_id' => $customer->id,
            'items' => [
                [
                    'product_id' => $this->product->id,
                    'product_name' => $this->product->name,
                    'quantity' => 2,
                    'unit_price' => 100.00,
                ],
            ],
        ])->assertStatus(201);

        $quotationId = (int) $createRes->json('data.id');

        $this->postJson("/api/quotations/{$quotationId}/convert")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->postJson("/api/quotations/{$quotationId}/convert")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSame(
            1,
            SalesInvoice::where('tenant_id', $this->tenant->id)
                ->where('source', 'PriceQuotation')
                ->count()
        );
    }

    public function test_supplier_payment_rejects_cross_tenant_ids_and_insufficient_balance(): void
    {
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $otherSupplier = Supplier::create([
            'tenant_id' => $this->otherTenant->id,
            'code' => 'SUP-OTHER',
            'name' => 'Foreign Supplier',
            'opening_balance' => 500,
            'current_balance' => 500,
            'balance_type' => 'credit',
            'status' => 'active',
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        // Cross-tenant supplier_id must fail validation without leaking existence
        $this->postJson('/api/purchases/payments', [
            'supplier_id' => $otherSupplier->id,
            'safe_id' => $this->safe->id,
            'amount' => 100,
            'payment_date' => '2027-01-01',
        ])->assertStatus(422);

        // Overdraft beyond balance must fail atomically
        $this->postJson('/api/purchases/payments', [
            'supplier_id' => $this->supplier->id,
            'safe_id' => $this->safe->id,
            'amount' => 999999,
            'payment_date' => '2027-01-01',
        ])->assertStatus(422);

        // Cross-tenant supplier_id on purchase return must also fail validation
        $this->postJson('/api/purchases/returns', [
            'supplier_id' => $otherSupplier->id,
            'warehouse_id' => $this->warehouse->id,
            'return_date' => '2027-01-01',
            'refund_method' => 'credit_balance',
            'items' => [
                [
                    'product_id' => $this->product->id,
                    'quantity' => 1,
                    'unit_price' => 50,
                ],
            ],
        ])->assertStatus(422);

        $this->assertEquals(10000.00, (float) $this->safe->fresh()->current_balance);
        $this->assertEquals(2000.00, (float) $this->supplier->fresh()->current_balance);
    }

    public function test_accounting_reverse_by_source_is_idempotent(): void
    {
        $cash = ChartOfAccount::create([
            'tenant_id' => $this->tenant->id,
            'code' => '1111',
            'name_ar' => 'النقدية بالخزينة',
            'type' => 'asset',
            'nature' => 'debit',
            'level' => 2,
            'is_leaf' => true,
            'current_balance' => 0.00,
            'is_active' => true,
        ]);

        $revenue = ChartOfAccount::create([
            'tenant_id' => $this->tenant->id,
            'code' => '4101',
            'name_ar' => 'إيرادات المبيعات',
            'type' => 'revenue',
            'nature' => 'credit',
            'level' => 2,
            'is_leaf' => true,
            'current_balance' => 0.00,
            'is_active' => true,
        ]);

        $accounting = app(AccountingService::class);
        $accounting->postEntry([
            'entry_date' => '2027-01-01',
            'type' => 'automated',
            'source_document_type' => 'TestDoc',
            'source_document_id' => 777,
            'lines' => [
                ['account_id' => $cash->id, 'debit' => 250.00, 'credit' => 0.00],
                ['account_id' => $revenue->id, 'debit' => 0.00, 'credit' => 250.00],
            ],
        ], $this->admin->id);

        $first = $accounting->reverseBySource('TestDoc', 777, 'Duplicate test', $this->admin->id);
        $second = $accounting->reverseBySource('TestDoc', 777, 'Duplicate test', $this->admin->id);

        $this->assertNotNull($first);
        $this->assertNull($second);
        $this->assertSame(
            1,
            JournalEntry::where('source_document_type', 'TestDocReversal')
                ->where('source_document_id', 777)
                ->count()
        );
        $this->assertEquals(0.00, (float) $cash->fresh()->current_balance);
        $this->assertEquals(0.00, (float) $revenue->fresh()->current_balance);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\Product;
use App\Models\PurchaseInvoice;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportEngineTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Al-Nasr Mega Store',
            'slug' => 'al-nasr-mega',
            'owner_name' => 'Mahmoud',
            'email' => 'mahmoud@nasr.eg',
            'phone' => '01011122233',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'name' => 'General Manager',
            'email' => 'admin@nasr.eg',
            'password' => bcrypt('password123'),
            'user_type' => 'admin',
            'tenant_id' => $this->tenant->id,
        ]);

        $this->app->instance('current_tenant_id', $this->tenant->id);

        // Seed basic operational data
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'المخزن الرئيسي',
            'code' => 'WH-MAIN',
            'status' => 'active',
        ]);

        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SAFE-01',
            'name_ar' => 'الخزينة الرئيسية',
            'type' => 'main_safe',
            'opening_balance' => 10000.00,
            'current_balance' => 25000.00,
            'status' => 'active',
        ]);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SUP-001',
            'name' => 'شركة النيل للتجارة والتوريدات',
            'current_balance' => 15000.00,
            'status' => 'active',
        ]);

        $productA = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'منتج متميز سريع الحركة',
            'barcode' => '622110000001',
            'purchase_price' => 50.00,
            'price' => 100.00,
            'stock_quantity' => 200,
            'min_stock_level' => 20,
        ]);

        $productB = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'منتج متوسط الحركة',
            'barcode' => '622110000002',
            'purchase_price' => 30.00,
            'price' => 60.00,
            'stock_quantity' => 50,
            'min_stock_level' => 10,
        ]);

        $customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-001',
            'name' => 'مستشفى السلام التخصصي',
            'phone_1' => '01099998888',
            'current_balance' => 8500.00,
            'credit_limit' => 50000.00,
            'loyalty_points' => 350,
        ]);

        // Create Sales Invoices with Items
        $invoice1 = SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-2026-001',
            'invoice_type' => 'pos_quick',
            'status' => 'completed',
            'payment_method' => 'cash',
            'cashier_id' => $this->user->id,
            'client_name' => 'عميل نقدي',
            'subtotal' => 2000.00,
            'discount_amount' => 100.00,
            'tax_amount' => 266.00,
            'delivery_fee' => 0.00,
            'total_net' => 2166.00,
            'total_cost' => 1000.00,
            'total_profit' => 1166.00,
        ]);

        SalesInvoiceItem::create([
            'invoice_id' => $invoice1->id,
            'product_id' => $productA->id,
            'product_name' => $productA->name,
            'quantity' => 20,
            'cost_price' => 50.00,
            'unit_price' => 100.00,
            'total_price' => 2000.00,
            'profit_amount' => 1000.00,
        ]);

        // Purchase Invoice
        PurchaseInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_number' => 'PO-2026-001',
            'supplier_id' => $supplier->id,
            'warehouse_id' => $warehouse->id,
            'safe_id' => $safe->id,
            'invoice_date' => Carbon::now()->toDateString(),
            'subtotal' => 10000.00,
            'total_amount' => 10000.00,
            'paid_amount' => 4000.00,
            'remaining_amount' => 6000.00,
            'payment_status' => 'partial',
        ]);

        // Expense Category & Expense
        $category = \App\Models\ExpenseCategory::create([
            'code' => 'CAT-01',
            'name_ar' => 'مصروفات تشغيلية ونثرية',
            'is_active' => true,
        ]);

        Expense::create([
            'expense_number' => 'EXP-2026-001',
            'safe_id' => $safe->id,
            'category_id' => $category->id,
            'cost_center_name' => 'الفرع الرئيسي',
            'net_amount' => 750.00,
            'total_amount' => 750.00,
            'recipient_name' => 'صيانة التكييفات',
        ]);
    }

    public function test_sales_report_returns_accurate_metrics()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/sales');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'summary' => [
                        'total_invoices_count',
                        'total_gross_sales',
                        'total_net_sales',
                        'total_cogs',
                        'total_gross_profit',
                        'gross_profit_margin_percent',
                    ],
                    'payment_methods_breakdown',
                    'cashier_performance',
                    'hourly_trend',
                    'top_products',
                ],
            ]);

        $data = $response->json('data.summary');
        $this->assertEquals(1, $data['total_invoices_count']);
        $this->assertEquals(2000.00, $data['total_gross_sales']);
        $this->assertEquals(2166.00, $data['total_net_sales']);
        $this->assertEquals(1166.00, $data['total_gross_profit']);
    }

    public function test_purchases_report_returns_accurate_metrics()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/purchases');

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        $summary = $response->json('data.summary');
        $this->assertEquals(1, $summary['total_purchase_invoices']);
        $this->assertEquals(10000, $summary['total_purchase_amount']);
        $this->assertEquals(4000, $summary['total_paid_amount']);
        $this->assertEquals(6000, $summary['total_remaining_amount']);
    }

    public function test_inventory_report_performs_abc_velocity_classification()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/inventory');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'summary' => [
                        'total_products_count',
                        'total_inventory_cost_value',
                        'total_inventory_retail_value',
                        'class_a_count',
                    ],
                    'warehouse_breakdown',
                    'items',
                ],
            ]);

        $items = $response->json('data.items');
        $this->assertNotEmpty($items);
        $topItem = $items[0];
        $this->assertEquals('A', $topItem['abc_class']);
        $this->assertEquals('منتج متميز سريع الحركة', $topItem['product_name']);
    }

    public function test_treasury_report_returns_safes_and_expenses()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/treasury');

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertEquals(25000, $response->json('data.summary.total_safes_balance'));
        $this->assertEquals(750, $response->json('data.summary.total_expenses'));
    }

    public function test_customers_report_returns_debt_aging()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/customers');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'aging_analysis' => [
                        'current_0_30',
                        'aging_31_60',
                        'aging_61_90',
                        'over_90',
                    ],
                    'top_debtors',
                ],
            ]);

        $this->assertEquals(8500, $response->json('data.summary.total_receivables_balance'));
    }

    public function test_pnl_statement_computes_margins_and_net_profit()
    {
        $response = $this->actingAs($this->user)->getJson('/api/reports/pnl');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'revenues' => [
                        'gross_sales',
                        'net_sales',
                        'total_revenues',
                    ],
                    'cogs' => [
                        'cogs_amount',
                    ],
                    'gross_profit' => [
                        'amount',
                        'margin_percent',
                    ],
                    'operating_expenses' => [
                        'total_operating_expenses',
                    ],
                    'net_profit' => [
                        'amount',
                        'margin_percent',
                    ],
                    'monthly_trend',
                ],
            ]);

        $data = $response->json('data');
        $this->assertEquals(2000.00, $data['revenues']['gross_sales']);
        $this->assertEquals(1000.00, $data['cogs']['cogs_amount']);
        $this->assertEquals(1000.00, $data['gross_profit']['amount']);
        $this->assertEquals(50.00, $data['gross_profit']['margin_percent']);
        $this->assertEquals(750.00, $data['operating_expenses']['total_operating_expenses']);
        $this->assertEquals(250.00, $data['net_profit']['amount']); // 1000 - 750 = 250
    }

    public function test_universal_export_generates_valid_csv_stream()
    {
        $response = $this->actingAs($this->user)->get('/api/reports/export?suite=sales');

        $response->assertStatus(200);
        $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('attachment; filename="report_sales_', $response->headers->get('Content-Disposition'));
    }
}

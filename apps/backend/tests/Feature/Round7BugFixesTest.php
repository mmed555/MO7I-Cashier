<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashierShift;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SalesReturnsInvoice;
use App\Models\SalesReturnItem;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantProvisioningService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\NovaChatTestHelpers;
use Tests\TestCase;

class Round7BugFixesTest extends TestCase
{
    use NovaChatTestHelpers;
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $ownerA;
    private User $ownerB;

    protected function setUp(): void
    {
        parent::setUp();

        $basicPlan = SubscriptionPlan::create([
            'name' => 'الباقة الأساسية',
            'slug' => 'basic',
            'monthly_price' => 99,
            'yearly_price' => 990,
            'currency' => 'SAR',
            'trial_days' => 14,
            'max_products' => 500,
            'max_employees' => 5,
            'max_branches' => 1,
            'max_warehouses' => 2,
            'max_invoices' => 1000,
            'max_devices' => 2,
            'sort_order' => 1,
            'is_active' => true,
        ]);

        $provisioner = app(TenantProvisioningService::class);
        $this->tenantA = $provisioner->provision([
            'name' => 'متجر الرياض الأول',
            'slug' => 'store-a-r7',
            'owner_name' => 'مالك أ',
            'owner_email' => 'owner-a-r7@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'general',
            'plan_id' => $basicPlan->id,
        ]);

        $this->tenantB = $provisioner->provision([
            'name' => 'متجر اختبار MUQTARIN 7',
            'slug' => 'store-b-r7',
            'owner_name' => 'مالك ب',
            'owner_email' => 'owner-b-r7@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'general',
            'plan_id' => $basicPlan->id,
        ]);

        $this->ownerA = User::where('email', 'owner-a-r7@muqtaren.test')->firstOrFail();
        $this->ownerB = User::where('email', 'owner-b-r7@muqtaren.test')->firstOrFail();
    }

    private function asTenantA(): self
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => $this->tenantA->id]);
        return $this->actingAs($this->ownerA, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantA->id]);
    }

    private function asTenantB(): self
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => $this->tenantB->id]);
        return $this->actingAs($this->ownerB, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id]);
    }

    public function test_r7_2_cash_return_deducts_pos_drawer_even_when_balance_goes_negative(): void
    {
        app()->instance('current_tenant_id', $this->tenantB->id);

        $product = Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'منتج اختبار 7',
            'price' => 12.00,
            'selling_price' => 12.00,
            'purchase_price' => 8.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        $posDrawer = Safe::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->where('type', 'pos_drawer')
            ->firstOrFail();

        $expenseCategory = ExpenseCategory::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->first();
        if (!$expenseCategory) {
            $expenseCategory = ExpenseCategory::create([
                'tenant_id' => $this->tenantB->id,
                'name_ar' => 'مصروفات عمومية ونثرية',
                'code' => 'EXP-GEN',
                'is_active' => true,
            ]);
        }

        // 1. Cash sale for 12.00 SAR (drawer -> 12.00)
        $saleRes = $this->asTenantB()->postJson('/api/sales/invoices', [
            'payment_method' => 'cash',
            'paid_amount' => 12.00,
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 12.00],
            ],
        ]);
        $saleRes->assertCreated();
        $invoiceId = $saleRes->json('data.id');
        $this->assertEquals(12.00, (float) $posDrawer->fresh()->current_balance);

        // 2. Expense of 5.00 SAR from POS drawer (drawer -> 7.00)
        $expRes = $this->asTenantB()->postJson('/api/treasury/expenses', [
            'safe_id' => $posDrawer->id,
            'category_id' => $expenseCategory->id,
            'net_amount' => 5.00,
            'recipient_name' => 'مصروف اختبار 7',
        ]);
        $expRes->assertCreated();
        $this->assertEquals(7.00, (float) $posDrawer->fresh()->current_balance);

        // 3. Cash return of 12.00 SAR (drawer MUST become -5.00)
        $retRes = $this->asTenantB()->postJson('/api/sales/returns', [
            'original_invoice_id' => $invoiceId,
            'refund_method' => 'cash',
            'safe_id' => $posDrawer->id,
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
            ],
        ]);
        $retRes->assertCreated();

        $this->assertEquals(-5.00, round((float) $posDrawer->fresh()->current_balance, 2));
        $this->assertDatabaseHas('safe_transactions', [
            'tenant_id' => $this->tenantB->id,
            'safe_id' => $posDrawer->id,
            'transaction_type' => 'sales_return_cash',
            'type' => 'credit',
            'amount' => 12.00,
            'balance_after' => -5.00,
        ]);
    }

    public function test_r7_3_report_engine_uses_consistent_net_of_vat_profit_across_summary_top_products_and_pnl(): void
    {
        app()->instance('current_tenant_id', $this->tenantB->id);

        $product = Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'منتج ضريبي شامل',
            'price' => 12.00,
            'selling_price' => 12.00,
            'purchase_price' => 8.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        // 15% VAT inclusive sale: 12.00 gross -> 10.43 net -> 1.57 tax -> 8.00 cost -> 2.43 net-of-VAT profit
        $saleRes = $this->asTenantB()->postJson('/api/sales/invoices', [
            'payment_method' => 'cash',
            'paid_amount' => 12.00,
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 12.00],
            ],
        ]);
        $saleRes->assertCreated();

        $salesReport = $this->asTenantB()->getJson('/api/reports/sales');
        $salesReport->assertOk();

        $summaryProfit = (float) $salesReport->json('data.summary.total_gross_profit');
        $topProducts = $salesReport->json('data.top_products');
        $this->assertNotEmpty($topProducts);
        $topProductProfit = (float) $topProducts[0]['profit'];

        $this->assertEquals(2.43, $summaryProfit);
        $this->assertEquals($summaryProfit, $topProductProfit);

        $pnlReport = $this->asTenantB()->getJson('/api/reports/pnl');
        $pnlReport->assertOk();

        $pnlGrossProfit = (float) $pnlReport->json('data.gross_profit.amount');
        $pnlNetProfit = (float) $pnlReport->json('data.net_profit.amount');
        $monthlyTrend = $pnlReport->json('data.monthly_trend');
        $currentMonth = end($monthlyTrend);

        $this->assertEquals(2.43, $pnlGrossProfit);
        $this->assertEquals(2.43, $pnlNetProfit);
        $this->assertEquals(10.43, (float) $currentMonth['revenue']);
        $this->assertEquals(2.43, (float) $currentMonth['net_profit']);
    }

    public function test_r7_5_shift_numbers_and_auto_product_sku_are_scoped_per_tenant(): void
    {
        // Seed 5 shifts and 3 products on Tenant A first
        app()->instance('current_tenant_id', $this->tenantA->id);
        for ($i = 1; $i <= 5; $i++) {
            CashierShift::create([
                'tenant_id' => $this->tenantA->id,
                'shift_number' => "SHIFT-A-{$i}",
                'user_id' => $this->ownerA->id,
                'cashier_name' => 'كاشير أ',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 0,
                'status' => 'closed',
                'opened_at' => now()->subDays(6 - $i),
                'closed_at' => now()->subDays(6 - $i)->addHours(4),
            ]);
        }
        for ($i = 1; $i <= 3; $i++) {
            $this->asTenantA()->postJson('/api/products', [
                'name' => "منتج أ {$i}",
                'selling_price' => 10,
                'purchase_price' => 5,
                'stock_quantity' => 10,
            ])->assertCreated();
        }

        // Now Tenant B opens its first shift and creates its first product
        $shiftRes = $this->asTenantB()->getJson('/api/sales/shifts/current');
        $shiftRes->assertOk();
        $this->assertSame(1, (int) $shiftRes->json('data.tenant_shift_number'));
        $this->assertSame(1, (int) $shiftRes->json('data.shift.tenant_shift_number'));

        $prodRes = $this->asTenantB()->postJson('/api/products', [
            'name' => 'أول منتج للعميل ب',
            'selling_price' => 12,
            'purchase_price' => 8,
            'stock_quantity' => 50,
        ]);
        $prodRes->assertCreated();
        $this->assertSame('PRD-0001', $prodRes->json('data.sku'));

        $prodRes2 = $this->asTenantB()->postJson('/api/products', [
            'name' => 'ثاني منتج للعميل ب',
            'selling_price' => 15,
            'purchase_price' => 10,
            'stock_quantity' => 20,
        ]);
        $prodRes2->assertCreated();
        $this->assertSame('PRD-0002', $prodRes2->json('data.sku'));
    }

    public function test_r7_9_nova_ai_sales_summary_deducts_returned_profit(): void
    {
        app()->instance('current_tenant_id', $this->tenantB->id);

        $product = Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'منتج مرتجع كامل',
            'price' => 12.00,
            'selling_price' => 12.00,
            'purchase_price' => 8.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        // Create sale 12.00 (profit = 2.43 net of VAT)
        $saleRes = $this->asTenantB()->postJson('/api/sales/invoices', [
            'payment_method' => 'cash',
            'paid_amount' => 12.00,
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 12.00],
            ],
        ]);
        $saleRes->assertCreated();
        $invoiceId = $saleRes->json('data.id');

        // Full return 12.00
        $retRes = $this->asTenantB()->postJson('/api/sales/returns', [
            'original_invoice_id' => $invoiceId,
            'refund_method' => 'cash',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
            ],
        ]);
        $retRes->assertCreated();

        $this->enableNovaAiForTenant($this->tenantB);
        $this->seedPlatformNovaProvider();
        $this->fakeNovaSalesSummaryChat('صافي المبيعات والأرباح اليوم: 0.00');

        $novaRes = $this->asTenantB()->postJson('/api/nova/chat', [
            'prompt' => 'مبيعات وأرباح اليوم',
        ]);
        $novaRes->assertOk();

        $this->assertEquals(0.00, (float) $novaRes->json('data.widget_data.net_sales'));
        $this->assertEquals(0.00, (float) $novaRes->json('data.widget_data.profit'));
        $this->assertStringContainsString('0.00', (string) $novaRes->json('data.response_text'));
    }
}

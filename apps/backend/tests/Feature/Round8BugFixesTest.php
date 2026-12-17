<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashierShift;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\NovaChatTestHelpers;
use Tests\TestCase;

/**
 * QA Round 8 regression suite (R8-1, R8-3, R8-7, R8-8).
 */
class Round8BugFixesTest extends TestCase
{
    use NovaChatTestHelpers;
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $ownerB;

    protected function setUp(): void
    {
        parent::setUp();

        $plan = SubscriptionPlan::create([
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
            'slug' => 'store-a-r8',
            'owner_name' => 'مالك أ',
            'owner_email' => 'owner-a-r8@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'general',
            'plan_id' => $plan->id,
        ]);
        $this->tenantB = $provisioner->provision([
            'name' => 'متجر اختبار MUQTARIN 8',
            'slug' => 'store-b-r8',
            'owner_name' => 'مالك ب',
            'owner_email' => 'owner-b-r8@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'general',
            'plan_id' => $plan->id,
        ]);

        $this->ownerB = User::where('email', 'owner-b-r8@muqtaren.test')->firstOrFail();
    }

    private function asTenantB(): self
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => $this->tenantB->id]);
        return $this->actingAs($this->ownerB, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id]);
    }

    /**
     * Sale 12.00 (15% VAT inclusive, cost 8.00) + expense 5.00 + full cash return 12.00,
     * leaving the POS drawer at -5.00. Returns [drawer, invoiceId, product].
     */
    private function seedSaleExpenseAndFullReturn(): array
    {
        app()->instance('current_tenant_id', $this->tenantB->id);

        $product = Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'منتج الجولة الثامنة',
            'price' => 12.00,
            'selling_price' => 12.00,
            'purchase_price' => 8.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        $drawer = Safe::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->where('type', 'pos_drawer')
            ->firstOrFail();

        $category = ExpenseCategory::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->orderBy('id')
            ->firstOrFail();

        $sale = $this->asTenantB()->postJson('/api/sales/invoices', [
            'payment_method' => 'cash',
            'paid_amount' => 12.00,
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 12.00]],
        ]);
        $sale->assertCreated();
        $invoiceId = $sale->json('data.id');

        $this->asTenantB()->postJson('/api/treasury/expenses', [
            'safe_id' => $drawer->id,
            'category_id' => $category->id,
            'net_amount' => 5.00,
            'recipient_name' => 'مصروف الجولة الثامنة',
        ])->assertCreated();

        $this->asTenantB()->postJson('/api/sales/returns', [
            'original_invoice_id' => $invoiceId,
            'refund_method' => 'cash',
            'safe_id' => $drawer->id,
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'condition' => 'good']],
        ])->assertCreated();

        $this->assertEquals(-5.00, round((float) $drawer->fresh()->current_balance, 2));

        return [$drawer, $invoiceId, $product, $category];
    }

    public function test_r8_1_sales_report_nets_full_return_out_of_sales_cogs_and_profit(): void
    {
        $this->seedSaleExpenseAndFullReturn();

        $res = $this->asTenantB()->getJson('/api/reports/sales');
        $res->assertOk();

        $this->assertEquals(0.00, (float) $res->json('data.summary.total_net_sales'));
        $this->assertEquals(0.00, (float) $res->json('data.summary.total_cogs'));
        $this->assertEquals(0.00, (float) $res->json('data.summary.total_gross_profit'));

        foreach ($res->json('data.top_products') as $row) {
            $this->assertEquals(0.00, (float) $row['profit'], 'returned product must not keep its profit');
            $this->assertEquals(0.00, (float) $row['quantity_sold']);
        }
    }

    public function test_r8_1_pnl_agrees_with_sales_report_and_uses_real_expense_categories(): void
    {
        [, , , $category] = $this->seedSaleExpenseAndFullReturn();

        // Drawer count variance is an audit figure, never P&L income.
        CashierShift::create([
            'tenant_id' => $this->tenantB->id,
            'shift_number' => 'SHIFT-R8-VAR',
            'user_id' => $this->ownerB->id,
            'cashier_name' => 'كاشير',
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 0,
            'status' => 'closed',
            'opened_at' => now()->subHour(),
            'closed_at' => now(),
            'cash_variance' => 5.50,
        ]);

        $pnl = $this->asTenantB()->getJson('/api/reports/pnl');
        $pnl->assertOk();

        $this->assertEquals(0.00, (float) $pnl->json('data.revenues.net_sales'));
        $this->assertEquals(0.00, (float) $pnl->json('data.cogs.cogs_amount'));
        $this->assertEquals(0.00, (float) $pnl->json('data.gross_profit.amount'));
        $this->assertEquals(-5.00, (float) $pnl->json('data.net_profit.amount'));
        $this->assertEquals(5.50, (float) $pnl->json('data.taxes_and_adjustments.safe_discrepancies'));

        $trend = $pnl->json('data.monthly_trend');
        $current = end($trend);
        $this->assertEquals(0.00, (float) $current['revenue']);
        $this->assertEquals(0.00, (float) $current['cogs']);
        $this->assertEquals(-5.00, (float) $current['net_profit']);

        // Expense must appear under its real category, not a fabricated 40/20/40 split.
        $categories = $pnl->json('data.operating_expenses.expense_categories');
        $this->assertCount(1, $categories);
        $this->assertSame($category->name_ar, $categories[0]['name']);
        $this->assertEquals(5.00, (float) $categories[0]['amount']);
        $this->assertArrayNotHasKey('administrative_expenses', $pnl->json('data.operating_expenses'));
        $this->assertArrayNotHasKey('marketing_and_promotions', $pnl->json('data.operating_expenses'));
        $this->assertArrayNotHasKey('petty_cash_expenses', $pnl->json('data.operating_expenses'));
    }

    public function test_r8_3_closing_shift_with_zero_count_settles_negative_drawer_to_zero(): void
    {
        [$drawer] = $this->seedSaleExpenseAndFullReturn();

        $shift = CashierShift::create([
            'tenant_id' => $this->tenantB->id,
            'shift_number' => 'SHIFT-R8-ZERO',
            'user_id' => $this->ownerB->id,
            'cashier_name' => 'كاشير',
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 0,
            'status' => 'active',
            'opened_at' => now()->subHour(),
        ]);

        $res = $this->asTenantB()->postJson('/api/treasury/shifts/close-reconciliation', [
            'shift_id' => $shift->id,
            'safe_id' => $drawer->id,
            'denominations' => [['value' => 100, 'count' => 0]],
        ]);
        $res->assertOk();

        $this->assertEquals(5.00, (float) $res->json('data.variance'));
        $this->assertEquals(0.00, round((float) $drawer->fresh()->current_balance, 2));
        $this->assertDatabaseHas('safe_transactions', [
            'tenant_id' => $this->tenantB->id,
            'safe_id' => $drawer->id,
            'shift_id' => $shift->id,
            'transaction_type' => 'shift_surplus',
            'balance_before' => -5.00,
            'balance_after' => 0.00,
        ]);
    }

    public function test_r8_7_nova_ai_collected_amount_is_net_of_full_return(): void
    {
        $this->seedSaleExpenseAndFullReturn();

        $this->enableNovaAiForTenant($this->tenantB);
        $this->seedPlatformNovaProvider();
        $this->fakeNovaSalesSummaryChat('ملخص اليوم جاهز.');

        $nova = $this->asTenantB()->postJson('/api/nova/chat', ['prompt' => 'مبيعات وأرباح اليوم']);
        $nova->assertOk();

        $this->assertEquals(0.00, (float) $nova->json('data.widget_data.paid_amount'));
    }

    public function test_r8_8_first_product_category_of_a_tenant_gets_cat_001(): void
    {
        // Tenant A burns global ids first so tenant B's first row cannot be id 1.
        app()->instance('current_tenant_id', $this->tenantA->id);
        \App\Models\ProductCategory::create(['tenant_id' => $this->tenantA->id, 'name' => 'أ1', 'slug' => 'a1']);
        \App\Models\ProductCategory::create(['tenant_id' => $this->tenantA->id, 'name' => 'أ2', 'slug' => 'a2']);

        $first = $this->asTenantB()->postJson('/api/product-categories', ['name' => 'أول تصنيف']);
        $first->assertCreated();
        $this->assertSame('CAT-001', $first->json('data.code'));

        $second = $this->asTenantB()->postJson('/api/product-categories', ['name' => 'ثاني تصنيف']);
        $second->assertCreated();
        $this->assertSame('CAT-002', $second->json('data.code'));

        // Legacy rows without a stored code are numbered per tenant on read.
        app()->instance('current_tenant_id', $this->tenantB->id);
        \App\Models\ProductCategory::withoutGlobalScopes()->where('tenant_id', $this->tenantB->id)->update(['code' => null]);

        $list = $this->asTenantB()->getJson('/api/product-categories');
        $list->assertOk();
        $codes = collect($list->json('data'))->pluck('code')->all();
        $this->assertSame(['CAT-001', 'CAT-002'], $codes);
    }
}

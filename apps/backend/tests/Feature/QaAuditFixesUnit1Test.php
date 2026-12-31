<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\JournalEntry;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Safe;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\EnsureTenantDefaultsService;
use App\Services\TenantProvisioningService;
use App\Support\CurrencyHelper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class QaAuditFixesUnit1Test extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $ownerA;
    private User $ownerB;
    private SubscriptionPlan $basicPlan;
    private SubscriptionPlan $proPlan;

    protected function setUp(): void
    {
        parent::setUp();

        $this->basicPlan = SubscriptionPlan::create([
            'name' => 'الباقة الأساسية',
            'slug' => 'basic',
            'monthly_price' => 149,
            'yearly_price' => 1490,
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

        $this->proPlan = SubscriptionPlan::create([
            'name' => 'باقة النمو',
            'slug' => 'pro',
            'monthly_price' => 299,
            'yearly_price' => 2990,
            'currency' => 'SAR',
            'trial_days' => 14,
            'max_products' => 5000,
            'max_employees' => 25,
            'max_branches' => 5,
            'max_warehouses' => 10,
            'max_invoices' => 10000,
            'max_devices' => 10,
            'sort_order' => 2,
            'is_active' => true,
        ]);

        $provisioner = app(TenantProvisioningService::class);
        $this->tenantA = $provisioner->provision([
            'name' => 'متجر الرياض',
            'slug' => 'riyadh-store',
            'owner_name' => 'أحمد الرياض',
            'owner_email' => 'owner-a@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'supermarket',
            'plan_id' => $this->basicPlan->id,
        ]);

        $this->tenantB = $provisioner->provision([
            'name' => 'متجر جدة',
            'slug' => 'jeddah-store',
            'owner_name' => 'سالم جدة',
            'owner_email' => 'owner-b@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'EGP',
            'business_type' => 'pharmacy',
            'plan_id' => $this->basicPlan->id,
        ]);

        $this->ownerA = User::where('email', 'owner-a@muqtaren.test')->firstOrFail();
        $this->ownerB = User::where('email', 'owner-b@muqtaren.test')->firstOrFail();
    }

    private function asTenantA(): self
    {
        return $this->actingAs($this->ownerA, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantA->id]);
    }

    private function asTenantB(): self
    {
        return $this->actingAs($this->ownerB, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id]);
    }

    public function test_currency_helper_symbols_and_defaults(): void
    {
        $this->assertSame('ر.س', CurrencyHelper::symbol($this->tenantA));
        $this->assertSame('ج.م', CurrencyHelper::symbol($this->tenantB));
        $this->assertSame('ر.س', CurrencyHelper::symbol(null));
    }

    public function test_tenant_isolation_across_core_modules(): void
    {
        app()->instance('current_tenant_id', $this->tenantA->id);

        Customer::create([
            'tenant_id' => $this->tenantA->id,
            'code' => 'CUS-A-1',
            'name' => 'عميل خاص بالرياض',
            'phone_1' => '0501111111',
        ]);
        Supplier::create([
            'tenant_id' => $this->tenantA->id,
            'code' => 'SUP-A-1',
            'name' => 'مورد الرياض المعتمد',
        ]);
        Employee::create([
            'tenant_id' => $this->tenantA->id,
            'code' => 'EMP-A-1',
            'name' => 'موظف الرياض',
            'base_salary' => 4000,
        ]);
        $prodA = Product::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'قهوة مختصة الرياض',
            'price' => 45,
            'selling_price' => 45,
            'purchase_price' => 25,
            'stock_quantity' => 30,
        ]);

        // Tenant B must not see any of Tenant A's data
        $this->asTenantB()->getJson('/api/customers')
            ->assertOk()
            ->assertJsonMissing(['name' => 'عميل خاص بالرياض']);

        $this->asTenantB()->getJson('/api/suppliers')
            ->assertOk()
            ->assertJsonMissing(['name' => 'مورد الرياض المعتمد']);

        $this->asTenantB()->getJson('/api/employees')
            ->assertOk()
            ->assertJsonMissing(['name' => 'موظف الرياض']);

        $this->asTenantB()->getJson('/api/products')
            ->assertOk()
            ->assertJsonMissing(['name' => 'قهوة مختصة الرياض']);

        // Tenant B cannot fetch or update Tenant A's product
        $this->asTenantB()->getJson("/api/products/{$prodA->id}")->assertNotFound();
        $this->asTenantB()->putJson("/api/products/{$prodA->id}", ['name' => 'hacked'])->assertNotFound();
    }

    public function test_product_crud_categories_sku_and_movements(): void
    {
        $catRes = $this->asTenantA()->postJson('/api/product-categories', [
            'name' => 'المشروبات الساخنة',
            'name_en' => 'Hot Drinks',
        ]);
        $catRes->assertCreated();
        $categoryId = $catRes->json('data.id');
        $this->assertNotNull($categoryId);

        $createRes = $this->asTenantA()->postJson('/api/products', [
            'name' => 'شاي أخضر فاخر',
            'category_id' => $categoryId,
            'selling_price' => 25.00,
            'purchase_price' => 15.00,
            'stock_quantity' => 20,
            'min_stock_level' => 5,
            'brand' => 'النخبة',
        ]);
        $createRes->assertCreated();
        $productId = $createRes->json('data.id');
        $this->assertStringStartsWith('PRD-', (string) $createRes->json('data.sku'));

        // Update product
        $this->asTenantA()->putJson("/api/products/{$productId}", [
            'selling_price' => 29.50,
            'brand' => 'النخبة الذهبية',
        ])->assertOk()->assertJsonPath('data.selling_price', 29.5);

        // Verify opening stock movement recorded
        $movRes = $this->asTenantA()->getJson("/api/products/{$productId}/movements");
        $movRes->assertOk();
        $this->assertNotEmpty($movRes->json('data.data'));

        // Update & Delete category
        $this->asTenantA()->putJson("/api/product-categories/{$categoryId}", [
            'name' => 'مشروبات مميزة',
        ])->assertOk();

        $this->assertSame('مشروبات مميزة', Product::withoutGlobalScopes()->find($productId)?->category);

        // Delete product
        $this->asTenantA()->deleteJson("/api/products/{$productId}")->assertOk();
        $this->asTenantA()->getJson("/api/products/{$productId}")->assertNotFound();
    }

    public function test_passive_shift_per_tenant_numbering_sale_cogs_journal_void_and_return(): void
    {
        // Passive shift check must NOT auto-open a shift
        $passiveRes = $this->asTenantA()->getJson('/api/sales/shifts/current?passive=1');
        $passiveRes->assertOk()
            ->assertJsonPath('data.shift', null)
            ->assertJsonPath('data.tenant_shift_number', null);

        // Regular shift check opens shift #1 for Tenant A
        $openResA = $this->asTenantA()->getJson('/api/sales/shifts/current');
        $openResA->assertOk()->assertJsonPath('data.tenant_shift_number', 1);

        // Tenant B also starts with tenant_shift_number = 1
        $openResB = $this->asTenantB()->getJson('/api/sales/shifts/current');
        $openResB->assertOk()->assertJsonPath('data.tenant_shift_number', 1);

        app()->instance('current_tenant_id', $this->tenantA->id);
        EnsureTenantDefaultsService::ensure($this->tenantA, $this->ownerA);

        $product = Product::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'مياه معدنية 330 مل',
            'barcode' => '6281000001234',
            'price' => 20.00,
            'selling_price' => 20.00,
            'purchase_price' => 11.00,
            'stock_quantity' => 50,
        ]);

        // Price check uses real stock & tenant VAT without fake discounts
        $priceCheckRes = $this->asTenantA()->getJson('/api/sales/price-check/6281000001234');
        $priceCheckRes->assertOk()
            ->assertJsonPath('data.name', 'مياه معدنية 330 مل')
            ->assertJsonPath('data.stock_quantity', 50)
            ->assertJsonPath('data.active_discount', 0);

        // Create sale of 4 units
        $saleRes = $this->asTenantA()->postJson('/api/sales/invoices', [
            'invoice_type' => 'takeaway',
            'payment_method' => 'cash',
            'paid_amount' => 100,
            'items' => [
                ['product_id' => $product->id, 'quantity' => 4, 'unit_price' => 20.00],
            ],
        ]);
        $saleRes->assertCreated();
        $invoiceId = $saleRes->json('data.id');
        $this->assertEquals(44.00, (float) $saleRes->json('data.total_cost'));
        $this->assertSame(46.0, (float) Product::withoutGlobalScopes()->find($product->id)->stock_quantity);

        // Balanced journal entry posted for this invoice
        $journal = JournalEntry::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantA->id)
            ->where('source_document_type', 'SalesInvoice')
            ->where('source_document_id', $invoiceId)
            ->first();
        $this->assertNotNull($journal);
        $this->assertEquals($journal->total_debit, $journal->total_credit);

        // Partial return of 1 unit with client_credit? Let's test cash return of 1 unit
        $retRes = $this->asTenantA()->postJson('/api/sales/returns', [
            'original_invoice_id' => $invoiceId,
            'refund_method' => 'cash',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
            ],
        ]);
        $retRes->assertCreated();
        $this->assertSame(47.0, (float) Product::withoutGlobalScopes()->find($product->id)->stock_quantity);
        $this->assertSame('partially_returned', $this->asTenantA()->getJson("/api/sales/invoices/{$invoiceId}")->json('data.status'));

        // Void remaining invoice (restores remaining stock: 4 - 1 = 3 => 50)
        $voidRes = $this->asTenantA()->postJson("/api/sales/invoices/{$invoiceId}/void", ['reason' => 'إلغاء تجريبي']);
        $voidRes->assertOk()->assertJsonPath('data.status', 'voided');
        $this->assertSame(50.0, (float) Product::withoutGlobalScopes()->find($product->id)->stock_quantity);
    }

    public function test_password_reset_flow(): void
    {
        $forgot = $this->postJson('/api/auth/forgot-password', [
            'email' => 'owner-a@muqtaren.test',
        ]);
        $forgot->assertOk();

        $row = DB::table('password_reset_tokens')->where('email', 'owner-a@muqtaren.test')->first();
        $this->assertNotNull($row);

        // Write a known token hash to simulate clicking the emailed link
        $plainToken = 'test-reset-token-12345';
        DB::table('password_reset_tokens')->where('email', 'owner-a@muqtaren.test')->update([
            'token' => Hash::make($plainToken),
            'created_at' => now(),
        ]);

        $reset = $this->postJson('/api/auth/reset-password', [
            'email' => 'owner-a@muqtaren.test',
            'token' => $plainToken,
            'password' => 'NewSecret123!',
            'password_confirmation' => 'NewSecret123!',
        ]);
        $reset->assertOk();

        $this->ownerA->refresh();
        $this->assertTrue(Hash::check('NewSecret123!', $this->ownerA->password));
        $this->assertNull(DB::table('password_reset_tokens')->where('email', 'owner-a@muqtaren.test')->first());
    }

    public function test_public_storefront_is_tenant_isolated_and_creates_order(): void
    {
        // Unconfigured request without tenant returns 404 (never leaks Tenant 1 data)
        $this->getJson('/api/public/storefront')->assertNotFound();

        Product::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'منتج واجهة الرياض',
            'price' => 30,
            'selling_price' => 30,
            'purchase_price' => 20,
            'stock_quantity' => 15,
        ]);

        Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'منتج واجهة جدة',
            'price' => 50,
            'selling_price' => 50,
            'purchase_price' => 35,
            'stock_quantity' => 10,
        ]);

        $storeRes = $this->getJson('/api/public/storefront?tenant=riyadh-store');
        $storeRes->assertOk()
            ->assertJsonPath('data.store.slug', 'riyadh-store')
            ->assertJsonPath('data.store.currency', 'SAR')
            ->assertJsonFragment(['name' => 'منتج واجهة الرياض'])
            ->assertJsonMissing(['name' => 'منتج واجهة جدة']);

        $prodA = Product::withoutGlobalScopes()->where('tenant_id', $this->tenantA->id)->firstOrFail();

        $orderRes = $this->postJson('/api/public/storefront/orders?tenant=riyadh-store', [
            'customer_name' => 'خالد الزبون',
            'customer_phone' => '0551234567',
            'customer_address' => 'حي العليا - الرياض',
            'items' => [
                ['product_id' => $prodA->id, 'quantity' => 2],
            ],
        ]);
        $orderRes->assertCreated();
        $this->assertSame(13.0, (float) $prodA->fresh()->stock_quantity);
    }

    public function test_store_settings_returns_subscription_and_changes_plan(): void
    {
        $res = $this->asTenantA()->getJson('/api/store/settings');
        $res->assertOk()
            ->assertJsonPath('data.business_type', 'supermarket')
            ->assertJsonPath('data.plan_slug', 'basic');

        // Unpaid direct upgrade to paid plan must be rejected with 402
        $this->asTenantA()->postJson('/api/store/subscription/change-plan', [
            'plan_slug' => 'pro',
        ])->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        // Once a verified active paid PlatformInvoice exists for the target plan, activation succeeds
        \App\Models\PlatformInvoice::create([
            'invoice_number' => 'INV-QA-PRO-001',
            'tenant_id' => $this->tenantA->id,
            'plan_id' => $this->proPlan->id,
            'amount' => 299.00,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'external_reference' => 'stripe_qa_pro_001',
            'period_start' => now()->subMinute(),
            'period_end' => now()->addMonth(),
            'paid_at' => now()->subMinute(),
        ]);

        $changeRes = $this->asTenantA()->postJson('/api/store/subscription/change-plan', [
            'plan_slug' => 'pro',
        ]);
        $changeRes->assertOk()
            ->assertJsonPath('data.plan_slug', 'pro')
            ->assertJsonPath('data.plan_id', $this->proPlan->id);
    }

    public function test_nova_ocr_on_empty_tenant_has_no_hardcoded_demo_fallback(): void
    {
        $res = $this->asTenantA()->postJson('/api/nova/ocr-document', [
            'document_type' => 'supplier_invoice',
        ]);
        $res->assertOk();
        $extracted = $res->json('data.extracted_data');
        $this->assertSame([], $extracted['items']);
        $this->assertNotEquals('شركة الأهرام للمواد الغذائية والتوزيع', $extracted['supplier_name']);
        $this->assertSame('ر.س', $extracted['currency_symbol']);
    }
}

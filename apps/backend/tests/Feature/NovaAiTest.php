<?php

namespace Tests\Feature;

use App\Models\CashierShift;
use App\Models\NovaAiLog;
use App\Models\NovaOcrScan;
use App\Models\NovaReplenishmentSuggestion;
use App\Models\Product;
use App\Models\PurchaseInvoice;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use Carbon\Carbon;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\Support\NovaChatTestHelpers;
use Tests\TestCase;

class NovaAiTest extends TestCase
{
    use NovaChatTestHelpers;
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $user;
    protected Warehouse $warehouse;
    protected Safe $safe;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SubscriptionPlanSeeder::class);

        $this->tenant = Tenant::create([
            'name' => 'متجر المعتمد للتجارة',
            'domain' => 'al-moatamad.mo7i.test',
            'slug' => 'al-moatamad',
            'owner_name' => 'Al-Moatamad Owner',
            'email' => 'owner@moatamad.test',
            'phone' => '01000000000',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => SubscriptionPlan::where('slug', 'enterprise')->value('id'),
            'subscription_plan' => 'enterprise',
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->user = User::create([
            'name' => 'Admin User',
            'email' => 'admin@moatamad.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
        ]);

        $this->warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'المستودع الرئيسي',
            'code' => 'WH-MAIN',
        ]);

        $this->safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'الخزينة النقدية الرئيسية',
            'branch_name' => 'الفرع الرئيسي',
            'code' => 'SAFE-01',
            'type' => 'main_safe',
            'current_balance' => 15000.00,
        ]);

        $this->seedPlatformNovaProvider();
    }

    protected function fakeChatToolFlow(string $toolName, string $finalText): void
    {
        Http::fake([
            'nova-mock.test/*' => Http::sequence()
                ->push([
                    'choices' => [[
                        'message' => [
                            'role' => 'assistant',
                            'tool_calls' => [[
                                'id' => 'call_1',
                                'type' => 'function',
                                'function' => ['name' => $toolName, 'arguments' => '{}'],
                            ]],
                        ],
                    ]],
                ], 200)
                ->push([
                    'choices' => [[
                        'message' => [
                            'role' => 'assistant',
                            'content' => $finalText,
                        ],
                    ]],
                ], 200),
        ]);
    }

    public function test_conversational_chat_for_sales_summary(): void
    {
        $this->actingAs($this->user);

        $invoice = SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-TEST-001',
            'subtotal' => 1000.00,
            'total_net' => 1000.00,
            'paid_amount' => 1000.00,
            'status' => 'completed',
            'created_at' => Carbon::now(),
        ]);

        $this->fakeChatToolFlow('sales_summary', 'ملخص مبيعات اليوم يتضمن تفاصيل الأداء.');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي مبيعات اليوم وأرباحنا؟',
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'query_type' => 'sales_summary',
            ],
        ]);

        $this->assertStringContainsString('ملخص مبيعات اليوم', $response->json('data.response_text'));
        $this->assertDatabaseHas('nova_ai_logs', [
            'tenant_id' => $this->tenant->id,
            'query_type' => 'sales_summary',
        ]);
    }

    public function test_conversational_chat_for_top_products(): void
    {
        $this->actingAs($this->user);

        $productA = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'أرز بسمتي هندي فاخر 5 كجم',
            'barcode' => '622000000001',
            'price' => 150.00,
            'selling_price' => 150.00,
            'purchase_price' => 120.00,
            'stock_quantity' => 50,
        ]);

        $invoice = SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-TEST-002',
            'subtotal' => 750.00,
            'total_net' => 750.00,
            'paid_amount' => 750.00,
            'status' => 'completed',
            'created_at' => Carbon::now(),
        ]);

        SalesInvoiceItem::create([
            'invoice_id' => $invoice->id,
            'tenant_id' => $this->tenant->id,
            'product_id' => $productA->id,
            'product_name' => $productA->name,
            'quantity' => 5,
            'unit_price' => 150.00,
            'total_price' => 750.00,
            'cost_price' => 120.00,
            'profit_amount' => 150.00,
        ]);

        $this->fakeChatToolFlow('top_products', 'أكثر صنف مبيعاً هو أرز بسمتي هندي فاخر 5 كجم.');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟',
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'query_type' => 'sales_top_products',
            ],
        ]);

        $this->assertStringContainsString('أرز بسمتي', $response->json('data.response_text'));
    }

    public function test_voice_command_adds_pos_item(): void
    {
        $this->actingAs($this->user);

        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'لبن جهينة كامل الدسم 1 لتر',
            'barcode' => '6221000111222',
            'price' => 38.00,
            'selling_price' => 38.00,
            'stock_quantity' => 100,
        ]);

        $response = $this->postJson('/api/nova/voice-command', [
            'command' => 'أضف 3 كرتونة لبن جهينة كامل الدسم',
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'action_type' => 'pos_add_item',
                'action_payload' => [
                    'product_id' => $product->id,
                    'quantity' => 3,
                ],
            ],
        ]);
    }

    public function test_voice_command_navigates_to_screen(): void
    {
        $this->actingAs($this->user);

        $response = $this->postJson('/api/nova/voice-command', [
            'command' => 'افتح شاشة المخازن والمستودعات',
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'action_type' => 'navigate',
                'action_payload' => [
                    'route' => '/admin/inventory/warehouses',
                ],
            ],
        ]);
    }

    public function test_predictive_replenishment_suggestions_calculation(): void
    {
        $this->actingAs($this->user);

        $lowProduct = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'زيت عباد الشمس 800 مل',
            'barcode' => '6224000333444',
            'price' => 65.00,
            'selling_price' => 65.00,
            'purchase_price' => 50.00,
            'stock_quantity' => 2,
            'min_stock_level' => 15,
        ]);

        $response = $this->getJson('/api/nova/replenishment-suggestions');

        $response->assertStatus(200);
        $response->assertJson(['success' => true]);

        $suggestions = $response->json('data.suggestions');
        $this->assertNotEmpty($suggestions);
        $this->assertEquals($lowProduct->id, $suggestions[0]['product_id']);
        $this->assertEquals('critical', $suggestions[0]['urgency']);

        $this->assertDatabaseHas('nova_replenishment_suggestions', [
            'tenant_id' => $this->tenant->id,
            'product_id' => $lowProduct->id,
            'status' => 'pending',
        ]);
    }

    public function test_generate_automated_purchase_order_from_suggestions(): void
    {
        $this->actingAs($this->user);

        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'سكر نقي 1 كجم',
            'barcode' => '6225000555666',
            'price' => 35.00,
            'selling_price' => 35.00,
            'purchase_price' => 28.00,
            'stock_quantity' => 1,
            'min_stock_level' => 20,
        ]);

        $suggestion = NovaReplenishmentSuggestion::create([
            'tenant_id' => $this->tenant->id,
            'product_id' => $product->id,
            'warehouse_id' => $this->warehouse->id,
            'current_stock' => 1,
            'daily_burn_rate' => 4.0,
            'days_until_depletion' => 0,
            'suggested_reorder_qty' => 50,
            'estimated_cost' => 1400.00,
            'urgency' => 'critical',
            'status' => 'pending',
        ]);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SUP-TEST-01',
            'name' => 'شركة الدلتا للتوزيع',
            'phone' => '01011112222',
        ]);

        $response = $this->postJson('/api/nova/generate-po', [
            'suggestion_ids' => [$suggestion->id],
            'supplier_id' => $supplier->id,
            'warehouse_id' => $this->warehouse->id,
        ]);

        $response->assertStatus(201);
        $response->assertJson(['success' => true]);

        $poId = $response->json('data.purchase_invoice_id');
        $this->assertDatabaseHas('purchase_invoices', [
            'id' => $poId,
            'supplier_id' => $supplier->id,
            'payment_status' => 'unpaid',
        ]);

        $this->assertEquals('ordered', $suggestion->fresh()->status);
    }

    public function test_anomaly_detection_identifies_unclosed_shifts(): void
    {
        $this->actingAs($this->user);

        CashierShift::create([
            'tenant_id' => $this->tenant->id,
            'shift_number' => 'SHIFT-001',
            'user_id' => $this->user->id,
            'opened_at' => Carbon::now()->subHours(20),
            'opening_balance' => 500.00,
            'status' => 'active',
        ]);

        $response = $this->getJson('/api/nova/anomalies');

        $response->assertStatus(200);
        $response->assertJson(['success' => true]);

        $anomalies = $response->json('data.anomalies');
        $this->assertNotEmpty($anomalies);
        $this->assertTrue(collect($anomalies)->contains('id', 'unclosed_shifts'));
    }

    public function test_ocr_document_parser_and_convert_to_purchase_invoice(): void
    {
        $this->actingAs($this->user);

        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'شاي العروسة ناعم 250 جم',
            'barcode' => '6221001234567',
            'price' => 55.00,
            'selling_price' => 55.00,
            'purchase_price' => 45.00,
            'stock_quantity' => 10,
        ]);

        $scanResponse = $this->postJson('/api/nova/ocr-document', [
            'document_type' => 'supplier_invoice',
            'raw_text_override' => 'فاتورة ضريبية من شركة الأهرام - شاي العروسة 250 جم',
        ]);

        $scanResponse->assertStatus(200);
        $scanResponse->assertJson(['success' => true]);
        $scanId = $scanResponse->json('data.scan_id');
        $this->assertNotNull($scanId);

        $convertResponse = $this->postJson("/api/nova/ocr-document/{$scanId}/convert");

        $convertResponse->assertStatus(200);
        $convertResponse->assertJson(['success' => true]);

        $poId = $convertResponse->json('data.purchase_invoice_id');
        $this->assertDatabaseHas('purchase_invoices', [
            'id' => $poId,
        ]);

        $scan = NovaOcrScan::find($scanId);
        $this->assertEquals('converted_to_invoice', $scan->status);
        $this->assertEquals($poId, $scan->converted_purchase_invoice_id);
    }

    public function test_tenant_isolation_in_nova_ai_logs(): void
    {
        $this->actingAs($this->user);

        NovaAiLog::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->user->id,
            'prompt' => 'استفسار المتجر الأول',
            'response_text' => 'إجابة المتجر الأول',
            'query_type' => 'chat',
        ]);

        $tenantB = Tenant::create([
            'name' => 'متجر المنافس',
            'domain' => 'competitor.mo7i.test',
            'slug' => 'competitor',
            'owner_name' => 'Competitor Owner',
            'email' => 'competitor@mo7i.test',
            'phone' => '01099998888',
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $tenantB->id);
        NovaAiLog::create([
            'tenant_id' => $tenantB->id,
            'user_id' => $this->user->id,
            'prompt' => 'بيانات خاصة بالمتجر الثاني',
            'response_text' => 'إجابة سرية للمتجر الثاني',
            'query_type' => 'chat',
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        $response = $this->getJson('/api/nova/logs');

        $response->assertStatus(200);
        $logs = $response->json('data.data');

        $this->assertCount(1, $logs);
        $this->assertEquals('استفسار المتجر الأول', $logs[0]['prompt']);
    }

    public function test_direct_super_admin_can_use_nova_chat_without_bound_tenant(): void
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        $superAdmin = User::create([
            'name' => 'Super Admin',
            'email' => 'superadmin-nova@mo7i.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        $this->actingAs($superAdmin);
        $this->fakeChatToolFlow('get_sales_summary', 'إجمالي المبيعات اليوم 1000 ج.م');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي مبيعات اليوم؟',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true);
    }

    public function test_regular_user_without_tenant_still_receives_tenant_required_error(): void
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        $orphanUser = User::create([
            'name' => 'Orphan User',
            'email' => 'orphan-nova@mo7i.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->actingAs($orphanUser);

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي مبيعات اليوم؟',
        ]);

        $response->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_REQUIRED');
    }

    public function test_direct_super_admin_bypasses_nova_plan_gate_on_starter_tenant(): void
    {
        $starterPlanId = SubscriptionPlan::where('slug', 'starter')->value('id');
        $starterTenant = Tenant::create([
            'name' => 'متجر الباقة الأساسية',
            'domain' => 'starter-super.mo7i.test',
            'slug' => 'starter-super',
            'owner_name' => 'Starter Owner',
            'email' => 'starter-super@mo7i.test',
            'phone' => '01011112222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => $starterPlanId,
            'subscription_plan' => 'starter',
        ]);

        app()->instance('current_tenant_id', $starterTenant->id);

        $superAdmin = User::create([
            'name' => 'Direct Super Admin',
            'email' => 'super-starter-bypass@mo7i.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        $this->actingAs($superAdmin);
        $this->fakeChatToolFlow('get_low_stock_products', 'تم فحص نواقص المخزون بنجاح.');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'فين الجرد والنواقص؟',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true);
    }
}
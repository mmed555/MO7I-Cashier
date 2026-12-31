<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\NovaAiLog;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\Safe;
use Carbon\Carbon;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\Support\NovaChatTestHelpers;
use Tests\TestCase;

class NovaProviderTest extends TestCase
{
    use NovaChatTestHelpers;
    use RefreshDatabase;

    protected Tenant $tenant;

    protected User $user;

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

        Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'المستودع الرئيسي',
            'code' => 'WH-MAIN',
        ]);

        Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'الخزينة النقدية الرئيسية',
            'branch_name' => 'الفرع الرئيسي',
            'code' => 'SAFE-01',
            'type' => 'main_safe',
            'current_balance' => 15000.00,
        ]);
    }

    protected function seedPlatformNovaProviderWithKey(
        string $baseUrl = 'https://nova-mock.test/v1',
        string $apiKey = 'sk-platform-test-key',
        string $model = 'gpt-test',
    ): void {
        config([
            'services.nova.base_url' => null,
            'services.nova.api_key' => null,
            'services.nova.model' => null,
        ]);

        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_base_url'],
            ['setting_value' => $baseUrl, 'group' => 'nova', 'is_secret' => false],
        );
        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_model'],
            ['setting_value' => $model, 'group' => 'nova', 'is_secret' => false],
        );
        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_api_key'],
            ['setting_value' => Crypt::encryptString($apiKey), 'group' => 'nova', 'is_secret' => true],
        );
    }

    protected function fakeLlmSalesFlow(string $finalText, string $toolName = 'sales_summary'): void
    {
        Http::fake([
            'nova-mock.test/*' => Http::sequence()
                ->push([
                    'choices' => [[
                        'message' => [
                            'role' => 'assistant',
                            'content' => null,
                            'tool_calls' => [[
                                'id' => 'call_1',
                                'type' => 'function',
                                'function' => [
                                    'name' => $toolName,
                                    'arguments' => '{}',
                                ],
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

    public function test_chat_without_provider_returns_provider_not_configured(): void
    {
        $this->actingAs($this->user);

        config([
            'services.nova.base_url' => null,
            'services.nova.api_key' => null,
            'services.nova.model' => null,
        ]);

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'مرحباً',
        ]);

        $response->assertStatus(503);
        $response->assertJson([
            'success' => false,
            'code' => 'PROVIDER_NOT_CONFIGURED',
        ]);
    }

    public function test_chat_plan_without_ai_feature_is_forbidden(): void
    {
        $this->actingAs($this->user);
        $this->seedPlatformNovaProvider();

        $starterId = SubscriptionPlan::where('slug', 'starter')->value('id');
        $this->tenant->update([
            'plan_id' => $starterId,
            'subscription_plan' => 'starter',
        ]);

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'مبيعات اليوم',
        ]);

        $response->assertStatus(403);
        $response->assertJson([
            'success' => false,
            'code' => 'NOVA_PLAN_DISABLED',
        ]);
    }

    public function test_monthly_quota_exceeded_returns_429(): void
    {
        $this->actingAs($this->user);
        $this->seedPlatformNovaProvider();

        $plan = SubscriptionPlan::where('slug', 'enterprise')->firstOrFail();
        $features = $plan->features_json ?? [];
        $features['nova_monthly_requests'] = 1;
        $plan->update(['features_json' => $features]);

        NovaAiLog::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->user->id,
            'prompt' => 'سابق',
            'response_text' => 'ok',
            'query_type' => 'general',
        ]);

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'طلب جديد',
        ]);

        $response->assertStatus(429);
        $response->assertJson([
            'success' => false,
            'code' => 'NOVA_QUOTA_EXCEEDED',
        ]);
    }

    public function test_tenant_api_key_preferred_over_platform(): void
    {
        $this->actingAs($this->user);
        $this->seedPlatformNovaProviderWithKey('https://nova-mock.test/v1', 'sk-platform-test-key');

        $this->tenant->update([
            'nova_settings' => [
                'base_url' => 'https://nova-mock.test/v1',
                'model' => 'gpt-tenant',
                'api_key_encrypted' => Crypt::encryptString('sk-tenant-override-key'),
            ],
        ]);

        $this->fakeLlmSalesFlow('إجابة من المستأجر.');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي مبيعات اليوم؟',
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.response_text', 'إجابة من المستأجر.');

        Http::assertSent(function ($request) {
            return $request->hasHeader('Authorization', 'Bearer sk-tenant-override-key');
        });
    }

    public function test_chat_tool_call_flow_logs_and_returns_model_text(): void
    {
        $this->actingAs($this->user);
        $this->seedPlatformNovaProvider();

        SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-TEST-001',
            'subtotal' => 1000.00,
            'total_net' => 1000.00,
            'paid_amount' => 1000.00,
            'status' => 'completed',
            'created_at' => Carbon::now(),
        ]);

        $this->fakeLlmSalesFlow('ملخص مبيعات اليوم يظهر أداءً جيداً.');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي مبيعات اليوم وأرباحنا؟',
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
            'data' => [
                'query_type' => 'sales_summary',
                'response_text' => 'ملخص مبيعات اليوم يظهر أداءً جيداً.',
            ],
        ]);

        $this->assertDatabaseHas('nova_ai_logs', [
            'tenant_id' => $this->tenant->id,
            'query_type' => 'sales_summary',
        ]);
    }

    public function test_top_products_chat_uses_llm_and_tool_registry(): void
    {
        $this->actingAs($this->user);
        $this->seedPlatformNovaProvider();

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

        $this->fakeLlmSalesFlow('الأكثر مبيعاً هو أرز بسمتي.', 'top_products');

        $response = $this->postJson('/api/nova/chat', [
            'prompt' => 'ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟',
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.query_type', 'sales_top_products');
        $this->assertStringContainsString('أرز بسمتي', $response->json('data.response_text'));
    }
}
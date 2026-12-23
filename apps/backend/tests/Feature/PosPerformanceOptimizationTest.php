<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Brand;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductAttribute;
use App\Models\ProductAttributeValue;
use App\Models\ProductCategory;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\Catalog\ProductFamilyService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosPerformanceOptimizationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Tenant, 1: User}
     */
    private function createTenantAndUser(string $slug): array
    {
        $tenant = Tenant::create([
            'name' => 'متجر ' . $slug,
            'subdomain' => $slug . '-' . uniqid(),
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'كاشير ' . $slug,
            'email' => $slug . '-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        return [$tenant, $user];
    }

    public function test_pos_compact_products_index_deduplicates_family_skus_and_supports_search(): void
    {
        [$tenant] = $this->createTenantAndUser('pos-compact');

        $brand = Brand::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'المراعي',
            'slug' => 'almarai-' . $tenant->id,
            'is_active' => true,
        ]);

        $category = ProductCategory::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'ألبان',
            'slug' => 'dairy-' . $tenant->id,
            'is_active' => true,
        ]);

        $sizeAttr = ProductAttribute::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'الحجم',
            'code' => 'size',
            'sort_order' => 0,
        ]);

        $smallVal = ProductAttributeValue::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'attribute_id' => $sizeAttr->id,
            'value' => '200مل',
            'sort_order' => 0,
        ]);
        $largeVal = ProductAttributeValue::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'attribute_id' => $sizeAttr->id,
            'value' => '1لتر',
            'sort_order' => 1,
        ]);

        app(ProductFamilyService::class)->createFamilyWithSkus($tenant->id, [
            'name' => 'حليب طازج',
            'brand_id' => $brand->id,
            'category_id' => $category->id,
            'attribute_ids' => [$sizeAttr->id],
            'is_taxable' => true,
            'show_in_store' => true,
            'skus' => [
                [
                    'attribute_values' => [
                        ['attribute_id' => $sizeAttr->id, 'attribute_value_id' => $smallVal->id],
                    ],
                    'stock_quantity' => 30,
                    'units' => [[
                        'name' => 'عبوة',
                        'unit_type' => 'base',
                        'factor' => 1,
                        'purchase_price' => 2,
                        'selling_price' => 3,
                        'is_default_sale' => true,
                        'is_default_purchase' => true,
                        'barcode' => '628100000101',
                    ]],
                ],
                [
                    'attribute_values' => [
                        ['attribute_id' => $sizeAttr->id, 'attribute_value_id' => $largeVal->id],
                    ],
                    'stock_quantity' => 20,
                    'units' => [[
                        'name' => 'عبوة',
                        'unit_type' => 'base',
                        'factor' => 1,
                        'purchase_price' => 6,
                        'selling_price' => 8,
                        'is_default_sale' => true,
                        'is_default_purchase' => true,
                        'barcode' => '628100000102',
                    ]],
                ],
            ],
        ]);

        $standalone = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'خبز صامولي',
            'barcode' => '628200000201',
            'price' => 2.5,
            'sale_price' => 2.5,
            'purchase_price' => 1.5,
            'stock_quantity' => 50,
            'unit' => 'كيس',
            'category' => 'مخبوزات',
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/products?pos_compact=1&group_by_family=1&per_page=100');

        $response->assertOk()->assertJsonPath('status', 'success');
        $data = $response->json('data');

        // Standalone item is in data.data, family SKUs are NOT duplicated there
        $this->assertCount(1, $data['data']);
        $this->assertSame($standalone->id, $data['data'][0]['id']);
        $this->assertSame(1, $data['total']);
        $this->assertSame([], $data['data'][0]['images']);

        // Family and its 2 members are present cleanly in data.families
        $this->assertCount(1, $data['families']);
        $this->assertSame('حليب طازج', $data['families'][0]['name']);
        $this->assertCount(2, $data['families'][0]['members']);

        // Searching by a member barcode locates the family
        $searchRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/products?pos_compact=1&group_by_family=1&search=628100000102');

        $searchRes->assertOk();
        $searchData = $searchRes->json('data');
        $this->assertCount(0, $searchData['data']);
        $this->assertCount(1, $searchData['families']);
        $this->assertSame('حليب طازج', $searchData['families'][0]['name']);
    }

    public function test_customers_light_mode_omits_kpi_queries_and_returns_paginated_customers(): void
    {
        [$tenant] = $this->createTenantAndUser('cust-light');

        Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-001',
            'name' => 'أحمد محمد',
            'phone_1' => '0501234567',
            'current_balance' => 120.5,
        ]);

        $lightResponse = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/customers?light=1&per_page=50');

        $lightResponse->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonMissingPath('kpis');

        $this->assertCount(1, $lightResponse->json('data.data'));
        $this->assertSame('أحمد محمد', $lightResponse->json('data.data.0.name'));

        $fullResponse = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/customers?per_page=15');

        $fullResponse->assertOk()
            ->assertJsonPath('kpis.total_customers', 1);
    }

    public function test_split_payment_sale_and_sql_aggregated_shift_summary(): void
    {
        [$tenant, $user] = $this->createTenantAndUser('split-shift');

        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-' . $tenant->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'قهوة عربية',
            'barcode' => 'COFFEE-1',
            'price' => 50,
            'sale_price' => 50,
            'purchase_price' => 30,
            'stock_quantity' => 10,
            'unit' => 'عبوة',
        ]);

        // Open current shift
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/sales/shifts/current')
            ->assertOk();

        // 1. Cash invoice = 50
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 50,
                'warehouse_id' => $warehouse->id,
                'items' => [[
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'quantity' => 1,
                    'unit_price' => 50,
                ]],
            ])->assertCreated();

        // 2. Split invoice = 100 (40 cash + 60 card)
        $splitRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'split',
                'invoice_type' => 'wholesale',
                'cash_amount' => 40,
                'card_amount' => 60,
                'warehouse_id' => $warehouse->id,
                'items' => [[
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'quantity' => 2,
                    'unit_price' => 50,
                ]],
            ]);

        $splitRes->assertCreated()
            ->assertJsonPath('data.payment_method', 'split')
            ->assertJsonPath('data.invoice_type', 'wholesale');

        $this->assertEquals(100.0, (float) $splitRes->json('data.paid_amount'));
        $this->assertEquals(0.0, (float) $splitRes->json('data.remaining_amount'));

        $shiftRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/sales/shifts/current');

        $shiftRes->assertOk()
            ->assertJsonPath('data.summary.invoices_count', 2);

        $this->assertEquals(150.0, (float) $shiftRes->json('data.summary.total_sales'));
        $this->assertEquals(50.0, (float) $shiftRes->json('data.summary.total_cash'));
    }

    public function test_pos_quick_pick_returns_in_stock_products_without_barcodes(): void
    {
        [$tenant] = $this->createTenantAndUser('pos-quick-pick');

        $gum = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'لبان',
            'barcode' => null,
            'price' => 2,
            'sale_price' => 2,
            'purchase_price' => 1,
            'stock_quantity' => 40,
            'unit' => 'قطعة',
            'category' => 'حلويات',
        ]);

        Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'بيض نافد',
            'barcode' => null,
            'price' => 5,
            'sale_price' => 5,
            'purchase_price' => 3,
            'stock_quantity' => 0,
            'unit' => 'طبق',
            'category' => 'ألبان',
        ]);

        Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'حليب',
            'barcode' => '6221001000011',
            'price' => 46,
            'sale_price' => 46,
            'purchase_price' => 30,
            'stock_quantity' => 12,
            'unit' => 'عبوة',
            'category' => 'ألبان',
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/products?pos_compact=1&pos_quick_pick=1&per_page=50');

        $response->assertOk()->assertJsonPath('status', 'success');
        $rows = $response->json('data.data');
        $this->assertCount(1, $rows);
        $this->assertSame($gum->id, $rows[0]['id']);
        $this->assertSame('لبان', $rows[0]['name']);
    }
}

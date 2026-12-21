<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Http\Controllers\Api\ProductAttributeController;
use App\Http\Controllers\Api\ProductFamilyController;
use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductAttribute;
use App\Models\ProductAttributeValue;
use App\Models\ProductBarcode;
use App\Models\ProductCategory;
use App\Models\ProductFamily;
use App\Models\ProductUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Catalog\ProductFamilyService;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class ProductFamilyTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Tenant, 1: User}
     */
    private function makeTenantUser(string $subdomain): array
    {
        $tenant = Tenant::create([
            'name' => 'متجر ' . $subdomain,
            'subdomain' => $subdomain,
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'مدير ' . $subdomain,
            'email' => $subdomain . '-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }

    /**
     * @return array{
     *     brand: Brand,
     *     category: ProductCategory,
     *     flavorAttr: ProductAttribute,
     *     sizeAttr: ProductAttribute,
     *     flavors: array<string, ProductAttributeValue>,
     *     sizes: array<string, ProductAttributeValue>
     * }
     */
    private function seedTigerCatalogFixtures(int $tenantId): array
    {
        $brand = Brand::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'name' => 'تايجر',
            'name_en' => 'Tiger',
            'slug' => 'tiger-' . $tenantId,
            'is_active' => true,
        ]);

        $category = ProductCategory::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'name' => 'شيبسي',
            'slug' => 'chips-' . $tenantId,
            'is_active' => true,
        ]);

        $flavorAttr = ProductAttribute::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'name' => 'الطعم',
            'code' => 'flavor',
            'sort_order' => 0,
        ]);

        $sizeAttr = ProductAttribute::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'name' => 'الحجم',
            'code' => 'size',
            'sort_order' => 1,
        ]);

        $flavors = [];
        foreach (['جبنة', 'كباب', 'ملح وخل'] as $idx => $label) {
            $flavors[$label] = ProductAttributeValue::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'attribute_id' => $flavorAttr->id,
                'value' => $label,
                'sort_order' => $idx,
            ]);
        }

        $sizes = [];
        foreach (['50جم', '100جم'] as $idx => $label) {
            $sizes[$label] = ProductAttributeValue::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'attribute_id' => $sizeAttr->id,
                'value' => $label,
                'sort_order' => $idx,
            ]);
        }

        return compact('brand', 'category', 'flavorAttr', 'sizeAttr', 'flavors', 'sizes');
    }

    /**
     * @param array<string, mixed> $fixtures
     * @return array<string, mixed>
     */
    private function buildTigerFamilyPayload(array $fixtures, string $barcodePrefix = '622100'): array
    {
        $skus = [];
        $seq = 1;

        foreach ($fixtures['flavors'] as $flavorVal) {
            foreach ($fixtures['sizes'] as $sizeLabel => $sizeVal) {
                $isSmall = $sizeLabel === '50جم';
                $bagPrice = $isSmall ? 10.0 : 20.0;
                $cartonFactor = $isSmall ? 24 : 12;
                $cartonPrice = $isSmall ? 220.0 : 225.0;

                $bagBarcode = sprintf('%s%04d1', $barcodePrefix, $seq);
                $cartonBarcode = sprintf('%s%04d2', $barcodePrefix, $seq);

                $skus[] = [
                    'attribute_values' => [
                        ['attribute_id' => $fixtures['flavorAttr']->id, 'attribute_value_id' => $flavorVal->id],
                        ['attribute_id' => $fixtures['sizeAttr']->id, 'attribute_value_id' => $sizeVal->id],
                    ],
                    'stock_quantity' => $isSmall ? 48 : 24,
                    'units' => [
                        [
                            'name' => 'كيس',
                            'unit_type' => 'base',
                            'factor' => 1,
                            'purchase_price' => $isSmall ? 8.0 : 16.0,
                            'selling_price' => $bagPrice,
                            'wholesale_price' => $isSmall ? 9.0 : 18.0,
                            'is_default_sale' => true,
                            'is_default_purchase' => false,
                            'barcode' => $bagBarcode,
                        ],
                        [
                            'name' => 'كرتونة',
                            'unit_type' => 'large',
                            'parent_unit_name' => 'كيس',
                            'factor' => $cartonFactor,
                            'purchase_price' => $isSmall ? 190.0 : 192.0,
                            'selling_price' => $cartonPrice,
                            'is_default_sale' => false,
                            'is_default_purchase' => true,
                            'barcode' => $cartonBarcode,
                        ],
                    ],
                ];

                $seq++;
            }
        }

        return [
            'name' => 'شيبسي تايجر',
            'name_en' => 'Tiger Chips',
            'brand_id' => $fixtures['brand']->id,
            'category_id' => $fixtures['category']->id,
            'attribute_ids' => [$fixtures['flavorAttr']->id, $fixtures['sizeAttr']->id],
            'is_taxable' => true,
            'show_in_store' => true,
            'skus' => $skus,
        ];
    }

    public function test_creates_tiger_chips_family_with_3_flavors_by_2_sizes_atomically(): void
    {
        [$tenant, $user] = $this->makeTenantUser('tiger-family');
        $this->actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $fixtures = $this->seedTigerCatalogFixtures($tenant->id);
        $service = app(ProductFamilyService::class);

        $family = $service->createFamilyWithSkus($tenant->id, $this->buildTigerFamilyPayload($fixtures));

        $this->assertSame(1, ProductFamily::where('tenant_id', $tenant->id)->count());
        $this->assertSame(6, Product::where('tenant_id', $tenant->id)->where('product_family_id', $family->id)->count());
        $this->assertSame(12, ProductUnit::where('tenant_id', $tenant->id)->count());
        $this->assertSame(12, ProductBarcode::where('tenant_id', $tenant->id)->count());

        $formatted = $service->formatFamily($family);
        $this->assertSame('شيبسي تايجر', $formatted['name']);
        $this->assertSame('تايجر', $formatted['brand']['name']);
        $this->assertSame('شيبسي', $formatted['category']['name']);
        $this->assertCount(2, $formatted['axes']);
        $this->assertSame(6, $formatted['members_count']);
        $this->assertSame(216.0, (float) $formatted['total_stock_quantity']); // (3*48)+(3*24)
        $this->assertSame(10.0, (float) $formatted['price_min']);
        $this->assertSame(20.0, (float) $formatted['price_max']);

        // Every product row is a pure sellable SKU with mirrored brand and deterministic name.
        $cheese50 = collect($formatted['members'])->firstWhere('name', 'شيبسي تايجر - جبنة - 50جم');
        $this->assertNotNull($cheese50);
        $this->assertSame('تايجر', $cheese50['brand']);
        $this->assertCount(2, $cheese50['units']);
        $this->assertCount(2, $cheese50['barcodes']);
    }

    public function test_variant_signature_is_order_independent_and_rejects_duplicate_combination(): void
    {
        [$tenant, $user] = $this->makeTenantUser('tiger-dup-sig');
        $this->actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $fixtures = $this->seedTigerCatalogFixtures($tenant->id);
        $service = app(ProductFamilyService::class);

        $sigForward = $service->computeVariantSignature([
            $fixtures['flavorAttr']->id => $fixtures['flavors']['جبنة']->id,
            $fixtures['sizeAttr']->id => $fixtures['sizes']['50جم']->id,
        ]);
        $sigReversed = $service->computeVariantSignature([
            $fixtures['sizeAttr']->id => $fixtures['sizes']['50جم']->id,
            $fixtures['flavorAttr']->id => $fixtures['flavors']['جبنة']->id,
        ]);
        $this->assertSame($sigForward, $sigReversed);

        // Service rejects duplicate (جبنة × 50جم) even when attribute order is reversed.
        $payload = $this->buildTigerFamilyPayload($fixtures);
        $payload['skus'][] = [
            'attribute_values' => [
                ['attribute_id' => $fixtures['sizeAttr']->id, 'attribute_value_id' => $fixtures['sizes']['50جم']->id],
                ['attribute_id' => $fixtures['flavorAttr']->id, 'attribute_value_id' => $fixtures['flavors']['جبنة']->id],
            ],
            'units' => [
                [
                    'name' => 'كيس',
                    'unit_type' => 'base',
                    'factor' => 1,
                    'selling_price' => 10,
                    'barcode' => '6221999999999',
                ],
            ],
        ];

        try {
            $service->createFamilyWithSkus($tenant->id, $payload);
            $this->fail('Expected ValidationException for duplicate variant_signature');
        } catch (ValidationException $e) {
            $this->assertNotEmpty($e->errors());
        }

        // Atomic rollback: nothing persisted.
        $this->assertSame(0, ProductFamily::where('tenant_id', $tenant->id)->count());
        $this->assertSame(0, Product::where('tenant_id', $tenant->id)->count());

        // Also verify DB-level UNIQUE(tenant_id, product_family_id, variant_signature) constraint directly.
        $family = $service->createFamilyWithSkus($tenant->id, $this->buildTigerFamilyPayload($fixtures));
        $this->expectException(QueryException::class);
        Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'product_family_id' => $family->id,
            'variant_signature' => $sigForward,
            'name' => 'Duplicate DB Row',
            'price' => 10,
        ]);
    }

    public function test_bulk_price_update_targets_only_matching_attribute_value(): void
    {
        [$tenant, $user] = $this->makeTenantUser('tiger-bulk-price');
        $this->actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $fixtures = $this->seedTigerCatalogFixtures($tenant->id);
        $service = app(ProductFamilyService::class);

        $family = $service->createFamilyWithSkus($tenant->id, $this->buildTigerFamilyPayload($fixtures));

        $result = $service->bulkUpdatePricesByAttributeValue(
            $tenant->id,
            $family,
            $fixtures['sizes']['50جم']->id,
            [
                [
                    'unit_type_or_name' => 'كيس',
                    'selling_price' => 12.5,
                    'wholesale_price' => 11.0,
                ],
                [
                    'unit_type_or_name' => 'large',
                    'selling_price' => 260.0,
                ],
            ]
        );

        $this->assertSame(3, $result['updated_products_count']);
        $this->assertSame(6, $result['updated_units_count']);
        $this->assertCount(3, $result['product_ids']);

        $smallProductIds = DB::table('product_attribute_value_assignments')
            ->where('tenant_id', $tenant->id)
            ->where('attribute_value_id', $fixtures['sizes']['50جم']->id)
            ->pluck('product_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        $largeProductIds = DB::table('product_attribute_value_assignments')
            ->where('tenant_id', $tenant->id)
            ->where('attribute_value_id', $fixtures['sizes']['100جم']->id)
            ->pluck('product_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        // All three 50جم SKUs updated + default sale unit mirrored to products row.
        foreach ($smallProductIds as $pid) {
            $product = Product::with('units')->findOrFail($pid);
            $this->assertSame(12.5, (float) $product->price);
            $this->assertSame(12.5, (float) $product->selling_price);
            $this->assertSame(12.5, (float) $product->sale_price);
            $this->assertSame(11.0, (float) $product->wholesale_price);

            $carton = $product->units->firstWhere('unit_type', 'large');
            $this->assertSame(260.0, (float) $carton->selling_price);
        }

        // All three 100جم SKUs remain completely untouched.
        foreach ($largeProductIds as $pid) {
            $product = Product::with('units')->findOrFail($pid);
            $this->assertSame(20.0, (float) $product->price);
            $this->assertSame(20.0, (float) $product->selling_price);
            $this->assertSame(18.0, (float) $product->wholesale_price);

            $carton = $product->units->firstWhere('unit_type', 'large');
            $this->assertSame(225.0, (float) $carton->selling_price);
        }
    }

    public function test_cross_tenant_isolation_for_families_attributes_and_values(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('family-tenant-a');
        [$tenantB, $userB] = $this->makeTenantUser('family-tenant-b');

        $fixturesA = $this->seedTigerCatalogFixtures($tenantA->id);
        $fixturesB = $this->seedTigerCatalogFixtures($tenantB->id);

        $service = app(ProductFamilyService::class);

        $this->actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);
        $familyA = $service->createFamilyWithSkus($tenantA->id, $this->buildTigerFamilyPayload($fixturesA, '622100'));

        // Tenant B can reuse identical manufacturer barcodes and identical attribute codes.
        $this->actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);
        $familyB = $service->createFamilyWithSkus($tenantB->id, $this->buildTigerFamilyPayload($fixturesB, '622100'));

        // TenantScope hides Tenant A's families and attributes from Tenant B.
        $this->assertSame([$familyB->id], ProductFamily::pluck('id')->all());
        $this->assertSame(2, ProductAttribute::count());
        $this->assertSame(5, ProductAttributeValue::count());
        $this->assertNull(ProductFamily::find($familyA->id));

        // Controller methods respect tenant scoping.
        $attrController = app(ProductAttributeController::class);
        $attrList = $attrController->index()->getData(true);
        $this->assertCount(2, $attrList['data']);

        $familyController = app(ProductFamilyController::class);
        $familyList = $familyController->index(Request::create('/api/product-families', 'GET'))->getData(true);
        $this->assertSame(1, $familyList['data']['total']);
        $this->assertSame($familyB->id, $familyList['data']['data'][0]['id']);

        // Tenant B cannot bulk-update Tenant A's family.
        try {
            $service->bulkUpdatePricesByAttributeValue(
                $tenantB->id,
                $familyA,
                $fixturesB['sizes']['50جم']->id,
                [['unit_type_or_name' => 'base', 'selling_price' => 99]]
            );
            $this->fail('Expected ValidationException for cross-tenant family access');
        } catch (ValidationException $e) {
            $this->assertNotEmpty($e->errors());
        }
    }

    public function test_update_soft_deactivates_removed_sku_when_referenced_by_sales_invoice_items(): void
    {
        [$tenant, $user] = $this->makeTenantUser('tiger-soft-delete');
        $this->actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $fixtures = $this->seedTigerCatalogFixtures($tenant->id);
        $service = app(ProductFamilyService::class);

        $payload = $this->buildTigerFamilyPayload($fixtures);
        $family = $service->createFamilyWithSkus($tenant->id, $payload);

        $members = Product::where('product_family_id', $family->id)->orderBy('id')->get();
        $soldSku = $members->first();
        $this->assertNotNull($soldSku);

        // Insert a minimal sales_invoice + sales_invoice_items row referencing $soldSku.
        if (Schema::hasTable('sales_invoices') && Schema::hasTable('sales_invoice_items')) {
            $invoiceId = DB::table('sales_invoices')->insertGetId([
                'tenant_id' => $tenant->id,
                'invoice_no' => 'INV-TEST-' . uniqid(),
                'cashier_id' => $user->id,
                'subtotal' => 10,
                'total_net' => 10,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('sales_invoice_items')->insert([
                'tenant_id' => $tenant->id,
                'invoice_id' => $invoiceId,
                'product_id' => $soldSku->id,
                'product_name' => $soldSku->name,
                'quantity' => 1,
                'unit_price' => 10,
                'total_price' => 10,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            // Remove the first SKU from payload during update.
            $updatedSkus = array_slice($payload['skus'], 1);
            $service->updateFamilyWithSkus($tenant->id, $family, [
                'name' => 'شيبسي تايجر المطور',
                'skus' => $updatedSkus,
            ]);

            $soldSku->refresh();
            $this->assertFalse((bool) $soldSku->is_active);
            $this->assertDatabaseHas('products', ['id' => $soldSku->id]);
        } else {
            $this->markTestSkipped('sales_invoices / sales_invoice_items tables not present');
        }
    }

    public function test_creates_family_with_full_parity_fields_and_sku_overrides(): void
    {
        [$tenant, $user] = $this->makeTenantUser('tiger-parity');
        $this->actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $fixtures = $this->seedTigerCatalogFixtures($tenant->id);
        $service = app(ProductFamilyService::class);

        $payload = [
            'name' => 'قهوة مختصة',
            'name_en' => 'Specialty Coffee',
            'slug' => 'specialty-coffee',
            'brand_id' => $fixtures['brand']->id,
            'category_id' => $fixtures['category']->id,
            'attribute_ids' => [$fixtures['flavorAttr']->id, $fixtures['sizeAttr']->id],
            'images' => [
                ['url' => 'https://cdn.example.com/coffee-1.jpg', 'is_primary' => true, 'sort_order' => 0],
                ['url' => 'https://cdn.example.com/coffee-2.jpg', 'is_primary' => false, 'sort_order' => 1],
            ],
            'is_taxable' => false,
            'show_in_store' => true,
            'allow_online_order' => false,
            'product_type' => 'weighted_expiry',
            'is_scale_item' => true,
            'expiry_date' => '2027-06-30',
            'default_min_stock_level' => 7.5,
            'reorder_quantity' => 25,
            'is_active' => true,
            'skus' => [
                [
                    'attribute_values' => [
                        ['attribute_id' => $fixtures['flavorAttr']->id, 'attribute_value_id' => $fixtures['flavors']['جبنة']->id],
                        ['attribute_id' => $fixtures['sizeAttr']->id, 'attribute_value_id' => $fixtures['sizes']['50جم']->id],
                    ],
                    'stock_quantity' => 10,
                    'min_stock_level' => 3.5,
                    'image' => 'https://cdn.example.com/sku-override.jpg',
                    'units' => [
                        [
                            'name' => 'عبوة',
                            'unit_type' => 'base',
                            'factor' => 1,
                            'purchase_price' => 40,
                            'selling_price' => 60,
                            'is_default_sale' => true,
                            'is_default_purchase' => false,
                            'show_in_store' => true,
                            'barcodes' => [
                                ['barcode' => '6289000000011', 'type' => 'manufacturer', 'is_primary' => true],
                                ['barcode' => '6289000000012', 'type' => 'alias', 'is_primary' => false],
                            ],
                        ],
                        [
                            'name' => 'كرتونة',
                            'unit_type' => 'large',
                            'parent_unit_name' => 'عبوة',
                            'factor' => 12,
                            'purchase_price' => 460,
                            'selling_price' => 690,
                            'is_default_sale' => false,
                            'is_default_purchase' => true,
                            'show_in_store' => false,
                            'barcode' => '6289000000022',
                        ],
                    ],
                ],
                [
                    'attribute_values' => [
                        ['attribute_id' => $fixtures['flavorAttr']->id, 'attribute_value_id' => $fixtures['flavors']['كباب']->id],
                        ['attribute_id' => $fixtures['sizeAttr']->id, 'attribute_value_id' => $fixtures['sizes']['100جم']->id],
                    ],
                    'stock_quantity' => 5,
                    'units' => [
                        [
                            'name' => 'عبوة',
                            'unit_type' => 'base',
                            'factor' => 1,
                            'purchase_price' => 50,
                            'selling_price' => 75,
                            'barcode' => '6289000000033',
                        ],
                    ],
                ],
            ],
        ];

        $family = $service->createFamilyWithSkus($tenant->id, $payload);
        $formatted = $service->formatFamily($family);

        $this->assertSame('specialty-coffee', $formatted['slug']);
        $this->assertFalse($formatted['allow_online_order']);
        $this->assertSame('weighted_expiry', $formatted['product_type']);
        $this->assertTrue($formatted['is_scale_item']);
        $this->assertSame('2027-06-30', $formatted['expiry_date']);
        $this->assertSame(7.5, (float) $formatted['default_min_stock_level']);
        $this->assertSame(25.0, (float) $formatted['reorder_quantity']);
        $this->assertCount(2, $formatted['images']);
        $this->assertSame('https://cdn.example.com/coffee-1.jpg', $formatted['primary_image_url']);

        $overridden = collect($formatted['members'])->firstWhere('name', 'قهوة مختصة - جبنة - 50جم');
        $this->assertNotNull($overridden);
        $this->assertSame(3.5, (float) $overridden['min_stock_level']);
        $this->assertSame(25.0, (float) $overridden['reorder_quantity']);
        $this->assertSame('weighted_expiry', $overridden['product_type']);
        $this->assertFalse($overridden['allow_online_order']);
        $this->assertTrue($overridden['is_scale_item']);
        $this->assertSame('2027-06-30', $overridden['expiry_date']);
        $this->assertSame('https://cdn.example.com/sku-override.jpg', $overridden['image']);
        $this->assertCount(3, $overridden['barcodes']);

        $cartonUnit = collect($overridden['units'])->firstWhere('name', 'كرتونة');
        $this->assertNotNull($cartonUnit);
        $this->assertTrue((bool) $cartonUnit['is_default_purchase']);
        $this->assertFalse((bool) $cartonUnit['show_in_store']);

        $inherited = collect($formatted['members'])->firstWhere('name', 'قهوة مختصة - كباب - 100جم');
        $this->assertNotNull($inherited);
        $this->assertSame(7.5, (float) $inherited['min_stock_level']);
        $this->assertSame('https://cdn.example.com/coffee-1.jpg', $inherited['image']);
    }
}

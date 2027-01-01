<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Catalog\ProductBarcodeService;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BrandAndBarcodeRegistryTest extends TestCase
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

    private function makeProductWithUnit(
        Tenant $tenant,
        string $name,
        ?string $barcode = null,
        ?string $brand = null,
        ?int $brandId = null,
    ): array {
        $product = Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => $name,
            'barcode' => $barcode,
            'brand' => $brand,
            'brand_id' => $brandId,
            'unit' => 'كيس',
            'price' => 10.00,
            'selling_price' => 10.00,
            'purchase_price' => 7.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        $unit = ProductUnit::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'كيس',
            'unit_type' => 'base',
            'factor' => 1.0,
            'barcode' => $barcode,
            'is_default_sale' => true,
            'is_default_purchase' => true,
            'show_in_store' => true,
            'purchase_price' => 7.00,
            'selling_price' => 10.00,
            'sort_order' => 0,
        ]);

        return [$product, $unit];
    }

    public function test_brand_backfill_normalizes_whitespace_and_keeps_distinct_brands_separate(): void
    {
        [$tenant] = $this->makeTenantUser('brand-backfill');

        $p1 = Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'تايجر جبنة متبلة',
            'brand' => 'تايجر',
            'price' => 10,
            'selling_price' => 10,
            'is_active' => true,
        ]);

        $p2 = Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'تايجر كباب',
            'brand' => '  تايجر  ',
            'price' => 10,
            'selling_price' => 10,
            'is_active' => true,
        ]);

        $p3 = Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'بيج شيبس ملح وخل',
            'brand' => 'بيج شيبس',
            'price' => 12,
            'selling_price' => 12,
            'is_active' => true,
        ]);

        $migration = require database_path('migrations/2026_12_21_000002_create_brands_table.php');
        $migration->up();
        // Run a second time to verify idempotency.
        $migration->up();

        $brands = Brand::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $brands);
        $this->assertSame('تايجر', $brands[0]->name);
        $this->assertSame('بيج شيبس', $brands[1]->name);

        $this->assertSame($brands[0]->id, $p1->fresh()->brand_id);
        $this->assertSame($brands[0]->id, $p2->fresh()->brand_id);
        $this->assertSame($brands[1]->id, $p3->fresh()->brand_id);
    }

    public function test_brand_crud_mirroring_and_delete_guard(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('brand-crud-a');
        [$tenantB] = $this->makeTenantUser('brand-crud-b');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $createRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/brands', [
                'name' => '  تايجر  ',
                'name_en' => 'Tiger',
            ]);

        $createRes->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'تايجر')
            ->assertJsonPath('data.slug', 'tiger');

        $brandId = (int) $createRes->json('data.id');

        // Duplicate slug input still gets a unique slug per tenant.
        $dupSlugRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/brands', [
                'name' => 'تايجر بلس',
                'slug' => 'tiger',
            ]);
        $dupSlugRes->assertCreated();
        $this->assertSame('tiger-2', $dupSlugRes->json('data.slug'));

        // Tenant B brand must stay isolated from Tenant A list.
        $this->app->instance('current_tenant_id', $tenantB->id);
        Brand::withoutGlobalScopes()->create([
            'tenant_id' => $tenantB->id,
            'name' => 'شركة أخرى',
            'slug' => 'other-co',
            'is_active' => true,
        ]);
        $this->app->instance('current_tenant_id', $tenantA->id);

        [$product] = $this->makeProductWithUnit($tenantA, 'تايجر شطة وليمون', '622100000001', 'تايجر', $brandId);

        $listRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/brands?search=تايجر');
        $listRes->assertOk();
        $this->assertCount(2, $listRes->json('data'));
        $first = collect($listRes->json('data'))->firstWhere('id', $brandId);
        $this->assertSame(1, $first['products_count']);

        // Updating brand name mirrors to linked products.brand.
        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->putJson("/api/brands/{$brandId}", ['name' => 'شيبسي تايجر'])
            ->assertOk()
            ->assertJsonPath('data.name', 'شيبسي تايجر');

        $this->assertSame('شيبسي تايجر', $product->fresh()->brand);

        // Delete without force must return 409 Conflict.
        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->deleteJson("/api/brands/{$brandId}")
            ->assertStatus(409)
            ->assertJsonPath('code', 'BRAND_IN_USE');

        $this->assertDatabaseHas('brands', ['id' => $brandId]);

        // Delete with ?force=1 unlinks product and deletes brand.
        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->deleteJson("/api/brands/{$brandId}?force=1")
            ->assertOk();

        $this->assertDatabaseMissing('brands', ['id' => $brandId]);
        $this->assertNull($product->fresh()->brand_id);
    }

    public function test_barcode_uniqueness_within_tenant_and_cross_tenant_allowance(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('barcode-tenant-a');
        [$tenantB] = $this->makeTenantUser('barcode-tenant-b');

        [$productA1, $unitA1] = $this->makeProductWithUnit($tenantA, 'تايجر جبنة 50جم', '6221111111111');
        [$productA2, $unitA2] = $this->makeProductWithUnit($tenantA, 'تايجر كباب 50جم');
        [$productB1, $unitB1] = $this->makeProductWithUnit($tenantB, 'تايجر جبنة 50جم (متجر آخر)');

        $service = app(ProductBarcodeService::class);
        $service->attachBarcode($tenantA->id, $unitA1, '6221111111111', ProductBarcode::TYPE_MANUFACTURER, true);

        // Cross-tenant allowance: same barcode succeeds in Tenant B.
        $tenantBBarcode = $service->attachBarcode($tenantB->id, $unitB1, '6221111111111', ProductBarcode::TYPE_MANUFACTURER, true);
        $this->assertSame('6221111111111', $tenantBBarcode->barcode);

        // Same tenant duplicate rejected by API with 422.
        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson("/api/products/{$productA2->id}/units/{$unitA2->id}/barcodes", [
                'barcode' => '6221111111111',
                'type' => 'manufacturer',
            ])
            ->assertStatus(422);

        // Check endpoint reports conflict details accurately.
        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/barcodes/check?barcode=6221111111111')
            ->assertOk()
            ->assertJsonPath('available', false)
            ->assertJsonPath('conflict.product_id', $productA1->id)
            ->assertJsonPath('conflict.unit_id', $unitA1->id);

        // Ignoring the owning unit reports available = true.
        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson("/api/barcodes/check?barcode=6221111111111&ignore_unit_id={$unitA1->id}")
            ->assertOk()
            ->assertJsonPath('available', true)
            ->assertJsonPath('conflict', null);

        // DB UNIQUE constraint also blocks raw duplicate inserts in the same tenant.
        $this->expectException(QueryException::class);
        DB::table('product_barcodes')->insert([
            'tenant_id' => $tenantA->id,
            'product_unit_id' => $unitA2->id,
            'barcode' => '6221111111111',
            'type' => 'alias',
            'is_primary' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_alias_resolution_and_primary_auto_promotion_on_delete(): void
    {
        [$tenant, $user] = $this->makeTenantUser('barcode-alias');
        [$product, $unit] = $this->makeProductWithUnit($tenant, 'تايجر شطة 50جم');

        $service = app(ProductBarcodeService::class);
        $primary = $service->attachBarcode($tenant->id, $unit, '6222000000001', ProductBarcode::TYPE_MANUFACTURER, true);
        $aliasOld = $service->attachBarcode($tenant->id, $unit, '6222000000002', ProductBarcode::TYPE_ALIAS, false);
        $aliasNew = $service->attachBarcode($tenant->id, $unit, '6222000000003', ProductBarcode::TYPE_ALIAS, false);

        // Both primary and alias resolve to the same unit.
        $this->assertSame($unit->id, $service->resolveByCode($tenant->id, '6222000000001')?->id);
        $this->assertSame($unit->id, $service->resolveByCode($tenant->id, '6222000000002')?->id);
        $this->assertSame($unit->id, $service->resolveByCode($tenant->id, '6222000000003')?->id);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        // Deleting primary promotes oldest remaining alias (aliasOld) and mirrors to unit & product.
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->deleteJson("/api/barcodes/{$primary->id}")
            ->assertOk();

        $this->assertTrue($aliasOld->fresh()->is_primary);
        $this->assertFalse($aliasNew->fresh()->is_primary);
        $this->assertSame('6222000000002', $unit->fresh()->barcode);
        $this->assertSame('6222000000002', $product->fresh()->barcode);

        // Removing all remaining barcodes clears mirrored columns to null.
        $service->detachBarcode($tenant->id, $aliasOld->id);
        $service->detachBarcode($tenant->id, $aliasNew->id);

        $this->assertNull($unit->fresh()->barcode);
        $this->assertNull($product->fresh()->barcode);
    }

    public function test_sync_unit_barcodes_rejects_intra_payload_duplicates(): void
    {
        [$tenant] = $this->makeTenantUser('barcode-sync-dup');
        [, $unit] = $this->makeProductWithUnit($tenant, 'تايجر ملح 50جم');

        $service = app(ProductBarcodeService::class);

        $this->expectException(ValidationException::class);
        $service->syncUnitBarcodes($tenant->id, $unit, [
            ['barcode' => '6223000000001', 'type' => 'manufacturer', 'is_primary' => true],
            ['barcode' => '6223000000001', 'type' => 'alias', 'is_primary' => false],
        ]);
    }

    public function test_barcode_backfill_logs_collisions_and_handles_orphaned_product_barcodes(): void
    {
        [$tenant, $user] = $this->makeTenantUser('barcode-backfill-conflicts');

        [, $unit1] = $this->makeProductWithUnit($tenant, 'منتج أول', '6229999999999');
        [$product2, $unit2] = $this->makeProductWithUnit($tenant, 'منتج مكرر', '6229999999999');

        // Orphaned product with barcode on products table and no product_units row.
        $orphanProduct = Product::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'منتج قديم بدون وحدات',
            'barcode' => '6228888888888',
            'unit' => 'قطعة',
            'price' => 15,
            'selling_price' => 15,
            'is_active' => true,
        ]);

        $migration = require database_path('migrations/2026_12_21_000003_create_product_barcodes_table.php');
        $migration->up();
        // Run twice to verify conflict logs are not duplicated.
        $migration->up();

        // First unit gets the barcode as primary.
        $this->assertDatabaseHas('product_barcodes', [
            'tenant_id' => $tenant->id,
            'product_unit_id' => $unit1->id,
            'barcode' => '6229999999999',
            'is_primary' => true,
        ]);

        // Second colliding unit is logged in barcode_backfill_conflicts (not silently dropped).
        $conflicts = DB::table('barcode_backfill_conflicts')
            ->where('tenant_id', $tenant->id)
            ->where('barcode', '6229999999999')
            ->where('product_unit_id', $unit2->id)
            ->get();
        $this->assertCount(1, $conflicts);
        $this->assertSame('duplicate_unit_barcode', $conflicts[0]->reason);
        $this->assertSame($product2->id, (int) $conflicts[0]->product_id);

        // Orphaned product got a default base unit and registered barcode.
        $orphanUnit = ProductUnit::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('product_id', $orphanProduct->id)
            ->first();
        $this->assertNotNull($orphanUnit);
        $this->assertDatabaseHas('product_barcodes', [
            'tenant_id' => $tenant->id,
            'product_unit_id' => $orphanUnit->id,
            'barcode' => '6228888888888',
            'is_primary' => true,
        ]);

        // Conflicts API returns unresolved tenant conflicts.
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/barcodes/conflicts');
        $res->assertOk();
        $this->assertNotEmpty($res->json('data'));
    }

    public function test_sync_batch_resolves_alias_barcode_and_applies_carton_conversion(): void
    {
        [$tenant, $user] = $this->makeTenantUser('sync-alias-barcode');

        $warehouse = Warehouse::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => 'المخزن الرئيسي',
            'code' => 'MAIN-1',
            'status' => 'active',
        ]);

        [$product, $baseUnit] = $this->makeProductWithUnit($tenant, 'تايجر جبنة 50جم', '6221000000101');
        $cartonUnit = ProductUnit::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'كرتونة',
            'unit_type' => 'package',
            'factor' => 12.0,
            'barcode' => '6221000000901',
            'is_default_sale' => false,
            'is_default_purchase' => true,
            'selling_price' => 80,
            'purchase_price' => 60,
        ]);

        $service = app(ProductBarcodeService::class);
        $service->attachBarcode($tenant->id, $baseUnit, '6221000000101', ProductBarcode::TYPE_MANUFACTURER, true);
        $service->attachBarcode($tenant->id, $cartonUnit, '6221000000901', ProductBarcode::TYPE_CARTON, true);
        $service->attachBarcode($tenant->id, $cartonUnit, '6229990000901', ProductBarcode::TYPE_ALIAS, false);

        WarehouseInventory::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 50.00,
            'reserved_quantity' => 0.00,
        ]);

        \App\Models\RegisteredDevice::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'device_name' => 'POS-TEST-1',
            'device_fingerprint' => 'fp-brand-sync-1',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $eventId = (string) Str::uuid();
        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-TEST-1',
                'device_fingerprint' => 'fp-brand-sync-1',
                'events' => [
                    [
                        'event_id' => $eventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'warehouse_id' => $warehouse->id,
                            'payment_method' => 'cash',
                            'subtotal' => 160,
                            'grand_total' => 160,
                            'items' => [
                                [
                                    // Omit product_id and product_unit_id to prove alias barcode resolves both.
                                    'barcode' => '6229990000901',
                                    'quantity' => 2,
                                    'unit_price' => 80,
                                    'total' => 160,
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $res->assertOk()
            ->assertJsonFragment(['processed_event_ids' => [$eventId]])
            ->assertJsonPath('failed_event_ids', []);

        $this->assertDatabaseHas('sales_invoice_items', [
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'product_unit_id' => $cartonUnit->id,
            'conversion_factor' => 12,
            'base_quantity' => 24,
        ]);

        $qty = WarehouseInventory::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->value('quantity');
        $this->assertEquals(26.0, (float) $qty);
    }
}

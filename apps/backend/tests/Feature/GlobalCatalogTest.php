<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\GlobalCatalogProduct;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use App\Models\SharedProductMedia;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WarehouseInventory;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GlobalCatalogTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;

    private Tenant $tenantB;

    private User $adminA;

    private User $adminB;

    private User $superAdmin;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        $this->seed(SubscriptionPlanSeeder::class);
        $starterPlan = SubscriptionPlan::where('slug', 'starter')->firstOrFail();

        $this->tenantA = Tenant::create([
            'name' => 'سوبر ماركت الأمل',
            'domain' => 'alamal.mo7i.test',
            'slug' => 'alamal',
            'owner_name' => 'Amal Owner',
            'email' => 'owner@alamal.test',
            'phone' => '0500000011',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => $starterPlan->id,
            'subscription_plan' => 'starter',
        ]);

        $this->tenantB = Tenant::create([
            'name' => 'بقالة السعادة',
            'domain' => 'alsaada.mo7i.test',
            'slug' => 'alsaada',
            'owner_name' => 'Saada Owner',
            'email' => 'owner@alsaada.test',
            'phone' => '0500000022',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => $starterPlan->id,
            'subscription_plan' => 'starter',
        ]);

        $this->adminA = User::create([
            'name' => 'Admin A',
            'email' => 'admin@alamal.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenantA->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->adminB = User::create([
            'name' => 'Admin B',
            'email' => 'admin@alsaada.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenantB->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->superAdmin = User::create([
            'name' => 'Platform Owner',
            'email' => 'super@mo7i.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'is_active' => true,
        ]);
    }

    private function createFakeImageBytesOnDisk(string $path): void
    {
        // Minimal valid 1x1 PNG image (independent of PHP GD extension)
        $png = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            true,
        );
        Storage::disk('public')->put($path, $png ?: '');
    }

    public function test_merchant_nomination_requires_super_admin_verification_and_image_gate(): void
    {
        $srcPath = "tenants/{$this->tenantA->id}/products/milk-original.png";
        $this->createFakeImageBytesOnDisk($srcPath);

        app()->instance('current_tenant_id', $this->tenantA->id);

        $product = Product::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'حليب المراعي كامل الدسم 1 لتر',
            'name_en' => 'Almarai Full Fat Milk 1L',
            'sku' => 'SECRET-SKU-99',
            'barcode' => '6281007009991',
            'brand' => 'المراعي',
            'category' => 'الألبان والمشروبات',
            'unit' => 'عبوة',
            'price' => 7.50,
            'selling_price' => 7.50,
            'purchase_price' => 4.25,
            'stock_quantity' => 140,
            'image' => '/api/media/' . $srcPath,
        ]);

        ProductImage::create([
            'tenant_id' => $this->tenantA->id,
            'product_id' => $product->id,
            'disk' => 'public',
            'path' => $srcPath,
            'url' => '/api/media/' . $srcPath,
            'thumbnail_url' => '/api/media/' . $srcPath,
            'is_primary' => true,
            'sort_order' => 0,
        ]);

        ProductUnit::create([
            'tenant_id' => $this->tenantA->id,
            'product_id' => $product->id,
            'name' => 'عبوة',
            'unit_type' => 'base',
            'factor' => 1,
            'barcode' => '6281007009991',
            'is_default_sale' => true,
            'is_default_purchase' => true,
            'purchase_price' => 4.25,
            'selling_price' => 7.50,
        ]);

        ProductUnit::create([
            'tenant_id' => $this->tenantA->id,
            'product_id' => $product->id,
            'name' => 'كرتونة 12 عبوة',
            'unit_type' => 'large',
            'parent_unit_name' => 'عبوة',
            'factor' => 12,
            'barcode' => '6281007009992',
            'purchase_price' => 48.00,
            'selling_price' => 84.00,
        ]);

        // Merchant A nominates the product
        $nomRes = $this->actingAs($this->adminA)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantA->id])
            ->postJson("/api/products/{$product->id}/nominate-catalog");

        $nomRes->assertCreated();
        $catalogId = (int) $nomRes->json('data.id');
        $this->assertSame('pending_review', $nomRes->json('data.status'));

        // Verify catalog snapshot was stored in catalog/products and NOT referencing tenantA cost/stock
        $catalogRecord = GlobalCatalogProduct::findOrFail($catalogId);
        $this->assertStringStartsWith('/api/media/catalog/products/', (string) $catalogRecord->primary_image_url);
        $catalogJson = json_encode($catalogRecord->toArray());
        $this->assertStringNotContainsString('4.25', (string) $catalogJson);
        $this->assertStringNotContainsString('SECRET-SKU-99', (string) $catalogJson);

        // Tenant B CANNOT see or import pending_review items!
        app()->instance('current_tenant_id', $this->tenantB->id);
        $searchBefore = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->getJson('/api/catalog/search?q=المراعي');
        $searchBefore->assertOk();
        $this->assertCount(0, $searchBefore->json('data.data'));

        $importPending = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/catalog/import', ['catalog_product_id' => $catalogId]);
        $importPending->assertStatus(422);

        // Non-super-admin CANNOT approve
        $this->actingAs($this->adminA)
            ->postJson("/api/super-admin/catalog/{$catalogId}/approve", [])
            ->assertStatus(403);

        // SuperAdmin cannot approve an item whose image is cleared!
        $this->actingAs($this->superAdmin)
            ->postJson("/api/super-admin/catalog/{$catalogId}/approve", [
                'images_json' => [],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['images']);

        // SuperAdmin reviews, refines name, and approves with verified image
        $approveRes = $this->actingAs($this->superAdmin)
            ->postJson("/api/super-admin/catalog/{$catalogId}/approve", [
                'name' => 'حليب المراعي كامل الدسم 1 لتر (معتمد)',
                'brand' => 'المراعي',
            ]);

        $approveRes->assertOk();
        $this->assertSame('approved', $approveRes->json('data.status'));
        $this->assertNotNull($approveRes->json('data.verified_at'));

        // SharedProductMedia is automatically seeded for tier-1 image search
        $this->assertDatabaseHas('shared_product_media', [
            'barcode' => '6281007009991',
            'source' => 'shared_catalog',
        ]);

        // Tenant B can now find and import the approved product
        $searchAfter = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->getJson('/api/catalog/search?q=المراعي');

        $searchAfter->assertOk();
        $this->assertCount(1, $searchAfter->json('data.data'));
        $this->assertFalse($searchAfter->json('data.data.0.already_in_store'));

        // Even if Tenant A deletes their original image/product, Catalog snapshot still works for Tenant B
        Storage::disk('public')->delete($srcPath);

        $importRes = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/catalog/import', [
                'catalog_product_id' => $catalogId,
                'selling_price' => 8.00,
                'purchase_price' => 5.00,
                'stock_quantity' => 25,
            ]);

        $importRes->assertCreated();
        $importedId = (int) $importRes->json('data.id');
        $this->assertSame(8.00, (float) $importRes->json('data.selling_price'));
        $this->assertSame(5.00, (float) $importRes->json('data.purchase_price'));
        $this->assertSame(25.0, (float) $importRes->json('data.stock_quantity'));

        // Verify Tenant B got its own isolated copy of the media file & category & units
        $importedProduct = Product::withoutGlobalScopes()->with(['images', 'units'])->findOrFail($importedId);
        $this->assertSame($this->tenantB->id, $importedProduct->tenant_id);
        $this->assertSame($catalogId, $importedProduct->global_catalog_product_id);
        $this->assertCount(2, $importedProduct->units);
        $this->assertCount(1, $importedProduct->images);
        $this->assertStringStartsWith("tenants/{$this->tenantB->id}/products/", (string) $importedProduct->images->first()->path);
        $this->assertTrue(Storage::disk('public')->exists((string) $importedProduct->images->first()->path));

        // Category auto-created for Tenant B
        $this->assertDatabaseHas('product_categories', [
            'tenant_id' => $this->tenantB->id,
            'name' => 'الألبان والمشروبات',
        ]);

        // Warehouse opening stock recorded
        $this->assertDatabaseHas('warehouse_inventory', [
            'tenant_id' => $this->tenantB->id,
            'product_id' => $importedId,
            'quantity' => 25,
        ]);

        // Searching again in Tenant B now flags already_in_store = true and duplicate import is blocked
        $searchDup = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->getJson('/api/catalog/search?barcode=6281007009991');
        $this->assertTrue($searchDup->json('data.data.0.already_in_store'));

        $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/catalog/import', ['catalog_product_id' => $catalogId])
            ->assertStatus(422);
    }

    public function test_bulk_import_skips_duplicates_resets_private_defaults_and_respects_quota(): void
    {
        $img1 = 'catalog/products/seed-tea.png';
        $img2 = 'catalog/products/seed-coffee.png';
        $this->createFakeImageBytesOnDisk($img1);
        $this->createFakeImageBytesOnDisk($img2);

        $approvedTea = GlobalCatalogProduct::create([
            'name' => 'شاي ليبتون 100 فتلة',
            'name_en' => 'Lipton Tea 100 Bags',
            'normalized_name' => 'شاي ليبتون 100 فتله lipton tea',
            'brand' => 'ليبتون',
            'category_name' => 'المشروبات الساخنة',
            'barcode' => '6221001001111',
            'unit' => 'علبة',
            'suggested_retail_price' => 22.50,
            'images_json' => [[
                'disk' => 'public',
                'path' => $img1,
                'url' => '/api/media/' . $img1,
                'thumbnail_url' => '/api/media/' . $img1,
                'is_primary' => true,
                'sort_order' => 0,
            ]],
            'primary_image_url' => '/api/media/' . $img1,
            'primary_thumbnail_url' => '/api/media/' . $img1,
            'units_json' => [[
                'name' => 'علبة',
                'unit_type' => 'base',
                'factor' => 1,
                'barcode' => '6221001001111',
                'is_default_sale' => true,
                'is_default_purchase' => true,
                'show_in_store' => true,
                'suggested_selling_price' => 22.50,
                'images' => [],
            ]],
            'source_type' => GlobalCatalogProduct::SOURCE_ADMIN,
            'status' => GlobalCatalogProduct::STATUS_APPROVED,
            'verified_at' => now(),
            'verified_by_user_id' => $this->superAdmin->id,
        ]);

        $approvedCoffee = GlobalCatalogProduct::create([
            'name' => 'نسكافيه كلاسيك 200 جم',
            'name_en' => 'Nescafe Classic 200g',
            'normalized_name' => 'نسكافيه كلاسيك 200 جم nescafe classic',
            'brand' => 'نسكافيه',
            'category_name' => 'المشروبات الساخنة',
            'barcode' => '6221001002222',
            'unit' => 'برطمان',
            'suggested_retail_price' => 45.00,
            'images_json' => [[
                'disk' => 'public',
                'path' => $img2,
                'url' => '/api/media/' . $img2,
                'thumbnail_url' => '/api/media/' . $img2,
                'is_primary' => true,
                'sort_order' => 0,
            ]],
            'primary_image_url' => '/api/media/' . $img2,
            'primary_thumbnail_url' => '/api/media/' . $img2,
            'units_json' => [[
                'name' => 'برطمان',
                'unit_type' => 'base',
                'factor' => 1,
                'barcode' => '6221001002222',
                'is_default_sale' => true,
                'is_default_purchase' => true,
                'show_in_store' => true,
                'suggested_selling_price' => 45.00,
                'images' => [],
            ]],
            'source_type' => GlobalCatalogProduct::SOURCE_ADMIN,
            'status' => GlobalCatalogProduct::STATUS_APPROVED,
            'verified_at' => now(),
            'verified_by_user_id' => $this->superAdmin->id,
        ]);

        // Existing product in Tenant B shares barcode with Tea -> should be skipped as duplicate
        app()->instance('current_tenant_id', $this->tenantB->id);
        Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'شاي ليبتون محلي',
            'barcode' => '6221001001111',
            'price' => 20,
            'selling_price' => 20,
            'purchase_price' => 12,
            'stock_quantity' => 5,
        ]);

        $bulkRes = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/catalog/bulk-import', [
                'items' => [
                    ['catalog_product_id' => $approvedTea->id],
                    ['catalog_product_id' => $approvedCoffee->id],
                ],
            ]);

        $bulkRes->assertOk();
        $this->assertSame(1, $bulkRes->json('data.imported_count'));
        $this->assertSame(1, $bulkRes->json('data.skipped_duplicates_count'));

        // Verify imported coffee has purchase_price = 0, stock_quantity = 0, suggested_retail_price = 45.00
        $coffeeProduct = Product::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->where('global_catalog_product_id', $approvedCoffee->id)
            ->firstOrFail();

        $this->assertSame(0.0, (float) $coffeeProduct->purchase_price);
        $this->assertSame(0.0, (float) $coffeeProduct->stock_quantity);
        $this->assertSame(45.0, (float) $coffeeProduct->selling_price);

        // Enforce product quota: limit tenantB to 2 products (currently has 2)
        TenantOverride::create([
            'tenant_id' => $this->tenantB->id,
            'key' => 'max_products',
            'value' => '2',
        ]);

        $img3 = 'catalog/products/seed-sugar.png';
        $this->createFakeImageBytesOnDisk($img3);
        $approvedSugar = GlobalCatalogProduct::create([
            'name' => 'سكر الأسرة 2 كجم',
            'normalized_name' => 'سكر الاسره 2 كجم',
            'barcode' => '6281009998881',
            'unit' => 'كيس',
            'images_json' => [['url' => '/api/media/' . $img3, 'path' => $img3, 'is_primary' => true]],
            'primary_image_url' => '/api/media/' . $img3,
            'units_json' => [['name' => 'كيس', 'unit_type' => 'base', 'factor' => 1, 'barcode' => '6281009998881']],
            'source_type' => GlobalCatalogProduct::SOURCE_ADMIN,
            'status' => GlobalCatalogProduct::STATUS_APPROVED,
            'verified_at' => now(),
            'verified_by_user_id' => $this->superAdmin->id,
        ]);

        $quotaRes = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/catalog/import', ['catalog_product_id' => $approvedSugar->id]);
        $quotaRes->assertStatus(403)
            ->assertJsonPath('code', 'PLAN_LIMIT_REACHED');
    }

    public function test_super_admin_can_reject_submission_and_block_duplicate_approved_barcode(): void
    {
        $img = 'catalog/products/water.png';
        $this->createFakeImageBytesOnDisk($img);

        // Create approved item with barcode 6281111111111
        $this->actingAs($this->superAdmin)
            ->postJson('/api/super-admin/catalog', [
                'name' => 'مياه نوفا 330 مل',
                'barcode' => '6281111111111',
                'category_name' => 'مياه',
                'status' => 'approved',
                'images_json' => [[
                    'url' => '/api/media/' . $img,
                    'path' => $img,
                    'is_primary' => true,
                ]],
            ])
            ->assertCreated();

        // Duplicate approved barcode is rejected
        $this->actingAs($this->superAdmin)
            ->postJson('/api/super-admin/catalog', [
                'name' => 'مياه مكررة',
                'barcode' => '6281111111111',
                'status' => 'approved',
                'images_json' => [[
                    'url' => '/api/media/' . $img,
                    'path' => $img,
                    'is_primary' => true,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['barcode']);

        // Create pending submission and reject with reason
        $pending = GlobalCatalogProduct::create([
            'name' => 'صنف غير واضح',
            'normalized_name' => 'صنف غير واضح',
            'status' => GlobalCatalogProduct::STATUS_PENDING_REVIEW,
            'source_type' => GlobalCatalogProduct::SOURCE_MERCHANT,
            'source_tenant_id' => $this->tenantA->id,
        ]);

        $rejectRes = $this->actingAs($this->superAdmin)
            ->postJson("/api/super-admin/catalog/{$pending->id}/reject", [
                'rejection_reason' => 'الصورة غير مرفقة والاسم غير مكتمل',
            ]);

        $rejectRes->assertOk();
        $this->assertSame('rejected', $rejectRes->json('data.status'));
        $this->assertSame('الصورة غير مرفقة والاسم غير مكتمل', $rejectRes->json('data.rejection_reason'));
    }

    public function test_catalog_media_route_serves_catalog_images_and_store_isolates_prefilled_product(): void
    {
        $catalogImg = 'catalog/products/prefill-juice.png';
        $this->createFakeImageBytesOnDisk($catalogImg);

        // /api/media/catalog/products/... serves cleanly
        $mediaRes = $this->get('/api/media/' . $catalogImg);
        $mediaRes->assertOk();

        $approved = GlobalCatalogProduct::create([
            'name' => 'عصير المراعي برتقال 1 لتر',
            'name_en' => 'Almarai Orange Juice 1L',
            'normalized_name' => 'عصير المراعي برتقال 1 لتر',
            'brand' => 'المراعي',
            'category_name' => 'عصائر',
            'barcode' => '6281007888881',
            'unit' => 'عبوة',
            'suggested_retail_price' => 9.0,
            'images_json' => [[
                'disk' => 'public',
                'path' => $catalogImg,
                'url' => '/api/media/' . $catalogImg,
                'thumbnail_url' => '/api/media/' . $catalogImg,
                'is_primary' => true,
            ]],
            'primary_image_url' => '/api/media/' . $catalogImg,
            'units_json' => [[
                'name' => 'عبوة',
                'unit_type' => 'base',
                'factor' => 1,
                'barcode' => '6281007888881',
            ]],
            'source_type' => GlobalCatalogProduct::SOURCE_ADMIN,
            'status' => GlobalCatalogProduct::STATUS_APPROVED,
            'verified_at' => now(),
            'verified_by_user_id' => $this->superAdmin->id,
        ]);

        // Merchant B creates product pre-filled from catalog via POST /api/products
        app()->instance('current_tenant_id', $this->tenantB->id);
        $storeRes = $this->actingAs($this->adminB)
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenantB->id])
            ->postJson('/api/products', [
                'name' => 'عصير المراعي برتقال 1 لتر',
                'name_en' => 'Almarai Orange Juice 1L',
                'global_catalog_product_id' => $approved->id,
                'barcode' => '6281007888881',
                'selling_price' => 9.5,
                'purchase_price' => 6.0,
                'stock_quantity' => 10,
                'images' => [[
                    'disk' => 'public',
                    'path' => $catalogImg,
                    'url' => '/api/media/' . $catalogImg,
                    'is_primary' => true,
                ]],
            ]);

        $storeRes->assertCreated();
        $createdId = (int) $storeRes->json('data.id');
        $createdImg = ProductImage::withoutGlobalScopes()->where('product_id', $createdId)->firstOrFail();

        // Image was isolated into tenantB directory automatically
        $this->assertStringStartsWith("tenants/{$this->tenantB->id}/products/", (string) $createdImg->path);
        $this->assertSame(1, (int) $approved->fresh()->imports_count);

        // SuperAdmin can browse tenant products and pull into pending_review
        $previewRes = $this->actingAs($this->superAdmin)
            ->getJson('/api/super-admin/catalog/tenant-products?q=عصير');
        $previewRes->assertOk();
        $this->assertNotEmpty($previewRes->json('data'));

        $pullRes = $this->actingAs($this->superAdmin)
            ->postJson('/api/super-admin/catalog/pull-tenant-product', [
                'tenant_id' => $this->tenantB->id,
                'product_id' => $createdId,
            ]);
        $pullRes->assertCreated();
        $this->assertSame('pending_review', $pullRes->json('data.status'));
    }
}

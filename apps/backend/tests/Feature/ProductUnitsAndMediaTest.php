<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductUnitsAndMediaTest extends TestCase
{
    use RefreshDatabase;

    private function tinyPngUpload(string $filename = 'sample.png'): UploadedFile
    {
        // Valid 1x1 transparent PNG (works without php-gd)
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');

        return UploadedFile::fake()->createWithContent($filename, $pngBytes);
    }

    /**
     * @return array{0: Tenant, 1: User}
     */
    private function makeTenantUser(string $subdomain, string $name = 'مدير الاختبار'): array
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
            'name' => $name,
            'email' => $subdomain . '-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }

    public function test_manager_can_upload_and_serve_media_scoped_to_tenant_and_blocks_traversal(): void
    {
        Storage::fake('public');
        [$tenantA, $userA] = $this->makeTenantUser('media-tenant-a');
        [$tenantB, $userB] = $this->makeTenantUser('media-tenant-b');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $uploadRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->post('/api/media/upload', [
                'file' => $this->tinyPngUpload('piece-front.png'),
                'thumbnail' => $this->tinyPngUpload('piece-front-thumb.png'),
                'folder' => 'products',
            ], ['Accept' => 'application/json']);

        $uploadRes->assertCreated()
            ->assertJsonPath('status', 'success');

        $path = (string) $uploadRes->json('data.path');
        $thumbPath = (string) $uploadRes->json('data.thumbnail_path');
        $url = (string) $uploadRes->json('data.url');

        $this->assertStringStartsWith("tenants/{$tenantA->id}/products/", $path);
        $this->assertStringStartsWith("tenants/{$tenantA->id}/products/", $thumbPath);
        $this->assertStringStartsWith('/api/media/', $url);

        Storage::disk('public')->assertExists($path);
        Storage::disk('public')->assertExists($thumbPath);

        $serveRes = $this->get($url);
        $serveRes->assertOk();

        // Path traversal / invalid prefix must be rejected
        $this->get('/api/media/../../etc/passwd')->assertNotFound();
        $this->get('/api/media/other/file.png')->assertNotFound();

        // Tenant B upload lands under Tenant B's own prefix
        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $uploadB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->post('/api/media/upload', [
                'file' => $this->tinyPngUpload('carton.png'),
                'folder' => 'products',
            ], ['Accept' => 'application/json']);

        $uploadB->assertCreated();
        $this->assertStringStartsWith("tenants/{$tenantB->id}/products/", (string) $uploadB->json('data.path'));
    }

    public function test_product_persists_multiple_units_with_separate_image_galleries_and_updates_cleanly(): void
    {
        [$tenant, $user] = $this->makeTenantUser('units-gallery-store');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $payload = [
            'name' => 'عصير برتقال طبيعي',
            'category' => 'مشروبات',
            'stock_quantity' => 48,
            'min_stock_level' => 6,
            'show_in_store' => true,
            'images' => [
                [
                    'url' => '/api/media/tenants/' . $tenant->id . '/products/product-hero.png',
                    'thumbnail_url' => '/api/media/tenants/' . $tenant->id . '/products/product-hero-thumb.png',
                    'is_primary' => true,
                    'sort_order' => 0,
                ],
            ],
            'units' => [
                [
                    'name' => 'قطعة',
                    'unit_type' => 'base',
                    'factor' => 1,
                    'barcode' => 'JUICE-PIECE-100',
                    'is_default_sale' => true,
                    'is_default_purchase' => false,
                    'show_in_store' => true,
                    'purchase_price' => 3.5,
                    'selling_price' => 5.0,
                    'images' => [
                        [
                            'url' => '/api/media/tenants/' . $tenant->id . '/products/piece-1.png',
                            'thumbnail_url' => '/api/media/tenants/' . $tenant->id . '/products/piece-1-thumb.png',
                            'is_primary' => true,
                            'sort_order' => 0,
                        ],
                        [
                            'url' => '/api/media/tenants/' . $tenant->id . '/products/piece-2.png',
                            'is_primary' => false,
                            'sort_order' => 1,
                        ],
                    ],
                ],
                [
                    'name' => 'كرتونة',
                    'unit_type' => 'large',
                    'parent_unit_name' => 'قطعة',
                    'factor' => 12,
                    'barcode' => 'JUICE-CARTON-1200',
                    'is_default_sale' => false,
                    'is_default_purchase' => true,
                    'show_in_store' => true,
                    'purchase_price' => 40.0,
                    'selling_price' => 54.0,
                    'images' => [
                        [
                            'url' => '/api/media/tenants/' . $tenant->id . '/products/carton-1.png',
                            'thumbnail_url' => '/api/media/tenants/' . $tenant->id . '/products/carton-1-thumb.png',
                            'is_primary' => true,
                            'sort_order' => 0,
                        ],
                    ],
                ],
            ],
        ];

        $createRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/products', $payload);

        $createRes->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'عصير برتقال طبيعي')
            ->assertJsonCount(1, 'data.images')
            ->assertJsonCount(2, 'data.units')
            ->assertJsonPath('data.units.0.name', 'قطعة')
            ->assertJsonCount(2, 'data.units.0.images')
            ->assertJsonPath('data.units.0.image_url', '/api/media/tenants/' . $tenant->id . '/products/piece-1.png')
            ->assertJsonPath('data.units.0.available_stock', 48)
            ->assertJsonPath('data.units.1.name', 'كرتونة')
            ->assertJsonCount(1, 'data.units.1.images')
            ->assertJsonPath('data.units.1.image_url', '/api/media/tenants/' . $tenant->id . '/products/carton-1.png')
            ->assertJsonPath('data.units.1.available_stock', 4);

        $productId = (int) $createRes->json('data.id');
        $cartonUnitId = (int) $createRes->json('data.units.1.id');

        // Searching by carton barcode should find the product
        $searchRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/products?search=JUICE-CARTON-1200');
        $searchRes->assertOk()
            ->assertJsonCount(1, 'data.data')
            ->assertJsonPath('data.data.0.id', $productId);

        // Price checker resolves carton barcode with carton unit price & carton image
        $priceCheckRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/sales/price-check?barcode=JUICE-CARTON-1200');
        $priceCheckRes->assertOk()
            ->assertJsonPath('data.unit', 'كرتونة')
            ->assertJsonPath('data.price', 54)
            ->assertJsonPath('data.matched_unit.id', $cartonUnitId)
            ->assertJsonPath('data.matched_unit.factor', 12)
            ->assertJsonPath('data.image_url', '/api/media/tenants/' . $tenant->id . '/products/carton-1.png');

        // Update product: change carton primary image & keep piece unit cleanly
        $updatePayload = $payload;
        $updatePayload['units'][1]['images'][0]['url'] = '/api/media/tenants/' . $tenant->id . '/products/carton-v2.png';

        $updateRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->putJson("/api/products/{$productId}", $updatePayload);

        $updateRes->assertOk()
            ->assertJsonPath('data.units.1.image_url', '/api/media/tenants/' . $tenant->id . '/products/carton-v2.png');

        $this->assertSame(
            4,
            ProductImage::withoutGlobalScopes()->where('product_id', $productId)->count()
        );
        $this->assertSame(
            2,
            ProductUnit::withoutGlobalScopes()->where('product_id', $productId)->count()
        );
    }

    public function test_pos_and_storefront_sales_deduct_stock_using_unit_conversion_factor_and_respect_tenant(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('unit-sale-a');
        [$tenantB] = $this->makeTenantUser('unit-sale-b');

        $warehouseA = Warehouse::create([
            'tenant_id' => $tenantA->id,
            'code' => 'WH-MAIN-' . $tenantA->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $userA->id,
            'status' => 'active',
        ]);

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $createRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/products', [
                'name' => 'حليب طازج',
                'stock_quantity' => 50,
                'show_in_store' => true,
                'units' => [
                    [
                        'name' => 'قطعة',
                        'unit_type' => 'base',
                        'factor' => 1,
                        'barcode' => 'MILK-1',
                        'is_default_sale' => true,
                        'show_in_store' => true,
                        'purchase_price' => 4,
                        'selling_price' => 6,
                        'images' => [
                            ['url' => '/api/media/tenants/' . $tenantA->id . '/products/milk-piece.png', 'is_primary' => true],
                        ],
                    ],
                    [
                        'name' => 'كرتونة',
                        'unit_type' => 'large',
                        'factor' => 12,
                        'barcode' => 'MILK-12',
                        'is_default_sale' => false,
                        'show_in_store' => true,
                        'purchase_price' => 45,
                        'selling_price' => 66,
                        'images' => [
                            ['url' => '/api/media/tenants/' . $tenantA->id . '/products/milk-carton.png', 'is_primary' => true],
                        ],
                    ],
                ],
            ]);

        $createRes->assertCreated();
        $productId = (int) $createRes->json('data.id');
        $cartonUnitId = (int) $createRes->json('data.units.1.id');

        // 1) POS sale of 2 cartons => deducts 2 * 12 = 24 base pieces -> remaining 26
        $posRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 132,
                'warehouse_id' => $warehouseA->id,
                'items' => [
                    [
                        'product_id' => $productId,
                        'product_unit_id' => $cartonUnitId,
                        'unit_name' => 'كرتونة',
                        'conversion_factor' => 12,
                        'quantity' => 2,
                        'unit_price' => 66,
                    ],
                ],
            ]);

        $posRes->assertCreated();
        $product = Product::withoutGlobalScopes()->findOrFail($productId);
        $this->assertEquals(26.0, (float) $product->stock_quantity);

        $inv = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $warehouseA->id)
            ->where('product_id', $productId)
            ->first();
        $this->assertNotNull($inv);
        $this->assertEquals(26.0, (float) $inv->quantity);

        // 2) Public storefront shows units with per-unit images & updated stock_in_unit
        $storeRes = $this->getJson('/api/public/storefront?tenant=' . $tenantA->subdomain);
        $storeRes->assertOk()
            ->assertJsonPath('data.products.0.units.0.name', 'قطعة')
            ->assertJsonPath('data.products.0.units.0.stock_in_unit', 26)
            ->assertJsonPath('data.products.0.units.0.image_url', '/api/media/tenants/' . $tenantA->id . '/products/milk-piece.png')
            ->assertJsonPath('data.products.0.units.1.name', 'كرتونة')
            ->assertJsonPath('data.products.0.units.1.stock_in_unit', 2.167)
            ->assertJsonPath('data.products.0.units.1.image_url', '/api/media/tenants/' . $tenantA->id . '/products/milk-carton.png');

        // 3) Storefront order for 1 carton => server computes 66 SAR and deducts 12 base pieces -> remaining 14
        $orderRes = $this->postJson('/api/public/storefront/orders?tenant=' . $tenantA->subdomain, [
            'customer_name' => 'أحمد العميل',
            'customer_phone' => '0501234567',
            'payment_method' => 'cash',
            'items' => [
                [
                    'product_id' => $productId,
                    'product_unit_id' => $cartonUnitId,
                    'unit_name' => 'كرتونة',
                    'quantity' => 1,
                ],
            ],
        ]);

        $orderRes->assertCreated()
            ->assertJsonPath('data.total_net', 66);

        $product->refresh();
        $this->assertEquals(14.0, (float) $product->stock_quantity);

        // 4) Cross-tenant unit_id on another tenant's storefront must fail validation
        $badOrder = $this->postJson('/api/public/storefront/orders?tenant=' . $tenantB->subdomain, [
            'customer_name' => 'عميل آخر',
            'customer_phone' => '0500000000',
            'items' => [
                [
                    'product_id' => $productId,
                    'product_unit_id' => $cartonUnitId,
                    'quantity' => 1,
                ],
            ],
        ]);
        $badOrder->assertNotFound();
    }

    public function test_bulk_media_import_zip_supports_dry_run_unit_matching_multi_image_and_security_rejection(): void
    {
        Storage::fake('public');
        [$tenantA, $userA] = $this->makeTenantUser('bulk-zip-a');
        [$tenantB, $userB] = $this->makeTenantUser('bulk-zip-b');

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);
        $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->postJson('/api/products', [
                'name' => 'منتج مستأجر آخر',
                'sku' => 'TENANT-B-SKU',
                'units' => [
                    ['name' => 'قطعة', 'unit_type' => 'base', 'factor' => 1, 'barcode' => 'OTHER-UNIT-999', 'selling_price' => 10],
                ],
            ])->assertCreated();

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);
        $createA = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/products', [
                'name' => 'بيبسي عبوة',
                'sku' => 'SKU-BULK-01',
                'units' => [
                    ['name' => 'قطعة', 'unit_type' => 'base', 'factor' => 1, 'barcode' => 'UNIT-100', 'is_default_sale' => true, 'selling_price' => 3],
                    ['name' => 'كرتونة', 'unit_type' => 'large', 'factor' => 24, 'barcode' => 'UNIT-200', 'selling_price' => 65],
                ],
            ])->assertCreated();

        $productId = (int) $createA->json('data.id');
        $pieceUnitId = (int) $createA->json('data.units.0.id');
        $cartonUnitId = (int) $createA->json('data.units.1.id');

        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $tmpZip = tempnam(sys_get_temp_dir(), 'bulk_zip_') . '.zip';
        $zip = new \ZipArchive();
        $this->assertTrue($zip->open($tmpZip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) === true);
        $zip->addFromString('UNIT-200_1.png', $pngBytes);
        $zip->addFromString('UNIT-200_2.png', $pngBytes);
        $zip->addFromString('SKU-BULK-01__قطعة.png', $pngBytes);
        $zip->addFromString('OTHER-UNIT-999.png', $pngBytes);
        $zip->addFromString('evil.php', '<?php system($_GET["c"]);');
        $zip->addFromString('fake.png', '<?php echo "not an image";');
        $zip->close();

        try {
            $dryFile = new UploadedFile($tmpZip, 'catalog.zip', 'application/zip', null, true);
            $dryRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
                ->post('/api/products/media/bulk-import', [
                    'zip_file' => $dryFile,
                    'dry_run' => 'true',
                ], ['Accept' => 'application/json']);

            $dryRes->assertOk()
                ->assertJsonPath('status', 'success')
                ->assertJsonPath('dry_run', true)
                ->assertJsonPath('summary.total', 6)
                ->assertJsonPath('summary.matched_units', 3)
                ->assertJsonPath('summary.unmatched', 1)
                ->assertJsonPath('summary.rejected', 2)
                ->assertJsonPath('summary.imported', 0);

            $this->assertSame(0, ProductImage::withoutGlobalScopes()->where('product_id', $productId)->count());

            $commitFile = new UploadedFile($tmpZip, 'catalog.zip', 'application/zip', null, true);
            $commitRes = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
                ->post('/api/products/media/bulk-import', [
                    'zip_file' => $commitFile,
                    'dry_run' => 'false',
                ], ['Accept' => 'application/json']);

            $commitRes->assertOk()
                ->assertJsonPath('dry_run', false)
                ->assertJsonPath('summary.imported', 3);

            $this->assertSame(
                2,
                ProductImage::withoutGlobalScopes()->where('product_unit_id', $cartonUnitId)->count()
            );
            $this->assertSame(
                1,
                ProductImage::withoutGlobalScopes()->where('product_unit_id', $pieceUnitId)->count()
            );

            $cartonPrimary = ProductImage::withoutGlobalScopes()
                ->where('product_unit_id', $cartonUnitId)
                ->where('is_primary', true)
                ->first();
            $this->assertNotNull($cartonPrimary);
            $this->assertStringStartsWith("tenants/{$tenantA->id}/products/", (string) $cartonPrimary->path);
            Storage::disk('public')->assertExists((string) $cartonPrimary->path);
        } finally {
            @unlink($tmpZip);
        }
    }

    public function test_bulk_media_import_csv_supports_zip_entries_and_external_urls(): void
    {
        Storage::fake('public');
        [$tenant, $user] = $this->makeTenantUser('bulk-csv-store');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $createRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/products', [
                'name' => 'مياه معدنية',
                'sku' => 'WATER-500',
                'barcode' => 'W-500',
                'units' => [
                    ['name' => 'قارورة', 'unit_type' => 'base', 'factor' => 1, 'barcode' => 'W-500-UNIT', 'is_default_sale' => true, 'selling_price' => 1.5],
                ],
            ])->assertCreated();

        $productId = (int) $createRes->json('data.id');
        $unitId = (int) $createRes->json('data.units.0.id');

        $csvContent = implode("\n", [
            'sku,product_barcode,unit_barcode,unit_name,image,is_primary',
            'WATER-500,W-500,W-500-UNIT,قارورة,https://cdn.example.com/water-unit.webp,true',
            'WATER-500,W-500,,,https://cdn.example.com/water-product.webp,true',
        ]);
        $csvFile = UploadedFile::fake()->createWithContent('mapping.csv', $csvContent);

        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->post('/api/products/media/bulk-import', [
                'csv_file' => $csvFile,
                'dry_run' => 'false',
            ], ['Accept' => 'application/json']);

        $res->assertOk()
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.matched_units', 1)
            ->assertJsonPath('summary.matched_products', 1)
            ->assertJsonPath('summary.imported', 2);

        $this->assertSame(
            'https://cdn.example.com/water-unit.webp',
            ProductUnit::withoutGlobalScopes()->findOrFail($unitId)->image
        );
        $this->assertSame(
            'https://cdn.example.com/water-product.webp',
            Product::withoutGlobalScopes()->findOrFail($productId)->image
        );
    }
}

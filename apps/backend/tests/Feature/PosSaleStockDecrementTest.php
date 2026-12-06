<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosSaleStockDecrementTest extends TestCase
{
    use RefreshDatabase;

    public function test_completed_pos_sale_decrements_product_and_warehouse_stock(): void
    {
        $tenant = Tenant::create([
            'name' => 'متجر خصم المخزون',
            'subdomain' => 'stock-sale-' . uniqid(),
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'كاشير الاختبار',
            'email' => 'stock-cashier-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-MAIN-' . $tenant->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'ماء معدني',
            'barcode' => 'WATER-001',
            'price' => 5.00,
            'sale_price' => 5.00,
            'purchase_price' => 3.00,
            'stock_quantity' => 20,
            'unit' => 'قطعة',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 20,
            'reserved_quantity' => 0,
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 15,
                'warehouse_id' => $warehouse->id,
                'customer_name' => 'عميل نقدي يومي',
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_name' => $product->name,
                        'quantity' => 3,
                        'unit_price' => 5,
                        'cost_price' => 3,
                    ],
                ],
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success');

        $product->refresh();
        $this->assertEquals(17.0, (float) $product->stock_quantity);

        $inventory = WarehouseInventory::where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->first();
        $this->assertNotNull($inventory);
        $this->assertEquals(17.0, (float) $inventory->quantity);

        $this->assertDatabaseHas('stock_transactions', [
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'type' => 'out',
            'reference_type' => 'sales_invoice',
        ]);

        $transaction = StockTransaction::where('reference_type', 'sales_invoice')
            ->where('product_id', $product->id)
            ->first();
        $this->assertNotNull($transaction);
        $this->assertEquals(3.0, (float) $transaction->quantity);
        $this->assertEquals(17.0, (float) $transaction->balance_after);
    }

    public function test_pos_sale_stock_decrement_is_tenant_scoped(): void
    {
        $tenantA = Tenant::create([
            'name' => 'متجر أ',
            'subdomain' => 'stock-a-' . uniqid(),
            'currency' => 'SAR',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);
        $tenantB = Tenant::create([
            'name' => 'متجر ب',
            'subdomain' => 'stock-b-' . uniqid(),
            'currency' => 'SAR',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $userA = User::create([
            'name' => 'كاشير أ',
            'email' => 'stock-a-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenantA->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->app->instance('current_tenant_id', $tenantA->id);
        $productA = Product::create([
            'tenant_id' => $tenantA->id,
            'name' => 'منتج أ',
            'barcode' => 'A-001',
            'price' => 10,
            'stock_quantity' => 50,
        ]);

        $this->app->instance('current_tenant_id', $tenantB->id);
        $productB = Product::create([
            'tenant_id' => $tenantB->id,
            'name' => 'منتج ب',
            'barcode' => 'B-001',
            'price' => 10,
            'stock_quantity' => 50,
        ]);

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 20,
                'items' => [
                    [
                        'product_id' => $productA->id,
                        'product_name' => $productA->name,
                        'quantity' => 2,
                        'unit_price' => 10,
                        'cost_price' => 6,
                    ],
                ],
            ]);

        $response->assertCreated();

        $productA->refresh();
        $this->assertEquals(48.0, (float) $productA->stock_quantity);

        $this->app->instance('current_tenant_id', $tenantB->id);
        $productB->refresh();
        $this->assertEquals(50.0, (float) $productB->stock_quantity);
    }

    public function test_product_opening_stock_populates_warehouse_total_and_stays_aligned_after_sale(): void
    {
        $tenant = Tenant::create([
            'name' => 'متجر الرصيد الافتتاحي',
            'subdomain' => 'opening-stock-' . uniqid(),
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'مالك المتجر',
            'email' => 'owner-opening-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-MAIN-' . $tenant->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $createRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/products', [
                'name' => 'منتج اختبار 6',
                'price' => 10,
                'selling_price' => 10,
                'purchase_price' => 8,
                'stock_quantity' => 50,
                'min_stock_level' => 5,
                'unit' => 'قطعة',
                'is_taxable' => true,
            ]);

        $createRes->assertCreated();
        $productId = (int) $createRes->json('data.id');

        $whBefore = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/inventory/warehouses');
        $whBefore->assertOk();
        $this->assertEquals(50.0, (float) $whBefore->json('data.0.total_stock'));

        $this->assertDatabaseHas('stock_transactions', [
            'warehouse_id' => $warehouse->id,
            'product_id' => $productId,
            'type' => 'in',
            'reference_type' => 'opening_stock',
        ]);

        $saleRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 10,
                'customer_name' => 'عميل نقدي يومي',
                'items' => [
                    [
                        'product_id' => $productId,
                        'product_name' => 'منتج اختبار 6',
                        'quantity' => 1,
                        'unit_price' => 10,
                        'cost_price' => 8,
                    ],
                ],
            ]);

        $saleRes->assertCreated();

        $product = Product::findOrFail($productId);
        $this->assertEquals(49.0, (float) $product->stock_quantity);

        $whAfter = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/inventory/warehouses');
        $whAfter->assertOk();
        $this->assertEquals(49.0, (float) $whAfter->json('data.0.total_stock'));
    }

    public function test_sale_on_product_without_warehouse_inventory_row_uses_catalog_stock_instead_of_going_negative(): void
    {
        $tenant = Tenant::create([
            'name' => 'متجر منتج قديم',
            'subdomain' => 'legacy-stock-' . uniqid(),
            'currency' => 'SAR',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'مدير المتجر',
            'email' => 'legacy-owner-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-MAIN-' . $tenant->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);

        $this->app->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'منتج قبل المزامنة',
            'price' => 10,
            'purchase_price' => 8,
            'stock_quantity' => 50,
        ]);

        Sanctum::actingAs($user);

        $saleRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 10,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_name' => $product->name,
                        'quantity' => 1,
                        'unit_price' => 10,
                        'cost_price' => 8,
                    ],
                ],
            ]);

        $saleRes->assertCreated();

        $product->refresh();
        $this->assertEquals(49.0, (float) $product->stock_quantity);

        $inventory = WarehouseInventory::where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->first();
        $this->assertNotNull($inventory);
        $this->assertEquals(49.0, (float) $inventory->quantity);
    }
}

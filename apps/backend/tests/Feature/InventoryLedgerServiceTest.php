<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\PurchaseInvoiceItem;
use App\Models\PurchaseReturnItem;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SalesReturnItem;
use App\Models\SalesReturnsInvoice;
use App\Models\StockTransaction;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\InventoryLedgerService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class InventoryLedgerServiceTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Tenant, 1: User, 2: Warehouse}
     */
    private function createTenantContext(string $suffix): array
    {
        $tenant = Tenant::create([
            'name' => 'متجر ' . $suffix,
            'subdomain' => 'ledger-' . $suffix . '-' . uniqid(),
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'مدير ' . $suffix,
            'email' => 'ledger-' . $suffix . '-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-' . $tenant->id . '-' . strtoupper($suffix),
            'name' => 'المخزن الرئيسي ' . $suffix,
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);

        return [$tenant, $user, $warehouse];
    }

    public function test_carton_sale_return_and_void_return_round_trip_keeps_exact_stock(): void
    {
        [$tenant, $user, $warehouse] = $this->createTenantContext('roundtrip');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'شيبسي تايجر جبنة 50جم',
            'barcode' => 'TIGER-CH-50',
            'price' => 10.00,
            'sale_price' => 10.00,
            'purchase_price' => 7.00,
            'stock_quantity' => 100.00,
            'unit' => 'كيس',
        ]);

        $cartonUnit = ProductUnit::create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'كرتونة',
            'unit_type' => 'large',
            'parent_unit_name' => 'كيس',
            'factor' => 24,
            'barcode' => 'TIGER-CH-50-CTN',
            'selling_price' => 220.00,
            'purchase_price' => 160.00,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 100.00,
            'reserved_quantity' => 0.00,
        ]);

        // 1) Sell 1 carton (factor = 24) => 100 - 24 = 76
        $saleRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 220,
                'warehouse_id' => $warehouse->id,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_unit_id' => $cartonUnit->id,
                        'unit_name' => 'كرتونة',
                        'conversion_factor' => 24,
                        'quantity' => 1,
                        'unit_price' => 220,
                    ],
                ],
            ]);

        $saleRes->assertCreated();
        $invoiceId = (int) $saleRes->json('data.id');

        $saleItem = SalesInvoiceItem::where('invoice_id', $invoiceId)->firstOrFail();
        $this->assertSame($cartonUnit->id, (int) $saleItem->product_unit_id);
        $this->assertEquals(24.0, (float) $saleItem->conversion_factor);
        $this->assertEquals(24.0, (float) $saleItem->base_quantity);

        $this->assertEquals(76.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(
            76.0,
            (float) WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->value('quantity')
        );

        // 2) Return 1 carton => 76 + 24 = 100
        $returnRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/returns', [
                'original_invoice_id' => $invoiceId,
                'warehouse_id' => $warehouse->id,
                'refund_method' => 'cash',
                'items' => [
                    [
                        'invoice_item_id' => $saleItem->id,
                        'product_id' => $product->id,
                        'quantity' => 1,
                        'unit_price' => 220,
                        'condition' => 'good',
                    ],
                ],
            ]);

        $returnRes->assertCreated();
        $returnId = (int) $returnRes->json('data.id');

        $returnItem = SalesReturnItem::where('return_invoice_id', $returnId)->firstOrFail();
        $this->assertSame($cartonUnit->id, (int) $returnItem->product_unit_id);
        $this->assertEquals(24.0, (float) $returnItem->conversion_factor);
        $this->assertEquals(24.0, (float) $returnItem->base_quantity);

        $this->assertEquals(100.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(
            100.0,
            (float) WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->value('quantity')
        );

        // 3) Void that return => 100 - 24 = 76 (net delta of return + void = 0)
        $voidRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/sales/returns/{$returnId}/void", [
                'warehouse_id' => $warehouse->id,
                'reason' => 'اختبار إلغاء مرتجع كرتونة',
            ]);

        $voidRes->assertOk()
            ->assertJsonPath('data.status', 'voided');

        $this->assertEquals(76.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(
            76.0,
            (float) WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->value('quantity')
        );

        $voidTx = StockTransaction::where('reference_type', 'sales_return_void')
            ->where('reference_id', $returnId)
            ->first();
        $this->assertNotNull($voidTx);
        $this->assertEquals('out', $voidTx->type);
        $this->assertEquals(24.0, (float) $voidTx->quantity);
        $this->assertEquals(76.0, (float) $voidTx->balance_after);
    }

    public function test_void_return_falls_back_to_original_invoice_item_factor_for_legacy_rows(): void
    {
        [$tenant, $user, $warehouse] = $this->createTenantContext('legacyvoid');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'منتج مرتجع قديم',
            'price' => 10.00,
            'stock_quantity' => 50.00,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 50.00,
        ]);

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenant->id,
            'invoice_no' => 'INV-LEG-' . uniqid(),
            'status' => 'partially_returned',
            'payment_method' => 'cash',
            'total_net' => 240,
        ]);

        SalesInvoiceItem::create([
            'tenant_id' => $tenant->id,
            'invoice_id' => $invoice->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'unit_name' => 'كرتونة',
            'conversion_factor' => 24,
            'base_quantity' => 24,
            'quantity' => 1,
            'unit_price' => 240,
            'total_price' => 240,
        ]);

        $returnInvoice = SalesReturnsInvoice::create([
            'tenant_id' => $tenant->id,
            'return_no' => 'RET-LEG-' . uniqid(),
            'original_invoice_id' => $invoice->id,
            'original_invoice_no' => $invoice->invoice_no,
            'refund_method' => 'cash',
            'net_refund' => 240,
            'status' => 'completed',
        ]);

        SalesReturnItem::create([
            'tenant_id' => $tenant->id,
            'return_invoice_id' => $returnInvoice->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'unit_name' => 'كرتونة',
            'conversion_factor' => 0,
            'base_quantity' => 0,
            'quantity' => 1,
            'unit_price' => 240,
            'refund_amount' => 240,
            'condition' => 'good',
        ]);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/sales/returns/{$returnInvoice->id}/void", [
                'warehouse_id' => $warehouse->id,
            ])
            ->assertOk();

        $this->assertEquals(26.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(
            26.0,
            (float) WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->value('quantity')
        );
    }

    public function test_offline_sync_sale_applies_conversion_factor_and_allows_negative_stock(): void
    {
        [$tenant, $user, $warehouse] = $this->createTenantContext('sync');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'حليب طازج',
            'barcode' => 'MILK-BASE',
            'price' => 10.00,
            'stock_quantity' => 5.00,
        ]);

        \App\Models\RegisteredDevice::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'device_name' => 'POS-OFFLINE-1',
            'device_fingerprint' => 'fp-ledger-sync-1',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);

        $cartonUnit = \App\Models\ProductUnit::create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'كرتونة',
            'unit_type' => 'package',
            'factor' => 12,
            'selling_price' => 110.00,
            'purchase_price' => 90.00,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 5.00,
        ]);

        $eventId = (string) Str::uuid();
        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-OFFLINE-1',
                'tenant_id' => $tenant->id,
                'device_fingerprint' => 'fp-ledger-sync-1',
                'events' => [
                    [
                        'event_id' => $eventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'client_uuid' => $eventId,
                            'invoice_number' => 'OFF-CTN-01',
                            'warehouse_id' => $warehouse->id,
                            'subtotal' => 110,
                            'grand_total' => 110,
                            'paid_amount' => 110,
                            'payment_method' => 'cash',
                            'items' => [
                                [
                                    'product_id' => $product->id,
                                    'product_unit_id' => $cartonUnit->id,
                                    'product_name' => $product->name,
                                    'unit_name' => 'كرتونة',
                                    'conversion_factor' => 12,
                                    'quantity' => 1,
                                    'unit_price' => 110,
                                    'total' => 110,
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $res->assertOk()
            ->assertJsonPath('processed_event_ids.0', $eventId)
            ->assertJsonCount(0, 'failed_event_ids');

        // 5 - (1 * 12) = -7 (negative allowed for optimistic offline sync)
        $this->assertEquals(-7.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(
            -7.0,
            (float) WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->value('quantity')
        );

        $invoice = SalesInvoice::withoutGlobalScopes()->where('client_uuid', $eventId)->firstOrFail();
        $item = SalesInvoiceItem::where('invoice_id', $invoice->id)->firstOrFail();
        $this->assertEquals(12.0, (float) $item->conversion_factor);
        $this->assertEquals(12.0, (float) $item->base_quantity);
    }

    public function test_purchase_invoice_and_return_preserve_four_decimal_base_quantity_precision(): void
    {
        [$tenant, $user, $warehouse] = $this->createTenantContext('purchase');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $supplier = Supplier::create([
            'tenant_id' => $tenant->id,
            'code' => 'SUP-PREC-1',
            'name' => 'مورد الدقة العشرية',
            'current_balance' => 0,
            'status' => 'active',
        ]);

        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'منتج وزني دقيق',
            'price' => 100.00,
            'purchase_price' => 50.00,
            'stock_quantity' => 0.00,
        ]);

        $unit = ProductUnit::create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'عبوة خاصة',
            'unit_type' => 'base',
            'factor' => 0.1234,
            'selling_price' => 20.00,
            'purchase_price' => 10.00,
        ]);

        $invRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/purchases/invoices', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'invoice_date' => date('Y-m-d'),
                'paid_amount' => 0,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_unit_id' => $unit->id,
                        'unit_name' => 'عبوة خاصة',
                        'unit_factor' => 0.1234,
                        'quantity' => 2,
                        'unit_price' => 10.00,
                    ],
                ],
            ]);

        $invRes->assertCreated();
        $purchaseInvoiceId = (int) $invRes->json('data.id');

        $invItem = PurchaseInvoiceItem::where('purchase_invoice_id', $purchaseInvoiceId)->firstOrFail();
        $this->assertSame($unit->id, (int) $invItem->product_unit_id);
        $this->assertEquals(0.1234, (float) $invItem->unit_factor);
        $this->assertEquals(0.1234, (float) $invItem->conversion_factor);
        $this->assertEquals(0.2468, (float) $invItem->base_quantity);

        $retRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/purchases/returns', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'purchase_invoice_id' => $purchaseInvoiceId,
                'return_date' => date('Y-m-d'),
                'refund_method' => 'credit_balance',
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_unit_id' => $unit->id,
                        'unit_name' => 'عبوة خاصة',
                        'unit_factor' => 0.1234,
                        'quantity' => 2,
                        'unit_price' => 10.00,
                    ],
                ],
            ]);

        $retRes->assertCreated();
        $purchaseReturnId = (int) $retRes->json('data.id');

        $retItem = PurchaseReturnItem::where('purchase_return_id', $purchaseReturnId)->firstOrFail();
        $this->assertSame($unit->id, (int) $retItem->product_unit_id);
        $this->assertEquals(0.1234, (float) $retItem->unit_factor);
        $this->assertEquals(0.1234, (float) $retItem->conversion_factor);
        $this->assertEquals(0.2468, (float) $retItem->base_quantity);

        $this->assertEquals(0.0, (float) $product->fresh()->stock_quantity);
    }

    public function test_inventory_ledger_enforces_tenant_isolation(): void
    {
        [$tenantA, , $warehouseA] = $this->createTenantContext('iso-a');
        [$tenantB, , $warehouseB] = $this->createTenantContext('iso-b');

        $this->app->instance('current_tenant_id', $tenantB->id);
        $productB = Product::create([
            'tenant_id' => $tenantB->id,
            'name' => 'منتج مستأجر ب',
            'price' => 15.00,
            'stock_quantity' => 30.00,
        ]);

        $ledger = app(InventoryLedgerService::class);

        // Tenant A cannot mutate Tenant B's product
        $caughtProduct = false;
        try {
            $ledger->applyMovement(
                tenantId: $tenantA->id,
                productId: $productB->id,
                warehouse: $warehouseA,
                quantity: 1,
                conversionFactor: 1,
                direction: 'out',
                referenceType: 'adjustment',
                referenceId: 1,
            );
        } catch (RuntimeException) {
            $caughtProduct = true;
        }
        $this->assertTrue($caughtProduct);
        $this->assertEquals(30.0, (float) $productB->fresh()->stock_quantity);

        // Tenant B cannot pass Tenant A's warehouse
        $caughtWarehouse = false;
        try {
            $ledger->applyMovement(
                tenantId: $tenantB->id,
                productId: $productB->id,
                warehouse: $warehouseA,
                quantity: 1,
                conversionFactor: 1,
                direction: 'out',
                referenceType: 'adjustment',
                referenceId: 2,
            );
        } catch (RuntimeException) {
            $caughtWarehouse = true;
        }
        $this->assertTrue($caughtWarehouse);
        $this->assertEquals(30.0, (float) $productB->fresh()->stock_quantity);

        // Valid movement scoped to Tenant B succeeds
        $result = $ledger->applyMovement(
            tenantId: $tenantB->id,
            productId: $productB->id,
            warehouse: $warehouseB,
            quantity: 2,
            conversionFactor: 3,
            direction: 'out',
            referenceType: 'adjustment',
            referenceId: 3,
        );
        $this->assertEquals(6.0, $result['base_quantity']);
        $this->assertEquals(24.0, $result['balance_after']);
        $this->assertEquals(24.0, (float) $productB->fresh()->stock_quantity);
    }
}

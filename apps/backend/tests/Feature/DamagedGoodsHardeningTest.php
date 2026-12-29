<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\StockAudit;
use App\Models\StockTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DamagedGoodsHardeningTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant1;
    private Tenant $tenant2;
    private User $manager1;
    private User $manager2;
    private Warehouse $wh1;
    private Warehouse $wh2;
    private Product $product1;
    private Product $productNoCost;
    private Product $productTenant2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Store One',
            'slug' => 'store-one-waste',
            'owner_name' => 'Owner One',
            'email' => 'store1-waste@example.test',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);
        $this->tenant2 = Tenant::create([
            'name' => 'Store Two',
            'slug' => 'store-two-waste',
            'owner_name' => 'Owner Two',
            'email' => 'store2-waste@example.test',
            'phone' => '0987654321',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->manager1 = User::create([
            'name' => 'Manager One',
            'email' => 'mgr1-waste@example.test',
            'password' => bcrypt('secret123'),
            'tenant_id' => $this->tenant1->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);
        $this->manager2 = User::create([
            'name' => 'Manager Two',
            'email' => 'mgr2-waste@example.test',
            'password' => bcrypt('secret123'),
            'tenant_id' => $this->tenant2->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant1->id);
        $this->wh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-01',
            'name' => 'Main Warehouse',
            'status' => 'active',
        ]);
        $this->product1 = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Milk Carton',
            'barcode' => 'MILK-123',
            'sku' => 'SKU-MILK',
            'price' => 20.00,
            'purchase_price' => 12.00,
            'stock_quantity' => 50.00,
            'unit' => 'قطعة',
        ]);
        $this->productNoCost = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Promo Sample',
            'barcode' => 'PROMO-001',
            'price' => 15.00,
            'purchase_price' => null,
            'stock_quantity' => 10.00,
            'unit' => 'قطعة',
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->product1->id,
            'quantity' => 50.00,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->productNoCost->id,
            'quantity' => 10.00,
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $this->wh2 = Warehouse::create([
            'tenant_id' => $this->tenant2->id,
            'code' => 'WH-T2',
            'name' => 'Other Tenant WH',
            'status' => 'active',
        ]);
        $this->productTenant2 = Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Secret Product',
            'barcode' => 'SEC-999',
            'price' => 30.00,
            'purchase_price' => 18.00,
            'stock_quantity' => 20.00,
            'unit' => 'قطعة',
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant2->id,
            'warehouse_id' => $this->wh2->id,
            'product_id' => $this->productTenant2->id,
            'quantity' => 20.00,
        ]);
    }

    private function actAs(User $user, int $tenantId): self
    {
        app()->instance('current_tenant_id', $tenantId);
        Sanctum::actingAs($user);
        return $this->withHeaders(['X-Tenant-ID' => (string) $tenantId]);
    }

    public function test_explicit_zero_cost_is_respected_and_missing_purchase_price_does_not_fallback_to_selling_price(): void
    {
        $res1 = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->product1->id,
                'quantity' => 2,
                'cost_value' => 0,
                'reason' => 'other',
            ]);
        $res1->assertStatus(201);
        $this->assertEquals(0.0, (float) $res1->json('data.cost_value'));
        $this->assertEquals(0.0, (float) $res1->json('data.total_cost'));

        $res2 = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->productNoCost->id,
                'quantity' => 2,
                'reason' => 'damaged',
            ]);
        $res2->assertStatus(201);
        $this->assertEquals(0.0, (float) $res2->json('data.cost_value'));
        $this->assertEquals(0.0, (float) $res2->json('data.total_cost'));
    }

    public function test_pending_lifecycle_does_not_deduct_until_approved_and_blocks_invalid_back_transition(): void
    {
        $createRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->product1->id,
                'quantity' => 5,
                'cost_value' => 12,
                'reason' => 'expired',
                'disposal_status' => 'pending',
            ]);
        $createRes->assertStatus(201);
        $wasteId = (int) $createRes->json('data.id');
        $this->assertFalse((bool) $createRes->json('data.stock_deducted'));

        $inv = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(50.0, (float) $inv->quantity);

        // Approve pending -> disposed deducts stock
        $approveRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$wasteId}/status", [
                'disposal_status' => 'disposed',
            ]);
        $approveRes->assertStatus(200);
        $this->assertTrue((bool) $approveRes->json('data.stock_deducted'));
        $this->assertEquals(45.0, (float) $inv->fresh()->quantity);

        // Moving disposed -> pending is rejected
        $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$wasteId}/status", [
                'disposal_status' => 'pending',
            ])
            ->assertStatus(422);

        // Reversal restores stock and excludes record from active stats
        $revRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/{$wasteId}/reverse", [
                'reason' => 'Recorded by mistake',
            ]);
        $revRes->assertStatus(200);
        $this->assertNotNull($revRes->json('data.reversed_at'));
        $this->assertEquals(50.0, (float) $inv->fresh()->quantity);

        $this->assertTrue(
            StockTransaction::withoutGlobalScopes()
                ->where('reference_type', 'damaged_goods_reversal')
                ->where('reference_id', $wasteId)
                ->exists()
        );

        $stats = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/stats')
            ->assertStatus(200)
            ->json('data');
        $this->assertEquals(0, $stats['total_records']);
        $this->assertEquals(0.0, (float) $stats['total_financial_loss']);
        $this->assertEquals(1, $stats['reversed_count']);
    }

    public function test_multi_unit_conversion_deducts_base_quantity(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $boxUnit = ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $this->product1->id,
            'name' => 'كرتون',
            'unit_type' => 'pack',
            'factor' => 6,
            'purchase_price' => 70.00,
        ]);

        $res = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->product1->id,
                'product_unit_id' => $boxUnit->id,
                'quantity' => 2,
                'reason' => 'damaged',
            ]);
        $res->assertStatus(201);
        $this->assertEquals(12.0, (float) $res->json('data.base_quantity'));
        $this->assertEquals(140.0, (float) $res->json('data.total_cost'));

        $inv = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(38.0, (float) $inv->quantity);
    }

    public function test_tenant_isolation_lookup_pagination_and_csv_export(): void
    {
        // Cannot create waste using another tenant's warehouse/product
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh2->id,
                'product_id' => $this->productTenant2->id,
                'quantity' => 1,
                'reason' => 'damaged',
            ])
            ->assertStatus(422);

        // Lookup returns warehouse available stock without exposing tenant2 product
        $lookup = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/waste/products?warehouse_id={$this->wh1->id}&q=Milk")
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(1, $lookup);
        $this->assertEquals(50.0, (float) $lookup[0]['available_stock']);

        // Create waste record and verify CSV export includes BOM
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->product1->id,
                'quantity' => 3,
                'cost_value' => 12,
                'reason' => 'lost',
            ])
            ->assertStatus(201);

        $list = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste?per_page=10&sort=highest_loss')
            ->assertStatus(200)
            ->json();
        $this->assertCount(1, $list['data']);
        $this->assertEquals(1, $list['meta']['total']);

        $csvRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->get('/api/inventory/waste/export')
            ->assertStatus(200);
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csvRes->streamedContent());
        $this->assertStringContainsString('Milk Carton', $csvRes->streamedContent());
    }

    public function test_audit_generated_waste_cannot_be_reversed_or_repaired_directly(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $audit = StockAudit::create([
            'tenant_id' => $this->tenant1->id,
            'audit_number' => 'AUD-20261229-0001',
            'warehouse_id' => $this->wh1->id,
            'type' => 'guided',
            'status' => 'completed',
        ]);
        $waste = DamagedGoods::create([
            'tenant_id' => $this->tenant1->id,
            'tracking_number' => 'DMG-20261229-0001',
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->product1->id,
            'quantity' => 2,
            'base_quantity' => 2,
            'cost_value' => 12,
            'total_cost' => 24,
            'reason' => 'lost',
            'disposal_status' => 'written_off',
            'stock_deducted' => true,
            'source_audit_id' => $audit->id,
        ]);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/{$waste->id}/reverse")
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$waste->id}/status", [
                'disposal_status' => 'repaired',
            ])
            ->assertStatus(422);
    }

    public function test_batch_voucher_creates_multiple_lines_atomically_under_single_voucher_number(): void
    {
        $res = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'reason' => 'expired',
                'disposal_status' => 'disposed',
                'notes' => 'Weekly shelf cleanup',
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 3,
                        'cost_value' => 12,
                    ],
                    [
                        'product_id' => $this->productNoCost->id,
                        'quantity' => 2,
                        'cost_value' => 0,
                        'reason' => 'damaged',
                    ],
                ],
            ]);

        $res->assertStatus(201);
        $voucherNumber = (string) $res->json('data.voucher_number');
        $this->assertNotEmpty($voucherNumber);
        $this->assertEquals(2, $res->json('data.items_count'));
        $this->assertEquals(5.0, (float) $res->json('data.total_base_quantity'));
        $this->assertEquals(36.0, (float) $res->json('data.total_cost'));
        $this->assertEquals($voucherNumber . '-01', $res->json('data.items.0.tracking_number'));
        $this->assertEquals($voucherNumber . '-02', $res->json('data.items.1.tracking_number'));

        $inv1 = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $inv2 = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->productNoCost->id)
            ->first();
        $this->assertEquals(47.0, (float) $inv1->quantity);
        $this->assertEquals(8.0, (float) $inv2->quantity);

        $list = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/vouchers')
            ->assertStatus(200)
            ->json();
        $this->assertCount(1, $list['data']);
        $this->assertEquals($voucherNumber, $list['data'][0]['voucher_number']);
        $this->assertEquals(1, $list['meta']['total']);

        $stats = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/stats')
            ->assertStatus(200)
            ->json('data');
        $this->assertEquals(2, $stats['total_records']);
        $this->assertEquals(1, $stats['total_vouchers']);
    }

    public function test_batch_voucher_validates_aggregated_multi_unit_stock_atomically(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $carton = ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $this->product1->id,
            'name' => 'كرتون',
            'unit_type' => 'pack',
            'factor' => 10,
            'purchase_price' => 110.00,
        ]);

        // Available stock is 50; 4 cartons (40) + 15 base = 55 > 50 must fail atomically
        $res = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'disposed',
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'product_unit_id' => $carton->id,
                        'quantity' => 4,
                    ],
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 15,
                    ],
                ],
            ]);

        $res->assertStatus(422);
        $this->assertEquals(0, DamagedGoods::withoutGlobalScopes()->where('tenant_id', $this->tenant1->id)->count());

        $inv = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(50.0, (float) $inv->quantity);
    }

    public function test_batch_voucher_pending_approve_and_reverse_lifecycle_and_tenant_isolation(): void
    {
        // Forwarded via POST /api/inventory/waste when `items` is present
        $createRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'reason' => 'damaged',
                'disposal_status' => 'pending',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 5, 'cost_value' => 12],
                    ['product_id' => $this->productNoCost->id, 'quantity' => 3, 'cost_value' => 5],
                ],
            ]);
        $createRes->assertStatus(201);
        $voucherNumber = (string) $createRes->json('data.voucher_number');
        $this->assertEquals('pending', $createRes->json('data.status_summary'));

        $inv1 = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $inv2 = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->productNoCost->id)
            ->first();
        $this->assertEquals(50.0, (float) $inv1->quantity);
        $this->assertEquals(10.0, (float) $inv2->quantity);

        // Tenant 2 cannot see, approve, or reverse Tenant 1's voucher
        $this->actAs($this->manager2, $this->tenant2->id)
            ->getJson("/api/inventory/waste/vouchers/{$voucherNumber}")
            ->assertStatus(404);
        $this->actAs($this->manager2, $this->tenant2->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/approve")
            ->assertStatus(404);
        $this->actAs($this->manager2, $this->tenant2->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/reverse")
            ->assertStatus(404);

        // Approve all pending lines in voucher
        $approveRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/approve", [
                'disposal_status' => 'disposed',
            ])
            ->assertStatus(200);
        $this->assertEquals('disposed', $approveRes->json('data.status_summary'));
        $this->assertEquals(45.0, (float) $inv1->fresh()->quantity);
        $this->assertEquals(7.0, (float) $inv2->fresh()->quantity);

        // Reverse whole voucher restores stock for all items
        $revRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/reverse", [
                'reason' => 'Duplicate entry',
            ])
            ->assertStatus(200);
        $this->assertTrue((bool) $revRes->json('data.all_reversed'));
        $this->assertEquals(50.0, (float) $inv1->fresh()->quantity);
        $this->assertEquals(10.0, (float) $inv2->fresh()->quantity);

        // Second reverse attempt is blocked
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/reverse")
            ->assertStatus(422);

        $stats = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/stats')
            ->assertStatus(200)
            ->json('data');
        $this->assertEquals(0, $stats['total_vouchers']);
        $this->assertEquals(2, $stats['reversed_count']);
    }

    public function test_legacy_record_without_voucher_number_is_grouped_in_vouchers_endpoint(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        DamagedGoods::create([
            'tenant_id' => $this->tenant1->id,
            'tracking_number' => 'DMG-LEGACY-0001',
            'voucher_number' => null,
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->product1->id,
            'quantity' => 1,
            'base_quantity' => 1,
            'cost_value' => 12,
            'total_cost' => 12,
            'reason' => 'damaged',
            'disposal_status' => 'disposed',
            'stock_deducted' => true,
        ]);

        $res = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/vouchers')
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(1, $res);
        $this->assertEquals('DMG-LEGACY-0001', $res[0]['voucher_number']);
        $this->assertEquals(1, $res[0]['items_count']);
    }

    public function test_reserved_stock_is_excluded_from_available_stock_across_lookup_create_and_approve(): void
    {
        WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->product1->id)
            ->update(['reserved_quantity' => 45.00]); // quantity=50, reserved=45 => available=5

        // Batch product_ids lookup reflects available = 5
        $lookup = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/waste/products?warehouse_id={$this->wh1->id}&product_ids={$this->product1->id},{$this->productNoCost->id}")
            ->assertStatus(200)
            ->json('data');
        $prod1Lookup = collect($lookup)->firstWhere('id', $this->product1->id);
        $this->assertNotNull($prod1Lookup);
        $this->assertEquals(5.0, (float) $prod1Lookup['available_stock']);

        // Single store fails when requesting > available (6 > 5)
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->product1->id,
                'quantity' => 6,
                'reason' => 'damaged',
                'disposal_status' => 'disposed',
            ])
            ->assertStatus(422);

        // Batch store fails when requesting > available (6 > 5)
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'disposed',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 6],
                ],
            ])
            ->assertStatus(422);

        // Creating pending is allowed, but approving later must respect available_stock (quantity - reserved_quantity)
        $pendingRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 6],
                ],
            ])
            ->assertStatus(201);

        $lineId = (int) $pendingRes->json('data.items.0.id');
        $voucherNumber = (string) $pendingRes->json('data.voucher_number');

        $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$lineId}/status", ['disposal_status' => 'disposed'])
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$voucherNumber}/approve", ['disposal_status' => 'disposed'])
            ->assertStatus(422);
    }

    public function test_inactive_warehouse_blocks_waste_creation_status_update_and_reversal(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $suspendedWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-SUSP-W',
            'name' => 'Suspended Waste WH',
            'status' => 'suspended',
        ]);

        // Cannot create waste on suspended warehouse (single or batch)
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $suspendedWh->id,
                'product_id' => $this->product1->id,
                'quantity' => 1,
                'reason' => 'damaged',
                'disposal_status' => 'pending',
            ])
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $suspendedWh->id,
                'disposal_status' => 'pending',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(422);

        // Create valid pending and disposed vouchers on wh1, then suspend wh1
        $pendingVoucher = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'items' => [['product_id' => $this->product1->id, 'quantity' => 2]],
            ])
            ->assertStatus(201)
            ->json('data');

        $disposedVoucher = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'disposed',
                'items' => [['product_id' => $this->product1->id, 'quantity' => 2]],
            ])
            ->assertStatus(201)
            ->json('data');

        DB::table('warehouses')->where('id', $this->wh1->id)->update(['status' => 'suspended']);

        $pendingLineId = (int) $pendingVoucher['items'][0]['id'];
        $disposedLineId = (int) $disposedVoucher['items'][0]['id'];

        $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$pendingLineId}/status", ['disposal_status' => 'disposed'])
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$pendingVoucher['voucher_number']}/approve", ['disposal_status' => 'disposed'])
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/{$disposedLineId}/reverse")
            ->assertStatus(422);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/waste/vouchers/{$disposedVoucher['voucher_number']}/reverse")
            ->assertStatus(422);
    }

    public function test_voucher_notes_are_preserved_independently_and_filtered_vouchers_sort_by_full_voucher_total(): void
    {
        // Voucher A: damaged line = 100, expired line = 100 => full total = 200
        $resA = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'notes' => 'Voucher A header note',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 1, 'cost_value' => 100, 'reason' => 'damaged'],
                    ['product_id' => $this->productNoCost->id, 'quantity' => 1, 'cost_value' => 100, 'reason' => 'expired'],
                ],
            ])
            ->assertStatus(201);
        $voucherA = (string) $resA->json('data.voucher_number');
        $lineA1Id = (int) $resA->json('data.items.0.id');

        // Voucher B: damaged line = 150 => full total = 150
        $resB = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'notes' => 'Voucher B header note',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 1, 'cost_value' => 150, 'reason' => 'damaged'],
                ],
            ])
            ->assertStatus(201);
        $voucherB = (string) $resB->json('data.voucher_number');

        // Editing line 1's notes must not overwrite the voucher header note
        $this->actAs($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/waste/{$lineA1Id}/status", [
                'disposal_status' => 'pending',
                'notes' => 'Line 1 updated note',
            ])
            ->assertStatus(200);

        $fetchedA = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/waste/vouchers/{$voucherA}")
            ->assertStatus(200)
            ->json('data');
        $this->assertSame('Voucher A header note', $fetchedA['notes']);

        // Filtered by reason=damaged and sorted by highest_loss:
        // Voucher A (full total 200) must appear before Voucher B (full total 150)
        $sorted = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/vouchers?reason=damaged&sort=highest_loss')
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(2, $sorted);
        $this->assertSame($voucherA, $sorted[0]['voucher_number']);
        $this->assertEquals(200.0, (float) $sorted[0]['total_cost']);
        $this->assertSame($voucherB, $sorted[1]['voucher_number']);
        $this->assertEquals(150.0, (float) $sorted[1]['total_cost']);
    }

    public function test_audit_completion_groups_multiple_shortage_lines_under_single_waste_voucher(): void
    {
        $auditRes = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', [
                'warehouse_id' => $this->wh1->id,
                'type' => 'guided',
                'auto_create_waste' => true,
            ])
            ->assertStatus(201);
        $auditId = (int) $auditRes->json('data.id');

        // Record shortages on both products: 50 -> 48 (-2) and 10 -> 7 (-3)
        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [
                    ['product_id' => $this->product1->id, 'counted_quantity' => 48],
                    ['product_id' => $this->productNoCost->id, 'counted_quantity' => 7],
                ],
            ])
            ->assertStatus(200);

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete", [
                'auto_create_waste' => true,
            ])
            ->assertStatus(200);

        $wasteRows = DamagedGoods::withoutGlobalScopes()
            ->where('source_audit_id', $auditId)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $wasteRows);
        $this->assertNotNull($wasteRows[0]->voucher_number);
        $this->assertSame($wasteRows[0]->voucher_number, $wasteRows[1]->voucher_number);
        $this->assertSame($wasteRows[0]->voucher_number . '-01', $wasteRows[0]->tracking_number);
        $this->assertSame($wasteRows[1]->voucher_number . '-02', $wasteRows[1]->tracking_number);
        $this->assertTrue((bool) $wasteRows[0]->stock_deducted);
        $this->assertTrue((bool) $wasteRows[1]->stock_deducted);

        $vouchers = $this->actAs($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/vouchers')
            ->assertStatus(200)
            ->json('data');
        $this->assertCount(1, $vouchers);
        $this->assertSame($wasteRows[0]->voucher_number, $vouchers[0]['voucher_number']);
        $this->assertEquals(2, $vouchers[0]['items_count']);
    }

    public function test_waste_batch_accepts_relative_media_image_url_and_rejects_invalid_scheme(): void
    {
        $mediaPath = "/api/media/tenants/{$this->tenant1->id}/general/proof-sample.jpg";

        $created = $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'image_url' => $mediaPath,
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(201);

        $this->assertSame($mediaPath, $created->json('data.items.0.image_url'));

        $this->actAs($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste/batch', [
                'warehouse_id' => $this->wh1->id,
                'disposal_status' => 'pending',
                'image_url' => 'javascript:alert(1)',
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['image_url']);
    }
}

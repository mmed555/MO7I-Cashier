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
}

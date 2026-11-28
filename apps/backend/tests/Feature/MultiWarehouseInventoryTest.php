<?php

namespace Tests\Feature;

use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarehouseTransfer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class MultiWarehouseInventoryTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected User $user1;
    protected User $user2;
    protected Product $product1;
    protected Product $product2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Store 1',
            'slug' => 'store1',
            'owner_name' => 'Owner 1',
            'email' => 'store1@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'store2',
            'owner_name' => 'Owner 2',
            'email' => 'store2@example.com',
            'phone' => '0987654321',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Keeper 1',
            'email' => 'keeper1@store1.com',
            'password' => Hash::make('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->user2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Keeper 2',
            'email' => 'keeper2@store2.com',
            'password' => Hash::make('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant1->id);
        $this->product1 = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Store 1 Milk',
            'barcode' => 'MILK-001',
            'price' => 10.00,
            'purchase_price' => 7.00,
            'min_stock_level' => 15.00,
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $this->product2 = Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Store 2 Bread',
            'barcode' => 'BREAD-002',
            'price' => 5.00,
            'purchase_price' => 3.00,
            'min_stock_level' => 10.00,
        ]);
    }

    /** Authenticated store-manager request for inventory APIs. */
    protected function asTenantManager(User $user, int $tenantId): self
    {
        return $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $tenantId]);
    }

    public function test_tenant_isolation_on_warehouses_and_inventory(): void
    {
        // Create warehouse in Tenant 1
        app()->instance('current_tenant_id', $this->tenant1->id);
        $wh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-T1',
            'name' => 'Tenant 1 Main Warehouse',
            'status' => 'active',
        ]);

        // Create warehouse in Tenant 2
        app()->instance('current_tenant_id', $this->tenant2->id);
        $wh2 = Warehouse::create([
            'tenant_id' => $this->tenant2->id,
            'code' => 'WH-T2',
            'name' => 'Tenant 2 Main Warehouse',
            'status' => 'active',
        ]);

        // Tenant 1 query
        app()->instance('current_tenant_id', $this->tenant1->id);
        $t1Warehouses = Warehouse::all();
        $this->assertCount(1, $t1Warehouses);
        $this->assertEquals('WH-T1', $t1Warehouses->first()->code);

        // Tenant 2 query
        app()->instance('current_tenant_id', $this->tenant2->id);
        $t2Warehouses = Warehouse::all();
        $this->assertCount(1, $t2Warehouses);
        $this->assertEquals('WH-T2', $t2Warehouses->first()->code);

        // Via API with X-Tenant-ID
        $response1 = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->getJson('/api/inventory/warehouses');
        $response1->assertStatus(200);
        $this->assertCount(1, $response1->json('data'));
        $this->assertEquals('WH-T1', $response1->json('data.0.code'));

        $response2 = $this->asTenantManager($this->user2, $this->tenant2->id)
            ->getJson('/api/inventory/warehouses');
        $response2->assertStatus(200);
        $this->assertCount(1, $response2->json('data'));
        $this->assertEquals('WH-T2', $response2->json('data.0.code'));
    }

    public function test_safety_rule_cannot_suspend_or_archive_warehouse_with_positive_stock(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-SAFE',
            'name' => 'Safe Warehouse',
            'status' => 'active',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh->id,
            'product_id' => $this->product1->id,
            'quantity' => 25.00,
        ]);

        // Attempt to suspend warehouse with stock via API
        $response = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", [
                'status' => 'suspended',
            ]);

        $response->assertStatus(422);
        $response->assertJson([
            'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
        ]);

        // Attempt to archive warehouse with stock via API
        $archiveResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", [
                'status' => 'archived',
            ]);

        $archiveResponse->assertStatus(422);

        // Status remains active
        $this->assertEquals('active', $wh->fresh()->status);

        // When stock is zeroed out, suspending succeeds
        WarehouseInventory::where('warehouse_id', $wh->id)->update(['quantity' => 0.00]);

        $successResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", [
                'status' => 'suspended',
            ]);

        $successResponse->assertStatus(200);
        $this->assertEquals('suspended', $wh->fresh()->status);
    }

    public function test_inter_warehouse_transfer_workflow_and_stock_ledger(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $fromWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-FROM',
            'name' => 'From Warehouse',
            'status' => 'active',
        ]);

        $toWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-TO',
            'name' => 'To Warehouse',
            'status' => 'active',
        ]);

        // Seed initial stock: 50 units in fromWh
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $fromWh->id,
            'product_id' => $this->product1->id,
            'quantity' => 50.00,
            'reserved_quantity' => 0.00,
        ]);

        // Step 1: Create Transfer (pending)
        $storeResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $fromWh->id,
                'to_warehouse_id' => $toWh->id,
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 20.00],
                ],
                'notes' => 'Transfer milk for promotion',
            ]);

        $storeResponse->assertStatus(201);
        $transferId = $storeResponse->json('data.id');
        $this->assertEquals('pending', $storeResponse->json('data.status'));

        // Reserved quantity in source warehouse should be 20.00
        $fromInv = WarehouseInventory::where('warehouse_id', $fromWh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(50.00, (float) $fromInv->quantity);
        $this->assertEquals(20.00, (float) $fromInv->reserved_quantity);

        // Step 2: Approve Transfer
        $approveResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$transferId}/approve");

        $approveResponse->assertStatus(200);
        $this->assertEquals('approved', $approveResponse->json('data.status'));

        // Step 3: Receive Transfer
        $receiveResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$transferId}/receive");

        $receiveResponse->assertStatus(200);
        $this->assertEquals('received', $receiveResponse->json('data.status'));

        // Check source warehouse balances
        $fromInvAfter = WarehouseInventory::where('warehouse_id', $fromWh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(30.00, (float) $fromInvAfter->quantity);
        $this->assertEquals(0.00, (float) $fromInvAfter->reserved_quantity);

        // Check destination warehouse balances
        $toInvAfter = WarehouseInventory::where('warehouse_id', $toWh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(20.00, (float) $toInvAfter->quantity);

        // Check stock transactions ledger
        $outTx = StockTransaction::where('warehouse_id', $fromWh->id)
            ->where('reference_type', 'warehouse_transfer')
            ->first();
        $this->assertNotNull($outTx);
        $this->assertEquals('out', $outTx->type);
        $this->assertEquals(20.00, (float) $outTx->quantity);
        $this->assertEquals(30.00, (float) $outTx->balance_after);

        $inTx = StockTransaction::where('warehouse_id', $toWh->id)
            ->where('reference_type', 'warehouse_transfer')
            ->first();
        $this->assertNotNull($inTx);
        $this->assertEquals('in', $inTx->type);
        $this->assertEquals(20.00, (float) $inTx->quantity);
        $this->assertEquals(20.00, (float) $inTx->balance_after);
    }

    public function test_transfer_rejection_releases_reserved_stock(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $fromWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-REJ-FROM',
            'name' => 'From WH',
            'status' => 'active',
        ]);

        $toWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-REJ-TO',
            'name' => 'To WH',
            'status' => 'active',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $fromWh->id,
            'product_id' => $this->product1->id,
            'quantity' => 30.00,
            'reserved_quantity' => 0.00,
        ]);

        $storeResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $fromWh->id,
                'to_warehouse_id' => $toWh->id,
                'items' => [
                    ['product_id' => $this->product1->id, 'quantity' => 15.00],
                ],
            ]);

        $transferId = $storeResponse->json('data.id');

        // Reject transfer
        $rejectResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$transferId}/reject", [
                'reason' => 'Truck breakdown',
            ]);

        $rejectResponse->assertStatus(200);
        $this->assertEquals('rejected', $rejectResponse->json('data.status'));

        // Reserved quantity is released
        $fromInv = WarehouseInventory::where('warehouse_id', $fromWh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(30.00, (float) $fromInv->quantity);
        $this->assertEquals(0.00, (float) $fromInv->reserved_quantity);
    }

    public function test_physical_stock_audit_with_variance_and_auto_balancing(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-AUDIT',
            'name' => 'Audit WH',
            'status' => 'active',
        ]);

        // System has 40 units
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh->id,
            'product_id' => $this->product1->id,
            'quantity' => 40.00,
        ]);

        // Start guided audit
        $startResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', [
                'warehouse_id' => $wh->id,
                'type' => 'guided',
            ]);

        $startResponse->assertStatus(201);
        $auditId = $startResponse->json('data.id');

        // Counted physical quantity found 35 units (deficit of -5)
        $updateResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'counted_quantity' => 35.00,
                        'notes' => '5 bottles missing or damaged',
                    ],
                ],
            ]);

        $updateResponse->assertStatus(200);
        $this->assertEquals(-5.00, (float) $updateResponse->json('data.total_variance'));

        // Complete audit & auto-balance inventory
        $completeResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete");

        $completeResponse->assertStatus(200);
        $this->assertEquals('completed', $completeResponse->json('data.status'));

        // Verify warehouse inventory is updated to 35.00
        $inv = WarehouseInventory::where('warehouse_id', $wh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(35.00, (float) $inv->quantity);

        // Verify adjustment transaction was logged
        $adjTx = StockTransaction::where('warehouse_id', $wh->id)
            ->where('reference_type', 'stock_audit')
            ->first();
        $this->assertNotNull($adjTx);
        $this->assertEquals('adjust', $adjTx->type);
        $this->assertEquals(5.00, (float) $adjTx->quantity);
        $this->assertEquals(35.00, (float) $adjTx->balance_after);
    }

    public function test_damaged_goods_recording_and_financial_loss_stats(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-WASTE',
            'name' => 'Waste WH',
            'status' => 'active',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh->id,
            'product_id' => $this->product1->id,
            'quantity' => 20.00,
        ]);

        // Record damaged item
        $wasteResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $wh->id,
                'product_id' => $this->product1->id,
                'quantity' => 4.00,
                'cost_value' => 7.00,
                'reason' => 'damaged',
                'notes' => 'Dropped on warehouse floor',
            ]);

        $wasteResponse->assertStatus(201);
        $this->assertEquals(28.00, (float) $wasteResponse->json('data.total_cost'));

        // Inventory deducted from 20 to 16
        $inv = WarehouseInventory::where('warehouse_id', $wh->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(16.00, (float) $inv->quantity);

        // Stock transaction logged
        $tx = StockTransaction::where('warehouse_id', $wh->id)
            ->where('reference_type', 'damaged_goods')
            ->first();
        $this->assertNotNull($tx);
        $this->assertEquals('out', $tx->type);
        $this->assertEquals(4.00, (float) $tx->quantity);
        $this->assertEquals(16.00, (float) $tx->balance_after);

        // Stats endpoint returns financial loss summary
        $statsResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->getJson('/api/inventory/waste/stats');

        $statsResponse->assertStatus(200);
        $this->assertEquals(28.00, (float) $statsResponse->json('data.total_financial_loss'));
        $this->assertEquals(4.00, (float) $statsResponse->json('data.total_units_lost'));
        $this->assertEquals(1, $statsResponse->json('data.by_reason.damaged.count'));
    }

    public function test_low_stock_shortage_alerts(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-ALERT',
            'name' => 'Alert WH',
            'status' => 'active',
        ]);

        // product1 min_stock_level is 15.00. Set inventory to 5.00 (below threshold).
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh->id,
            'product_id' => $this->product1->id,
            'quantity' => 5.00,
        ]);

        $alertResponse = $this->asTenantManager($this->user1, $this->tenant1->id)
            ->getJson('/api/inventory/alerts/low-stock');

        $alertResponse->assertStatus(200);
        $this->assertCount(1, $alertResponse->json('data'));
        $alertItem = $alertResponse->json('data.0');
        $this->assertEquals(5.00, (float) $alertItem['current_stock']);
        $this->assertEquals(15.00, (float) $alertItem['min_stock_level']);
        $this->assertEquals(10.00, (float) $alertItem['shortage_quantity']);
    }
}

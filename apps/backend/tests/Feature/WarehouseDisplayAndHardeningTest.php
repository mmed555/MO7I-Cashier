<?php

namespace Tests\Feature;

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

class WarehouseDisplayAndHardeningTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant1;
    private Tenant $tenant2;
    private User $manager1;
    private User $manager2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Store 1',
            'slug' => 'wh-store-1',
            'owner_name' => 'Owner 1',
            'email' => 'wh1@example.com',
            'phone' => '1111111111',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'wh-store-2',
            'owner_name' => 'Owner 2',
            'email' => 'wh2@example.com',
            'phone' => '2222222222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->manager1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Manager One',
            'email' => 'm1@example.com',
            'password' => Hash::make('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->manager2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Manager Two',
            'email' => 'm2@example.com',
            'password' => Hash::make('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
    }

    private function asManager(User $user, int $tenantId): self
    {
        return $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $tenantId]);
    }

    public function test_keeper_and_adjust_stock_are_tenant_scoped_and_no_email_leaks(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $wh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-001',
            'name' => 'Main',
            'status' => 'active',
        ]);
        $prod1 = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Coffee',
            'barcode' => 'CF-01',
            'price' => 50,
            'purchase_price' => 30,
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $prod2 = Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Tea',
            'barcode' => 'TE-01',
            'price' => 20,
            'purchase_price' => 10,
        ]);

        // Cross-tenant keeper_id must fail validation
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/warehouses', [
                'name' => 'New Warehouse',
                'keeper_id' => $this->manager2->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['keeper_id']);

        // Keepers endpoint only returns own tenant and omits email
        $keepersRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/warehouses/keepers')
            ->assertOk()
            ->assertJsonCount(1, 'data');
        $this->assertArrayNotHasKey('email', $keepersRes->json('data.0'));

        // Index omits keeper email too
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh1->id}", [
                'keeper_id' => $this->manager1->id,
            ])
            ->assertOk();

        $indexRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/warehouses')
            ->assertOk();
        $this->assertArrayNotHasKey('email', $indexRes->json('data.0.keeper'));

        // Cross-tenant product in adjustStock must fail validation
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/adjust', [
                'warehouse_id' => $wh1->id,
                'product_id' => $prod2->id,
                'type' => 'in',
                'quantity' => 5,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['product_id']);

        // Valid adjustment works
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/adjust', [
                'warehouse_id' => $wh1->id,
                'product_id' => $prod1->id,
                'type' => 'in',
                'quantity' => 10,
            ])
            ->assertOk();
    }

    public function test_auto_code_generation_avoids_collisions_after_delete_and_enforces_uniqueness(): void
    {
        $res1 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/warehouses', ['name' => 'W1'])
            ->assertCreated();
        $res2 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/warehouses', ['name' => 'W2'])
            ->assertCreated();

        $this->assertSame('WH-001', $res1->json('data.code'));
        $this->assertSame('WH-002', $res2->json('data.code'));

        // Delete WH-001 (empty, no history)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->deleteJson('/api/inventory/warehouses/' . $res1->json('data.id'))
            ->assertOk();

        // Next auto code must be WH-003 (NOT WH-002 collision!)
        $res3 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/warehouses', ['name' => 'W3'])
            ->assertCreated();
        $this->assertSame('WH-003', $res3->json('data.code'));

        // Duplicate manual code rejected
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/warehouses', ['name' => 'Dup', 'code' => 'WH-002'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['code']);
    }

    public function test_deactivation_and_deletion_safety_guards(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-GUARD',
            'name' => 'Guarded WH',
            'status' => 'active',
        ]);
        $otherWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-OTHER',
            'name' => 'Other WH',
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Sugar',
            'barcode' => 'SG-1',
            'price' => 15,
            'purchase_price' => 10,
        ]);

        // 1. Open transfer blocks suspend even with 0 stock
        $transfer = WarehouseTransfer::create([
            'tenant_id' => $this->tenant1->id,
            'transfer_number' => 'TR-1',
            'from_warehouse_id' => $wh->id,
            'to_warehouse_id' => $otherWh->id,
            'status' => 'pending',
        ]);
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", ['status' => 'suspended'])
            ->assertStatus(422);
        $transfer->update(['status' => 'rejected']);

        // 2. Open audit blocks suspend
        $audit = StockAudit::create([
            'tenant_id' => $this->tenant1->id,
            'audit_number' => 'AUD-1',
            'warehouse_id' => $wh->id,
            'type' => 'guided',
            'status' => 'in_progress',
        ]);
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", ['status' => 'archived'])
            ->assertStatus(422);
        $audit->update(['status' => 'cancelled']);

        // 3. Delete blocked when history exists even with 0 stock
        StockTransaction::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh->id,
            'product_id' => $product->id,
            'type' => 'in',
            'quantity' => 5,
            'balance_after' => 5,
        ]);
        $this->asManager($this->manager1, $this->tenant1->id)
            ->deleteJson("/api/inventory/warehouses/{$wh->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'WAREHOUSE_HAS_HISTORY');

        // 4. Suspending a clean 0-stock warehouse succeeds, and adjustStock rejects suspended warehouse
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$wh->id}", ['status' => 'suspended'])
            ->assertOk();

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/adjust', [
                'warehouse_id' => $wh->id,
                'product_id' => $product->id,
                'type' => 'in',
                'quantity' => 5,
            ])
            ->assertStatus(422);
    }

    public function test_display_warehouse_promotion_and_gap_alerts_end_to_end(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $regularWh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-REG1',
            'name' => 'مخزن الجملة',
            'warehouse_type' => 'regular',
            'status' => 'active',
        ]);
        $regularWh2 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-REG2',
            'name' => 'مخزن احتياطي',
            'warehouse_type' => 'regular',
            'status' => 'active',
        ]);
        $suspendedWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-SUSP',
            'name' => 'مخزن موقوف',
            'warehouse_type' => 'regular',
            'status' => 'suspended',
        ]);
        $display1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SH-01',
            'name' => 'المحل الرئيسي',
            'warehouse_type' => 'display',
            'is_default_display' => true,
            'status' => 'active',
        ]);
        $display2 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SH-02',
            'name' => 'معرض الفرع',
            'warehouse_type' => 'regular',
            'status' => 'active',
        ]);

        // Promote display2 -> becomes default display and unsets display1
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/warehouses/{$display2->id}/set-default-display")
            ->assertOk()
            ->assertJsonPath('data.warehouse_type', 'display')
            ->assertJsonPath('data.is_default_display', true);
        $this->assertFalse($display1->fresh()->is_default_display);

        // Switch back to display1 for gap assertions
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/warehouses/{$display1->id}/set-default-display")
            ->assertOk();

        // Product A: Missing completely (no inventory row in display1), available in regularWh1 (20) & regularWh2 (8)
        $prodMissing = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Missing Milk',
            'barcode' => 'MM-01',
            'price' => 25,
            'purchase_price' => 18,
            'min_stock_level' => 5,
            'reorder_point' => 12,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $regularWh1->id,
            'product_id' => $prodMissing->id,
            'quantity' => 20,
            'reserved_quantity' => 3,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $regularWh2->id,
            'product_id' => $prodMissing->id,
            'quantity' => 8,
            'reserved_quantity' => 0,
        ]);

        // Product B: Present in display1 (3), custom min_stock_level = 5 (overrides global 1!) -> gap_type: low
        $prodLow = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Low Juice',
            'barcode' => 'LJ-01',
            'price' => 12,
            'purchase_price' => 8,
            'min_stock_level' => 1,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $regularWh1->id,
            'product_id' => $prodLow->id,
            'quantity' => 15,
            'reserved_quantity' => 0,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $display1->id,
            'product_id' => $prodLow->id,
            'quantity' => 3,
            'reserved_quantity' => 0,
        ]);

        // Set per-warehouse thresholds on display1 via API (also validates reorder >= min)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$display1->id}/thresholds", [
                'product_id' => $prodLow->id,
                'min_stock_level' => 5,
                'reorder_point' => 3,
            ])
            ->assertStatus(422);

        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$display1->id}/thresholds", [
                'product_id' => $prodLow->id,
                'min_stock_level' => 5,
                'reorder_point' => 10,
                'location_bin' => 'SHF-A2',
            ])
            ->assertOk();

        // Product C: Available ONLY in suspended warehouse -> must NOT trigger display gap alert
        $prodSuspendedOnly = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Suspended Only',
            'barcode' => 'SO-01',
            'price' => 10,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $suspendedWh->id,
            'product_id' => $prodSuspendedOnly->id,
            'quantity' => 50,
            'reserved_quantity' => 0,
        ]);

        // Product D: Present in display1 (7) between min (4) and reorder_point (10) -> gap_type: reorder
        $prodReorder = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Reorder Pasta',
            'barcode' => 'RP-01',
            'price' => 20,
            'min_stock_level' => 4,
            'reorder_point' => 10,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $regularWh1->id,
            'product_id' => $prodReorder->id,
            'quantity' => 30,
            'reserved_quantity' => 0,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $display1->id,
            'product_id' => $prodReorder->id,
            'quantity' => 7,
            'reserved_quantity' => 0,
        ]);

        // Check display-gaps API
        $res = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/alerts/display-gaps')
            ->assertOk()
            ->assertJsonPath('has_display_warehouse', true)
            ->assertJsonPath('selected_display_warehouse.id', $display1->id)
            ->assertJsonPath('summary.total_gaps', 3)
            ->assertJsonPath('summary.missing_count', 1)
            ->assertJsonPath('summary.low_count', 1)
            ->assertJsonPath('summary.reorder_count', 1);

        $first = $res->json('data.0');
        $this->assertSame('Missing Milk', $first['product']['name']);
        $this->assertSame('missing', $first['gap_type']);
        $this->assertEquals(0, $first['display_available']);
        $this->assertEquals(25, $first['source_available']); // (20-3) + 8 = 25
        $this->assertSame($regularWh1->id, $first['primary_source_warehouse']['warehouse_id']);
        $this->assertEquals(12, $first['suggested_transfer_qty']); // reorder_point 12 - 0 = 12

        // Filter severity=missing + case-insensitive search
        $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/alerts/display-gaps?severity=missing&search=missing')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // Unfiltered summary on index even when filtering status=suspended
        $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/warehouses?status=suspended')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('summary.total_warehouses', 5)
            ->assertJsonPath('summary.display_warehouses', 2)
            ->assertJsonPath('summary.display_gap_count', 2); // missing + low = 2

        // Paginated stock endpoint with stock_filter=low
        $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/warehouses/{$display1->id}/stock?stock_filter=low&per_page=10")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.product.name', 'Low Juice')
            ->assertJsonPath('data.0.location_bin', 'SHF-A2')
            ->assertJsonPath('meta.total', 1);

        // shortageAlerts detects Missing Milk row that doesn't exist in display1 yet!
        $shortages = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/alerts/low-stock?warehouse_id={$display1->id}")
            ->assertOk();
        $missingAlert = collect($shortages->json('data'))->firstWhere('product.name', 'Missing Milk');
        $this->assertNotNull($missingAlert);
        $this->assertTrue($missingAlert['missing_row']);
        $this->assertSame('critical', $missingAlert['reorder_urgency']);
    }

    public function test_display_gap_alerts_returns_clean_state_when_no_display_warehouse_exists(): void
    {
        $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/alerts/display-gaps')
            ->assertOk()
            ->assertJsonPath('has_display_warehouse', false)
            ->assertJsonPath('summary.total_gaps', 0);
    }

    public function test_display_gap_total_suggested_units_aggregates_all_pages_and_thresholds_block_inactive_warehouse(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $sourceWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-SRC-PG',
            'name' => 'Source WH',
            'warehouse_type' => 'regular',
            'status' => 'active',
        ]);
        $displayWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SH-DISP-PG',
            'name' => 'Display WH',
            'warehouse_type' => 'display',
            'is_default_display' => true,
            'status' => 'active',
        ]);
        $suspendedWh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-SUSP-TH',
            'name' => 'Suspended WH',
            'warehouse_type' => 'regular',
            'status' => 'suspended',
        ]);

        for ($i = 1; $i <= 3; $i++) {
            $prod = Product::create([
                'tenant_id' => $this->tenant1->id,
                'name' => "Gap Item {$i}",
                'barcode' => "GI-00{$i}",
                'price' => 10,
                'min_stock_level' => 5,
                'reorder_point' => 10,
            ]);
            WarehouseInventory::create([
                'tenant_id' => $this->tenant1->id,
                'warehouse_id' => $sourceWh->id,
                'product_id' => $prod->id,
                'quantity' => 25,
                'reserved_quantity' => 0,
            ]);
        }

        // Request only 1 item per page; summary.total_suggested_units must still reflect all 3 gaps (3 * 10 = 30)
        $res = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson('/api/inventory/alerts/display-gaps?per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('summary.total_gaps', 3);

        $this->assertEquals(30.0, (float) $res->json('summary.total_suggested_units'));

        // Inactive warehouse cannot accept updateThresholds
        $anyProduct = Product::where('tenant_id', $this->tenant1->id)->firstOrFail();
        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/inventory/warehouses/{$suspendedWh->id}/thresholds", [
                'product_id' => $anyProduct->id,
                'min_stock_level' => 5,
            ])
            ->assertStatus(422);
    }

    public function test_shortage_alerts_handles_override_without_global_threshold_and_transfer_blocks_cross_tenant(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $wh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-OVR-1',
            'name' => 'Override WH 1',
            'status' => 'active',
        ]);
        $wh1Dest = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-OVR-2',
            'name' => 'Override WH 2',
            'status' => 'active',
        ]);

        // Product has NO global threshold (0/0), only per-warehouse override
        $prodOverride = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Override Only Product',
            'barcode' => 'OOP-1',
            'price' => 15,
            'min_stock_level' => 0,
            'reorder_point' => 0,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $wh1->id,
            'product_id' => $prodOverride->id,
            'quantity' => 2,
            'reserved_quantity' => 0,
            'min_stock_level' => 8,
            'reorder_point' => 12,
        ]);

        // Product has NO global threshold and NO per-warehouse override -> must NOT trigger alert
        $prodNoThreshold = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Unmonitored Product',
            'barcode' => 'UNM-1',
            'price' => 15,
            'min_stock_level' => 0,
            'reorder_point' => 0,
        ]);

        $alerts = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/alerts/low-stock?warehouse_id={$wh1->id}")
            ->assertOk()
            ->json('data');

        $this->assertNotNull(collect($alerts)->firstWhere('product.id', $prodOverride->id));
        $this->assertNull(collect($alerts)->firstWhere('product.id', $prodNoThreshold->id));

        // Cross-tenant transfer targets must be rejected by tenant-scoped validation
        app()->instance('current_tenant_id', $this->tenant2->id);
        $whTenant2 = Warehouse::create([
            'tenant_id' => $this->tenant2->id,
            'code' => 'WH-T2-SEC',
            'name' => 'Tenant 2 WH',
            'status' => 'active',
        ]);
        $prodTenant2 = Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Tenant 2 Product',
            'barcode' => 'T2P-1',
            'price' => 20,
        ]);

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $wh1->id,
                'to_warehouse_id' => $whTenant2->id,
                'items' => [
                    ['product_id' => $prodOverride->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['to_warehouse_id']);

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $wh1->id,
                'to_warehouse_id' => $wh1Dest->id,
                'items' => [
                    ['product_id' => $prodTenant2->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['items.0.product_id']);
    }

    public function test_auto_complete_transfer_moves_stock_atomically_and_handles_duplicate_lines(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $src = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-AUTO-SRC',
            'name' => 'Auto Source',
            'status' => 'active',
        ]);
        $dst = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SH-AUTO-DST',
            'name' => 'Auto Display',
            'warehouse_type' => 'display',
            'status' => 'active',
        ]);
        $prod = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Instant Move Item',
            'barcode' => 'IMI-1',
            'price' => 25,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $src->id,
            'product_id' => $prod->id,
            'quantity' => 20,
            'reserved_quantity' => 0,
        ]);

        // Two lines for the same product_id totaling 7 units
        $res = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $src->id,
                'to_warehouse_id' => $dst->id,
                'auto_complete' => true,
                'notes' => 'Direct display restock',
                'items' => [
                    ['product_id' => $prod->id, 'quantity' => 3],
                    ['product_id' => $prod->id, 'quantity' => 4],
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'received')
            ->assertJsonPath('data.approved_by', $this->manager1->id)
            ->assertJsonPath('data.received_by', $this->manager1->id);

        $srcInv = WarehouseInventory::where('warehouse_id', $src->id)->where('product_id', $prod->id)->firstOrFail();
        $dstInv = WarehouseInventory::where('warehouse_id', $dst->id)->where('product_id', $prod->id)->firstOrFail();

        $this->assertEquals(13.0, (float) $srcInv->quantity);
        $this->assertEquals(0.0, (float) $srcInv->reserved_quantity);
        $this->assertEquals(7.0, (float) $dstInv->quantity);
        $this->assertEquals(0.0, (float) $dstInv->reserved_quantity);
        $this->assertCount(2, $res->json('data.items'));
    }

    public function test_warehouse_stock_export_streams_all_filtered_rows_with_bom_and_formula_sanitization(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $wh = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-EXP-1',
            'name' => 'Export WH',
            'status' => 'active',
        ]);

        // Create 28 items (more than default page size 25) including one formula-like name
        for ($i = 1; $i <= 28; $i++) {
            $name = $i === 1 ? '=CMD|calc!A0' : "Export Item {$i}";
            $prod = Product::create([
                'tenant_id' => $this->tenant1->id,
                'name' => $name,
                'barcode' => sprintf('EXP-%03d', $i),
                'price' => 10,
                'purchase_price' => 5,
                'min_stock_level' => 10,
            ]);
            WarehouseInventory::create([
                'tenant_id' => $this->tenant1->id,
                'warehouse_id' => $wh->id,
                'product_id' => $prod->id,
                'quantity' => $i === 28 ? 0 : 15,
                'reserved_quantity' => 0,
            ]);
        }

        // Full export must contain UTF-8 BOM, header + all 28 rows, and neutralized formula cell
        $res = $this->asManager($this->manager1, $this->tenant1->id)
            ->get("/api/inventory/warehouses/{$wh->id}/stock/export?sort=name")
            ->assertOk();

        $csv = $res->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString("'=CMD|calc!A0", $csv);

        $lines = preg_split('/\r\n|\r|\n/', trim(substr($csv, 3)));
        $this->assertCount(29, $lines); // 1 header + 28 items

        // Filter out_of_stock must contain only item 28
        $filtered = $this->asManager($this->manager1, $this->tenant1->id)
            ->get("/api/inventory/warehouses/{$wh->id}/stock/export?stock_filter=out_of_stock")
            ->assertOk();
        $filteredLines = preg_split('/\r\n|\r|\n/', trim(substr($filtered->streamedContent(), 3)));
        $this->assertCount(2, $filteredLines);
        $this->assertStringContainsString('EXP-028', $filteredLines[1]);

        // Cross-tenant export must return 404
        $this->asManager($this->manager2, $this->tenant2->id)
            ->get("/api/inventory/warehouses/{$wh->id}/stock/export")
            ->assertStatus(404);
    }

    public function test_product_controller_persists_and_returns_reorder_point(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $created = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/products', [
                'name' => 'Reorder Point Product',
                'price' => 30,
                'purchase_price' => 15,
                'min_stock_level' => 5,
                'reorder_point' => 12.5,
            ])
            ->assertStatus(201);

        $productId = (int) $created->json('data.id');
        $this->assertEquals(12.5, (float) $created->json('data.reorder_point'));

        $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/products/{$productId}")
            ->assertOk()
            ->assertJsonPath('data.reorder_point', 12.5);

        $this->asManager($this->manager1, $this->tenant1->id)
            ->putJson("/api/products/{$productId}", [
                'name' => 'Reorder Point Product',
                'price' => 30,
                'reorder_point' => 20,
            ])
            ->assertOk()
            ->assertJsonPath('data.reorder_point', 20);
    }
}

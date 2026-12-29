<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ChartOfAccount;
use App\Models\DamagedGoods;
use App\Models\FiscalYear;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\EnsureTenantDefaultsService;
use App\Services\Inventory\StockAuditAccountingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StockAuditAccountingHardeningTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private User $manager;
    private Warehouse $warehouse;
    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Audit Hardening Store',
            'slug' => 'audit-hardening-store',
            'owner_name' => 'Owner',
            'email' => 'owner-audit-hardening@example.test',
            'phone' => '01000000001',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->manager = User::create([
            'name' => 'Manager',
            'email' => 'mgr-audit-hardening@example.test',
            'password' => bcrypt('secret123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-MAIN',
            'name' => 'Main Warehouse',
            'status' => 'active',
            'is_default_display' => true,
        ]);

        $this->product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Sample Item',
            'barcode' => '6221000000001',
            'price' => 20.00,
            'purchase_price' => 10.00,
            'stock_quantity' => 15.00,
            'unit' => 'قطعة',
            'is_active' => true,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->product->id,
            'quantity' => 15.00,
            'reserved_quantity' => 0.00,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        app()->instance('current_tenant', $this->tenant);
    }

    public function test_overlapping_snapshot_audits_do_not_duplicate_waste_records(): void
    {
        Sanctum::actingAs($this->manager);

        $audit1 = StockAudit::create([
            'tenant_id' => $this->tenant->id,
            'audit_number' => 'AUD-OVR-0001',
            'warehouse_id' => $this->warehouse->id,
            'type' => 'blind',
            'scope' => 'all',
            'status' => 'in_progress',
            'auto_create_waste' => true,
            'auditor_id' => $this->manager->id,
        ]);
        StockAuditItem::create([
            'tenant_id' => $this->tenant->id,
            'stock_audit_id' => $audit1->id,
            'product_id' => $this->product->id,
            'system_quantity' => 15.00,
            'unit_cost' => 10.00,
        ]);

        // Second overlapping audit opened with the same stale snapshot (15.00)
        $audit2 = StockAudit::create([
            'tenant_id' => $this->tenant->id,
            'audit_number' => 'AUD-OVR-0002',
            'warehouse_id' => $this->warehouse->id,
            'type' => 'blind',
            'scope' => 'all',
            'status' => 'in_progress',
            'auto_create_waste' => true,
            'auditor_id' => $this->manager->id,
        ]);
        StockAuditItem::create([
            'tenant_id' => $this->tenant->id,
            'stock_audit_id' => $audit2->id,
            'product_id' => $this->product->id,
            'system_quantity' => 15.00,
            'unit_cost' => 10.00,
        ]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/inventory/audits/{$audit1->id}/complete", [
                'uncounted_policy' => 'zero',
                'confirm_zero_uncounted' => true,
                'auto_create_waste' => true,
                'reconcile_mode' => 'snapshot',
            ])
            ->assertOk()
            ->assertJsonPath('meta.waste_records_created', 1);

        // Second audit sees live stock = 0, counted = 0 => delta = 0 => 0 duplicate waste rows
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/inventory/audits/{$audit2->id}/complete", [
                'uncounted_policy' => 'zero',
                'confirm_zero_uncounted' => true,
                'auto_create_waste' => true,
                'reconcile_mode' => 'snapshot',
            ])
            ->assertOk()
            ->assertJsonPath('meta.waste_records_created', 0);

        $this->assertSame(1, DamagedGoods::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->count());
        $audit2Item = StockAuditItem::withoutGlobalScopes()->where('stock_audit_id', $audit2->id)->firstOrFail();
        $this->assertEquals(0.0, (float) $audit2Item->variance);
    }

    public function test_stock_audit_surplus_never_falls_back_to_sales_revenue_4101(): void
    {
        FiscalYear::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'FY ' . date('Y'),
            'start_date' => date('Y') . '-01-01',
            'end_date' => date('Y') . '-12-31',
            'is_closed' => false,
        ]);

        $rootAssets = ChartOfAccount::create([
            'tenant_id' => $this->tenant->id, 'code' => '1000', 'name_ar' => 'الأصول', 'type' => 'asset',
            'nature' => 'debit', 'level' => 1, 'is_leaf' => false, 'is_system' => true, 'current_balance' => 0, 'is_active' => true,
        ]);
        $rootRev = ChartOfAccount::create([
            'tenant_id' => $this->tenant->id, 'code' => '4000', 'name_ar' => 'الإيرادات', 'type' => 'revenue',
            'nature' => 'credit', 'level' => 1, 'is_leaf' => false, 'is_system' => true, 'current_balance' => 0, 'is_active' => true,
        ]);
        ChartOfAccount::create([
            'tenant_id' => $this->tenant->id, 'code' => '5000', 'name_ar' => 'المصروفات', 'type' => 'expense',
            'nature' => 'debit', 'level' => 1, 'is_leaf' => false, 'is_system' => true, 'current_balance' => 0, 'is_active' => true,
        ]);
        ChartOfAccount::create([
            'tenant_id' => $this->tenant->id, 'parent_id' => $rootAssets->id, 'code' => '1210', 'name_ar' => 'المخزون', 'type' => 'asset',
            'nature' => 'debit', 'level' => 2, 'is_leaf' => true, 'is_system' => true, 'current_balance' => 0, 'is_active' => true,
        ]);
        $salesRev = ChartOfAccount::create([
            'tenant_id' => $this->tenant->id, 'parent_id' => $rootRev->id, 'code' => '4101', 'name_ar' => 'إيرادات المبيعات', 'type' => 'revenue',
            'nature' => 'credit', 'level' => 2, 'is_leaf' => true, 'is_system' => true, 'current_balance' => 0, 'is_active' => true,
        ]);

        $audit = StockAudit::create([
            'tenant_id' => $this->tenant->id,
            'audit_number' => 'AUD-ACC-0001',
            'warehouse_id' => $this->warehouse->id,
            'type' => 'blind',
            'scope' => 'all',
            'status' => 'in_progress',
            'auditor_id' => $this->manager->id,
        ]);

        $service = app(StockAuditAccountingService::class);
        $entry = $service->postAuditVariance($audit, 0.0, 500.0, $this->manager->id);

        $this->assertNull($entry);
        $this->assertEquals(0.0, (float) $salesRev->fresh()->current_balance);

        // Once defaults are ensured, 4200 and 5208 exist and surplus posts cleanly to 4200 (not 4101)
        EnsureTenantDefaultsService::ensure($this->tenant, $this->manager);
        $surplusAcc = ChartOfAccount::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->where('code', '4200')->first();
        $shortageAcc = ChartOfAccount::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->where('code', '5208')->first();
        $this->assertNotNull($surplusAcc);
        $this->assertNotNull($shortageAcc);

        $posted = $service->postAuditVariance($audit, 120.0, 500.0, $this->manager->id);
        $this->assertNotNull($posted);
        $this->assertEquals(0.0, (float) $salesRev->fresh()->current_balance);
        $this->assertEquals(500.0, (float) $surplusAcc->fresh()->current_balance);
        $this->assertEquals(120.0, (float) $shortageAcc->fresh()->current_balance);
    }

    public function test_purge_audit_waste_command_keeps_manual_rows_and_stock_untouched(): void
    {
        $audit = StockAudit::create([
            'tenant_id' => $this->tenant->id,
            'audit_number' => 'AUD-PRG-0001',
            'warehouse_id' => $this->warehouse->id,
            'type' => 'blind',
            'scope' => 'all',
            'status' => 'completed',
            'auditor_id' => $this->manager->id,
        ]);

        DamagedGoods::create([
            'tenant_id' => $this->tenant->id,
            'tracking_number' => 'DMG-AUTO-01',
            'voucher_number' => 'DMG-AUTO-01',
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->product->id,
            'quantity' => 5,
            'base_quantity' => 5,
            'cost_value' => 10,
            'total_cost' => 50,
            'reason' => 'lost',
            'disposal_status' => 'written_off',
            'stock_deducted' => true,
            'source_audit_id' => $audit->id,
            'recorded_by' => $this->manager->id,
        ]);

        DamagedGoods::create([
            'tenant_id' => $this->tenant->id,
            'tracking_number' => 'DMG-MAN-01',
            'voucher_number' => 'DMG-MAN-01',
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->product->id,
            'quantity' => 2,
            'base_quantity' => 2,
            'cost_value' => 10,
            'total_cost' => 20,
            'reason' => 'damaged',
            'disposal_status' => 'disposed',
            'stock_deducted' => true,
            'source_audit_id' => null,
            'recorded_by' => $this->manager->id,
        ]);

        // Dry run deletes nothing
        $this->artisan('inventory:purge-audit-waste', [
            '--tenant' => $this->tenant->id,
            '--audits' => (string) $audit->id,
        ])->assertSuccessful();
        $this->assertSame(2, DamagedGoods::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->count());

        // Execute deletes ONLY the audit row and never modifies inventory
        $this->artisan('inventory:purge-audit-waste', [
            '--tenant' => $this->tenant->id,
            '--audits' => (string) $audit->id,
            '--execute' => true,
        ])->assertSuccessful();

        $remaining = DamagedGoods::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->get();
        $this->assertCount(1, $remaining);
        $this->assertSame('DMG-MAN-01', $remaining->first()->tracking_number);

        $inv = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->warehouse->id)
            ->where('product_id', $this->product->id)
            ->firstOrFail();
        $this->assertEquals(15.0, (float) $inv->quantity);
        $this->assertEquals(15.0, (float) $this->product->fresh()->stock_quantity);
    }
}

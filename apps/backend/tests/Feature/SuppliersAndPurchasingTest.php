<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\PurchaseInvoice;
use App\Models\PurchaseReturn;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\StockTransaction;
use App\Models\Supplier;
use App\Models\SupplierPayment;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SuppliersAndPurchasingTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected User $user1;
    protected User $user2;
    protected Warehouse $warehouse1;
    protected Warehouse $warehouse2;
    protected Safe $safe1;
    protected Safe $safe2;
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
            'phone' => '0100000001',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'store2',
            'owner_name' => 'Owner 2',
            'email' => 'store2@example.com',
            'phone' => '0100000002',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Manager 1',
            'email' => 'manager1@store1.com',
            'password' => Hash::make('secret'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->user2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Manager 2',
            'email' => 'manager2@store2.com',
            'password' => Hash::make('secret'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant1->id);

        $this->warehouse1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-001',
            'name' => 'Main Warehouse 1',
            'status' => 'active',
        ]);

        $this->safe1 = Safe::create([
            'code' => 'SAFE-WH-001',
            'name_ar' => 'Main Safe Store 1',
            'opening_balance' => 50000.00,
            'current_balance' => 50000.00,
            'allow_overdraft' => false,
        ]);

        $this->product1 = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Almarai Milk 1L',
            'barcode' => '6281001234567',
            'price' => 10.00,
            'selling_price' => 10.00,
            'purchase_price' => 6.00,
            'wholesale_price' => 8.50,
            'stock_quantity' => 0.00,
        ]);

        $this->product2 = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Basmati Rice 5KG',
            'barcode' => '6281009876543',
            'price' => 45.00,
            'selling_price' => 45.00,
            'purchase_price' => 30.00,
            'wholesale_price' => 38.00,
            'stock_quantity' => 0.00,
        ]);

        // Tenant 2 setup
        app()->instance('current_tenant_id', $this->tenant2->id);

        $this->warehouse2 = Warehouse::create([
            'tenant_id' => $this->tenant2->id,
            'code' => 'WH-T2',
            'name' => 'Warehouse Store 2',
            'status' => 'active',
        ]);

        $this->safe2 = Safe::create([
            'code' => 'SAFE-WH-002',
            'name_ar' => 'Safe Store 2',
            'opening_balance' => 10000.00,
            'current_balance' => 10000.00,
            'allow_overdraft' => false,
        ]);
    }

    public function test_tenant_isolation_for_suppliers(): void
    {
        // Tenant 1 creates a supplier
        app()->instance('current_tenant_id', $this->tenant1->id);
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/suppliers', [
                'name' => 'Almarai Dairy Co.',
                'phone' => '0555555555',
                'opening_balance' => 15000.00,
                'balance_type' => 'credit',
            ]);

        $response->assertStatus(201);
        $supplierId = $response->json('data.id');

        // Tenant 2 attempts to view Tenant 1's supplier
        app()->instance('current_tenant_id', $this->tenant2->id);
        $resT2 = $this->withHeaders(['X-Tenant-ID' => $this->tenant2->id])
            ->actingAs($this->user2)
            ->getJson("/api/suppliers/{$supplierId}");

        $resT2->assertStatus(404);

        // Tenant 2 list should be empty
        $listT2 = $this->withHeaders(['X-Tenant-ID' => $this->tenant2->id])
            ->actingAs($this->user2)
            ->getJson('/api/suppliers');

        $listT2->assertStatus(200);
        $this->assertCount(0, $listT2->json('data'));
    }

    public function test_suppliers_summary_kpis_calculation(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        // Supplier 1: Payable (Credit) = 10,000 (عليا كام)
        Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-001',
            'name' => 'Creditor Supplier',
            'opening_balance' => 10000.00,
            'balance_type' => 'credit',
            'current_balance' => 10000.00,
            'status' => 'active',
        ]);

        // Supplier 2: Receivable / Prepayment (Debit) = 3,000 (ليا كام)
        Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-002',
            'name' => 'Debtor Supplier',
            'opening_balance' => 3000.00,
            'balance_type' => 'debit',
            'current_balance' => -3000.00,
            'status' => 'active',
        ]);

        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->getJson('/api/suppliers/summary/kpis');

        $response->assertStatus(200);
        $data = $response->json('data');

        $this->assertEquals(10000.00, $data['total_payables']);
        $this->assertEquals(3000.00, $data['total_receivables']);
        $this->assertEquals(7000.00, $data['net_balance']);
        $this->assertEquals(2, $data['active_suppliers_count']);
    }

    public function test_purchase_invoice_creation_with_landed_cost_distribution_and_atomic_stock_increment(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-100',
            'name' => 'National Food Supplier',
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'status' => 'active',
        ]);

        // Item 1: 100 units @ 10 = 1000
        // Item 2: 50 units @ 20 = 1000
        // Total subtotal = 2000
        // Shipping freight = 200 (50% to item 1, 50% to item 2)
        // Item 1 landed unit cost = (1000 + 100) / 100 = 11.00
        // Item 2 landed unit cost = (1000 + 100) / 50 = 22.00
        // Total invoice = 2000 + 200 = 2200
        // Paid amount = 1000, Remaining = 1200
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/invoices', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $this->warehouse1->id,
                'safe_id' => $this->safe1->id,
                'invoice_date' => date('Y-m-d'),
                'shipping_cost' => 200.00,
                'paid_amount' => 1000.00,
                'payment_method' => 'cash',
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'unit_name' => 'كرتونة',
                        'unit_factor' => 1.0,
                        'quantity' => 100,
                        'unit_price' => 10.00,
                        'batch_number' => 'B-001',
                    ],
                    [
                        'product_id' => $this->product2->id,
                        'unit_name' => 'كيس',
                        'unit_factor' => 1.0,
                        'quantity' => 50,
                        'unit_price' => 20.00,
                        'batch_number' => 'B-002',
                    ],
                ],
            ]);

        $response->assertStatus(201);
        $invoice = $response->json('data');

        $this->assertEquals(2200.00, $invoice['total_amount']);
        $this->assertEquals(1000.00, $invoice['paid_amount']);
        $this->assertEquals(1200.00, $invoice['remaining_amount']);
        $this->assertEquals('partial', $invoice['payment_status']);

        // Check landed cost distribution on items
        $items = $invoice['items'];
        $this->assertEquals(11.00, (float) $items[0]['landed_cost']);
        $this->assertEquals(22.00, (float) $items[1]['landed_cost']);

        // Assert atomic inventory increment in warehouse_inventory
        $inv1 = WarehouseInventory::where('warehouse_id', $this->warehouse1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertNotNull($inv1);
        $this->assertEquals(100.00, (float) $inv1->quantity);

        $inv2 = WarehouseInventory::where('warehouse_id', $this->warehouse1->id)
            ->where('product_id', $this->product2->id)
            ->first();
        $this->assertNotNull($inv2);
        $this->assertEquals(50.00, (float) $inv2->quantity);

        // Assert stock transaction ledgers
        $txCount = StockTransaction::where('reference_type', 'purchase_invoice')
            ->where('reference_id', $invoice['id'])
            ->count();
        $this->assertEquals(2, $txCount);

        // Assert Safe deduction
        $this->safe1->refresh();
        $this->assertEquals(49000.00, (float) $this->safe1->current_balance);

        $safeTx = SafeTransaction::where('source_document_type', 'PurchaseInvoice')
            ->where('source_document_id', $invoice['id'])
            ->first();
        $this->assertNotNull($safeTx);
        $this->assertEquals('credit', $safeTx->type);
        $this->assertEquals(1000.00, (float) $safeTx->amount);

        // Assert Supplier ledger debt increase
        $supplier->refresh();
        $this->assertEquals(1200.00, (float) $supplier->current_balance);
    }

    public function test_margin_protection_alert_and_selling_price_updates(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        // Product 1 initial cost is 6.00, selling_price is 10.00
        // New unit purchase price is 9.00 (> 6.00)
        $alertCheck = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/invoices/margin-alerts', [
                'shipping_cost' => 0.00,
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 10,
                        'unit_price' => 9.00,
                    ],
                ],
            ]);

        $alertCheck->assertStatus(200);
        $this->assertTrue($alertCheck->json('has_margin_alerts'));
        $alert = $alertCheck->json('alerts.0');
        $this->assertEquals(6.00, $alert['last_cost']);
        $this->assertEquals(9.00, $alert['new_cost']);
        $this->assertEquals(50.0, $alert['increase_percentage']);
        $this->assertEquals(15.00, $alert['suggested_selling_price']);

        // Now submit purchase invoice with updated retail/wholesale prices
        $supplier = Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-101',
            'name' => 'Dairy Dist',
            'current_balance' => 0.00,
        ]);

        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/invoices', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $this->warehouse1->id,
                'invoice_date' => date('Y-m-d'),
                'paid_amount' => 0.00,
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 10,
                        'unit_price' => 9.00,
                    ],
                ],
                'price_updates' => [
                    [
                        'product_id' => $this->product1->id,
                        'selling_price' => 15.00,
                        'wholesale_price' => 12.00,
                    ],
                ],
            ]);

        $res->assertStatus(201);

        $this->product1->refresh();
        $this->assertEquals(9.00, (float) $this->product1->purchase_price);
        $this->assertEquals(15.00, (float) $this->product1->selling_price);
        $this->assertEquals(12.00, (float) $this->product1->wholesale_price);
    }

    public function test_purchase_returns_decrement_stock_and_credit_supplier_ledger(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-RET',
            'name' => 'Returnable Supplier',
            'current_balance' => 5000.00, // Store owes 5000
        ]);

        // Place 40 units in warehouse
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->warehouse1->id,
            'product_id' => $this->product1->id,
            'quantity' => 40.00,
        ]);

        // Return 15 units @ 10 = 150 to supplier as credit balance
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/returns', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $this->warehouse1->id,
                'return_date' => date('Y-m-d'),
                'refund_method' => 'credit_balance',
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 15,
                        'unit_price' => 10.00,
                    ],
                ],
            ]);

        $response->assertStatus(201);
        $ret = $response->json('data');
        $this->assertEquals(150.00, (float) $ret['total_amount']);

        // Stock in warehouse should be 40 - 15 = 25
        $inv = WarehouseInventory::where('warehouse_id', $this->warehouse1->id)
            ->where('product_id', $this->product1->id)
            ->first();
        $this->assertEquals(25.00, (float) $inv->quantity);

        // Stock transaction ledger should record out movement
        $tx = StockTransaction::where('reference_type', 'purchase_return')
            ->where('reference_id', $ret['id'])
            ->first();
        $this->assertNotNull($tx);
        $this->assertEquals('out', $tx->type);
        $this->assertEquals(15.00, (float) $tx->quantity);

        // Supplier payable balance reduced from 5000 to 4850
        $supplier->refresh();
        $this->assertEquals(4850.00, (float) $supplier->current_balance);
    }

    public function test_purchase_return_fails_when_warehouse_stock_is_insufficient(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-OOS',
            'name' => 'OOS Supplier',
            'current_balance' => 1000.00,
        ]);

        // Warehouse has only 5 units
        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->warehouse1->id,
            'product_id' => $this->product1->id,
            'quantity' => 5.00,
        ]);

        // Attempt to return 20 units
        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/returns', [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $this->warehouse1->id,
                'return_date' => date('Y-m-d'),
                'refund_method' => 'credit_balance',
                'items' => [
                    [
                        'product_id' => $this->product1->id,
                        'quantity' => 20,
                        'unit_price' => 10.00,
                    ],
                ],
            ]);

        $res->assertStatus(422);
        $this->assertEquals('INSUFFICIENT_WAREHOUSE_STOCK', $res->json('code'));
    }

    public function test_supplier_payment_disbursement_deducts_from_safe_and_supplier_debt(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $supplier = Supplier::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'SUP-PAY',
            'name' => 'Payee Supplier',
            'current_balance' => 8000.00, // Store owes 8000
        ]);

        $safeInitial = (float) $this->safe1->current_balance;

        // Disburse 3000 to supplier
        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->postJson('/api/purchases/payments', [
                'supplier_id' => $supplier->id,
                'safe_id' => $this->safe1->id,
                'amount' => 3000.00,
                'payment_method' => 'cash',
                'payment_date' => date('Y-m-d'),
                'reference_number' => 'BANK-REF-9921',
                'notes' => 'Monthly installment payment',
            ]);

        $response->assertStatus(201);
        $receipt = $response->json('receipt');
        $this->assertEquals(3000.00, (float) $receipt['amount']);
        $this->assertEquals(5000.00, (float) $receipt['supplier_remaining_balance']);

        // Safe balance check
        $this->safe1->refresh();
        $this->assertEquals($safeInitial - 3000.00, (float) $this->safe1->current_balance);

        // Safe ledger check
        $safeTx = SafeTransaction::where('source_document_type', 'SupplierPayment')->latest('id')->first();
        $this->assertNotNull($safeTx);
        $this->assertEquals('credit', $safeTx->type);
        $this->assertEquals(3000.00, (float) $safeTx->amount);

        // Supplier balance check
        $supplier->refresh();
        $this->assertEquals(5000.00, (float) $supplier->current_balance);

        // Test statement API produces chronological ledger with accurate balance
        $stmtRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->actingAs($this->user1)
            ->getJson("/api/suppliers/{$supplier->id}/statement");

        $stmtRes->assertStatus(200);
        $entries = $stmtRes->json('data.entries');
        $this->assertGreaterThan(0, count($entries));
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\CashierShift;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SafeTransfer;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SalesReturnsInvoice;
use App\Models\SupervisorOverride;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosTreasuryIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private function createTenant(string $slug, float $vatRate = 0.0): Tenant
    {
        return Tenant::create([
            'name' => 'Store ' . $slug,
            'subdomain' => $slug . '-' . uniqid(),
            'currency' => 'SAR',
            'vat_rate' => $vatRate,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);
    }

    private function createUser(Tenant $tenant, string $userType, string $emailPrefix): User
    {
        return User::create([
            'tenant_id' => $tenant->id,
            'name' => ucfirst($emailPrefix),
            'email' => $emailPrefix . '-' . uniqid() . '@store.test',
            'password' => Hash::make('secret1234'),
            'user_type' => $userType,
            'is_active' => true,
        ]);
    }

    public function test_pos_sale_blocks_zero_price_override_unauthorized_discount_and_non_pos_roles(): void
    {
        $tenant = $this->createTenant('pos-price');
        $admin = $this->createUser($tenant, 'admin', 'admin');
        $cashier = $this->createUser($tenant, 'cashier', 'cashier');
        $driver = $this->createUser($tenant, 'driver', 'driver');

        app()->instance('current_tenant_id', $tenant->id);
        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-' . uniqid(),
            'name' => 'Main WH',
            'keeper_id' => $admin->id,
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Luxury Watch',
            'price' => 1000.00,
            'selling_price' => 1000.00,
            'purchase_price' => 600.00,
            'stock_quantity' => 10,
            'is_active' => true,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 10,
            'reserved_quantity' => 0,
        ]);

        // 1. Non-POS driver cannot create POS sales invoices
        Sanctum::actingAs($driver);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'warehouse_id' => $warehouse->id,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
            ])
            ->assertStatus(403);

        // 2. Cashier cannot override catalog price to 0.00 without supervisor override
        Sanctum::actingAs($cashier);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'warehouse_id' => $warehouse->id,
                'paid_amount' => 0,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 0.00]],
            ])
            ->assertStatus(403);

        // 3. Cashier cannot apply 100% manual discount without supervisor override
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'warehouse_id' => $warehouse->id,
                'discount_amount' => 1000.00,
                'paid_amount' => 0,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000.00]],
            ])
            ->assertStatus(403);

        // Stock and invoice table remain clean after rejected attacks
        $this->assertSame(0, SalesInvoice::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());
        $this->assertEquals(10.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 4. Cashier selling at catalog price succeeds
        $ok = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'warehouse_id' => $warehouse->id,
                'paid_amount' => 1000,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
            ]);
        $ok->assertCreated();
        $this->assertEquals(1000.0, (float) $ok->json('data.total_net'));
        $this->assertEquals(9.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 5. Cashier with valid SupervisorOverride token for change_sale_price succeeds
        $overrideToken = 'ovr_' . Str::random(32);
        SupervisorOverride::create([
            'tenant_id' => $tenant->id,
            'supervisor_id' => $admin->id,
            'supervisor_type' => 'user',
            'supervisor_name' => $admin->name,
            'cashier_id' => $cashier->id,
            'cashier_type' => 'user',
            'cashier_name' => $cashier->name,
            'action_code' => 'change_sale_price',
            'action_name' => 'change_sale_price',
            'override_token' => $overrideToken,
            'status' => 'approved',
            'authorized_at' => now(),
        ]);

        $overrideRes = $this->withHeaders([
            'X-Tenant-ID' => (string) $tenant->id,
            'X-Supervisor-Override-Token' => $overrideToken,
        ])->postJson('/api/sales/invoices', [
            'payment_method' => 'cash',
            'warehouse_id' => $warehouse->id,
            'paid_amount' => 850,
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 850]],
        ]);
        $overrideRes->assertCreated();
        $this->assertEquals(850.0, (float) $overrideRes->json('data.total_net'));
    }

    public function test_pos_sale_enforces_credit_limit_and_blocks_blacklisted_or_inactive_customers(): void
    {
        $tenant = $this->createTenant('pos-credit');
        $cashier = $this->createUser($tenant, 'cashier', 'cashier');

        app()->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Phone',
            'price' => 500.00,
            'selling_price' => 500.00,
            'stock_quantity' => 10,
            'is_active' => true,
        ]);

        $blacklisted = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-BL',
            'name' => 'Blacklisted Customer',
            'phone_1' => '0500000001',
            'credit_limit' => 2000,
            'current_balance' => 0,
            'credit_status' => 'blacklisted',
            'is_active' => true,
        ]);
        $inactive = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-IN',
            'name' => 'Inactive Customer',
            'phone_1' => '0500000002',
            'credit_limit' => 2000,
            'current_balance' => 0,
            'credit_status' => 'active',
            'is_active' => false,
        ]);
        $capped = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-CAP',
            'name' => 'Capped Customer',
            'phone_1' => '0500000003',
            'credit_limit' => 400,
            'current_balance' => 100,
            'credit_status' => 'active',
            'is_active' => true,
        ]);

        Sanctum::actingAs($cashier);

        // Blacklisted customer blocked
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'credit',
                'customer_id' => $blacklisted->id,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500]],
            ])
            ->assertStatus(422);

        // Inactive customer blocked
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'credit',
                'customer_id' => $inactive->id,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500]],
            ])
            ->assertStatus(422);

        // Credit limit exceeded without override blocked with 403
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'credit',
                'customer_id' => $capped->id,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500]],
            ])
            ->assertStatus(403);

        $this->assertEquals(0.0, (float) $blacklisted->fresh()->current_balance);
        $this->assertEquals(100.0, (float) $capped->fresh()->current_balance);
    }

    public function test_sales_return_blocks_duplicate_invoice_item_amplification_and_discount_reverted_override(): void
    {
        $tenant = $this->createTenant('pos-ret', 0.0);
        $admin = $this->createUser($tenant, 'admin', 'admin');

        app()->instance('current_tenant_id', $tenant->id);
        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-RET',
            'name' => 'Return WH',
            'keeper_id' => $admin->id,
            'status' => 'active',
        ]);
        $drawer = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'DRAWER-RET',
            'name_ar' => 'درج المبيعات',
            'type' => 'pos_drawer',
            'opening_balance' => 1000,
            'current_balance' => 1000,
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Camera',
            'price' => 1000.00,
            'selling_price' => 1000.00,
            'purchase_price' => 500.00,
            'stock_quantity' => 5,
            'is_active' => true,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 5,
            'reserved_quantity' => 0,
        ]);

        Sanctum::actingAs($admin);

        // Sale of 1 item at 1000 with 400 invoice discount -> total_net = 600
        $saleRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'warehouse_id' => $warehouse->id,
                'safe_id' => $drawer->id,
                'discount_amount' => 400.00,
                'paid_amount' => 600.00,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000.00]],
            ]);
        $saleRes->assertCreated();
        $invoiceId = (int) $saleRes->json('data.id');
        $invoiceItemId = (int) SalesInvoiceItem::withoutGlobalScopes()->where('invoice_id', $invoiceId)->firstOrFail()->id;
        $this->assertEquals(4.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 1. Duplicate invoice_item_id amplification (qty 1 + qty 1 against original qty 1) MUST be rejected
        $dupRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/returns', [
                'original_invoice_id' => $invoiceId,
                'refund_method' => 'cash',
                'safe_id' => $drawer->id,
                'warehouse_id' => $warehouse->id,
                'discount_reverted' => 0,
                'items' => [
                    ['invoice_item_id' => $invoiceItemId, 'product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
                    ['invoice_item_id' => $invoiceItemId, 'product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
                ],
            ]);
        $dupRes->assertStatus(422);
        $this->assertSame(0, SalesReturnsInvoice::withoutGlobalScopes()->where('original_invoice_id', $invoiceId)->count());
        $this->assertEquals(4.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 2. Single valid return attempting discount_reverted: 0 MUST still compute prorated discount (400) and refund ONLY 600
        $validRet = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/returns', [
                'original_invoice_id' => $invoiceId,
                'refund_method' => 'cash',
                'safe_id' => $drawer->id,
                'warehouse_id' => $warehouse->id,
                'discount_reverted' => 0,
                'items' => [
                    ['invoice_item_id' => $invoiceItemId, 'product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
                ],
            ]);
        $validRet->assertCreated();
        $this->assertEquals(400.0, (float) $validRet->json('data.discount_reverted'));
        $this->assertEquals(600.0, (float) $validRet->json('data.net_refund'));
        $this->assertEquals(5.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);
    }

    public function test_void_invoice_reverses_safe_balance_and_preserves_negative_customer_credit_balance(): void
    {
        $tenant = $this->createTenant('pos-void', 0.0);
        $admin = $this->createUser($tenant, 'admin', 'admin');

        app()->instance('current_tenant_id', $tenant->id);
        $drawer = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'DRAWER-VOID',
            'name_ar' => 'درج الإلغاء',
            'type' => 'pos_drawer',
            'opening_balance' => 100,
            'current_balance' => 100,
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Printer',
            'price' => 500.00,
            'selling_price' => 500.00,
            'stock_quantity' => 10,
            'is_active' => true,
        ]);

        Sanctum::actingAs($admin);

        // 1. Cash sale credits drawer 100 -> 600, void must reverse drawer back to 100
        $cashSale = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'safe_id' => $drawer->id,
                'paid_amount' => 500,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500]],
            ]);
        $cashSale->assertCreated();
        $cashInvoiceId = (int) $cashSale->json('data.id');
        $this->assertEquals(600.0, (float) $drawer->fresh()->current_balance);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/sales/invoices/{$cashInvoiceId}/void", ['reason' => 'Test void'])
            ->assertOk();

        $this->assertEquals(100.0, (float) $drawer->fresh()->current_balance);
        $this->assertSame(
            1,
            SafeTransaction::withoutGlobalScopes()
                ->where('source_document_type', 'SalesInvoice')
                ->where('source_document_id', $cashInvoiceId)
                ->where('is_reversal', true)
                ->count()
        );

        // 2. Credit sale for customer starting with -200 (store owes customer) -> becomes +300 -> void restores -200 (NOT 0.00)
        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-NEG',
            'name' => 'Credit Balance Client',
            'phone_1' => '0500000009',
            'credit_limit' => 5000,
            'current_balance' => -200.00,
            'credit_status' => 'active',
            'is_active' => true,
        ]);

        $creditSale = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'credit',
                'customer_id' => $customer->id,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500]],
            ]);
        $creditSale->assertCreated();
        $creditInvoiceId = (int) $creditSale->json('data.id');
        $this->assertEquals(300.0, (float) $customer->fresh()->current_balance);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/sales/invoices/{$creditInvoiceId}/void", ['reason' => 'Void credit sale'])
            ->assertOk();

        $this->assertEquals(-200.0, (float) $customer->fresh()->current_balance);
    }

    public function test_shift_close_reconciliation_enforces_ownership_pos_drawer_non_negative_denoms_and_pending_transfer(): void
    {
        $tenant = $this->createTenant('treas-shift');
        $cashierA = $this->createUser($tenant, 'cashier', 'cashier-a');
        $cashierB = $this->createUser($tenant, 'cashier', 'cashier-b');
        $driver = $this->createUser($tenant, 'driver', 'driver');

        app()->instance('current_tenant_id', $tenant->id);
        $drawer = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'DRW-SH',
            'name_ar' => 'درج الوردية',
            'type' => 'pos_drawer',
            'opening_balance' => 100,
            'current_balance' => 100,
            'status' => 'active',
        ]);
        $mainSafe = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'MAIN-SH',
            'name_ar' => 'الخزينة الرئيسية',
            'type' => 'main_safe',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);
        $shiftB = CashierShift::create([
            'tenant_id' => $tenant->id,
            'shift_number' => 'SH-B-001',
            'user_id' => $cashierB->id,
            'cashier_name' => $cashierB->name,
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 100,
            'status' => 'active',
            'opened_at' => now()->subHour(),
        ]);

        // 1. Driver blocked
        Sanctum::actingAs($driver);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shiftB->id,
                'safe_id' => $drawer->id,
                'denominations' => [['value' => 100, 'count' => 1]],
            ])
            ->assertStatus(403);

        // 2. Cashier A cannot close Cashier B's shift
        Sanctum::actingAs($cashierA);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shiftB->id,
                'safe_id' => $drawer->id,
                'denominations' => [['value' => 500, 'count' => 100]],
                'destination_safe_id' => $mainSafe->id,
            ])
            ->assertStatus(403);

        // 3. Cashier B cannot close shift on non-pos_drawer safe (main_safe)
        Sanctum::actingAs($cashierB);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shiftB->id,
                'safe_id' => $mainSafe->id,
                'denominations' => [['value' => 100, 'count' => 1]],
            ])
            ->assertStatus(422);

        // 4. Negative denomination values/counts rejected
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shiftB->id,
                'safe_id' => $drawer->id,
                'denominations' => [['value' => -500, 'count' => 1]],
            ])
            ->assertStatus(422);

        // 5. Cashier B closing own shift with 50,000 claimed surplus MUST NOT auto-credit main_safe (must be pending manager approval)
        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shiftB->id,
                'safe_id' => $drawer->id,
                'denominations' => [['value' => 500, 'count' => 100]],
                'destination_safe_id' => $mainSafe->id,
            ]);
        $res->assertOk();
        $this->assertEquals(0.0, (float) $mainSafe->fresh()->current_balance);
        $this->assertDatabaseHas('safe_transfers', [
            'from_safe_id' => $drawer->id,
            'to_safe_id' => $mainSafe->id,
            'status' => 'pending',
        ]);
    }

    public function test_safe_drop_enforces_pos_drawer_to_main_safe_and_pending_confirmation(): void
    {
        $tenant = $this->createTenant('treas-drop');
        $cashier = $this->createUser($tenant, 'cashier', 'cashier');
        $driver = $this->createUser($tenant, 'driver', 'driver');

        app()->instance('current_tenant_id', $tenant->id);
        $drawer = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'DRW-DP',
            'name_ar' => 'درج 1',
            'type' => 'pos_drawer',
            'opening_balance' => 1000,
            'current_balance' => 1000,
            'status' => 'active',
        ]);
        $mainSafe = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'MAIN-DP',
            'name_ar' => 'الخزينة الرئيسية',
            'type' => 'main_safe',
            'opening_balance' => 5000,
            'current_balance' => 5000,
            'status' => 'active',
        ]);
        $bank = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'BANK-DP',
            'name_ar' => 'الحساب البنكي',
            'type' => 'bank_account',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);

        // 1. Driver blocked
        Sanctum::actingAs($driver);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/drawer/safe-drop', [
                'from_safe_id' => $drawer->id,
                'to_safe_id' => $mainSafe->id,
                'amount' => 200,
            ])
            ->assertStatus(403);

        // 2. Cashier cannot drain main_safe -> bank_account via safe-drop
        Sanctum::actingAs($cashier);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/drawer/safe-drop', [
                'from_safe_id' => $mainSafe->id,
                'to_safe_id' => $bank->id,
                'amount' => 3000,
            ])
            ->assertStatus(422);
        $this->assertEquals(5000.0, (float) $mainSafe->fresh()->current_balance);
        $this->assertEquals(0.0, (float) $bank->fresh()->current_balance);

        // 3. Cashier cannot drop pos_drawer -> bank_account
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/drawer/safe-drop', [
                'from_safe_id' => $drawer->id,
                'to_safe_id' => $bank->id,
                'amount' => 200,
            ])
            ->assertStatus(422);

        // 4. Valid pos_drawer -> main_safe drop debits drawer and creates pending transfer (does not auto-credit main_safe)
        $ok = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/drawer/safe-drop', [
                'from_safe_id' => $drawer->id,
                'to_safe_id' => $mainSafe->id,
                'amount' => 400,
            ]);
        $ok->assertCreated();
        $this->assertEquals(600.0, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(5000.0, (float) $mainSafe->fresh()->current_balance);
        $this->assertSame('pending', $ok->json('data.transfer.status'));
    }

    public function test_treasury_confirm_transfer_caps_received_amount_and_create_safe_does_not_double_opening_balance(): void
    {
        $tenant = $this->createTenant('treas-vault');
        $admin = $this->createUser($tenant, 'admin', 'admin');

        app()->instance('current_tenant_id', $tenant->id);
        Sanctum::actingAs($admin);

        // 1. Create safe with opening_balance: 500 MUST yield current_balance: 500 (NOT 1000)
        $safeRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/safes', [
                'code' => 'SAFE-NEW-1',
                'name_ar' => 'خزينة جديدة',
                'type' => 'main_safe',
                'opening_balance' => 500,
            ]);
        $safeRes->assertCreated();
        $newSafeId = (int) $safeRes->json('data.id');
        $this->assertEquals(500.0, (float) Safe::withoutGlobalScopes()->findOrFail($newSafeId)->current_balance);
        $this->assertEquals(500.0, (float) $safeRes->json('data.current_balance'));

        // 2. Confirm transfer MUST reject received_amount > sent_amount
        $destSafe = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'SAFE-DEST-1',
            'name_ar' => 'خزينة مستلمة',
            'type' => 'bank_account',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);
        $transfer = SafeTransfer::create([
            'tenant_id' => $tenant->id,
            'transfer_number' => 'TR-TEST-001',
            'transfer_type' => 'intra_branch',
            'from_safe_id' => $newSafeId,
            'to_safe_id' => $destSafe->id,
            'sent_amount' => 10.00,
            'status' => 'pending',
            'created_by' => $admin->id,
        ]);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
                'received_amount' => 99999.00,
            ])
            ->assertStatus(422);

        $this->assertSame('pending', $transfer->fresh()->status);
        $this->assertEquals(0.0, (float) $destSafe->fresh()->current_balance);

        // 3. Legitimate confirmation with received_amount <= sent_amount succeeds once and rejects replay
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
                'received_amount' => 10.00,
            ])
            ->assertOk();
        $this->assertEquals(10.0, (float) $destSafe->fresh()->current_balance);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
                'received_amount' => 10.00,
            ])
            ->assertStatus(422);
    }

    public function test_round2_shift_transfer_rejection_cannot_mint_cash_free_return_locks_conversion_factor_and_card_void_reverses_full_safe(): void
    {
        $tenant = $this->createTenant('round2-sec', 0.0);
        $admin = $this->createUser($tenant, 'admin', 'admin');
        $cashier = $this->createUser($tenant, 'cashier', 'cashier');

        app()->instance('current_tenant_id', $tenant->id);
        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-R2',
            'name' => 'R2 Warehouse',
            'keeper_id' => $admin->id,
            'status' => 'active',
        ]);
        $drawer = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'DRW-R2',
            'name_ar' => 'درج الجولة الثانية',
            'type' => 'pos_drawer',
            'opening_balance' => 100,
            'current_balance' => 100,
            'status' => 'active',
        ]);
        $mainSafe = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'MAIN-R2',
            'name_ar' => 'الخزينة الرئيسية 2',
            'type' => 'main_safe',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);
        $bankSafe = Safe::create([
            'tenant_id' => $tenant->id,
            'code' => 'BANK-R2',
            'name_ar' => 'شبكة مدى',
            'type' => 'bank_account',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);
        $shift = CashierShift::create([
            'tenant_id' => $tenant->id,
            'shift_number' => 'SH-R2-001',
            'user_id' => $cashier->id,
            'cashier_name' => $cashier->name,
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 100,
            'status' => 'active',
            'opened_at' => now()->subHour(),
        ]);

        // 1. Cashier claims 50,000 surplus on a 100 SAR drawer with destination main_safe
        Sanctum::actingAs($cashier);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/treasury/shifts/close-reconciliation', [
                'shift_id' => $shift->id,
                'safe_id' => $drawer->id,
                'denominations' => [['value' => 500, 'count' => 100]],
                'destination_safe_id' => $mainSafe->id,
            ])
            ->assertOk();

        $pendingTransfer = SafeTransfer::withoutGlobalScopes()
            ->where('from_safe_id', $drawer->id)
            ->where('to_safe_id', $mainSafe->id)
            ->latest('id')
            ->firstOrFail();

        // Sent amount must be capped to actual book cash (100.00), NOT 50,000.00
        $this->assertEquals(100.0, (float) $pendingTransfer->sent_amount);
        $this->assertEquals(0.0, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(0.0, (float) $mainSafe->fresh()->current_balance);

        // SafeTransaction ledger math must be exact: balance_before - amount === balance_after
        $transferOutTx = SafeTransaction::withoutGlobalScopes()
            ->where('safe_id', $drawer->id)
            ->where('transaction_type', 'transfer_out')
            ->latest('id')
            ->firstOrFail();
        $this->assertEquals(
            round((float) $transferOutTx->balance_before - (float) $transferOutTx->amount, 2),
            round((float) $transferOutTx->balance_after, 2)
        );

        // Manager rejecting the pending transfer MUST restore drawer to 100.00 (NOT 50,000.00)
        Sanctum::actingAs($admin);
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/treasury/transfers/{$pendingTransfer->id}/reject", ['reason' => 'Discrepancy'])
            ->assertOk();
        $this->assertEquals(100.0, (float) $drawer->fresh()->current_balance);

        // 2. Free/unlinked return attempting conversion_factor: 99999 MUST only add 1.0 stock (factor locked to 1.0)
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Mouse',
            'price' => 100.00,
            'selling_price' => 100.00,
            'purchase_price' => 50.00,
            'stock_quantity' => 5,
            'is_active' => true,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 5,
            'reserved_quantity' => 0,
        ]);

        $freeRet = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/returns', [
                'refund_method' => 'card',
                'warehouse_id' => $warehouse->id,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 1,
                        'unit_price' => 100,
                        'conversion_factor' => 99999,
                        'condition' => 'good',
                    ],
                ],
            ]);
        $freeRet->assertCreated();
        $this->assertEquals(6.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 3. Card invoice (200 SAR) with partial card return (100 SAR, which posts no SafeTransaction) -> void MUST reverse full 200 SAR from bankSafe
        $cardSale = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'card',
                'warehouse_id' => $warehouse->id,
                'safe_id' => $bankSafe->id,
                'paid_amount' => 200,
                'items' => [['product_id' => $product->id, 'quantity' => 2, 'unit_price' => 100]],
            ]);
        $cardSale->assertCreated();
        $cardInvoiceId = (int) $cardSale->json('data.id');
        $cardItemId = (int) SalesInvoiceItem::withoutGlobalScopes()->where('invoice_id', $cardInvoiceId)->firstOrFail()->id;
        $this->assertEquals(200.0, (float) $bankSafe->fresh()->current_balance);

        // Partial card return of 1 unit (100 SAR) - does NOT post a SafeTransaction credit
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/returns', [
                'original_invoice_id' => $cardInvoiceId,
                'refund_method' => 'card',
                'warehouse_id' => $warehouse->id,
                'items' => [
                    ['invoice_item_id' => $cardItemId, 'product_id' => $product->id, 'quantity' => 1, 'condition' => 'good'],
                ],
            ])
            ->assertCreated();
        $this->assertEquals(200.0, (float) $bankSafe->fresh()->current_balance);

        // Voiding the card invoice MUST reverse the full 200.00 from bankSafe (leaving 0.00, NOT 100.00)
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/sales/invoices/{$cardInvoiceId}/void", ['reason' => 'Card settlement reversed'])
            ->assertOk();
        $this->assertEquals(0.0, (float) $bankSafe->fresh()->current_balance);
    }
}

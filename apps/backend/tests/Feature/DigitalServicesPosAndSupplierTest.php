<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\DigitalService;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletTopup;
use App\Models\JournalEntry;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\EnsureTenantDefaultsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DigitalServicesPosAndSupplierTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'متجر فوري المتكامل',
            'subdomain' => 'fawry-pos-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $this->manager = User::create([
            'name' => 'مدير المتجر',
            'email' => 'digital-mgr-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->manager);
        $this->app->instance('current_tenant_id', $this->tenant->id);
        EnsureTenantDefaultsService::ensureForCurrentTenant();
    }

    public function test_can_link_wallet_to_supplier_and_record_cash_and_partial_topup_invoices(): void
    {
        $supplier = Supplier::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SUP-FAWRY-01',
            'name' => 'شركة فوري للتوزيع',
            'phone' => '01000011122',
            'current_balance' => 0,
            'status' => 'active',
        ]);

        $mainSafe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'الخزينة الرئيسية',
            'name_en' => 'Main Safe',
            'type' => 'main_safe',
            'current_balance' => 5000.00,
            'status' => 'active',
        ]);

        $walletRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'ماكينة فوري 1',
                'provider_code' => 'fawry',
                'supplier_id' => $supplier->id,
                'current_balance' => 0,
                'alert_threshold' => 300,
            ]);

        $walletRes->assertStatus(201)
            ->assertJsonPath('data.currency', 'EGP')
            ->assertJsonPath('data.supplier.id', $supplier->id);

        $walletId = (int) $walletRes->json('data.id');

        // 1. Cash top-up with purchase discount (1000 wallet credit, 20 discount -> 980 paid from safe)
        $cashTopupRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/topup", [
                'amount' => 1000,
                'commission_discount' => 20,
                'payment_method' => 'cash',
                'safe_id' => $mainSafe->id,
                'paid_amount' => 980,
                'reference_number' => 'FAW-INV-100',
            ]);

        $cashTopupRes->assertStatus(200)
            ->assertJsonPath('data.current_balance', '1000.00')
            ->assertJsonPath('topup.payment_status', 'paid')
            ->assertJsonPath('topup.net_cost', '980.00')
            ->assertJsonPath('topup.remaining_amount', '0.00');

        $this->assertEquals(4020.00, (float) $mainSafe->fresh()->current_balance);
        $this->assertEquals(0.00, (float) $supplier->fresh()->current_balance);

        $topupId = (int) $cashTopupRes->json('topup.id');
        $journal = JournalEntry::where('source_document_type', 'DigitalWalletTopup')
            ->where('source_document_id', $topupId)
            ->with('lines')
            ->first();
        $this->assertNotNull($journal);
        $this->assertEquals(
            round((float) $journal->lines->sum('debit'), 2),
            round((float) $journal->lines->sum('credit'), 2),
        );

        // 2. Partial payment top-up (2000 wallet credit, 50 discount -> 1950 net cost, 500 paid -> 1450 supplier credit)
        $partialTopupRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/topup", [
                'amount' => 2000,
                'commission_discount' => 50,
                'payment_method' => 'bank_transfer',
                'safe_id' => $mainSafe->id,
                'paid_amount' => 500,
                'reference_number' => 'FAW-INV-101',
            ]);

        $partialTopupRes->assertStatus(200)
            ->assertJsonPath('data.current_balance', '3000.00')
            ->assertJsonPath('topup.payment_status', 'partial')
            ->assertJsonPath('topup.remaining_amount', '1450.00');

        $this->assertEquals(3520.00, (float) $mainSafe->fresh()->current_balance);
        $this->assertEquals(1450.00, (float) $supplier->fresh()->current_balance);

        $listRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->getJson('/api/digital-wallets/topups');
        $listRes->assertStatus(200)
            ->assertJsonPath('pagination.total', 2);
        $this->assertCount(2, DigitalWalletTopup::where('wallet_id', $walletId)->get());
    }

    public function test_topup_validation_rejects_credit_without_supplier_and_paid_without_safe(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة بدون مورد',
            'provider_code' => 'aman',
            'current_balance' => 100,
            'currency' => 'EGP',
        ]);

        // Credit top-up without supplier -> 422
        $creditRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/topup", [
                'amount' => 500,
                'payment_method' => 'credit',
            ]);
        $creditRes->assertStatus(422)->assertJsonPath('success', false);

        // Cash top-up with explicit payment_method but missing safe_id -> 422
        $cashMissingSafe = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/topup", [
                'amount' => 500,
                'payment_method' => 'cash',
            ]);
        $cashMissingSafe->assertStatus(422)->assertJsonPath('success', false);

        $this->assertEquals(100.00, (float) $wallet->fresh()->current_balance);
    }

    public function test_pos_invoice_with_mixed_product_and_digital_service_handles_passthrough_vat_and_void(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-' . $this->tenant->id,
            'name' => 'المخزن الرئيسي',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'سماعة سلكية',
            'barcode' => 'HEAD-100',
            'price' => 100.00,
            'sale_price' => 100.00,
            'purchase_price' => 60.00,
            'stock_quantity' => 10,
            'unit' => 'قطعة',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 10,
            'reserved_quantity' => 0,
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة فوري كاشير',
            'provider_code' => 'fawry',
            'current_balance' => 1000.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'شحن رصيد فودافون',
            'code' => 'VF-100',
            'category' => 'mobile_recharge',
            'provider_name' => 'Vodafone',
            'commission_type' => 'percentage',
            'commission_rate' => 2.00,
            'customer_fee' => 3.00,
            'min_amount' => 10.00,
            'max_amount' => 5000.00,
            'is_active' => true,
        ]);

        // Product (100 + 14% VAT = 114) + Digital service (200 + 3 fee = 203 untaxed) => 317.00 total
        $saleRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 317.00,
                'customer_name' => 'عميل كاشير',
                'items' => [
                    [
                        'item_type' => 'product',
                        'product_id' => $product->id,
                        'product_name' => $product->name,
                        'quantity' => 1,
                        'unit_price' => 100.00,
                    ],
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $service->id,
                        'customer_identifier' => '01099887766',
                        'service_amount' => 200.00,
                        'service_fee' => 3.00,
                        'quantity' => 1,
                        'unit_price' => 203.00,
                    ],
                ],
            ]);

        $saleRes->assertCreated()
            ->assertJsonPath('status', 'success');

        $invoice = $saleRes->json('data');
        $invoiceId = (int) $invoice['id'];

        $this->assertEquals(303.00, (float) $invoice['subtotal']);
        $this->assertEquals(14.00, (float) $invoice['tax_amount']);
        $this->assertEquals(317.00, (float) $invoice['total_net']);

        // Product stock decremented to 9 & wallet decremented to 800
        $this->assertEquals(9.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(800.00, (float) $wallet->fresh()->current_balance);

        // DigitalServiceTransaction linked to invoice & item
        $digitalTx = DigitalServiceTransaction::where('sales_invoice_id', $invoiceId)->first();
        $this->assertNotNull($digitalTx);
        $this->assertEquals('01099887766', $digitalTx->customer_identifier);
        $this->assertEquals(200.00, (float) $digitalTx->service_amount);
        $this->assertEquals(203.00, (float) $digitalTx->customer_charged);
        $this->assertEquals(7.00, (float) $digitalTx->commission_earned); // 2% of 200 + 3 fee
        $this->assertEquals('completed', $digitalTx->status);

        // Balanced accounting entry
        $saleJournal = JournalEntry::where('source_document_type', 'SalesInvoice')
            ->where('source_document_id', $invoiceId)
            ->with('lines')
            ->first();
        $this->assertNotNull($saleJournal);
        $this->assertEquals(
            round((float) $saleJournal->lines->sum('debit'), 2),
            round((float) $saleJournal->lines->sum('credit'), 2),
        );

        // Voiding invoice restores wallet balance & marks digital transaction refunded
        $voidRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/sales/invoices/{$invoiceId}/void", [
                'void_reason' => 'إلغاء تجريبي',
            ]);
        $voidRes->assertStatus(200);

        $this->assertEquals(1000.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals('refunded', $digitalTx->fresh()->status);
    }

    public function test_pos_invoice_rolls_back_product_stock_when_digital_wallet_balance_is_insufficient(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-RB-' . $this->tenant->id,
            'name' => 'مخزن التراجع',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'شاحن سريع',
            'barcode' => 'CHG-200',
            'price' => 150.00,
            'sale_price' => 150.00,
            'purchase_price' => 90.00,
            'stock_quantity' => 10,
            'unit' => 'قطعة',
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 10,
            'reserved_quantity' => 0,
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة برصيد قليل',
            'provider_code' => 'aman',
            'current_balance' => 50.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'شحن باقة إنترنت',
            'category' => 'internet',
            'provider_name' => 'WE',
            'min_amount' => 10.00,
            'max_amount' => 1000.00,
            'is_active' => true,
        ]);

        $res = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 450.00,
                'items' => [
                    [
                        'item_type' => 'product',
                        'product_id' => $product->id,
                        'product_name' => $product->name,
                        'quantity' => 1,
                        'unit_price' => 150.00,
                    ],
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $service->id,
                        'customer_identifier' => '0225544332',
                        'service_amount' => 300.00,
                        'service_fee' => 0,
                        'quantity' => 1,
                        'unit_price' => 300.00,
                    ],
                ],
            ]);

        $res->assertStatus(422)
            ->assertJsonPath('status', 'error');

        // Everything must be untouched
        $this->assertEquals(10.0, (float) $product->fresh()->stock_quantity);
        $this->assertEquals(50.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(0, SalesInvoice::count());
        $this->assertEquals(0, DigitalServiceTransaction::count());
    }

    public function test_inactive_digital_service_is_rejected_in_direct_execution_and_pos_invoice(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-INACT-' . $this->tenant->id,
            'name' => 'مخزن الاختبار',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة أمان',
            'wallet_type' => 'machine',
            'provider_code' => 'aman',
            'current_balance' => 1000.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $inactiveService = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'خدمة موقفة',
            'category' => 'mobile_recharge',
            'service_mode' => 'airtime',
            'provider_name' => 'Aman',
            'min_amount' => 10.00,
            'max_amount' => 1000.00,
            'is_active' => false,
        ]);

        $directRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $inactiveService->id,
                'customer_identifier' => '01011223344',
                'amount' => 100.00,
            ]);
        $directRes->assertStatus(422)
            ->assertJsonPath('success', false);

        $posRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 100.00,
                'items' => [
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $inactiveService->id,
                        'customer_identifier' => '01011223344',
                        'service_amount' => 100.00,
                        'service_fee' => 0,
                        'quantity' => 1,
                        'unit_price' => 100.00,
                    ],
                ],
            ]);
        $posRes->assertStatus(422)
            ->assertJsonPath('status', 'error');

        $this->assertEquals(1000.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(0, DigitalServiceTransaction::count());
        $this->assertEquals(0, SalesInvoice::count());
    }

    public function test_direct_execution_records_treasury_transaction_and_balanced_journal_entry(): void
    {
        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج الكاشير',
            'name_en' => 'POS Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة فوري مباشر',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 2000.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'كارت شحن فودافون',
            'category' => 'mobile_recharge',
            'service_mode' => 'recharge_card',
            'provider_name' => 'Vodafone',
            'commission_type' => 'fixed',
            'commission_rate' => 2.00,
            'customer_fee' => 5.00,
            'allow_variable_fee' => false,
            'fixed_amounts' => [10, 20, 50, 100],
            'min_amount' => 10.00,
            'max_amount' => 500.00,
            'is_active' => true,
        ]);

        $res = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $service->id,
                'customer_identifier' => '01055667788',
                'amount' => 100.00,
                'safe_id' => $safe->id,
            ]);

        $res->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.direction', 'out');

        $txId = (int) $res->json('data.id');
        $this->assertEquals(1900.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(1105.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(105.00, (float) $res->json('data.customer_charged'));
        $this->assertEquals(5.00, (float) $res->json('data.customer_fee'));
        $this->assertEquals(7.00, (float) $res->json('data.commission_earned'));

        $journal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $txId)
            ->with('lines')
            ->first();
        $this->assertNotNull($journal);
        $this->assertEquals(
            round((float) $journal->lines->sum('debit'), 2),
            round((float) $journal->lines->sum('credit'), 2),
        );
        $this->assertEquals(105.00, round((float) $journal->lines->sum('debit'), 2));
    }

    public function test_bill_payment_supports_variable_fee_in_direct_execution_and_pos_invoice(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-BILL-' . $this->tenant->id,
            'name' => 'مخزن الفواتير',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'الخزينة الرئيسية',
            'name_en' => 'Main Safe',
            'type' => 'main_safe',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة PayNow',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 3000.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $billService = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'دفع فاتورة كهرباء',
            'category' => 'utility_bill',
            'service_mode' => 'bill_payment',
            'provider_name' => 'Electricity',
            'commission_type' => 'fixed',
            'commission_rate' => 0.00,
            'customer_fee' => 2.00,
            'allow_variable_fee' => true,
            'min_amount' => 10.00,
            'max_amount' => 10000.00,
            'is_active' => true,
        ]);

        // 1. Direct execution with custom variable fee (12 instead of default 2)
        $directRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $billService->id,
                'customer_identifier' => 'ELEC-99881',
                'amount' => 450.00,
                'customer_fee' => 12.00,
                'safe_id' => $safe->id,
            ]);

        $directRes->assertStatus(201)
            ->assertJsonPath('success', true);
        $this->assertEquals(12.00, (float) $directRes->json('data.customer_fee'));
        $this->assertEquals(462.00, (float) $directRes->json('data.customer_charged'));
        $this->assertEquals(12.00, (float) $directRes->json('data.commission_earned'));
        $this->assertEquals(2550.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(1462.00, (float) $safe->fresh()->current_balance);

        // 2. POS invoice with another variable fee (15 instead of default 2)
        $posRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 315.00,
                'items' => [
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $billService->id,
                        'customer_identifier' => 'ELEC-99882',
                        'service_amount' => 300.00,
                        'service_fee' => 15.00,
                        'quantity' => 1,
                        'unit_price' => 315.00,
                    ],
                ],
            ]);

        $posRes->assertCreated()
            ->assertJsonPath('status', 'success');

        $invoiceId = (int) $posRes->json('data.id');
        $posTx = DigitalServiceTransaction::where('sales_invoice_id', $invoiceId)->first();
        $this->assertNotNull($posTx);
        $this->assertEquals('out', $posTx->direction);
        $this->assertEquals(15.00, (float) $posTx->customer_fee);
        $this->assertEquals(315.00, (float) $posTx->customer_charged);
        $this->assertEquals(15.00, (float) $posTx->commission_earned);
        $this->assertEquals(2250.00, (float) $wallet->fresh()->current_balance);
    }

    public function test_ewallet_transfer_in_and_out_updates_balances_and_posts_balanced_entries(): void
    {
        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج المحافظ',
            'name_en' => 'Wallets Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 5000.00,
            'status' => 'active',
        ]);

        $walletRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'فودافون كاش المحل',
                'wallet_type' => 'ewallet',
                'provider_code' => 'vodafone_cash',
                'current_balance' => 1000.00,
                'receive_fee_type' => 'percentage',
                'receive_fee_rate' => 1.00,
                'send_fee_type' => 'fixed',
                'send_fee_rate' => 10.00,
            ]);

        $walletRes->assertStatus(201)
            ->assertJsonPath('data.wallet_type', 'ewallet');
        $walletId = (int) $walletRes->json('data.id');

        // 1. Receive / cash-out (direction = 'in'): 1000 received, 1% auto fee = 10 -> wallet +1000, safe -990
        $inRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'in',
                'amount' => 1000.00,
                'customer_identifier' => '01012345678',
                'customer_name' => 'عميل سحب',
                'safe_id' => $safe->id,
            ]);

        $inRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.direction', 'in')
            ->assertJsonPath('data.service_id', null);

        $inTxId = (int) $inRes->json('data.id');
        $this->assertEquals(2000.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(4010.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(10.00, (float) $inRes->json('data.customer_fee'));
        $this->assertEquals(990.00, (float) $inRes->json('data.customer_charged'));
        $this->assertEquals(10.00, (float) $inRes->json('data.commission_earned'));

        $inJournal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $inTxId)
            ->with('lines')
            ->first();
        $this->assertNotNull($inJournal);
        $this->assertEquals(1000.00, round((float) $inJournal->lines->sum('debit'), 2));
        $this->assertEquals(1000.00, round((float) $inJournal->lines->sum('credit'), 2));

        // 2. Send / transfer-out (direction = 'out'): 500 sent, fixed auto fee = 10 -> wallet -500, safe +510
        $outRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'out',
                'amount' => 500.00,
                'customer_identifier' => '01098765432',
                'customer_name' => 'عميل تحويل',
                'safe_id' => $safe->id,
            ]);

        $outRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.direction', 'out');

        $outTxId = (int) $outRes->json('data.id');
        $this->assertEquals(1500.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(4520.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(10.00, (float) $outRes->json('data.customer_fee'));
        $this->assertEquals(510.00, (float) $outRes->json('data.customer_charged'));

        $outJournal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $outTxId)
            ->with('lines')
            ->first();
        $this->assertNotNull($outJournal);
        $this->assertEquals(510.00, round((float) $outJournal->lines->sum('debit'), 2));
        $this->assertEquals(510.00, round((float) $outJournal->lines->sum('credit'), 2));

        // 3. Insufficient wallet balance guard on outbound transfer
        $failOutRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'out',
                'amount' => 9000.00,
                'customer_identifier' => '01098765432',
                'safe_id' => $safe->id,
            ]);

        $failOutRes->assertStatus(422)
            ->assertJsonPath('success', false);
        $this->assertEquals(1500.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(4520.00, (float) $safe->fresh()->current_balance);
    }

    public function test_shared_recharge_card_presets_work_across_machines_and_void_restores_wallet_cost(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-CARDS-' . $this->tenant->id,
            'name' => 'مخزن الكروت',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج الكروت',
            'name_en' => 'Cards Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);

        $fawry = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة فوري',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 500.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $aman = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة أمان',
            'wallet_type' => 'machine',
            'provider_code' => 'aman',
            'current_balance' => 500.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $createServiceRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services', [
                'wallet_id' => null,
                'name' => 'كروت فكة فودافون',
                'category' => 'mobile_recharge',
                'service_mode' => 'recharge_card',
                'fee_mode' => 'inclusive',
                'provider_name' => 'Vodafone',
                'commission_type' => 'fixed',
                'commission_rate' => 0,
                'customer_fee' => 0,
                'allow_variable_fee' => false,
                'min_amount' => 10,
                'max_amount' => 500,
                'card_presets' => [
                    ['label' => 'كرت فكة 35 ج', 'customer_price' => 35, 'wallet_cost' => 30],
                    ['label' => 'كرت فكة 25 ج', 'customer_price' => 25, 'wallet_cost' => 22.5],
                    ['label' => 'كرت فكة 20 ج', 'customer_price' => 20, 'wallet_cost' => 19],
                    ['label' => 'كرت فكة 17 ج', 'customer_price' => 17, 'wallet_cost' => 15],
                ],
                'is_active' => true,
            ]);

        $createServiceRes->assertStatus(201)
            ->assertJsonPath('data.wallet_id', null)
            ->assertJsonPath('data.fee_mode', 'inclusive');
        $serviceId = (int) $createServiceRes->json('data.id');
        $this->assertCount(4, $createServiceRes->json('data.card_presets'));

        // Direct execution on Fawry for 35/30/5 card
        $execRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $serviceId,
                'wallet_id' => $fawry->id,
                'customer_identifier' => '01000112233',
                'amount' => 30.00,
                'customer_paid' => 35.00,
                'safe_id' => $safe->id,
            ]);

        $execRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.wallet_id', $fawry->id);
        $this->assertEquals(30.00, (float) $execRes->json('data.service_amount'));
        $this->assertEquals(35.00, (float) $execRes->json('data.customer_charged'));
        $this->assertEquals(5.00, (float) $execRes->json('data.customer_fee'));
        $this->assertEquals(5.00, (float) $execRes->json('data.commission_earned'));
        $this->assertEquals(470.00, (float) $fawry->fresh()->current_balance);
        $this->assertEquals(1035.00, (float) $safe->fresh()->current_balance);

        // POS invoice on Aman for 25/22.5/2.5 and 35/30/5 cards
        $posRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 60.00,
                'items' => [
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $serviceId,
                        'digital_wallet_id' => $aman->id,
                        'customer_identifier' => '01044556677',
                        'service_amount' => 30.00,
                        'customer_paid' => 35.00,
                        'service_fee' => 5.00,
                        'quantity' => 1,
                        'unit_price' => 35.00,
                    ],
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $serviceId,
                        'digital_wallet_id' => $aman->id,
                        'customer_identifier' => '01044556678',
                        'service_amount' => 22.50,
                        'customer_paid' => 25.00,
                        'service_fee' => 2.50,
                        'quantity' => 1,
                        'unit_price' => 25.00,
                    ],
                ],
            ]);

        $posRes->assertCreated();
        $invoiceId = (int) $posRes->json('data.id');
        $this->assertEquals(447.50, (float) $aman->fresh()->current_balance);

        // Voiding invoice restores exact deducted wallet costs (30.00 + 22.50 = 52.50)
        $voidRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/sales/invoices/{$invoiceId}/void", [
                'void_reason' => 'إلغاء كروت فكة',
            ]);
        $voidRes->assertStatus(200);
        $this->assertEquals(500.00, (float) $aman->fresh()->current_balance);
    }

    public function test_inclusive_electricity_card_and_exclusive_internet_bill_spreads(): void
    {
        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج الفواتير',
            'name_en' => 'Bills Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة فوري مرافق',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 2000.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $elecService = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => null,
            'name' => 'شحن كرت كهرباء',
            'category' => 'utility_bill',
            'service_mode' => 'bill_payment',
            'fee_mode' => 'inclusive',
            'provider_name' => 'Electricity',
            'commission_type' => 'fixed',
            'commission_rate' => 0.00,
            'customer_fee' => 0.00,
            'allow_variable_fee' => true,
            'min_amount' => 10.00,
            'max_amount' => 10000.00,
            'is_active' => true,
        ]);

        $netService = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => null,
            'name' => 'دفع فاتورة نت',
            'category' => 'internet',
            'service_mode' => 'bill_payment',
            'fee_mode' => 'exclusive',
            'provider_name' => 'WE',
            'commission_type' => 'fixed',
            'commission_rate' => 0.00,
            'customer_fee' => 0.00,
            'allow_variable_fee' => true,
            'min_amount' => 10.00,
            'max_amount' => 10000.00,
            'is_active' => true,
        ]);

        // Inclusive electricity card: customer pays 100, wallet deducts 95.20 -> profit 4.80
        $elecRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $elecService->id,
                'wallet_id' => $wallet->id,
                'customer_identifier' => 'ELEC-CARD-100',
                'amount' => 95.20,
                'customer_paid' => 100.00,
                'safe_id' => $safe->id,
            ]);

        $elecRes->assertStatus(201)->assertJsonPath('success', true);
        $elecTxId = (int) $elecRes->json('data.id');
        $this->assertEquals(95.20, (float) $elecRes->json('data.service_amount'));
        $this->assertEquals(100.00, (float) $elecRes->json('data.customer_charged'));
        $this->assertEquals(4.80, (float) $elecRes->json('data.customer_fee'));
        $this->assertEquals(4.80, (float) $elecRes->json('data.commission_earned'));
        $this->assertEquals(1904.80, round((float) $wallet->fresh()->current_balance, 2));
        $this->assertEquals(1100.00, round((float) $safe->fresh()->current_balance, 2));

        $elecJournal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $elecTxId)
            ->with('lines')
            ->first();
        $this->assertNotNull($elecJournal);
        $this->assertEquals(100.00, round((float) $elecJournal->lines->sum('debit'), 2));
        $this->assertEquals(100.00, round((float) $elecJournal->lines->sum('credit'), 2));

        // Exclusive internet bill: wallet deducts 437.00, profit 8.00 -> customer pays 445.00
        $netRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $netService->id,
                'wallet_id' => $wallet->id,
                'customer_identifier' => 'NET-0221122',
                'amount' => 437.00,
                'customer_paid' => 445.00,
                'safe_id' => $safe->id,
            ]);

        $netRes->assertStatus(201)->assertJsonPath('success', true);
        $netTxId = (int) $netRes->json('data.id');
        $this->assertEquals(437.00, (float) $netRes->json('data.service_amount'));
        $this->assertEquals(445.00, (float) $netRes->json('data.customer_charged'));
        $this->assertEquals(8.00, (float) $netRes->json('data.customer_fee'));
        $this->assertEquals(8.00, (float) $netRes->json('data.commission_earned'));
        $this->assertEquals(1467.80, round((float) $wallet->fresh()->current_balance, 2));
        $this->assertEquals(1545.00, round((float) $safe->fresh()->current_balance, 2));

        $netJournal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $netTxId)
            ->with('lines')
            ->first();
        $this->assertNotNull($netJournal);
        $this->assertEquals(445.00, round((float) $netJournal->lines->sum('debit'), 2));
        $this->assertEquals(445.00, round((float) $netJournal->lines->sum('credit'), 2));
    }

    public function test_ewallet_default_15_and_10_per_1000_rates_and_custom_fee_override(): void
    {
        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج المحافظ الإلكتروني',
            'name_en' => 'EWallet Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 5000.00,
            'status' => 'active',
        ]);

        $walletRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'إنستاباي وفودافون كاش',
                'wallet_type' => 'ewallet',
                'provider_code' => 'vodafone_cash',
                'current_balance' => 2000.00,
                'receive_fee_type' => 'percentage',
                'receive_fee_rate' => 1.50,
                'send_fee_type' => 'percentage',
                'send_fee_rate' => 1.00,
            ]);

        $walletRes->assertStatus(201);
        $walletId = (int) $walletRes->json('data.id');

        // 1. Receive / withdraw 1000 -> 1.5% = 15 profit, wallet +1000, safe -985
        $inRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'in',
                'amount' => 1000.00,
                'customer_identifier' => '01010001000',
                'safe_id' => $safe->id,
            ]);
        $inRes->assertStatus(201);
        $this->assertEquals(15.00, (float) $inRes->json('data.customer_fee'));
        $this->assertEquals(985.00, (float) $inRes->json('data.customer_charged'));
        $this->assertEquals(3000.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(4015.00, (float) $safe->fresh()->current_balance);

        // 2. Deposit / send 1000 -> 1.0% = 10 profit, wallet -1000, safe +1010
        $outRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'out',
                'amount' => 1000.00,
                'customer_identifier' => '01020002000',
                'safe_id' => $safe->id,
            ]);
        $outRes->assertStatus(201);
        $this->assertEquals(10.00, (float) $outRes->json('data.customer_fee'));
        $this->assertEquals(1010.00, (float) $outRes->json('data.customer_charged'));
        $this->assertEquals(2000.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(5025.00, (float) $safe->fresh()->current_balance);

        // 3. Custom fee override per transaction (e.g. 20 instead of default 15 on 1000 withdraw)
        $customRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$walletId}/transfer", [
                'direction' => 'in',
                'amount' => 1000.00,
                'customer_fee' => 20.00,
                'customer_identifier' => '01030003000',
                'safe_id' => $safe->id,
            ]);
        $customRes->assertStatus(201);
        $this->assertEquals(20.00, (float) $customRes->json('data.customer_fee'));
        $this->assertEquals(980.00, (float) $customRes->json('data.customer_charged'));
        $this->assertEquals(3000.00, (float) DigitalWallet::find($walletId)->current_balance);
        $this->assertEquals(4045.00, (float) $safe->fresh()->current_balance);
    }

    public function test_supplier_statement_includes_digital_wallet_topups_and_matches_current_balance(): void
    {
        $supplier = Supplier::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SUP-STMT-01',
            'name' => 'وكيل شحن اختباري',
            'current_balance' => 0,
            'status' => 'active',
        ]);

        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'خزينة رئيسية',
            'name_en' => 'Main Safe',
            'type' => 'main_safe',
            'current_balance' => 5000.00,
            'status' => 'active',
        ]);

        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'supplier_id' => $supplier->id,
            'name' => 'ماكينة فوري كشف حساب',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 0,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        // Credit/partial top-up: 1000 - 20 = 980 net_cost, 300 paid -> 680 remaining on supplier
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/topup", [
                'amount' => 1000,
                'commission_discount' => 20,
                'payment_method' => 'cash',
                'safe_id' => $safe->id,
                'paid_amount' => 300,
                'invoice_date' => '2026-03-01',
            ])
            ->assertStatus(200);

        $statementRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->getJson("/api/suppliers/{$supplier->id}/statement");

        $statementRes->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.closing_balance', 680);

        $entries = collect($statementRes->json('data.entries'));
        $this->assertTrue($entries->contains('type', 'digital_wallet_topup'));
        $this->assertTrue($entries->contains('type', 'wallet_topup_payment'));
        $this->assertEquals(
            round((float) $supplier->fresh()->current_balance, 2),
            round((float) $statementRes->json('data.closing_balance'), 2),
        );
    }

    public function test_topup_rejects_overpayment_and_marks_zero_net_cost_as_paid(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة أمان فحص',
            'wallet_type' => 'machine',
            'provider_code' => 'aman',
            'current_balance' => 0,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        // Paid amount > net_cost -> 422
        $overpayRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/topup", [
                'amount' => 500,
                'commission_discount' => 50,
                'paid_amount' => 460,
                'payment_method' => 'cash',
            ]);
        $overpayRes->assertStatus(422)->assertJsonPath('success', false);

        // Full discount (net_cost = 0) -> payment_status = 'paid'
        $zeroCostRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/topup", [
                'amount' => 100,
                'commission_discount' => 100,
                'payment_method' => 'credit',
            ]);
        $zeroCostRes->assertStatus(200)
            ->assertJsonPath('topup.net_cost', '0.00')
            ->assertJsonPath('topup.payment_status', 'paid');
    }

    public function test_service_store_defaults_zero_commission_and_rejects_invalid_card_presets(): void
    {
        // Default commission_rate should be 0.00 (fixed) to avoid silent double-counting
        $createRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services', [
                'name' => 'كروت فودافون افتراضية',
                'category' => 'mobile_recharge',
                'service_mode' => 'recharge_card',
                'provider_name' => 'Vodafone',
                'min_amount' => 10,
                'max_amount' => 500,
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.fee_mode', 'inclusive')
            ->assertJsonPath('data.commission_type', 'fixed')
            ->assertJsonPath('data.commission_rate', '0.00');

        // Preset with customer_price < wallet_cost -> 422
        $badPresetRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services', [
                'name' => 'كروت خاطئة',
                'category' => 'mobile_recharge',
                'service_mode' => 'recharge_card',
                'provider_name' => 'Vodafone',
                'min_amount' => 10,
                'max_amount' => 500,
                'card_presets' => [
                    ['label' => 'كرت خاسر', 'customer_price' => 20, 'wallet_cost' => 25],
                ],
            ]);
        $badPresetRes->assertStatus(422)->assertJsonPath('success', false);
    }

    public function test_cannot_delete_wallet_or_service_with_balance_or_history(): void
    {
        $walletWithBalance = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة برصيد',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 250.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->deleteJson("/api/digital-wallets/{$walletWithBalance->id}")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $walletEmpty = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة مربوطة بخدمة',
            'wallet_type' => 'machine',
            'provider_code' => 'aman',
            'current_balance' => 0.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $walletEmpty->id,
            'name' => 'خدمة لها معاملات',
            'category' => 'mobile_recharge',
            'provider_name' => 'Aman',
            'min_amount' => 10,
            'max_amount' => 500,
            'is_active' => true,
        ]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->deleteJson("/api/digital-wallets/{$walletEmpty->id}")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        DigitalServiceTransaction::create([
            'tenant_id' => $this->tenant->id,
            'reference_number' => 'TX-LOCK-1',
            'service_id' => $service->id,
            'wallet_id' => $walletEmpty->id,
            'direction' => 'out',
            'customer_identifier' => '01012345678',
            'service_amount' => 50,
            'customer_fee' => 2,
            'customer_charged' => 52,
            'commission_earned' => 2,
            'status' => 'completed',
        ]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->deleteJson("/api/digital-services/{$service->id}")
            ->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_customer_identifier_is_optional_across_pos_execute_and_ewallet_transfer(): void
    {
        $warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-OPT-' . $this->tenant->id,
            'name' => 'مخزن سريع',
            'keeper_id' => $this->manager->id,
            'status' => 'active',
        ]);

        $safe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج الكاشير السريع',
            'name_en' => 'Fast Drawer',
            'type' => 'pos_drawer',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);

        $machine = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة سريعة',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 500.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $cardService = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => null,
            'name' => 'كروت شحن سريعة',
            'category' => 'mobile_recharge',
            'service_mode' => 'recharge_card',
            'fee_mode' => 'inclusive',
            'provider_name' => 'Vodafone',
            'commission_type' => 'fixed',
            'commission_rate' => 0,
            'customer_fee' => 0,
            'allow_variable_fee' => false,
            'min_amount' => 10,
            'max_amount' => 500,
            'card_presets' => [
                ['label' => 'كرت فكة 17 ج', 'customer_price' => 17, 'wallet_cost' => 15],
            ],
            'is_active' => true,
        ]);

        // 1. Direct execution without customer_identifier
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-services/transactions/execute', [
                'service_id' => $cardService->id,
                'wallet_id' => $machine->id,
                'amount' => 15.00,
                'customer_paid' => 17.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.customer_identifier', '');

        // 2. POS invoice without customer_identifier
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/sales/invoices', [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'paid_amount' => 17.00,
                'items' => [
                    [
                        'item_type' => 'digital_service',
                        'digital_service_id' => $cardService->id,
                        'digital_wallet_id' => $machine->id,
                        'customer_identifier' => '',
                        'service_amount' => 15.00,
                        'customer_paid' => 17.00,
                        'service_fee' => 2.00,
                        'quantity' => 1,
                        'unit_price' => 17.00,
                    ],
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('status', 'success');

        // 3. E-wallet transfer without customer_identifier
        $ewallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'فودافون كاش سريع',
            'wallet_type' => 'ewallet',
            'provider_code' => 'vodafone_cash',
            'current_balance' => 500.00,
            'receive_fee_type' => 'percentage',
            'receive_fee_rate' => 1.50,
            'send_fee_type' => 'percentage',
            'send_fee_rate' => 1.00,
            'currency' => 'EGP',
            'is_active' => true,
        ]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$ewallet->id}/transfer", [
                'direction' => 'out',
                'amount' => 100.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.customer_identifier', '');
    }
}

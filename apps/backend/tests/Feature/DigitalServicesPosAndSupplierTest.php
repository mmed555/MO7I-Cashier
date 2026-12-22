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
}

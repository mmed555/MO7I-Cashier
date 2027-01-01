<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashierShift;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SplitCardAndShiftCloseLedgerTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private User $owner;
    private Product $product;
    private Safe $drawer;
    private Safe $mainSafe;

    protected function setUp(): void
    {
        parent::setUp();

        $plan = SubscriptionPlan::create([
            'name' => 'الباقة الأساسية',
            'slug' => 'basic-ledger-fix',
            'monthly_price' => 99,
            'yearly_price' => 990,
            'currency' => 'SAR',
            'trial_days' => 14,
            'max_products' => 500,
            'max_employees' => 5,
            'max_branches' => 1,
            'max_warehouses' => 2,
            'max_invoices' => 1000,
            'max_devices' => 2,
            'sort_order' => 1,
            'is_active' => true,
        ]);

        $this->tenant = app(TenantProvisioningService::class)->provision([
            'name' => 'متجر اختبار الخزينة',
            'slug' => 'treasury-ledger-fix',
            'owner_name' => 'مالك المتجر',
            'owner_email' => 'owner-ledger-fix@muqtaren.test',
            'owner_password' => 'Password123!',
            'currency' => 'SAR',
            'business_type' => 'general',
            'plan_id' => $plan->id,
        ]);

        $this->owner = User::where('email', 'owner-ledger-fix@muqtaren.test')->firstOrFail();

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'منتج اختبار الخزينة',
            'price' => 100.00,
            'selling_price' => 100.00,
            'purchase_price' => 60.00,
            'stock_quantity' => 50,
            'is_active' => true,
        ]);

        $this->drawer = Safe::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('type', 'pos_drawer')
            ->firstOrFail();

        $this->mainSafe = Safe::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('type', 'main_safe')
            ->firstOrFail();
    }

    private function asTenant(): self
    {
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => $this->tenant->id]);

        return $this->actingAs($this->owner, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => (string) $this->tenant->id]);
    }

    public function test_split_payment_without_bank_safe_only_posts_cash_to_pos_drawer(): void
    {
        // Confirm tenant starts without any bank_account safe (matches EnsureTenantDefaultsService).
        $this->assertFalse(
            Safe::withoutGlobalScopes()
                ->where('tenant_id', $this->tenant->id)
                ->where('type', 'bank_account')
                ->exists()
        );

        $res = $this->asTenant()->postJson('/api/sales/invoices', [
            'payment_method' => 'split',
            'cash_amount' => 40.00,
            'card_amount' => 60.00,
            'items' => [
                ['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 100.00],
            ],
        ]);

        $res->assertCreated();

        $this->assertEquals(40.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $this->assertEquals(0.00, round((float) $this->mainSafe->fresh()->current_balance, 2));

        $txs = SafeTransaction::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(1, $txs);
        $this->assertSame($this->drawer->id, $txs[0]->safe_id);
        $this->assertSame('debit', $txs[0]->type);
        $this->assertSame('sales_cash', $txs[0]->transaction_type);
        $this->assertEquals(40.00, round((float) $txs[0]->amount, 2));
    }

    public function test_split_payment_with_bank_safe_routes_cash_and_card_separately(): void
    {
        $bankSafe = Safe::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'code' => 'BNK-TEST-01',
            'name_ar' => 'الحساب البنكي',
            'type' => 'bank_account',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => 'SAR',
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'status' => 'active',
            'custodian_id' => $this->owner->id,
        ]);

        $res = $this->asTenant()->postJson('/api/sales/invoices', [
            'payment_method' => 'split',
            'cash_amount' => 35.00,
            'card_amount' => 65.00,
            'items' => [
                ['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 100.00],
            ],
        ]);

        $res->assertCreated();

        $this->assertEquals(35.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $this->assertEquals(65.00, round((float) $bankSafe->fresh()->current_balance, 2));
        $this->assertEquals(0.00, round((float) $this->mainSafe->fresh()->current_balance, 2));

        $this->assertDatabaseHas('safe_transactions', [
            'tenant_id' => $this->tenant->id,
            'safe_id' => $this->drawer->id,
            'transaction_type' => 'sales_cash',
            'amount' => 35.00,
        ]);
        $this->assertDatabaseHas('safe_transactions', [
            'tenant_id' => $this->tenant->id,
            'safe_id' => $bankSafe->id,
            'transaction_type' => 'sales_card',
            'amount' => 65.00,
        ]);
    }

    public function test_single_non_cash_payments_without_matching_safe_do_not_contaminate_pos_drawer(): void
    {
        foreach (['card', 'visa', 'mastercard', 'bank_transfer', 'wallet', 'instapay', 'vodafone_cash'] as $method) {
            $res = $this->asTenant()->postJson('/api/sales/invoices', [
                'payment_method' => $method,
                'paid_amount' => 100.00,
                'items' => [
                    ['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 100.00],
                ],
            ]);

            $res->assertCreated("Payment method '{$method}' should still succeed without a matching safe.");
        }

        $this->assertEquals(0.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $this->assertEquals(0.00, round((float) $this->mainSafe->fresh()->current_balance, 2));
        $this->assertSame(
            0,
            SafeTransaction::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->count()
        );
    }

    public function test_single_non_cash_payments_with_matching_safes_record_sales_card_on_matching_safe(): void
    {
        $bankSafe = Safe::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'code' => 'BNK-MATCH-01',
            'name_ar' => 'بنك الاختبار',
            'type' => 'bank_account',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => 'SAR',
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'status' => 'active',
            'custodian_id' => $this->owner->id,
        ]);
        $walletSafe = Safe::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WLT-MATCH-01',
            'name_ar' => 'محفظة الاختبار',
            'type' => 'digital_wallet',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => 'SAR',
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'status' => 'active',
            'custodian_id' => $this->owner->id,
        ]);

        foreach (['mastercard', 'bank_transfer'] as $method) {
            $this->asTenant()->postJson('/api/sales/invoices', [
                'payment_method' => $method,
                'paid_amount' => 100.00,
                'items' => [
                    ['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 100.00],
                ],
            ])->assertCreated();
        }

        $this->asTenant()->postJson('/api/sales/invoices', [
            'payment_method' => 'vodafone_cash',
            'paid_amount' => 100.00,
            'items' => [
                ['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 100.00],
            ],
        ])->assertCreated();

        $this->assertEquals(0.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $this->assertEquals(200.00, round((float) $bankSafe->fresh()->current_balance, 2));
        $this->assertEquals(100.00, round((float) $walletSafe->fresh()->current_balance, 2));

        $txs = SafeTransaction::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(3, $txs);
        $this->assertSame(['sales_card', 'sales_card', 'sales_card'], $txs->pluck('transaction_type')->all());
        $this->assertSame([$bankSafe->id, $bankSafe->id, $walletSafe->id], $txs->pluck('safe_id')->all());
    }

    public function test_shift_close_with_transfer_and_shortage_keeps_running_balance_chain_unbroken(): void
    {
        $this->drawer->update(['current_balance' => 1000.00]);

        $shift = CashierShift::create([
            'tenant_id' => $this->tenant->id,
            'shift_number' => 'SHIFT-LEDGER-SHORT',
            'user_id' => $this->owner->id,
            'cashier_name' => 'كاشير اختبار',
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 1000.00,
            'status' => 'active',
            'opened_at' => now()->subHours(2),
        ]);

        // Expected 1000.00, actual counted 900.00 (shortage -100.00), retain 200.00 -> transfer 700.00
        $res = $this->asTenant()->postJson('/api/treasury/shifts/close-reconciliation', [
            'shift_id' => $shift->id,
            'safe_id' => $this->drawer->id,
            'destination_safe_id' => $this->mainSafe->id,
            'retain_float_amount' => 200.00,
            'denominations' => [
                ['value' => 100, 'count' => 9],
            ],
        ]);

        $res->assertOk();
        $this->assertEquals(-100.00, (float) $res->json('data.variance'));
        $this->assertEquals(200.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $transfer = \App\Models\SafeTransfer::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('from_safe_id', $this->drawer->id)
            ->where('to_safe_id', $this->mainSafe->id)
            ->latest('id')
            ->firstOrFail();
        $this->asTenant()->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
            'received_amount' => 700.00,
        ])->assertOk();
        $this->assertEquals(700.00, round((float) $this->mainSafe->fresh()->current_balance, 2));

        $drawerTxs = SafeTransaction::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('safe_id', $this->drawer->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $drawerTxs);

        $this->assertSame('shift_shortage', $drawerTxs[0]->transaction_type);
        $this->assertSame('credit', $drawerTxs[0]->type);
        $this->assertEquals(100.00, round((float) $drawerTxs[0]->amount, 2));
        $this->assertEquals(1000.00, round((float) $drawerTxs[0]->balance_before, 2));
        $this->assertEquals(900.00, round((float) $drawerTxs[0]->balance_after, 2));

        $this->assertSame('transfer_out', $drawerTxs[1]->transaction_type);
        $this->assertSame('credit', $drawerTxs[1]->type);
        $this->assertEquals(700.00, round((float) $drawerTxs[1]->amount, 2));
        $this->assertEquals(900.00, round((float) $drawerTxs[1]->balance_before, 2));
        $this->assertEquals(200.00, round((float) $drawerTxs[1]->balance_after, 2));

        $this->assertEquals(
            round((float) $drawerTxs[0]->balance_after, 2),
            round((float) $drawerTxs[1]->balance_before, 2)
        );
    }

    public function test_shift_close_with_transfer_and_surplus_keeps_running_balance_chain_unbroken(): void
    {
        $this->drawer->update(['current_balance' => 1000.00]);

        $shift = CashierShift::create([
            'tenant_id' => $this->tenant->id,
            'shift_number' => 'SHIFT-LEDGER-SURP',
            'user_id' => $this->owner->id,
            'cashier_name' => 'كاشير اختبار',
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 1000.00,
            'status' => 'active',
            'opened_at' => now()->subHours(2),
        ]);

        // Expected 1000.00, actual counted 1150.00 (surplus +150.00), retain 200.00 -> transfer 950.00
        $res = $this->asTenant()->postJson('/api/treasury/shifts/close-reconciliation', [
            'shift_id' => $shift->id,
            'safe_id' => $this->drawer->id,
            'destination_safe_id' => $this->mainSafe->id,
            'retain_float_amount' => 200.00,
            'denominations' => [
                ['value' => 100, 'count' => 11],
                ['value' => 50, 'count' => 1],
            ],
        ]);

        $res->assertOk();
        $this->assertEquals(150.00, (float) $res->json('data.variance'));
        $this->assertEquals(200.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $transfer = \App\Models\SafeTransfer::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('from_safe_id', $this->drawer->id)
            ->where('to_safe_id', $this->mainSafe->id)
            ->latest('id')
            ->firstOrFail();
        $this->asTenant()->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
            'received_amount' => 950.00,
        ])->assertOk();
        $this->assertEquals(950.00, round((float) $this->mainSafe->fresh()->current_balance, 2));

        $drawerTxs = SafeTransaction::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('safe_id', $this->drawer->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $drawerTxs);

        $this->assertSame('shift_surplus', $drawerTxs[0]->transaction_type);
        $this->assertSame('debit', $drawerTxs[0]->type);
        $this->assertEquals(150.00, round((float) $drawerTxs[0]->amount, 2));
        $this->assertEquals(1000.00, round((float) $drawerTxs[0]->balance_before, 2));
        $this->assertEquals(1150.00, round((float) $drawerTxs[0]->balance_after, 2));

        $this->assertSame('transfer_out', $drawerTxs[1]->transaction_type);
        $this->assertSame('credit', $drawerTxs[1]->type);
        $this->assertEquals(950.00, round((float) $drawerTxs[1]->amount, 2));
        $this->assertEquals(1150.00, round((float) $drawerTxs[1]->balance_before, 2));
        $this->assertEquals(200.00, round((float) $drawerTxs[1]->balance_after, 2));
    }

    public function test_shift_close_with_fractional_shortage_and_full_transfer_succeeds(): void
    {
        $this->drawer->update(['current_balance' => 100.30]);

        $shift = CashierShift::create([
            'tenant_id' => $this->tenant->id,
            'shift_number' => 'SHIFT-LEDGER-FRAC',
            'user_id' => $this->owner->id,
            'cashier_name' => 'كاشير اختبار',
            'branch_name' => 'الفرع الرئيسي',
            'opening_balance' => 100.30,
            'status' => 'active',
            'opened_at' => now()->subHours(2),
        ]);

        // Expected 100.30, actual 100.10 (shortage -0.20), retain 0.00 -> transfer 100.10
        $res = $this->asTenant()->postJson('/api/treasury/shifts/close-reconciliation', [
            'shift_id' => $shift->id,
            'safe_id' => $this->drawer->id,
            'destination_safe_id' => $this->mainSafe->id,
            'retain_float_amount' => 0.00,
            'denominations' => [
                ['value' => 100, 'count' => 1],
                ['value' => 0.10, 'count' => 1],
            ],
        ]);

        $res->assertOk();
        $this->assertEquals(-0.20, (float) $res->json('data.variance'));
        $this->assertEquals(0.00, round((float) $this->drawer->fresh()->current_balance, 2));
        $transfer = \App\Models\SafeTransfer::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('from_safe_id', $this->drawer->id)
            ->where('to_safe_id', $this->mainSafe->id)
            ->latest('id')
            ->firstOrFail();
        $this->asTenant()->postJson("/api/treasury/transfers/{$transfer->id}/confirm", [
            'received_amount' => 100.10,
        ])->assertOk();
        $this->assertEquals(100.10, round((float) $this->mainSafe->fresh()->current_balance, 2));

        $drawerTxs = SafeTransaction::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('safe_id', $this->drawer->id)
            ->orderBy('id')
            ->get();

        $this->assertCount(2, $drawerTxs);
        $this->assertSame('shift_shortage', $drawerTxs[0]->transaction_type);
        $this->assertEquals(100.30, round((float) $drawerTxs[0]->balance_before, 2));
        $this->assertEquals(100.10, round((float) $drawerTxs[0]->balance_after, 2));
        $this->assertSame('transfer_out', $drawerTxs[1]->transaction_type);
        $this->assertEquals(100.10, round((float) $drawerTxs[1]->balance_before, 2));
        $this->assertEquals(0.00, round((float) $drawerTxs[1]->balance_after, 2));
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashVoucher;
use App\Models\CashierShift;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\CustomerCollection;
use App\Models\JournalEntry;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SafeVoucherCategory;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerCreditPayoutTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'متجر صرف الأرصدة الدائنة',
            'subdomain' => 'credit-payout-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $this->manager = User::create([
            'name' => 'مدير المتجر',
            'email' => 'payout-mgr-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->manager);
        $this->app->instance('current_tenant_id', $this->tenant->id);
        EnsureTenantDefaultsService::ensureForCurrentTenant();
    }

    private function createSafe(string $type = 'main_safe', float $balance = 1000.00, array $overrides = [], ?Tenant $tenant = null): Safe
    {
        $targetTenant = $tenant ?? $this->tenant;

        return Safe::withoutGlobalScopes()->create(array_merge([
            'tenant_id' => $targetTenant->id,
            'code' => strtoupper($type) . '-' . uniqid(),
            'name_ar' => $type === 'pos_drawer' ? 'درج الكاشير' : ($type === 'bank_account' ? 'الحساب البنكي' : 'الخزينة الرئيسية'),
            'name_en' => $type,
            'type' => $type,
            'current_balance' => $balance,
            'allow_overdraft' => false,
            'status' => 'active',
        ], $overrides));
    }

    private function createCustomer(array $overrides = [], ?Tenant $tenant = null): Customer
    {
        $targetTenant = $tenant ?? $this->tenant;

        return Customer::withoutGlobalScopes()->create(array_merge([
            'tenant_id' => $targetTenant->id,
            'code' => 'C-' . uniqid(),
            'name' => 'محمد حسن',
            'phone_1' => '01099887766',
            'opening_balance' => 0.00,
            'balance_type' => 'debit',
            'current_balance' => 0.00,
            'credit_status' => 'active',
            'is_active' => true,
        ], $overrides));
    }

    public function test_payout_endpoint_settles_customer_credit_balance_updates_safe_statement_and_posts_balanced_je(): void
    {
        $mainSafe = $this->createSafe('main_safe', 1000.00);
        // Simulate exact scenario: -955 wallet credit + 145 credit sale = -810 remaining credit
        $customer = $this->createCustomer(['current_balance' => -810.00]);

        CustomerCollection::create([
            'tenant_id' => $this->tenant->id,
            'receipt_number' => 'REC-' . uniqid(),
            'customer_id' => $customer->id,
            'amount' => 955.00,
            'payment_method' => 'wallet',
            'safe_id' => null,
            'notes' => 'إيداع رصيد من محفظة العميل',
            'collected_by' => $this->manager->id,
            'created_at' => now()->subMinutes(10),
        ]);

        SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-' . uniqid(),
            'payment_method' => 'credit',
            'status' => 'completed',
            'customer_id' => $customer->id,
            'cashier_id' => $this->manager->id,
            'total_net' => 145.00,
            'paid_amount' => 0.00,
            'remaining_amount' => 145.00,
            'created_at' => now()->subMinutes(5),
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/payout", [
                'amount' => 810.00,
                'safe_id' => $mainSafe->id,
                'payment_method' => 'cash',
                'notes' => 'صرف باقي رصيد العميل نقداً',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.new_balance', 0);

        $voucherId = (int) $response->json('data.voucher.id');
        $voucherNo = (string) $response->json('data.voucher.voucher_number');

        $voucher = CashVoucher::findOrFail($voucherId);
        $this->assertEquals('payment', $voucher->type);
        $this->assertEquals($customer->id, $voucher->customer_id);
        $this->assertEquals(810.00, (float) $voucher->amount);

        // Safe balance decreased by 810 with a single SafeTransaction
        $this->assertEquals(190.00, (float) $mainSafe->fresh()->current_balance);
        $safeTxs = SafeTransaction::where('safe_id', $mainSafe->id)->get();
        $this->assertCount(1, $safeTxs);
        $this->assertEquals('credit', $safeTxs[0]->type);
        $this->assertEquals('payment_voucher', $safeTxs[0]->transaction_type);
        $this->assertEquals(810.00, (float) $safeTxs[0]->amount);

        // Customer balance updated ONCE (-810 -> 0)
        $this->assertEquals(0.00, (float) $customer->fresh()->current_balance);

        // Exactly one balanced double-entry journal entry: DR 1130 (810) / CR 1111 (810)
        $entries = JournalEntry::where('source_document_type', 'CashVoucher')
            ->where('source_document_id', $voucher->id)
            ->with('lines')
            ->get();
        $this->assertCount(1, $entries);

        $journal = $entries[0];
        $this->assertTrue((bool) $journal->is_balanced);
        $this->assertEquals(810.00, round((float) $journal->lines->sum('debit'), 2));
        $this->assertEquals(810.00, round((float) $journal->lines->sum('credit'), 2));

        $acc1130 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1130')->firstOrFail();
        $acc1111 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1111')->firstOrFail();

        $this->assertEquals(810.00, (float) $journal->lines->firstWhere('account_id', $acc1130->id)->debit);
        $this->assertEquals(810.00, (float) $journal->lines->firstWhere('account_id', $acc1111->id)->credit);

        // Customer statement includes the payout as debit and reconciles running balance to 0.00
        $statementRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->getJson("/api/customers/{$customer->id}/statement");

        $statementRes->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('summary.total_debit', 955)
            ->assertJsonPath('summary.total_credit', 955)
            ->assertJsonPath('summary.current_balance', 0);

        $ledger = collect($statementRes->json('ledger'));
        $payoutRow = $ledger->firstWhere('type_key', 'payout');
        $this->assertNotNull($payoutRow);
        $this->assertEquals($voucherNo, $payoutRow['doc_no']);
        $this->assertEquals(810.00, (float) $payoutRow['debit']);
        $this->assertEquals(0.00, (float) $payoutRow['credit']);
        $this->assertEquals(0.00, (float) $ledger->last()['running_balance']);

        // Filtering statement by type=payout returns only the payout entry
        $filteredRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->getJson("/api/customers/{$customer->id}/statement?type=payout");
        $filteredRes->assertStatus(200);
        $this->assertCount(1, $filteredRes->json('ledger'));
        $this->assertEquals($voucherNo, $filteredRes->json('ledger.0.doc_no'));
    }

    public function test_payout_uses_correct_safe_account_code_for_pos_drawer_and_bank_account(): void
    {
        $drawer = $this->createSafe('pos_drawer', 1000.00);
        $bank = $this->createSafe('bank_account', 1000.00);
        $customer = $this->createCustomer(['current_balance' => -500.00]);

        $drawerRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/payout", [
                'amount' => 200.00,
                'safe_id' => $drawer->id,
                'payment_method' => 'cash',
            ]);
        $drawerRes->assertStatus(200);

        $drawerJournal = JournalEntry::where('source_document_type', 'CashVoucher')
            ->where('source_document_id', (int) $drawerRes->json('data.voucher.id'))
            ->with('lines')
            ->firstOrFail();
        $acc1112 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1112')->firstOrFail();
        $this->assertEquals(200.00, (float) $drawerJournal->lines->firstWhere('account_id', $acc1112->id)->credit);

        $bankRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/payout", [
                'amount' => 300.00,
                'safe_id' => $bank->id,
                'payment_method' => 'bank_transfer',
            ]);
        $bankRes->assertStatus(200)
            ->assertJsonPath('data.new_balance', 0);

        $bankJournal = JournalEntry::where('source_document_type', 'CashVoucher')
            ->where('source_document_id', (int) $bankRes->json('data.voucher.id'))
            ->with('lines')
            ->firstOrFail();
        $acc1120 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1120')->firstOrFail();
        $this->assertEquals(300.00, (float) $bankJournal->lines->firstWhere('account_id', $acc1120->id)->credit);
    }

    public function test_payout_rejects_overpayment_and_non_credit_customer(): void
    {
        $safe = $this->createSafe('main_safe', 5000.00);
        $creditCustomer = $this->createCustomer(['current_balance' => -500.00]);
        $zeroCustomer = $this->createCustomer(['current_balance' => 0.00]);
        $debitCustomer = $this->createCustomer(['current_balance' => 250.00]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$creditCustomer->id}/payout", [
                'amount' => 600.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(422);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$zeroCustomer->id}/payout", [
                'amount' => 100.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(422);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$debitCustomer->id}/payout", [
                'amount' => 100.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(422);

        $this->assertEquals(5000.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(-500.00, (float) $creditCustomer->fresh()->current_balance);
        $this->assertEquals(0, CashVoucher::count());
        $this->assertEquals(0, JournalEntry::where('source_document_type', 'CashVoucher')->count());
    }

    public function test_payout_rejects_insufficient_safe_balance_when_overdraft_not_allowed(): void
    {
        $safe = $this->createSafe('main_safe', 300.00, ['allow_overdraft' => false]);
        $customer = $this->createCustomer(['current_balance' => -810.00]);

        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/payout", [
                'amount' => 810.00,
                'safe_id' => $safe->id,
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertEquals(300.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(-810.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals(0, CashVoucher::count());
        $this->assertEquals(0, SafeTransaction::count());
        $this->assertEquals(0, JournalEntry::where('source_document_type', 'CashVoucher')->count());
    }

    public function test_payment_cash_voucher_linked_to_customer_updates_balance_statement_and_posts_je(): void
    {
        $drawer = $this->createSafe('pos_drawer', 1000.00);
        $customer = $this->createCustomer([
            'opening_balance' => 810.00,
            'balance_type' => 'credit',
            'current_balance' => -810.00,
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/treasury/vouchers', [
                'type' => 'payment',
                'safe_id' => $drawer->id,
                'amount' => 400.00,
                'person_name' => $customer->name,
                'payment_method' => 'cash',
                'customer_id' => $customer->id,
                'notes' => 'سند صرف جزئي للعميل',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $voucherId = (int) $response->json('data.id');
        $voucherNo = (string) $response->json('data.voucher_number');

        $this->assertEquals(600.00, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(-410.00, (float) $customer->fresh()->current_balance);

        $journal = JournalEntry::where('source_document_type', 'CashVoucher')
            ->where('source_document_id', $voucherId)
            ->with('lines')
            ->firstOrFail();

        $acc1130 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1130')->firstOrFail();
        $acc1112 = ChartOfAccount::where('tenant_id', $this->tenant->id)->where('code', '1112')->firstOrFail();
        $this->assertEquals(400.00, (float) $journal->lines->firstWhere('account_id', $acc1130->id)->debit);
        $this->assertEquals(400.00, (float) $journal->lines->firstWhere('account_id', $acc1112->id)->credit);

        // Also create a voided payment voucher and verify it is excluded from statement
        CashVoucher::create([
            'tenant_id' => $this->tenant->id,
            'voucher_number' => 'CPV-VOID-' . uniqid(),
            'type' => 'payment',
            'safe_id' => $drawer->id,
            'payment_method' => 'cash',
            'amount' => 100.00,
            'amount_in_words_ar' => 'مائة جنيه',
            'person_name' => $customer->name,
            'customer_id' => $customer->id,
            'status' => 'voided',
            'is_voided' => true,
            'created_by' => $this->manager->id,
        ]);

        $statementRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->getJson("/api/customers/{$customer->id}/statement");

        $statementRes->assertStatus(200);
        $payoutRows = collect($statementRes->json('ledger'))->where('type_key', 'payout')->values();
        $this->assertCount(1, $payoutRows);
        $this->assertEquals($voucherNo, $payoutRows[0]['doc_no']);
        $this->assertEquals(400.00, (float) $payoutRows[0]['debit']);
        $this->assertEquals(-410.00, (float) $payoutRows[0]['running_balance']);
    }

    public function test_treasury_voucher_enforces_tenant_scoping_on_customer_category_and_shift(): void
    {
        $otherTenant = Tenant::create([
            'name' => 'متجر آخر',
            'subdomain' => 'other-payout-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $mySafe = $this->createSafe('main_safe', 1000.00);
        $myCustomer = $this->createCustomer(['current_balance' => -500.00]);

        $prevTenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : null;
        app()->instance('current_tenant_id', $otherTenant->id);
        $otherSafe = $this->createSafe('main_safe', 1000.00, [], $otherTenant);
        $otherCustomer = $this->createCustomer(['name' => 'عميل متجر آخر', 'current_balance' => -500.00], $otherTenant);
        $otherCategory = SafeVoucherCategory::withoutGlobalScopes()->create([
            'tenant_id' => $otherTenant->id,
            'name_ar' => 'بند متجر آخر',
            'type' => 'both',
            'is_active' => true,
        ]);
        $otherShift = CashierShift::withoutGlobalScopes()->create([
            'tenant_id' => $otherTenant->id,
            'shift_number' => 'SH-OTHER-' . uniqid(),
            'status' => 'active',
        ]);
        if ($prevTenantId !== null) {
            app()->instance('current_tenant_id', $prevTenantId);
        } else {
            app()->forgetInstance('current_tenant_id');
        }

        // Cross-tenant customer_id rejected on voucher endpoint
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/treasury/vouchers', [
                'type' => 'payment',
                'safe_id' => $mySafe->id,
                'amount' => 100.00,
                'person_name' => 'عميل',
                'payment_method' => 'cash',
                'customer_id' => $otherCustomer->id,
            ])
            ->assertStatus(422);

        // Cross-tenant category_id rejected
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/treasury/vouchers', [
                'type' => 'payment',
                'safe_id' => $mySafe->id,
                'amount' => 100.00,
                'person_name' => 'عميل',
                'payment_method' => 'cash',
                'category_id' => $otherCategory->id,
            ])
            ->assertStatus(422);

        // Cross-tenant shift_id rejected
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/treasury/vouchers', [
                'type' => 'payment',
                'safe_id' => $mySafe->id,
                'amount' => 100.00,
                'person_name' => 'عميل',
                'payment_method' => 'cash',
                'shift_id' => $otherShift->id,
            ])
            ->assertStatus(422);

        // Cross-tenant safe_id rejected on payout endpoint
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$myCustomer->id}/payout", [
                'amount' => 100.00,
                'safe_id' => $otherSafe->id,
            ])
            ->assertStatus(422);

        $this->assertEquals(1000.00, (float) $mySafe->fresh()->current_balance);
        $this->assertEquals(1000.00, (float) $otherSafe->fresh()->current_balance);
        $this->assertEquals(-500.00, (float) $otherCustomer->fresh()->current_balance);
        $this->assertEquals(0, CashVoucher::withoutGlobalScopes()->count());
    }

    public function test_receipt_voucher_and_collect_remain_unchanged_and_do_not_double_update(): void
    {
        $safe = $this->createSafe('main_safe', 1000.00);
        $customer = $this->createCustomer(['current_balance' => 500.00]);

        // Receipt voucher with customer_id must not mutate customer.current_balance or post payout JE
        $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/treasury/vouchers', [
                'type' => 'receipt',
                'safe_id' => $safe->id,
                'amount' => 300.00,
                'person_name' => $customer->name,
                'payment_method' => 'cash',
                'customer_id' => $customer->id,
            ])
            ->assertStatus(201);

        $this->assertEquals(1300.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(500.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals(0, JournalEntry::where('source_document_type', 'CashVoucher')->count());

        // Customer collect updates customer balance ONCE (500 -> 350) and safe ONCE (1300 -> 1450)
        $collectRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/collect", [
                'amount' => 150.00,
                'payment_method' => 'cash',
                'safe_id' => $safe->id,
            ])
            ->assertStatus(200);

        $this->assertEquals(350.00, (float) $collectRes->json('data.new_balance'));
        $this->assertEquals(1450.00, (float) $safe->fresh()->current_balance);
        $this->assertEquals(350.00, (float) $customer->fresh()->current_balance);
    }

    public function test_payout_voucher_number_is_collision_safe_across_tenants(): void
    {
        $safeA = $this->createSafe('main_safe', 1000.00);
        $customerA = $this->createCustomer(['current_balance' => -200.00]);

        $resA = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customerA->id}/payout", [
                'amount' => 100.00,
                'safe_id' => $safeA->id,
            ]);
        $resA->assertStatus(200);

        $tenantB = Tenant::create([
            'name' => 'متجر ثاني',
            'subdomain' => 'second-payout-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);
        $userB = User::create([
            'name' => 'مدير المتجر الثاني',
            'email' => 'payout-b-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenantB->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $safeB = $this->createSafe('main_safe', 1000.00, [], $tenantB);
        $customerB = $this->createCustomer(['current_balance' => -200.00], $tenantB);

        $resB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->postJson("/api/customers/{$customerB->id}/payout", [
                'amount' => 100.00,
                'safe_id' => $safeB->id,
            ]);
        $resB->assertStatus(200);

        $this->assertNotEquals(
            $resA->json('data.voucher.voucher_number'),
            $resB->json('data.voucher.voucher_number')
        );
    }
}

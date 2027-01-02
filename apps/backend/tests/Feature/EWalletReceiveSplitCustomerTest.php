<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\CustomerCollection;
use App\Models\CustomerMonthlyPayment;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\JournalEntry;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EWalletReceiveSplitCustomerTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'متجر المحافظ والتقسيم',
            'subdomain' => 'ewallet-split-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $this->manager = User::create([
            'name' => 'مدير المتجر',
            'email' => 'split-mgr-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->manager);
        $this->app->instance('current_tenant_id', $this->tenant->id);
        EnsureTenantDefaultsService::ensureForCurrentTenant();
    }

    private function createWallet(float $balance = 0.00): DigitalWallet
    {
        return DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'فودافون كاش المحل',
            'provider_code' => 'vodafone_cash',
            'wallet_type' => 'ewallet',
            'current_balance' => $balance,
            'currency' => 'EGP',
            'receive_fee_type' => 'fixed',
            'receive_fee_rate' => 15.00,
            'send_fee_type' => 'fixed',
            'send_fee_rate' => 10.00,
            'is_active' => true,
        ]);
    }

    private function createDrawer(float $balance): Safe
    {
        return Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'درج الكاشير',
            'name_en' => 'POS Drawer',
            'type' => 'pos_drawer',
            'current_balance' => $balance,
            'status' => 'active',
        ]);
    }

    private function createCustomer(array $overrides = [], ?Tenant $tenant = null): Customer
    {
        $targetTenant = $tenant ?? $this->tenant;

        return Customer::withoutGlobalScopes()->create(array_merge([
            'tenant_id' => $targetTenant->id,
            'code' => 'C-' . uniqid(),
            'name' => 'أحمد علي',
            'phone_1' => '01012345678',
            'opening_balance' => 1000.00,
            'balance_type' => 'debit',
            'current_balance' => 1000.00,
            'credit_status' => 'active',
            'is_active' => true,
        ], $overrides));
    }

    public function test_split_receive_credits_customer_and_pays_partial_cash_from_drawer(): void
    {
        $wallet = $this->createWallet(200.00);
        $drawer = $this->createDrawer(1185.00);
        $customer = $this->createCustomer(['current_balance' => 1000.00]);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1300.00,
                'customer_fee' => 15.00,
                'customer_id' => $customer->id,
                'cash_out_amount' => 500.00,
                'safe_id' => $drawer->id,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('wallet_remaining_balance', 1500)
            ->assertJsonPath('customer.id', $customer->id)
            ->assertJsonPath('customer.name', 'أحمد علي')
            ->assertJsonPath('customer.phone', '01012345678')
            ->assertJsonPath('customer.current_balance', 215);

        $txId = (int) $response->json('data.id');
        $tx = DigitalServiceTransaction::findOrFail($txId);

        $this->assertEquals(1500.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(685.00, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(215.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals($customer->id, $tx->customer_id);
        $this->assertEquals(500.00, (float) $tx->customer_charged);
        $this->assertEquals(785.00, (float) $tx->customer_credit_amount);
        $this->assertEquals('أحمد علي', $tx->customer_name);
        $this->assertEquals('01012345678', $tx->customer_identifier);

        // Exactly one treasury transaction for the 500 cash payout (no deposit for 785)
        $safeTxs = SafeTransaction::where('safe_id', $drawer->id)->get();
        $this->assertCount(1, $safeTxs);
        $this->assertEquals('credit', $safeTxs[0]->type);
        $this->assertEquals('digital_wallet_receive', $safeTxs[0]->transaction_type);
        $this->assertEquals(500.00, (float) $safeTxs[0]->amount);

        // CustomerCollection created for 785 with payment_method = 'wallet' and safe_id = null
        $collection = CustomerCollection::where('customer_id', $customer->id)->first();
        $this->assertNotNull($collection);
        $this->assertEquals(785.00, (float) $collection->amount);
        $this->assertEquals('wallet', $collection->payment_method);
        $this->assertNull($collection->safe_id);
        $this->assertStringContainsString($wallet->name, (string) $collection->notes);
        $this->assertStringContainsString($tx->transaction_ref, (string) $collection->notes);
        $this->assertEquals($collection->id, $response->json('customer_collection.id'));

        // Balanced journal entry: Dr 1125 (1300) / Cr 1112 (500) + Cr 1130 (785) + Cr 4105 (15)
        $journal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $tx->id)
            ->with('lines')
            ->first();
        $this->assertNotNull($journal);
        $this->assertEquals(1300.00, round((float) $journal->lines->sum('debit'), 2));
        $this->assertEquals(1300.00, round((float) $journal->lines->sum('credit'), 2));

        $acc1125 = ChartOfAccount::where('code', '1125')->firstOrFail();
        $acc1112 = ChartOfAccount::where('code', '1112')->firstOrFail();
        $acc1130 = ChartOfAccount::where('code', '1130')->firstOrFail();
        $acc4105 = ChartOfAccount::where('code', '4105')->firstOrFail();

        $this->assertEquals(1300.00, (float) $journal->lines->firstWhere('account_id', $acc1125->id)->debit);
        $this->assertEquals(500.00, (float) $journal->lines->firstWhere('account_id', $acc1112->id)->credit);
        $this->assertEquals(785.00, (float) $journal->lines->firstWhere('account_id', $acc1130->id)->credit);
        $this->assertEquals(15.00, (float) $journal->lines->firstWhere('account_id', $acc4105->id)->credit);
    }

    public function test_full_account_credit_with_zero_cash_out_works_with_empty_drawer(): void
    {
        $wallet = $this->createWallet(0.00);
        $drawer = $this->createDrawer(0.00);
        $customer = $this->createCustomer([
            'current_balance' => 1000.00,
            'credit_status' => 'overdue',
        ]);

        $now = Carbon::now();
        $tracker = CustomerMonthlyPayment::create([
            'tenant_id' => $this->tenant->id,
            'customer_id' => $customer->id,
            'year' => $now->year,
            'month' => $now->month,
            'due_date' => $now->toDateString(),
            'due_amount' => 1000.00,
            'paid_amount' => 0.00,
            'payment_status' => 'overdue',
        ]);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1300.00,
                'customer_fee' => 15.00,
                'customer_id' => $customer->id,
                'cash_out_amount' => 0,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('customer.current_balance', -285);

        $txId = (int) $response->json('data.id');
        $tx = DigitalServiceTransaction::findOrFail($txId);

        $this->assertEquals(1300.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(0.00, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(0, SafeTransaction::where('safe_id', $drawer->id)->count());
        $this->assertNull($tx->safe_id);
        $this->assertEquals(0.00, (float) $tx->customer_charged);
        $this->assertEquals(1285.00, (float) $tx->customer_credit_amount);

        $freshCustomer = $customer->fresh();
        $this->assertEquals(-285.00, (float) $freshCustomer->current_balance);
        $this->assertEquals('active', $freshCustomer->credit_status);

        $freshTracker = $tracker->fresh();
        $this->assertEquals(1285.00, (float) $freshTracker->paid_amount);
        $this->assertEquals('paid', $freshTracker->payment_status);

        $journal = JournalEntry::where('source_document_type', 'DigitalServiceTransaction')
            ->where('source_document_id', $tx->id)
            ->with('lines')
            ->first();
        $this->assertNotNull($journal);
        $this->assertEquals(1300.00, round((float) $journal->lines->sum('debit'), 2));
        $this->assertEquals(1300.00, round((float) $journal->lines->sum('credit'), 2));
    }

    public function test_rejects_cash_out_amount_exceeding_net_amount(): void
    {
        $wallet = $this->createWallet(100.00);
        $drawer = $this->createDrawer(5000.00);
        $customer = $this->createCustomer(['current_balance' => 1000.00]);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1300.00,
                'customer_fee' => 15.00,
                'customer_id' => $customer->id,
                'cash_out_amount' => 1290.00, // exceeds net 1285
                'safe_id' => $drawer->id,
            ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertEquals(100.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(5000.00, (float) $drawer->fresh()->current_balance);
        $this->assertEquals(1000.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals(0, CustomerCollection::count());
    }

    public function test_rejects_cross_tenant_customer_id(): void
    {
        $otherTenant = Tenant::create([
            'name' => 'متجر آخر',
            'subdomain' => 'other-tenant-' . uniqid(),
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $wallet = $this->createWallet(100.00);
        $drawer = $this->createDrawer(2000.00);
        $prevTenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : null;
        app()->instance('current_tenant_id', $otherTenant->id);
        $otherCustomer = $this->createCustomer(['name' => 'عميل متجر آخر'], $otherTenant);
        if ($prevTenantId !== null) {
            app()->instance('current_tenant_id', $prevTenantId);
        } else {
            app()->forgetInstance('current_tenant_id');
        }

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1000.00,
                'customer_fee' => 10.00,
                'customer_id' => $otherCustomer->id,
                'cash_out_amount' => 0,
                'safe_id' => $drawer->id,
            ]);

        $response->assertStatus(422);
        $this->assertEquals(100.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(1000.00, (float) $otherCustomer->fresh()->current_balance);
    }

    public function test_receive_without_customer_id_still_requires_full_net_cash_in_drawer(): void
    {
        $wallet = $this->createWallet(0.00);
        $drawer = $this->createDrawer(1185.00);

        $failRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1300.00,
                'customer_fee' => 15.00,
                'safe_id' => $drawer->id,
            ]);

        $failRes->assertStatus(422)
            ->assertJsonPath('success', false);
        $this->assertEquals(0.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(1185.00, (float) $drawer->fresh()->current_balance);

        // With sufficient cash (1285), the same legacy request succeeds
        $drawer->update(['current_balance' => 1285.00]);
        $okRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/digital-wallets/{$wallet->id}/transfer", [
                'direction' => 'in',
                'amount' => 1300.00,
                'customer_fee' => 15.00,
                'safe_id' => $drawer->id,
            ]);

        $okRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('customer_collection', null)
            ->assertJsonPath('customer', null);
        $this->assertEquals(1300.00, (float) $wallet->fresh()->current_balance);
        $this->assertEquals(0.00, (float) $drawer->fresh()->current_balance);
    }

    public function test_customer_collect_wallet_skips_safe_deposit_while_cash_deposits(): void
    {
        $mainSafe = Safe::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'الخزينة الرئيسية',
            'name_en' => 'Main Safe',
            'type' => 'main_safe',
            'current_balance' => 1000.00,
            'status' => 'active',
        ]);
        $customer = $this->createCustomer(['current_balance' => 1000.00]);

        // 1. Direct wallet collection without actual wallet debit is rejected (MO7I-SEC-008)
        $walletRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/collect", [
                'amount' => 400.00,
                'payment_method' => 'wallet',
                'notes' => 'تسوية محفظة',
            ]);

        $walletRes->assertStatus(422)
            ->assertJsonPath('status', 'error');

        $this->assertEquals(1000.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals(1000.00, (float) $mainSafe->fresh()->current_balance);
        $this->assertEquals(0, SafeTransaction::where('safe_id', $mainSafe->id)->count());

        // 2. Cash collection still deposits into the safe
        $cashRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson("/api/customers/{$customer->id}/collect", [
                'amount' => 250.00,
                'payment_method' => 'cash',
                'safe_id' => $mainSafe->id,
                'notes' => 'تحصيل نقدي',
            ]);

        $cashRes->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.collection.payment_method', 'cash')
            ->assertJsonPath('data.collection.safe_id', $mainSafe->id);

        $this->assertEquals(750.00, (float) $customer->fresh()->current_balance);
        $this->assertEquals(1250.00, (float) $mainSafe->fresh()->current_balance);
        $this->assertEquals(1, SafeTransaction::where('safe_id', $mainSafe->id)->count());
    }
}

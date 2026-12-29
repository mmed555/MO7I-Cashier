<?php

namespace Tests\Feature;

use App\Models\ChartOfAccount;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletDeduction;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class DigitalWalletPlansTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'MO7I Plans Store',
            'slug' => 'mo7i-plans-store',
            'owner_name' => 'Ahmed',
            'email' => 'ahmed@plans.eg',
            'phone' => '01000000010',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Plans Admin',
            'email' => 'admin@plans.eg',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
    }

    public function test_can_create_machine_plans_and_ewallet_forces_owned(): void
    {
        // Owned machine (default)
        $ownedRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'ماكينة ملكي',
                'wallet_type' => 'machine',
                'provider_code' => 'fawry',
                'current_balance' => 500,
                'plan_type' => 'owned',
            ]);

        $ownedRes->assertStatus(201)
            ->assertJsonPath('data.plan_type', 'owned')
            ->assertJsonPath('data.installment_amount', null)
            ->assertJsonPath('data.monthly_target_amount', null);

        // Monthly ownership installment machine
        $installmentRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'ماكينة تمليك',
                'wallet_type' => 'machine',
                'provider_code' => 'aman',
                'current_balance' => 100,
                'plan_type' => 'installment',
                'installment_mode' => 'ownership',
                'installment_frequency' => 'monthly',
                'installment_amount' => 250,
                'installment_start_date' => '2026-12-01',
                'installment_total_count' => 12,
                'installments_paid_count' => 10,
            ]);

        $installmentRes->assertStatus(201)
            ->assertJsonPath('data.plan_type', 'installment')
            ->assertJsonPath('data.installment_mode', 'ownership')
            ->assertJsonPath('data.installment_frequency', 'monthly')
            ->assertJsonPath('data.installment_total_count', 12)
            ->assertJsonPath('data.installments_paid_count', 10)
            ->assertJsonPath('data.installments_remaining_count', 2);

        // Monthly target machine
        $targetRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'ماكينة تارجت',
                'wallet_type' => 'machine',
                'provider_code' => 'paynow',
                'current_balance' => 300,
                'plan_type' => 'target',
                'monthly_target_amount' => 50000,
            ]);

        $targetRes->assertStatus(201)
            ->assertJsonPath('data.plan_type', 'target')
            ->assertJsonPath('data.monthly_target_amount', '50000.00');

        // E-wallet must ignore installment/target and stay owned
        $ewalletRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
            ->postJson('/api/digital-wallets', [
                'name' => 'فودافون كاش',
                'wallet_type' => 'ewallet',
                'provider_code' => 'vodafone_cash',
                'current_balance' => 1000,
                'plan_type' => 'installment',
                'installment_amount' => 200,
                'monthly_target_amount' => 10000,
            ]);

        $ewalletRes->assertStatus(201)
            ->assertJsonPath('data.plan_type', 'owned')
            ->assertJsonPath('data.installment_amount', null)
            ->assertJsonPath('data.monthly_target_amount', null);
    }

    public function test_scheduled_installments_allow_negative_balance_are_idempotent_and_convert_ownership_to_owned(): void
    {
        $dailyRent = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة إيجار يومي',
            'wallet_type' => 'machine',
            'provider_code' => 'fawry',
            'current_balance' => 20.00,
            'plan_type' => 'installment',
            'installment_mode' => 'rent',
            'installment_frequency' => 'daily',
            'installment_amount' => 50.00,
            'installment_start_date' => '2026-12-10',
        ]);

        $monthlyOwnership = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'ماكينة تمليك أخيرة',
            'wallet_type' => 'machine',
            'provider_code' => 'geidea',
            'current_balance' => 100.00,
            'plan_type' => 'installment',
            'installment_mode' => 'ownership',
            'installment_frequency' => 'monthly',
            'installment_amount' => 250.00,
            'installment_start_date' => '2026-01-15',
            'installment_total_count' => 12,
            'installments_paid_count' => 11,
        ]);

        // Clear tenant binding to verify CLI command binds tenant_id per wallet
        app()->forgetInstance('current_tenant_id');

        // Run scheduler on 2026-12-15 (both daily and monthly are due)
        Artisan::call('digital-wallets:process-installments', [
            '--date' => '2026-12-15',
        ]);

        $dailyRent->refresh();
        $monthlyOwnership->refresh();

        $this->assertEquals(-30.00, (float) $dailyRent->current_balance);
        $this->assertEquals(1, (int) $dailyRent->installments_paid_count);
        $this->assertEquals('installment', $dailyRent->plan_type);

        $this->assertEquals(-150.00, (float) $monthlyOwnership->current_balance);
        $this->assertEquals(12, (int) $monthlyOwnership->installments_paid_count);
        $this->assertEquals('owned', $monthlyOwnership->plan_type);

        // Re-running on the same date must be idempotent
        Artisan::call('digital-wallets:process-installments', [
            '--date' => '2026-12-15',
        ]);

        $dailyRent->refresh();
        $monthlyOwnership->refresh();

        $this->assertEquals(-30.00, (float) $dailyRent->current_balance);
        $this->assertEquals(-150.00, (float) $monthlyOwnership->current_balance);
        $this->assertEquals(2, DigitalWalletDeduction::withoutGlobalScopes()->count());

        // Restore tenant binding to verify balanced journal entries (Dr 5199 / Cr 1125)
        app()->instance('current_tenant_id', $this->tenant->id);

        $expenseAccount = ChartOfAccount::where('tenant_id', $this->tenant->id)
            ->where('code', '5199')
            ->first();
        $walletAccount = ChartOfAccount::where('tenant_id', $this->tenant->id)
            ->where('code', '1125')
            ->first();

        $this->assertNotNull($expenseAccount);
        $this->assertNotNull($walletAccount);

        $deduction = DigitalWalletDeduction::where('wallet_id', $dailyRent->id)->firstOrFail();
        $journal = JournalEntry::where('source_document_type', 'DigitalWalletDeduction')
            ->where('source_document_id', $deduction->id)
            ->with('lines')
            ->first();

        $this->assertNotNull($journal);
        $this->assertEquals(50.00, (float) $journal->lines->where('account_id', $expenseAccount->id)->sum('debit'));
        $this->assertEquals(50.00, (float) $journal->lines->where('account_id', $walletAccount->id)->sum('credit'));
    }

    public function test_target_progress_pending_review_manual_penalty_and_zero_waiver(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 12, 0, 0));

        try {
            $walletShortfall = DigitalWallet::create([
                'tenant_id' => $this->tenant->id,
                'name' => 'ماكينة تارجت عجز',
                'wallet_type' => 'machine',
                'provider_code' => 'fawry',
                'current_balance' => 100.00,
                'plan_type' => 'target',
                'monthly_target_amount' => 1000.00,
            ]);
            $walletShortfall->forceFill(['created_at' => Carbon::create(2026, 10, 1)])->saveQuietly();

            $walletWaived = DigitalWallet::create([
                'tenant_id' => $this->tenant->id,
                'name' => 'ماكينة تارجت معفاة',
                'wallet_type' => 'machine',
                'provider_code' => 'aman',
                'current_balance' => 400.00,
                'plan_type' => 'target',
                'monthly_target_amount' => 1000.00,
            ]);
            $walletWaived->forceFill(['created_at' => Carbon::create(2026, 10, 1)])->saveQuietly();

            // Previous month (2026-11) outgoing completed tx = 600 (shortfall 400)
            $prevTxn = DigitalServiceTransaction::create([
                'tenant_id' => $this->tenant->id,
                'wallet_id' => $walletShortfall->id,
                'transaction_ref' => 'TXN-PREV-1',
                'customer_identifier' => '01000000001',
                'direction' => 'out',
                'service_amount' => 600.00,
                'customer_fee' => 0,
                'customer_charged' => 600.00,
                'commission_earned' => 0,
                'status' => 'completed',
            ]);
            $prevTxn->forceFill(['created_at' => Carbon::create(2026, 11, 20, 10, 0, 0)])->saveQuietly();

            // Current month (2026-12): 350 outgoing completed + 200 incoming (must be excluded)
            $curOut = DigitalServiceTransaction::create([
                'tenant_id' => $this->tenant->id,
                'wallet_id' => $walletShortfall->id,
                'transaction_ref' => 'TXN-CUR-OUT',
                'customer_identifier' => '01000000002',
                'direction' => 'out',
                'service_amount' => 350.00,
                'customer_fee' => 0,
                'customer_charged' => 350.00,
                'commission_earned' => 0,
                'status' => 'completed',
            ]);
            $curOut->forceFill(['created_at' => Carbon::create(2026, 12, 5, 10, 0, 0)])->saveQuietly();

            $curIn = DigitalServiceTransaction::create([
                'tenant_id' => $this->tenant->id,
                'wallet_id' => $walletShortfall->id,
                'transaction_ref' => 'TXN-CUR-IN',
                'customer_identifier' => '01000000003',
                'direction' => 'in',
                'service_amount' => 200.00,
                'customer_fee' => 0,
                'customer_charged' => 200.00,
                'commission_earned' => 0,
                'status' => 'completed',
            ]);
            $curIn->forceFill(['created_at' => Carbon::create(2026, 12, 6, 10, 0, 0)])->saveQuietly();

            // Check live enrichment via show endpoint
            $showRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
                ->getJson("/api/digital-wallets/{$walletShortfall->id}");

            $showRes->assertStatus(200)
                ->assertJsonPath('data.current_month_achieved', 350)
                ->assertJsonPath('data.current_month_remaining', 650)
                ->assertJsonPath('data.current_month_progress_pct', 35)
                ->assertJsonPath('data.current_month_target_met', false)
                ->assertJsonPath('data.pending_target_review.period_key', '2026-11')
                ->assertJsonPath('data.pending_target_review.achieved_amount', 600)
                ->assertJsonPath('data.pending_target_review.shortfall_amount', 400);

            // Manual variable penalty deduction (250 on balance 100 -> -150)
            $penaltyRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
                ->postJson("/api/digital-wallets/{$walletShortfall->id}/deductions", [
                    'deduction_type' => 'target_penalty',
                    'period_key' => '2026-11',
                    'amount' => 250.00,
                    'deducted_at' => '2026-12-15',
                    'notes' => 'غرامة عجز تارجت نوفمبر',
                ]);

            $penaltyRes->assertStatus(201)
                ->assertJsonPath('wallet.current_balance', '-150.00')
                ->assertJsonPath('wallet.pending_target_review', null);

            $penaltyId = (int) $penaltyRes->json('data.id');
            $journal = JournalEntry::where('source_document_type', 'DigitalWalletDeduction')
                ->where('source_document_id', $penaltyId)
                ->with('lines')
                ->first();
            $this->assertNotNull($journal);
            $this->assertEquals(250.00, (float) $journal->lines->sum('debit'));
            $this->assertEquals(250.00, (float) $journal->lines->sum('credit'));

            // Duplicate penalty for same period must fail with 422
            $dupRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
                ->postJson("/api/digital-wallets/{$walletShortfall->id}/deductions", [
                    'deduction_type' => 'target_penalty',
                    'period_key' => '2026-11',
                    'amount' => 50.00,
                ]);
            $dupRes->assertStatus(422);

            // Waiving with 0 closes pending review with no balance change or journal entry
            $waiveRes = $this->withHeader('X-Tenant-ID', (string) $this->tenant->id)
                ->postJson("/api/digital-wallets/{$walletWaived->id}/deductions", [
                    'deduction_type' => 'target_penalty',
                    'period_key' => '2026-11',
                    'amount' => 0,
                    'notes' => 'إعفاء من الغرامة',
                ]);

            $waiveRes->assertStatus(201)
                ->assertJsonPath('wallet.current_balance', '400.00')
                ->assertJsonPath('wallet.pending_target_review', null);

            $waiveId = (int) $waiveRes->json('data.id');
            $this->assertNull(
                JournalEntry::where('source_document_type', 'DigitalWalletDeduction')
                    ->where('source_document_id', $waiveId)
                    ->first()
            );
        } finally {
            Carbon::setTestNow();
        }
    }
}

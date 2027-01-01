<?php

namespace Tests\Feature;

use App\Models\DigitalService;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DigitalServicesTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $user;
    protected User $otherUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Fawry & Cash Corner',
            'slug' => 'fawry-corner',
            'owner_name' => 'Mohamed',
            'email' => 'mohamed@corner.eg',
            'phone' => '01000000001',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Alex Digital',
            'slug' => 'alex-digital',
            'owner_name' => 'Ibrahim',
            'email' => 'ibrahim@alex.eg',
            'phone' => '01000000002',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Corner Admin',
            'email' => 'admin@corner.eg',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->otherUser = User::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'Alex Admin',
            'email' => 'admin@alex.eg',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
    }

    public function test_can_create_digital_wallet_and_top_up_balance(): void
    {
        $response = $this->postJson('/api/digital-wallets', [
            'name' => 'محفظة فوري الرئيسية',
            'provider_code' => 'fawry',
            'current_balance' => 1000.00,
            'account_number' => 'FAW-998822',
            'alert_threshold' => 200.00,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'محفظة فوري الرئيسية')
            ->assertJsonPath('data.current_balance', '1000.00');

        $walletId = $response->json('data.id');

        // Top up balance by 500
        $topupResponse = $this->postJson("/api/digital-wallets/{$walletId}/topup", [
            'amount' => 500.00,
            'notes' => 'تغذية نقدية من الخزينة الرئيسية',
        ]);

        $topupResponse->assertStatus(200)
            ->assertJsonPath('data.current_balance', '1500.00');

        $this->assertDatabaseHas('digital_wallets', [
            'id' => $walletId,
            'tenant_id' => $this->tenant->id,
            'current_balance' => 1500.00,
        ]);
    }

    public function test_can_create_digital_service_with_custom_commissions(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة أمان',
            'provider_code' => 'aman',
            'current_balance' => 2000.00,
        ]);

        $response = $this->postJson('/api/digital-services', [
            'wallet_id' => $wallet->id,
            'name' => 'شحن رصيد فودافون على الهواء',
            'code' => 'VOD-AIR-01',
            'category' => 'mobile_recharge',
            'provider_name' => 'Vodafone Egypt',
            'commission_type' => 'percentage',
            'commission_rate' => 2.50, // 2.5%
            'customer_fee' => 1.00, // 1 EGP customer convenience fee
            'min_amount' => 10.00,
            'max_amount' => 500.00,
            'fixed_amounts' => [10, 20, 50, 100, 200],
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'شحن رصيد فودافون على الهواء')
            ->assertJsonPath('data.customer_fee', '1.00');

        $this->assertDatabaseHas('digital_services', [
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'شحن رصيد فودافون على الهواء',
            'category' => 'mobile_recharge',
        ]);
    }

    public function test_execute_digital_service_transaction_successfully(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة فوري كاشير',
            'provider_code' => 'fawry',
            'current_balance' => 5000.00,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'فاتورة كهرباء كود جنوب القاهرة',
            'category' => 'utility_bill',
            'provider_name' => 'شركة كهرباء جنوب القاهرة',
            'commission_type' => 'fixed',
            'commission_rate' => 3.00, // 3 EGP fixed commission
            'customer_fee' => 2.00, // 2 EGP service fee charged to customer
            'min_amount' => 20.00,
            'max_amount' => 2000.00,
        ]);

        $response = $this->postJson('/api/digital-services/transactions/execute', [
            'service_id' => $service->id,
            'customer_identifier' => '01012345678',
            'customer_name' => 'أحمد إبراهيم',
            'amount' => 250.00,
            'notes' => 'دفع فاتورة شهر سبتمبر',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.service_amount', '250.00')
            ->assertJsonPath('data.customer_charged', '252.00') // 250 + 2 fee
            ->assertJsonPath('data.commission_earned', '5.00') // 3 fixed + 2 fee
            ->assertJsonPath('wallet_remaining_balance', 4750); // 5000 - 250

        // Verify wallet updated in db
        $this->assertEquals(4750.00, (float) $wallet->fresh()->current_balance);

        // Verify transaction logged
        $this->assertDatabaseHas('digital_service_transactions', [
            'tenant_id' => $this->tenant->id,
            'service_id' => $service->id,
            'wallet_id' => $wallet->id,
            'customer_identifier' => '01012345678',
            'service_amount' => 250.00,
            'status' => 'completed',
        ]);
    }

    public function test_prevent_transaction_when_wallet_balance_is_insufficient(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة منخفضة الرصيد',
            'provider_code' => 'opay',
            'current_balance' => 50.00, // Only 50 EGP
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'شحن خط نت منزلي وي',
            'category' => 'internet',
            'provider_name' => 'WE Telecom Egypt',
            'min_amount' => 20.00,
            'max_amount' => 1000.00,
        ]);

        // Attempt to recharge 200 EGP with only 50 EGP balance
        $response = $this->postJson('/api/digital-services/transactions/execute', [
            'service_id' => $service->id,
            'customer_identifier' => '0223456789',
            'amount' => 200.00,
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);

        // Balance should remain unchanged
        $this->assertEquals(50.00, (float) $wallet->fresh()->current_balance);
        $this->assertDatabaseCount('digital_service_transactions', 0);
    }

    public function test_prevent_transaction_outside_min_max_limits(): void
    {
        $wallet = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة',
            'provider_code' => 'fawry',
            'current_balance' => 1000.00,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet->id,
            'name' => 'كارت ألعاب ببجي',
            'category' => 'gaming',
            'provider_name' => 'PUBG Mobile',
            'min_amount' => 50.00,
            'max_amount' => 500.00,
        ]);

        // Below min amount
        $responseLow = $this->postJson('/api/digital-services/transactions/execute', [
            'service_id' => $service->id,
            'customer_identifier' => 'PUBG-ID-1234',
            'amount' => 20.00,
        ]);
        $responseLow->assertStatus(422);

        // Above max amount
        $responseHigh = $this->postJson('/api/digital-services/transactions/execute', [
            'service_id' => $service->id,
            'customer_identifier' => 'PUBG-ID-1234',
            'amount' => 600.00,
        ]);
        $responseHigh->assertStatus(422);
    }

    public function test_digital_wallets_summary_statistics(): void
    {
        $wallet1 = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة 1',
            'provider_code' => 'fawry',
            'current_balance' => 3000.00,
            'alert_threshold' => 500.00,
        ]);

        $wallet2 = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة 2',
            'provider_code' => 'aman',
            'current_balance' => 150.00, // Below threshold (150 < 300)
            'alert_threshold' => 300.00,
        ]);

        $service = DigitalService::create([
            'tenant_id' => $this->tenant->id,
            'wallet_id' => $wallet1->id,
            'name' => 'خدمة تحصيل',
            'category' => 'utility_bill',
            'provider_name' => 'شركة',
            'commission_type' => 'fixed',
            'commission_rate' => 5.00,
        ]);

        DigitalServiceTransaction::create([
            'tenant_id' => $this->tenant->id,
            'service_id' => $service->id,
            'wallet_id' => $wallet1->id,
            'transaction_ref' => 'REF-001',
            'customer_identifier' => '01011111111',
            'service_amount' => 100.00,
            'customer_charged' => 100.00,
            'commission_earned' => 5.00,
            'status' => 'completed',
        ]);

        $response = $this->getJson('/api/digital-wallets/stats');
        $response->assertStatus(200)
            ->assertJsonPath('data.total_wallets_count', 2)
            ->assertJsonPath('data.total_balance', 3150)
            ->assertJsonPath('data.low_balance_wallets_count', 1)
            ->assertJsonPath('data.today_transactions_count', 1)
            ->assertJsonPath('data.today_commission_earned', 5);
    }

    public function test_multi_tenancy_isolation_for_wallets_and_services(): void
    {
        $walletTenant1 = DigitalWallet::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'محفظة فرع القاهرة',
            'provider_code' => 'fawry',
            'current_balance' => 1000.00,
        ]);

        app()->instance('current_tenant_id', $this->otherTenant->id);
        $walletTenant2 = DigitalWallet::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'محفظة فرع الإسكندرية',
            'provider_code' => 'aman',
            'current_balance' => 2000.00,
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        // Tenant 1 request
        $resp1 = $this->getJson('/api/digital-wallets');
        $resp1->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'محفظة فرع القاهرة');

        // Switch to Tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherUser, 'sanctum');

        $resp2 = $this->getJson('/api/digital-wallets');
        $resp2->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'محفظة فرع الإسكندرية');
    }
}

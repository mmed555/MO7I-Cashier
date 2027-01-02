<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\LoyaltyPoint;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoyaltyPointsTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $user;
    protected Customer $customer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Store 1',
            'slug' => 'store1',
            'owner_name' => 'Owner',
            'email' => 'store1@example.com',
            'phone' => '1111111111',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'store2',
            'owner_name' => 'Owner 2',
            'email' => 'store2@example.com',
            'phone' => '2222222222',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Store 1 Admin',
            'email' => 'admin1@loyalty.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');

        $this->customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-001',
            'name' => 'Ahmed Ali',
            'phone_1' => '0551234567',
            'loyalty_points' => 0,
        ]);
    }

    public function test_earn_loyalty_points_updates_customer_balance_and_ledger(): void
    {
        $invoice = \App\Models\SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-LOY-001',
            'customer_id' => $this->customer->id,
            'cashier_id' => $this->user->id,
            'subtotal' => 250.00,
            'tax_amount' => 0,
            'discount_amount' => 0,
            'total_net' => 250.00,
            'paid_amount' => 250.00,
            'remaining_amount' => 0,
            'payment_method' => 'cash',
            'status' => 'completed',
        ]);

        // Spend 250 SAR -> 25 points earned (1 point per 10 SAR)
        $response = $this->postJson('/api/loyalty/earn', [
            'customer_id' => $this->customer->id,
            'sales_invoice_id' => $invoice->id,
            'amount_spent' => 250.00,
            'notes' => 'فاتورة مشتريات نقاط بيع',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.points_earned', 25)
            ->assertJsonPath('new_balance', 25);

        $this->assertEquals(25, $this->customer->fresh()->loyalty_points);
        $this->assertDatabaseHas('loyalty_points', [
            'customer_id' => $this->customer->id,
            'type' => 'earn',
            'points_earned' => 25,
            'balance_after' => 25,
        ]);
    }

    public function test_get_customer_loyalty_balance(): void
    {
        $this->customer->update(['loyalty_points' => 100]);

        // 100 points = 10 SAR discount (0.10 SAR per point)
        $response = $this->getJson("/api/loyalty/balance/{$this->customer->id}");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('loyalty_points', 100)
            ->assertJsonPath('discount_value', 10);
    }

    public function test_redeem_loyalty_points_for_discount(): void
    {
        $this->customer->update(['loyalty_points' => 150]);

        // Redeem 100 points for 10 SAR discount
        $response = $this->postJson('/api/loyalty/redeem', [
            'customer_id' => $this->customer->id,
            'points' => 100,
            'notes' => 'خصم كاشير من نقاط الولاء',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('discount_amount', 10)
            ->assertJsonPath('points_redeemed', 100)
            ->assertJsonPath('remaining_balance', 50);

        $this->assertEquals(50, $this->customer->fresh()->loyalty_points);
        $this->assertDatabaseHas('loyalty_points', [
            'customer_id' => $this->customer->id,
            'type' => 'redeem',
            'points_redeemed' => 100,
            'balance_after' => 50,
        ]);
    }

    public function test_redeem_points_fails_when_balance_insufficient(): void
    {
        $this->customer->update(['loyalty_points' => 30]);

        $response = $this->postJson('/api/loyalty/redeem', [
            'customer_id' => $this->customer->id,
            'points' => 50,
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertEquals(30, $this->customer->fresh()->loyalty_points);
    }

    public function test_manual_points_adjustment(): void
    {
        $this->customer->update(['loyalty_points' => 20]);

        $response = $this->postJson('/api/loyalty/adjust', [
            'customer_id' => $this->customer->id,
            'points_change' => 50,
            'notes' => 'مكافأة عيد ميلاد العميل',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('new_balance', 70);

        $this->assertEquals(70, $this->customer->fresh()->loyalty_points);
    }

    public function test_loyalty_history_pagination(): void
    {
        $this->customer->update(['loyalty_points' => 0]);

        LoyaltyPoint::earn($this->customer, 100);
        LoyaltyPoint::earn($this->customer, 200);
        LoyaltyPoint::redeem($this->customer, 15);

        $response = $this->getJson("/api/loyalty/history/{$this->customer->id}");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total', 3);
    }

    public function test_loyalty_multi_tenant_isolation(): void
    {
        // Customer in tenant 1
        $c1 = $this->customer;
        $c1->update(['loyalty_points' => 80]);

        // Customer in tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $c2 = Customer::create([
            'tenant_id' => $this->otherTenant->id,
            'code' => 'CUST-002',
            'name' => 'Tenant 2 Customer',
            'phone_1' => '0559999999',
            'loyalty_points' => 200,
        ]);

        // Attempting to access Tenant 2 customer as Tenant 1 should fail
        app()->instance('current_tenant_id', $this->tenant->id);
        $res = $this->getJson("/api/loyalty/balance/{$c2->id}");
        $res->assertStatus(404);
    }
}

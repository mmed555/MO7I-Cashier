<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CouponsTest extends TestCase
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
            'email' => 'admin1@coupons.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->otherUser = User::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'Store 2 Admin',
            'email' => 'admin2@coupons.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
    }

    public function test_can_create_coupon_with_uppercase_code(): void
    {
        $response = $this->postJson('/api/coupons', [
            'code' => 'summer50',
            'discount_type' => 'percentage',
            'discount_value' => 50,
            'min_spend' => 100,
            'max_discount' => 200,
            'usage_limit' => 10,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.code', 'SUMMER50');

        $this->assertDatabaseHas('coupons', [
            'tenant_id' => $this->tenant->id,
            'code' => 'SUMMER50',
        ]);
    }

    public function test_coupon_percentage_with_max_discount_cap(): void
    {
        // 20% discount with max 30 SAR cap, min spend 100
        $coupon = Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'SAVE20',
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'min_spend' => 100,
            'max_discount' => 30,
            'is_active' => true,
        ]);

        // Cart subtotal: 200 -> 20% is 40 -> capped at 30
        $response = $this->postJson('/api/coupons/validate', [
            'code' => 'save20', // Test case insensitivity
            'subtotal' => 200,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('discount', 30);
    }

    public function test_coupon_fixed_discount_amount(): void
    {
        Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'FLAT50',
            'discount_type' => 'fixed',
            'discount_value' => 50,
            'min_spend' => 150,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/coupons/validate', [
            'code' => 'FLAT50',
            'subtotal' => 200,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('discount', 50);
    }

    public function test_coupon_rejected_if_below_min_spend(): void
    {
        Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'BIGBUY',
            'discount_type' => 'fixed',
            'discount_value' => 100,
            'min_spend' => 500,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/coupons/validate', [
            'code' => 'BIGBUY',
            'subtotal' => 300,
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('valid', false);
    }

    public function test_coupon_rejected_if_expired(): void
    {
        Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'EXPIRED',
            'discount_type' => 'percentage',
            'discount_value' => 10,
            'expires_at' => Carbon::now()->subDay(),
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/coupons/validate', [
            'code' => 'EXPIRED',
            'subtotal' => 100,
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('valid', false);
    }

    public function test_coupon_rejected_if_usage_limit_reached(): void
    {
        Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'LIMITED',
            'discount_type' => 'fixed',
            'discount_value' => 20,
            'usage_limit' => 3,
            'times_used' => 3,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/coupons/validate', [
            'code' => 'LIMITED',
            'subtotal' => 100,
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('valid', false);
    }

    public function test_coupon_redeem_increments_times_used(): void
    {
        $coupon = Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'REDEEM1',
            'discount_type' => 'fixed',
            'discount_value' => 10,
            'times_used' => 0,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/coupons/redeem', [
            'code' => 'REDEEM1',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('times_used', 1);

        $this->assertEquals(1, $coupon->fresh()->times_used);
    }

    public function test_coupon_multi_tenant_isolation(): void
    {
        // Both tenants can use identical code 'VIP10'
        Coupon::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'VIP10',
            'discount_type' => 'percentage',
            'discount_value' => 10,
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->otherTenant->id);
        Coupon::create([
            'tenant_id' => $this->otherTenant->id,
            'code' => 'VIP10',
            'discount_type' => 'percentage',
            'discount_value' => 30,
            'is_active' => true,
        ]);

        // Validate as Tenant 1
        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
        $res1 = $this->postJson('/api/coupons/validate', [
            'code' => 'VIP10',
            'subtotal' => 100,
        ]);
        $res1->assertStatus(200)->assertJsonPath('discount', 10);

        // Validate as Tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherUser, 'sanctum');
        $res2 = $this->postJson('/api/coupons/validate', [
            'code' => 'VIP10',
            'subtotal' => 100,
        ]);
        $res2->assertStatus(200)->assertJsonPath('discount', 30);
    }
}

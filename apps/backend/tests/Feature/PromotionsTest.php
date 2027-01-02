<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Promotion;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PromotionsTest extends TestCase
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
            'name' => 'Main Market',
            'slug' => 'main-market',
            'owner_name' => 'Owner',
            'email' => 'owner@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Competitor Market',
            'slug' => 'competitor-market',
            'owner_name' => 'Competitor',
            'email' => 'comp@example.com',
            'phone' => '0987654321',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Main Admin',
            'email' => 'admin1@promotions.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->otherUser = User::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'Competitor Admin',
            'email' => 'admin2@promotions.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
    }

    public function test_can_create_and_list_promotions(): void
    {
        $response = $this->postJson('/api/promotions', [
            'name' => 'Weekend 20% Off',
            'type' => 'percentage',
            'rules_payload' => ['discount_percentage' => 20],
            'min_purchase_amount' => 100,
            'is_active' => true,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Weekend 20% Off');

        $list = $this->getJson('/api/promotions');
        $list->assertStatus(200)
            ->assertJsonPath('data.total', 1);
    }

    public function test_percentage_discount_calculation(): void
    {
        $promo = Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => '15% Off Cart',
            'type' => 'percentage',
            'rules_payload' => ['discount_percentage' => 15],
            'min_purchase_amount' => 50,
            'is_active' => true,
        ]);

        $items = [
            ['product_id' => 101, 'quantity' => 2, 'unit_price' => 50], // 100
        ];

        $calc = $promo->calculateDiscount($items, 100.0);
        $this->assertTrue($calc['applies']);
        $this->assertEquals(15.0, $calc['discount']);

        // Test minimum purchase condition
        $calcUnderMin = $promo->calculateDiscount($items, 40.0);
        $this->assertFalse($calcUnderMin['applies']);
        $this->assertEquals(0, $calcUnderMin['discount']);
    }

    public function test_bogo_buy_x_get_y_free_calculation(): void
    {
        // Buy 2 Get 1 Free on same product (product_id: 200)
        $promo = Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Buy 2 Get 1 Free Juice',
            'type' => 'bogo',
            'rules_payload' => [
                'buy_product_id' => 200,
                'buy_quantity' => 2,
                'get_product_id' => 200,
                'get_quantity' => 1,
                'discount_percentage' => 100,
            ],
            'is_active' => true,
        ]);

        // Customer buys 3 juices at 10 SAR each (1 should be free)
        $items = [
            ['product_id' => 200, 'quantity' => 3, 'unit_price' => 10.0],
        ];

        $calc = $promo->calculateDiscount($items, 30.0);
        $this->assertTrue($calc['applies']);
        $this->assertEquals(10.0, $calc['discount']);

        // Customer buys 6 juices (2 should be free)
        $items6 = [
            ['product_id' => 200, 'quantity' => 6, 'unit_price' => 10.0],
        ];
        $calc6 = $promo->calculateDiscount($items6, 60.0);
        $this->assertTrue($calc6['applies']);
        $this->assertEquals(20.0, $calc6['discount']);
    }

    public function test_product_bundle_discount_calculation(): void
    {
        // Bundle: Product 301 (Burger 50 SAR) + Product 302 (Fries 20 SAR) together for 60 SAR (Save 10 SAR)
        $promo = Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Burger & Fries Combo',
            'type' => 'bundle',
            'rules_payload' => [
                'bundle_product_ids' => [301, 302],
                'bundle_price' => 60.0,
            ],
            'is_active' => true,
        ]);

        $items = [
            ['product_id' => 301, 'quantity' => 2, 'unit_price' => 50.0],
            ['product_id' => 302, 'quantity' => 2, 'unit_price' => 20.0],
        ];

        // 2 combos -> saving 10 * 2 = 20 SAR
        $calc = $promo->calculateDiscount($items, 140.0);
        $this->assertTrue($calc['applies']);
        $this->assertEquals(20.0, $calc['discount']);
    }

    public function test_promotions_evaluation_endpoint(): void
    {
        Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Fixed 25 Off',
            'type' => 'fixed_amount',
            'rules_payload' => ['discount_amount' => 25],
            'min_purchase_amount' => 100,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/promotions/evaluate', [
            'items' => [
                ['product_id' => 1, 'quantity' => 2, 'unit_price' => 75],
            ],
            'subtotal' => 150,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('total_discount', 25)
            ->assertJsonPath('final_total', 125);
    }

    public function test_expired_or_inactive_promotions_do_not_apply(): void
    {
        $expiredPromo = Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Past Promo',
            'type' => 'fixed_amount',
            'rules_payload' => ['discount_amount' => 50],
            'start_date' => Carbon::now()->subDays(10),
            'end_date' => Carbon::now()->subDays(2),
            'is_active' => true,
        ]);

        $calc = $expiredPromo->calculateDiscount([
            ['product_id' => 1, 'quantity' => 1, 'unit_price' => 100],
        ], 100);

        $this->assertFalse($calc['applies']);
    }

    public function test_promotions_multi_tenant_isolation(): void
    {
        // Tenant 1 promotion
        Promotion::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Tenant 1 Special',
            'type' => 'percentage',
            'rules_payload' => ['discount_percentage' => 10],
            'is_active' => true,
        ]);

        // Tenant 2 promotion
        app()->instance('current_tenant_id', $this->otherTenant->id);
        Promotion::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'Tenant 2 Special',
            'type' => 'percentage',
            'rules_payload' => ['discount_percentage' => 50],
            'is_active' => true,
        ]);

        // As Tenant 1, should only see Tenant 1 promo
        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
        $res1 = $this->getJson('/api/promotions');
        $res1->assertStatus(200);
        $this->assertEquals(1, count($res1->json('data.data')));
        $this->assertEquals('Tenant 1 Special', $res1->json('data.data.0.name'));

        // As Tenant 2, should only see Tenant 2 promo
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherUser, 'sanctum');
        $res2 = $this->getJson('/api/promotions');
        $res2->assertStatus(200);
        $this->assertEquals(1, count($res2->json('data.data')));
        $this->assertEquals('Tenant 2 Special', $res2->json('data.data.0.name'));
    }
}

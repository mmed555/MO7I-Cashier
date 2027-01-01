<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Product;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PublicCatalogExposureTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private Product $hiddenProduct;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Catalog Security Store',
            'slug' => 'catalog-security-store',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->hiddenProduct = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Hidden Wholesale Item',
            'sku' => 'SEC-HID-001',
            'price' => 250.00,
            'selling_price' => 250.00,
            'purchase_price' => 110.00,
            'wholesale_price' => 180.00,
            'half_wholesale_price' => 210.00,
            'min_price' => 150.00,
            'stock_quantity' => 42,
            'is_active' => false,
            'show_in_store' => false,
        ]);
    }

    public function test_unauthenticated_requests_cannot_access_internal_products_or_families(): void
    {
        $headers = ['X-Tenant-ID' => (string) $this->tenant->id];

        $this->getJson('/api/products', $headers)->assertStatus(401);
        $this->getJson("/api/products/{$this->hiddenProduct->id}", $headers)->assertStatus(401);
        $this->getJson('/api/product-families', $headers)->assertStatus(401);
        $this->getJson('/api/product-families/1', $headers)->assertStatus(401);
    }

    public function test_cashier_without_view_cost_price_cannot_see_cost_or_margin_fields(): void
    {
        $cashierRole = Role::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'كاشير',
            'name_en' => 'Cashier',
            'is_active' => true,
        ]);

        $cashier = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Cashier User',
            'email' => 'cashier-catalog@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'cashier',
            'role_id' => $cashierRole->id,
            'is_active' => true,
        ]);

        Sanctum::actingAs($cashier);

        $response = $this->getJson("/api/products/{$this->hiddenProduct->id}")
            ->assertStatus(200);

        $data = $response->json('data') ?? $response->json();
        $this->assertArrayNotHasKey('purchase_price', $data);
        $this->assertArrayNotHasKey('wholesale_price', $data);
        $this->assertArrayNotHasKey('half_wholesale_price', $data);
        $this->assertArrayNotHasKey('min_price', $data);
    }

    public function test_user_with_view_cost_price_can_see_cost_fields(): void
    {
        $managerRole = Role::create([
            'tenant_id' => $this->tenant->id,
            'name_ar' => 'مدير تكلفة',
            'name_en' => 'Cost Manager',
            'is_active' => true,
        ]);
        \App\Models\ActionPermission::create([
            'tenant_id' => $this->tenant->id,
            'role_id' => $managerRole->id,
            'action_code' => 'view_cost_price',
            'is_allowed' => true,
        ]);

        $manager = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Manager User',
            'email' => 'manager-catalog@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'staff',
            'role_id' => $managerRole->id,
            'is_active' => true,
        ]);

        Sanctum::actingAs($manager);

        $response = $this->getJson("/api/products/{$this->hiddenProduct->id}")
            ->assertStatus(200);

        $data = $response->json('data') ?? $response->json();
        $this->assertSame(110, (int) ($data['purchase_price'] ?? 0));
        $this->assertSame(180, (int) ($data['wholesale_price'] ?? 0));
        $this->assertSame(150, (int) ($data['min_price'] ?? 0));
    }
}

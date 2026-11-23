<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Carbon\Carbon;

class MultiTenancyIsolationTest extends TestCase
{
    use RefreshDatabase;

    public function test_tenant_scope_isolates_products_per_tenant()
    {
        $tenant1 = Tenant::create([
            'name' => 'Store 1',
            'slug' => 'store1',
            'owner_name' => 'Owner 1',
            'email' => 'store1@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $tenant2 = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'store2',
            'owner_name' => 'Owner 2',
            'email' => 'store2@example.com',
            'phone' => '0987654321',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        // Create products for both tenants
        app()->instance('current_tenant_id', $tenant1->id);
        Product::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Tenant 1 Product',
            'barcode' => 'BAR-001',
            'price' => 20,
            'purchase_price' => 10,
            'selling_price' => 20,
            'stock_quantity' => 50,
            'min_stock_level' => 5,
            'unit' => 'piece',
            'is_taxable' => true,
        ]);

        app()->instance('current_tenant_id', $tenant2->id);
        Product::create([
            'tenant_id' => $tenant2->id,
            'name' => 'Tenant 2 Product',
            'barcode' => 'BAR-002',
            'price' => 30,
            'purchase_price' => 15,
            'selling_price' => 30,
            'stock_quantity' => 20,
            'min_stock_level' => 2,
            'unit' => 'piece',
            'is_taxable' => true,
        ]);

        // Query under Tenant 1 context
        app()->instance('current_tenant_id', $tenant1->id);
        $tenant1Products = Product::all();
        $this->assertCount(1, $tenant1Products);
        $this->assertEquals('Tenant 1 Product', $tenant1Products->first()->name);

        // Query under Tenant 2 context
        app()->instance('current_tenant_id', $tenant2->id);
        $tenant2Products = Product::all();
        $this->assertCount(1, $tenant2Products);
        $this->assertEquals('Tenant 2 Product', $tenant2Products->first()->name);
    }

    public function test_inactive_tenant_returns_forbidden()
    {
        $inactiveTenant = Tenant::create([
            'name' => 'Suspended Store',
            'slug' => 'suspended',
            'owner_name' => 'Owner',
            'email' => 'suspended@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => false,
            'plan_id' => 1,
        ]);

        $response = $this->withHeaders([
            'X-Tenant-ID' => $inactiveTenant->id,
        ])->getJson('/api/products');

        $response->assertStatus(403);
        $response->assertJson([
            'code' => 'TENANT_INACTIVE',
        ]);
    }

    public function test_expired_subscription_past_grace_period_returns_payment_required()
    {
        $expiredTenant = Tenant::create([
            'name' => 'Expired Store',
            'slug' => 'expired',
            'owner_name' => 'Owner',
            'email' => 'expired@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
            'subscription_expires_at' => Carbon::now()->subDays(5),
            'grace_period_expires_at' => Carbon::now()->subDays(2),
        ]);

        $response = $this->withHeaders([
            'X-Tenant-ID' => $expiredTenant->id,
        ])->getJson('/api/products');

        $response->assertStatus(402);
        $response->assertJson([
            'code' => 'SUBSCRIPTION_EXPIRED',
        ]);
    }

    public function test_auth_login_issues_sanctum_token_with_tenant()
    {
        $tenant = Tenant::create([
            'name' => 'Active Store',
            'slug' => 'active-store',
            'owner_name' => 'Store Owner',
            'email' => 'owner@example.com',
            'phone' => '1234567890',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $user = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier User',
            'email' => 'cashier@example.com',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'cashier@example.com',
            'password' => 'password123',
            'device_name' => 'Windows POS 01',
        ]);

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'token',
            'user' => ['id', 'name', 'email', 'tenant_id'],
            'tenant' => ['id', 'name', 'slug'],
        ]);
    }
}

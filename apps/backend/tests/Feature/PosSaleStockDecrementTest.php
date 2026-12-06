<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PosSaleStockDecrementTest extends TestCase
{
    use RefreshDatabase;

    public function test_completed_pos_sale_decrements_product_stock_under_tenant_scope(): void
    {
        [$tenant, $user] = $this->makeTenantUser('pos-stock-a');
        [$otherTenant] = $this->makeTenantUser('pos-stock-b');

        $this->app->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'قهوة مختصة',
            'barcode' => 'POS-STOCK-1',
            'price' => 25,
            'selling_price' => 25,
            'purchase_price' => 10,
            'stock_quantity' => 10,
            'min_stock_level' => 2,
            'unit' => 'قطعة',
            'is_taxable' => false,
        ]);

        $this->app->instance('current_tenant_id', $otherTenant->id);
        $foreignProduct = Product::create([
            'tenant_id' => $otherTenant->id,
            'name' => 'منتج مستأجر آخر',
            'barcode' => 'POS-STOCK-FOREIGN',
            'price' => 40,
            'selling_price' => 40,
            'purchase_price' => 15,
            'stock_quantity' => 50,
            'min_stock_level' => 2,
            'unit' => 'قطعة',
            'is_taxable' => false,
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 75,
                'customer_name' => 'عميل نقدي يومي',
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_name' => 'قهوة مختصة',
                        'quantity' => 3,
                        'unit_price' => 25,
                        'cost_price' => 10,
                    ],
                    [
                        // Cross-tenant product id must be ignored by TenantScope
                        'product_id' => $foreignProduct->id,
                        'product_name' => 'محاولة اختراق مخزون',
                        'quantity' => 5,
                        'unit_price' => 40,
                        'cost_price' => 15,
                    ],
                ],
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success');

        $this->assertEquals(
            7,
            (int) Product::withoutGlobalScopes()->find($product->id)->stock_quantity
        );
        $this->assertEquals(
            50,
            (int) Product::withoutGlobalScopes()->find($foreignProduct->id)->stock_quantity
        );

        $items = $response->json('data.items');
        $this->assertCount(2, $items);
        $ownedItem = collect($items)->firstWhere('product_name', 'قهوة مختصة');
        $foreignItem = collect($items)->firstWhere('product_name', 'محاولة اختراق مخزون');
        $this->assertSame($product->id, (int) $ownedItem['product_id']);
        $this->assertNull($foreignItem['product_id']);
    }

    public function test_completed_pos_sale_allows_stock_to_go_negative(): void
    {
        [$tenant, $user] = $this->makeTenantUser('pos-stock-neg');

        $this->app->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'صنف شحيح',
            'barcode' => 'POS-STOCK-NEG',
            'price' => 10,
            'selling_price' => 10,
            'purchase_price' => 5,
            'stock_quantity' => 1,
            'min_stock_level' => 0,
            'unit' => 'قطعة',
            'is_taxable' => false,
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 30,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'product_name' => 'صنف شحيح',
                        'quantity' => 3,
                        'unit_price' => 10,
                        'cost_price' => 5,
                    ],
                ],
            ]);

        $response->assertCreated();
        $this->assertEquals(
            -2,
            (int) Product::withoutGlobalScopes()->find($product->id)->stock_quantity
        );
    }

    /**
     * @return array{0: Tenant, 1: User}
     */
    private function makeTenantUser(string $subdomain, string $name = 'مدير الاختبار'): array
    {
        $tenant = Tenant::create([
            'name' => 'متجر ' . $subdomain,
            'subdomain' => $subdomain,
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => $name,
            'email' => $subdomain . '-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashierShift;
use App\Models\Safe;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductCreationAndShiftTenancyTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_manager_can_create_product_for_own_tenant(): void
    {
        [$tenant, $user] = $this->makeTenantUser('product-create-store');

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/products', [
                'name' => 'منتج اختبار 3',
                'price' => 10,
                'selling_price' => 10,
                'purchase_price' => 8,
                'stock_quantity' => 50,
                'min_stock_level' => 5,
                'unit' => 'قطعة',
                'is_taxable' => true,
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'منتج اختبار 3');

        $this->assertDatabaseHas('products', [
            'tenant_id' => $tenant->id,
            'name' => 'منتج اختبار 3',
            'selling_price' => 10,
            'stock_quantity' => 50,
        ]);

        $list = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->getJson('/api/products');

        $list->assertOk();
        $rows = $list->json('data.data') ?? [];
        $this->assertCount(1, $rows);
        $this->assertSame('منتج اختبار 3', $rows[0]['name']);
    }

    public function test_current_shift_is_isolated_per_tenant_and_uses_logged_in_cashier(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('shift-tenant-a', 'مالك أ');
        [$tenantB, $userB] = $this->makeTenantUser('shift-tenant-b', 'مالك ب');

        CashierShift::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'shift_number' => 'SHIFT-A-DEMO',
            'user_id' => $userA->id,
            'cashier_name' => 'محمد أحمد',
            'branch_name' => 'الفرع الرئيسي - النرجس',
            'opening_balance' => 20,
            'status' => 'active',
            'opened_at' => now(),
        ]);

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/sales/shifts/current');

        $response->assertOk()
            ->assertJsonPath('status', 'success');

        $shift = $response->json('data.shift');
        $this->assertNotNull($shift);
        $this->assertSame($tenantB->id, (int) $shift['tenant_id']);
        $this->assertSame('مالك ب', $shift['cashier_name']);
        $this->assertNotSame('محمد أحمد', $shift['cashier_name']);
        $this->assertEquals(0, (float) $shift['opening_balance']);

        $this->assertSame(
            1,
            CashierShift::withoutGlobalScopes()->where('tenant_id', $tenantB->id)->count()
        );
        $this->assertSame(
            1,
            CashierShift::withoutGlobalScopes()->where('tenant_id', $tenantA->id)->where('cashier_name', 'محمد أحمد')->count()
        );
    }

    public function test_dashboard_treasury_balance_does_not_leak_other_tenant_safes(): void
    {
        [$tenantA] = $this->makeTenantUser('safe-tenant-a');
        [$tenantB, $userB] = $this->makeTenantUser('safe-tenant-b');

        Safe::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'code' => 'SAFE-LEAK-A',
            'name_ar' => 'خزينة ديمو',
            'type' => 'main_safe',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => 'SAR',
            'opening_balance' => 20,
            'current_balance' => 20,
            'status' => 'active',
        ]);

        Safe::withoutGlobalScopes()->create([
            'tenant_id' => $tenantB->id,
            'code' => 'SAFE-OWN-B',
            'name_ar' => 'خزينة المتجر',
            'type' => 'main_safe',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => 'SAR',
            'opening_balance' => 0,
            'current_balance' => 0,
            'status' => 'active',
        ]);

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/reports/dashboard-summary');

        $response->assertOk();
        $this->assertEquals(0, (float) $response->json('data.treasury_balance'));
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

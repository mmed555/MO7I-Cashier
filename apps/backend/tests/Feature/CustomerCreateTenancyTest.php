<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerCreateTenancyTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_manager_can_create_customer_for_own_tenant(): void
    {
        [$tenant, $user] = $this->makeTenantUser('customer-create-store');

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/customers', [
                'name' => 'عميل اختبار',
                'phone_1' => '0500000001',
                'opening_balance' => 100,
                'balance_type' => 'debit',
                'credit_limit' => 500,
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'عميل اختبار')
            ->assertJsonPath('data.tenant_id', $tenant->id);

        $this->assertDatabaseHas('customers', [
            'tenant_id' => $tenant->id,
            'name' => 'عميل اختبار',
            'phone_1' => '0500000001',
        ]);
    }

    public function test_customer_create_succeeds_when_another_tenant_already_uses_same_code_pattern(): void
    {
        [$tenantA] = $this->makeTenantUser('customer-code-a');
        [$tenantB, $userB] = $this->makeTenantUser('customer-code-b');

        Customer::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'code' => 'C-0001',
            'name' => 'عميل المستأجر أ',
            'phone_1' => '0501111111',
            'opening_balance' => 0,
            'balance_type' => 'debit',
            'current_balance' => 0,
            'credit_limit' => 0,
            'credit_status' => 'active',
            'is_active' => true,
        ]);

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->postJson('/api/customers', [
                'name' => 'عميل المستأجر ب',
                'phone_1' => '0502222222',
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.tenant_id', $tenantB->id);

        $this->assertDatabaseHas('customers', [
            'tenant_id' => $tenantB->id,
            'name' => 'عميل المستأجر ب',
            'phone_1' => '0502222222',
        ]);

        $createdCode = $response->json('data.code');
        $this->assertNotEmpty($createdCode);
        $this->assertSame(
            1,
            Customer::withoutGlobalScopes()->where('tenant_id', $tenantB->id)->where('code', $createdCode)->count()
        );
    }

    public function test_customer_create_is_tenant_scoped_and_does_not_leak_across_tenants(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('customer-iso-a');
        [$tenantB, $userB] = $this->makeTenantUser('customer-iso-b');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/customers', [
                'name' => 'عميل خاص بالمتجر أ',
                'phone_1' => '0503333333',
            ])
            ->assertCreated();

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $listB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/customers?per_page=100');

        $listB->assertOk();
        $rows = $listB->json('data.data') ?? [];
        $names = array_column($rows, 'name');
        $this->assertNotContains('عميل خاص بالمتجر أ', $names);

        $this->assertSame(
            0,
            Customer::query()->where('name', 'عميل خاص بالمتجر أ')->count()
        );
        $this->assertSame(
            1,
            Customer::withoutGlobalScopes()->where('tenant_id', $tenantA->id)->where('name', 'عميل خاص بالمتجر أ')->count()
        );
    }

    public function test_customer_create_requires_tenant_context(): void
    {
        [, $user] = $this->makeTenantUser('customer-no-tenant');
        $user->forceFill(['tenant_id' => null])->save();

        Sanctum::actingAs($user);
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        $response = $this->postJson('/api/customers', [
            'name' => 'بدون متجر',
            'phone_1' => '0504444444',
        ]);

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_REQUIRED');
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

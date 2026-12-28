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

class CustomerCreateTenantIsolationTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_manager_can_create_customer_with_tenant_id(): void
    {
        [$tenant, $user] = $this->makeTenantUser('customer-create-store');

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/customers', [
                'name' => 'عميل اختبار',
                'phone_1' => '01012345678',
                'opening_balance' => 100,
                'balance_type' => 'debit',
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'عميل اختبار')
            ->assertJsonPath('data.tenant_id', $tenant->id);

        $this->assertDatabaseHas('customers', [
            'tenant_id' => $tenant->id,
            'name' => 'عميل اختبار',
            'phone_1' => '01012345678',
            'code' => 'C-0001',
        ]);
    }

    public function test_customer_create_is_isolated_across_tenants_and_allows_same_code(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('customer-tenant-a', 'مدير أ');
        [$tenantB, $userB] = $this->makeTenantUser('customer-tenant-b', 'مدير ب');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $createA = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/customers', [
                'name' => 'عميل المتجر أ',
                'phone_1' => '01011111111',
            ]);

        $createA->assertCreated()
            ->assertJsonPath('data.code', 'C-0001')
            ->assertJsonPath('data.tenant_id', $tenantA->id);

        $customerAId = (int) $createA->json('data.id');

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);

        $createB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->postJson('/api/customers', [
                'name' => 'عميل المتجر ب',
                'phone_1' => '01022222222',
            ]);

        $createB->assertCreated()
            ->assertJsonPath('data.code', 'C-0001')
            ->assertJsonPath('data.tenant_id', $tenantB->id)
            ->assertJsonPath('data.name', 'عميل المتجر ب');

        // Tenant B must not see or open tenant A's customer.
        $showCrossTenant = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/customers/' . $customerAId);

        $showCrossTenant->assertNotFound();

        $listB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/customers');

        $listB->assertOk();
        $rows = $listB->json('data.data') ?? [];
        $this->assertCount(1, $rows);
        $this->assertSame('عميل المتجر ب', $rows[0]['name']);
        $this->assertSame($tenantB->id, (int) $rows[0]['tenant_id']);

        $this->assertSame(
            1,
            Customer::withoutGlobalScopes()->where('tenant_id', $tenantA->id)->count()
        );
        $this->assertSame(
            1,
            Customer::withoutGlobalScopes()->where('tenant_id', $tenantB->id)->count()
        );
    }

    public function test_customer_create_rejects_missing_tenant_context(): void
    {
        [, $user] = $this->makeTenantUser('customer-no-tenant');

        Sanctum::actingAs($user);
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        // Force no tenant resolution: clear user tenant so IdentifyTenant cannot fall back.
        $user->forceFill(['tenant_id' => null])->save();

        $response = $this->postJson('/api/customers', [
            'name' => 'بدون مستأجر',
            'phone_1' => '01033333333',
        ]);

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_REQUIRED');

        $this->assertSame(0, Customer::withoutGlobalScopes()->count());
    }

    public function test_updating_opening_balance_adjusts_current_balance_by_signed_delta(): void
    {
        [$tenant, $user] = $this->makeTenantUser('customer-opening-update');

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $created = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/customers', [
                'name' => 'عميل رصيد افتتاحي',
                'phone_1' => '01044444444',
                'opening_balance' => 100,
                'balance_type' => 'debit',
            ])
            ->assertCreated();

        $customerId = (int) $created->json('data.id');

        // Simulate an existing unpaid invoice/activity delta (+50 on top of opening 100 => 150)
        Customer::withoutGlobalScopes()->whereKey($customerId)->update(['current_balance' => 150]);

        // Increase opening balance from 100 to 525 debit (+425 delta => 575 current)
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->putJson('/api/customers/' . $customerId, [
                'name' => 'عميل رصيد افتتاحي',
                'phone_1' => '01044444444',
                'opening_balance' => 525,
                'balance_type' => 'debit',
            ])
            ->assertOk()
            ->assertJsonPath('data.opening_balance', '525.00')
            ->assertJsonPath('data.balance_type', 'debit')
            ->assertJsonPath('data.current_balance', '575.00');

        // Flip balance_type to credit with opening 50 (-50 - 525 = -575 delta => 0 current)
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->putJson('/api/customers/' . $customerId, [
                'name' => 'عميل رصيد افتتاحي',
                'phone_1' => '01044444444',
                'opening_balance' => 50,
                'balance_type' => 'credit',
            ])
            ->assertOk()
            ->assertJsonPath('data.opening_balance', '50.00')
            ->assertJsonPath('data.balance_type', 'credit')
            ->assertJsonPath('data.current_balance', '0.00');

        // Omitting opening_balance and balance_type leaves balances untouched
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->putJson('/api/customers/' . $customerId, [
                'name' => 'عميل رصيد محدث',
                'phone_1' => '01044444444',
            ])
            ->assertOk()
            ->assertJsonPath('data.opening_balance', '50.00')
            ->assertJsonPath('data.balance_type', 'credit')
            ->assertJsonPath('data.current_balance', '0.00');

        // Cross-tenant update is rejected
        [$otherTenant, $otherUser] = $this->makeTenantUser('customer-opening-other', 'مدير آخر');
        Sanctum::actingAs($otherUser);
        $this->app->instance('current_tenant_id', $otherTenant->id);

        $this->withHeader('X-Tenant-ID', (string) $otherTenant->id)
            ->putJson('/api/customers/' . $customerId, [
                'name' => 'اختراق',
                'phone_1' => '01099999999',
                'opening_balance' => 999,
            ])
            ->assertNotFound();
    }

    public function test_customer_index_supports_pagination_and_sorting(): void
    {
        [$tenantA, $userA] = $this->makeTenantUser('customer-sort-a', 'مدير أ');
        [$tenantB, $userB] = $this->makeTenantUser('customer-sort-b', 'مدير ب');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $c1 = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/customers', [
                'name' => 'جيم',
                'phone_1' => '01000000001',
                'opening_balance' => 0,
                'balance_type' => 'debit',
            ])->assertCreated()->json('data.id');

        $c2 = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/customers', [
                'name' => 'ألف',
                'phone_1' => '01000000002',
                'opening_balance' => 1530,
                'balance_type' => 'debit',
            ])->assertCreated()->json('data.id');

        $c3 = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson('/api/customers', [
                'name' => 'باء',
                'phone_1' => '01000000003',
                'opening_balance' => 525,
                'balance_type' => 'debit',
            ])->assertCreated()->json('data.id');

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);
        $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->postJson('/api/customers', [
                'name' => 'مستأجر آخر',
                'phone_1' => '01099999999',
                'opening_balance' => 9999,
                'balance_type' => 'debit',
            ])->assertCreated();

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $highest = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=highest_debt&per_page=50')
            ->assertOk();
        $this->assertSame([$c2, $c3, $c1], array_column($highest->json('data.data'), 'id'));

        $lowest = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=lowest_balance&per_page=50')
            ->assertOk();
        $this->assertSame([$c1, $c3, $c2], array_column($lowest->json('data.data'), 'id'));

        $oldest = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=oldest&per_page=50')
            ->assertOk();
        $this->assertSame([$c1, $c2, $c3], array_column($oldest->json('data.data'), 'id'));

        $byName = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=name_asc&per_page=50')
            ->assertOk();
        $this->assertSame([$c2, $c3, $c1], array_column($byName->json('data.data'), 'id'));

        $fallback = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=invalid_column&per_page=50')
            ->assertOk();
        $this->assertSame([$c3, $c2, $c1], array_column($fallback->json('data.data'), 'id'));

        $page1 = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=highest_debt&per_page=2&page=1')
            ->assertOk()
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.total', 3);
        $this->assertSame([$c2, $c3], array_column($page1->json('data.data'), 'id'));

        $page2 = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->getJson('/api/customers?sort=highest_debt&per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('data.current_page', 2);
        $this->assertSame([$c1], array_column($page2->json('data.data'), 'id'));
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
            'email' => $subdomain . '-' . uniqid('', true) . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }
}

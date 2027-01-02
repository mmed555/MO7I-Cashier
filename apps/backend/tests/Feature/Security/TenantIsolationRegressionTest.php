<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Customer;
use App\Models\ImpersonationSession;
use App\Models\Product;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TenantIsolationRegressionTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $userA;
    private User $userB;
    private Customer $customerB;
    private Product $productB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenantA = Tenant::create([
            'name' => 'Tenant Alpha Store',
            'slug' => 'alpha-store',
            'subdomain' => 'alpha-store',
            'domain' => 'alpha.example.test',
            'owner_name' => 'Alpha Owner',
            'email' => 'alpha@example.test',
            'phone' => '01000000001',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenantB = Tenant::create([
            'name' => 'Tenant Beta Store',
            'slug' => 'beta-store',
            'subdomain' => 'beta-store',
            'domain' => 'beta.example.test',
            'owner_name' => 'Beta Owner',
            'email' => 'beta@example.test',
            'phone' => '01000000002',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $roleA = Role::create([
            'tenant_id' => $this->tenantA->id,
            'name_ar' => 'مدير المتجر',
            'name_en' => 'Store Admin',
            'is_active' => true,
        ]);

        $roleB = Role::create([
            'tenant_id' => $this->tenantB->id,
            'name_ar' => 'مدير المتجر',
            'name_en' => 'Store Admin',
            'is_active' => true,
        ]);

        \App\Models\ActionPermission::create([
            'tenant_id' => $this->tenantA->id,
            'role_id' => $roleA->id,
            'action_code' => 'customers_manage',
            'is_allowed' => true,
        ]);

        \App\Models\ActionPermission::create([
            'tenant_id' => $this->tenantB->id,
            'role_id' => $roleB->id,
            'action_code' => 'customers_manage',
            'is_allowed' => true,
        ]);

        $this->userA = User::create([
            'tenant_id' => $this->tenantA->id,
            'role_id' => $roleA->id,
            'name' => 'Alpha Admin',
            'email' => 'admin-alpha@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'tenant_admin',
            'is_active' => true,
        ]);

        $this->userB = User::create([
            'tenant_id' => $this->tenantB->id,
            'role_id' => $roleB->id,
            'name' => 'Beta Admin',
            'email' => 'admin-beta@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'tenant_admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenantB->id);

        $this->customerB = Customer::create([
            'tenant_id' => $this->tenantB->id,
            'code' => 'C-BETA-1',
            'name' => 'Confidential Beta Customer',
            'phone_1' => '01199999999',
        ]);

        $this->productB = Product::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'Confidential Beta Product',
            'barcode' => 'BETA-BAR-001',
            'price' => 250,
            'purchase_price' => 100,
            'selling_price' => 250,
            'stock_quantity' => 10,
            'min_stock_level' => 1,
            'unit' => 'piece',
            'is_taxable' => true,
            'is_active' => true,
        ]);

        app()->forgetInstance('current_tenant_id');
    }

    public function test_tenant_a_user_cannot_access_tenant_b_via_x_tenant_slug_header(): void
    {
        Sanctum::actingAs($this->userA);

        $response = $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/customers');

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
        $response->assertDontSee('Confidential Beta Customer');
    }

    public function test_tenant_a_user_cannot_access_tenant_b_via_x_tenant_custom_domain_header(): void
    {
        Sanctum::actingAs($this->userA);

        $response = $this->withHeader('X-Tenant-Custom-Domain', $this->tenantB->domain)
            ->getJson('/api/customers');

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
        $response->assertDontSee('Confidential Beta Customer');
    }

    public function test_tenant_a_user_cannot_mutate_tenant_b_via_x_tenant_slug_header(): void
    {
        Sanctum::actingAs($this->userA);

        $response = $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->postJson('/api/customers', [
                'name' => 'Injected Cross-Tenant Customer',
                'phone_1' => '01234567890',
            ]);

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->assertDatabaseMissing('customers', [
            'tenant_id' => $this->tenantB->id,
            'name' => 'Injected Cross-Tenant Customer',
        ]);
    }

    public function test_tenant_a_user_cannot_access_tenant_b_via_x_tenant_id_or_host_header(): void
    {
        Sanctum::actingAs($this->userA);

        $this->withHeader('X-Tenant-ID', (string) $this->tenantB->id)
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->withServerVariables(['HTTP_HOST' => $this->tenantB->slug . '.muqtaren.com'])
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->withServerVariables(['HTTP_HOST' => $this->tenantB->domain])
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_tenant_a_user_sending_conflicting_headers_is_rejected(): void
    {
        Sanctum::actingAs($this->userA);

        $response = $this->withHeaders([
            'X-Tenant-ID' => (string) $this->tenantA->id,
            'X-Tenant-Slug' => $this->tenantB->slug,
        ])->getJson('/api/customers');

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_tenant_a_user_cannot_enumerate_unknown_tenant_slug_via_header(): void
    {
        Sanctum::actingAs($this->userA);

        $response = $this->withHeader('X-Tenant-Slug', 'non-existent-tenant-xyz')
            ->getJson('/api/customers');

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_impersonation_session_cannot_escape_target_tenant_via_slug_or_domain(): void
    {
        $superAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Platform Admin',
            'email' => 'super@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        $newToken = $superAdmin->createToken('impersonate-alpha', ['impersonation']);

        ImpersonationSession::create([
            'actor_id' => $superAdmin->id,
            'tenant_id' => $this->tenantA->id,
            'token_id' => $newToken->accessToken->id,
            'started_at' => Carbon::now(),
            'expires_at' => Carbon::now()->addMinutes(30),
        ]);

        $this->withToken($newToken->plainTextToken)
            ->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->withToken($newToken->plainTextToken)
            ->withHeader('X-Tenant-Custom-Domain', $this->tenantB->domain)
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_tenant_a_user_operates_normally_with_own_tenant_or_without_headers(): void
    {
        Sanctum::actingAs($this->userA);

        $this->postJson('/api/customers', [
            'name' => 'Alpha Own Customer',
            'phone_1' => '01055555555',
        ])->assertCreated()
            ->assertJsonPath('data.tenant_id', $this->tenantA->id);

        $list = $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/customers')
            ->assertOk();

        $list->assertSee('Alpha Own Customer');
        $list->assertDontSee('Confidential Beta Customer');
    }

    public function test_unauthenticated_public_storefront_still_resolves_via_slug_and_custom_domain(): void
    {
        $bySlug = $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/public/storefront');

        $bySlug->assertOk()
            ->assertSee('Confidential Beta Product');

        $byDomain = $this->withHeader('X-Tenant-Custom-Domain', $this->tenantB->domain)
            ->getJson('/api/public/storefront');

        $byDomain->assertOk()
            ->assertSee('Confidential Beta Product');
    }

    public function test_authorized_super_admin_can_access_target_tenant_via_headers(): void
    {
        $superAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Platform Owner',
            'email' => 'platform-owner@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($superAdmin);

        $response = $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/customers');

        $response->assertOk()
            ->assertSee('Confidential Beta Customer');
    }

    public function test_inactive_super_admin_cannot_access_any_tenant_with_or_without_headers(): void
    {
        $inactiveSuperAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Deactivated Super Admin',
            'email' => 'inactive-super@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'is_active' => false,
        ]);

        Sanctum::actingAs($inactiveSuperAdmin);

        $this->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE')
            ->assertDontSee('Confidential Beta Customer');

        $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');

        $this->deleteJson('/api/customers/' . $this->customerB->id)
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');
    }

    public function test_null_tenant_non_super_admin_is_blocked_on_store_manager_and_can_action_routes(): void
    {
        $orphanOwner = User::create([
            'tenant_id' => null,
            'role_id' => null,
            'name' => 'Orphan Owner',
            'email' => 'orphan-owner@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        Sanctum::actingAs($orphanOwner);

        // DELETE /api/customers/{id} uses store_manager middleware (no tenant context -> 403 TENANT_REQUIRED)
        $this->deleteJson('/api/customers/' . $this->customerB->id)
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_REQUIRED');

        // GET /api/treasury/dashboard uses store_manager + can_action:treasury_manage
        $this->getJson('/api/treasury/dashboard')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_REQUIRED');

        // Spoofing another tenant header as an orphan user MUST still return 403 TENANT_MISMATCH
        $this->withHeader('X-Tenant-ID', (string) $this->tenantB->id)
            ->deleteJson('/api/customers/' . $this->customerB->id)
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_owner_without_role_and_cashier_cannot_cross_tenant_on_manager_or_action_routes(): void
    {
        $ownerA = User::create([
            'tenant_id' => $this->tenantA->id,
            'role_id' => null,
            'name' => 'Alpha Owner',
            'email' => 'owner-alpha@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        Sanctum::actingAs($ownerA);

        $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->deleteJson('/api/customers/' . $this->customerB->id)
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->withHeader('X-Tenant-Custom-Domain', $this->tenantB->domain)
            ->getJson('/api/treasury/dashboard')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->assertDatabaseHas('customers', ['id' => $this->customerB->id]);
    }

    public function test_header_casing_whitespace_port_dot_and_duplicate_values_are_enforced(): void
    {
        Sanctum::actingAs($this->userA);

        // Uppercase + whitespace spoofed slug
        $this->flushHeaders()
            ->withHeader('X-Tenant-Slug', '  BETA-STORE  ')
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // Uppercase + port + trailing dot spoofed custom domain
        $this->flushHeaders()
            ->withHeader('X-Tenant-Custom-Domain', 'BETA.EXAMPLE.TEST.:443')
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // Non-numeric X-Tenant-ID rejected cleanly (PostgreSQL BIGINT safety)
        $this->flushHeaders()
            ->withHeader('X-Tenant-ID', 'not-a-number')
            ->getJson('/api/customers')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // Duplicate X-Tenant-Slug header with valid first + spoofed second value
        $request = \Illuminate\Http\Request::create('/api/customers', 'GET');
        $request->headers->set('X-Tenant-Slug', [$this->tenantA->slug, $this->tenantB->slug]);
        $request->setUserResolver(fn () => $this->userA);

        $middleware = new \App\Http\Middleware\IdentifyTenant();
        $res = $middleware->handle($request, fn () => response()->json(['ok' => true]));
        $this->assertSame(403, $res->getStatusCode());
        $this->assertSame('TENANT_MISMATCH', json_decode((string) $res->getContent(), true)['code'] ?? null);

        // Own custom domain with :443 port and trailing dot succeeds for Tenant A
        $this->flushHeaders()
            ->withHeader('X-Tenant-Custom-Domain', 'alpha.example.test.:443')
            ->getJson('/api/customers')
            ->assertOk();
    }

    public function test_direct_middleware_defense_in_depth_blocks_mismatched_impersonation_and_user_context(): void
    {
        $superAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Impersonator Admin',
            'email' => 'imp-admin@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        $session = new ImpersonationSession([
            'actor_id' => $superAdmin->id,
            'tenant_id' => $this->tenantA->id,
        ]);

        // Simulate mismatched container binding (Tenant B) while impersonation session is for Tenant A
        app()->instance('current_tenant_id', $this->tenantB->id);

        $request = \Illuminate\Http\Request::create('/api/treasury/dashboard', 'GET');
        $request->setUserResolver(fn () => $superAdmin);
        $request->attributes->set('impersonation_session', $session);

        $storeManagerRes = (new \App\Http\Middleware\EnsureStoreManager())
            ->handle($request, fn () => response()->json(['ok' => true]));
        $this->assertSame(403, $storeManagerRes->getStatusCode());
        $this->assertSame('TENANT_MISMATCH', json_decode((string) $storeManagerRes->getContent(), true)['code'] ?? null);

        $actionPermRes = (new \App\Http\Middleware\ActionPermissionMiddleware())
            ->handle($request, fn () => response()->json(['ok' => true]), 'treasury_manage');
        $this->assertSame(403, $actionPermRes->getStatusCode());
        $this->assertSame('TENANT_MISMATCH', json_decode((string) $actionPermRes->getContent(), true)['code'] ?? null);

        app()->forgetInstance('current_tenant_id');
    }

    public function test_impersonation_session_still_operates_normally_on_target_tenant(): void
    {
        $superAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Support Admin',
            'email' => 'support-imp@example.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'is_active' => true,
        ]);

        $newToken = $superAdmin->createToken('impersonate-beta', ['impersonation']);

        ImpersonationSession::create([
            'actor_id' => $superAdmin->id,
            'tenant_id' => $this->tenantB->id,
            'token_id' => $newToken->accessToken->id,
            'started_at' => Carbon::now(),
            'expires_at' => Carbon::now()->addMinutes(30),
        ]);

        $this->withToken($newToken->plainTextToken)
            ->getJson('/api/customers')
            ->assertOk()
            ->assertSee('Confidential Beta Customer');
    }
}

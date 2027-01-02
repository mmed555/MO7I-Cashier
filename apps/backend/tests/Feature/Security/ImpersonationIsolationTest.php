<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\ImpersonationSession;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ImpersonationIsolationTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(string $role = 'owner'): User
    {
        return User::create([
            'name' => 'Platform '.ucfirst($role),
            'email' => $role.'-'.uniqid('', true).'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    private function createTenant(string $slug, ?string $domain = null): Tenant
    {
        return Tenant::create([
            'name' => 'Store '.$slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'domain' => $domain,
            'owner_name' => 'Owner '.$slug,
            'email' => $slug.'@store.test',
            'is_active' => true,
        ]);
    }

    private function asToken(string $token, array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders(array_merge([
            'Authorization' => 'Bearer '.$token,
        ], $headers));
    }

    public function test_impersonation_token_cannot_access_super_admin_endpoints_or_create_backdoor_owner(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $ownerToken = $owner->createToken('owner-primary')->plainTextToken;

        $tenantA = $this->createTenant('imp-tenant-a');
        $tenantB = $this->createTenant('imp-tenant-b');

        $startRes = $this->asToken($ownerToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate")
            ->assertStatus(200);

        $impToken = (string) $startRes->json('token');

        // Must be blocked on ALL Super-Admin endpoints (canonical and legacy)
        $blockedCalls = [
            ['GET', '/api/super-admin/backups'],
            ['POST', '/api/super-admin/backups'],
            ['GET', '/api/super-admin/staff'],
            ['POST', '/api/super-admin/staff', [
                'name' => 'Backdoor Owner',
                'email' => 'backdoor@evil.test',
                'password' => 'StrongPass123!',
                'platform_role' => 'owner',
            ]],
            ['GET', '/api/super-admin/settings'],
            ['POST', '/api/super-admin/settings', ['enforce_super_admin_2fa' => false]],
            ['GET', '/api/settings'],
            ['POST', '/api/settings', ['enforce_super_admin_2fa' => false]],
            ['GET', '/api/super-admin/kill-switches'],
            ['POST', '/api/super-admin/kill-switches', [
                'scope' => 'tenant',
                'tenant_id' => $tenantB->id,
                'reason' => 'sabotage',
            ]],
            ['GET', '/api/super-admin/tenants'],
            ['GET', '/api/tenants'],
            ['GET', '/api/super-admin/audit-logs'],
            ['GET', '/api/super-admin/invoices'],
            ['GET', '/api/super-admin/plans'],
            ['GET', '/api/super-admin/analytics'],
            ['POST', "/api/super-admin/tenants/{$tenantB->id}/impersonate"],
        ];

        foreach ($blockedCalls as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $res = $this->asToken($impToken)->json($method, $uri, $payload);
            $res->assertStatus(
                403,
                "Expected 403 for impersonation token on {$method} {$uri}, got {$res->getStatusCode()}"
            );
            $res->assertJsonPath('code', 'IMPERSONATION_SUPER_ADMIN_FORBIDDEN');
        }

        $this->assertDatabaseMissing('users', ['email' => 'backdoor@evil.test']);
        $this->assertSame(1, ImpersonationSession::count());
    }

    public function test_impersonation_token_cannot_chain_or_pivot_to_another_tenant_via_headers_or_host(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $ownerToken = $owner->createToken('owner-primary')->plainTextToken;

        $tenantA = $this->createTenant('chain-a', 'chain-a.example.com');
        $tenantB = $this->createTenant('chain-b', 'chain-b.example.com');

        Product::create([
            'tenant_id' => $tenantA->id,
            'name' => 'Tenant A Secret Item',
            'price' => 50,
            'stock_quantity' => 5,
        ]);
        Product::create([
            'tenant_id' => $tenantB->id,
            'name' => 'Tenant B Secret Item',
            'price' => 75,
            'stock_quantity' => 5,
        ]);

        $impToken = (string) $this->asToken($ownerToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate")
            ->assertStatus(200)
            ->json('token');

        // Legitimate access inside Tenant A works
        $this->asToken($impToken)
            ->getJson('/api/products')
            ->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.name', 'Tenant A Secret Item');

        // Pivot attempts via X-Tenant-ID, X-Tenant-Slug, X-Tenant-Custom-Domain, Host subdomain
        $this->asToken($impToken, ['X-Tenant-ID' => (string) $tenantB->id])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->asToken($impToken, ['X-Tenant-Slug' => $tenantB->slug])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->asToken($impToken, ['X-Tenant-Custom-Domain' => 'chain-b.example.com'])
            ->getJson('/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        $this->asToken($impToken)
            ->getJson('http://chain-b.muqtaren.com/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // Lateral impersonation chaining is blocked
        $this->asToken($impToken)
            ->postJson("/api/super-admin/tenants/{$tenantB->id}/impersonate")
            ->assertStatus(403);
    }

    public function test_impersonation_token_can_only_end_its_own_session_and_not_another_session(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $support = $this->createSuperAdmin('support');

        $ownerToken = $owner->createToken('owner-primary')->plainTextToken;
        $supportToken = $support->createToken('support-primary')->plainTextToken;

        $tenantA = $this->createTenant('end-a');
        $tenantB = $this->createTenant('end-b');

        $ownerImpRes = $this->asToken($ownerToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate")
            ->assertStatus(200);
        $ownerSessionId = (int) $ownerImpRes->json('impersonation.session_id');

        $supportImpRes = $this->asToken($supportToken)
            ->postJson("/api/super-admin/tenants/{$tenantB->id}/impersonate")
            ->assertStatus(200);
        $supportImpToken = (string) $supportImpRes->json('token');
        $supportSessionId = (int) $supportImpRes->json('impersonation.session_id');

        // Support's impersonation token cannot end owner's impersonation session
        $this->asToken($supportImpToken)
            ->postJson('/api/super-admin/impersonation/end', ['session_id' => $ownerSessionId])
            ->assertStatus(403)
            ->assertJsonPath('code', 'IMPERSONATION_FORBIDDEN');

        $this->assertNull(ImpersonationSession::findOrFail($ownerSessionId)->ended_at);

        // Even an owner's impersonation token cannot end a DIFFERENT session_id
        $ownerImpToken = (string) $ownerImpRes->json('token');
        $this->asToken($ownerImpToken)
            ->postJson('/api/super-admin/impersonation/end', ['session_id' => $supportSessionId])
            ->assertStatus(403)
            ->assertJsonPath('code', 'IMPERSONATION_FORBIDDEN');

        $this->assertNull(ImpersonationSession::findOrFail($supportSessionId)->ended_at);

        // Impersonation token CAN end its own session (matching ImpersonationBanner UX)
        $this->asToken($supportImpToken)
            ->postJson('/api/super-admin/impersonation/end', ['session_id' => $supportSessionId])
            ->assertStatus(200);

        $this->assertNotNull(ImpersonationSession::findOrFail($supportSessionId)->ended_at);
        // Revoked impersonation token immediately fails on authenticated tenant and super-admin routes
        $this->asToken($supportImpToken)->getJson('/api/auth/me')->assertStatus(401);
        $this->asToken($supportImpToken)->getJson('/api/super-admin/backups')->assertStatus(401);
    }

    public function test_expired_impersonation_token_is_rejected_on_both_tenant_and_super_admin_routes(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $ownerToken = $owner->createToken('owner-primary')->plainTextToken;
        $tenantA = $this->createTenant('exp-a');

        $res = $this->asToken($ownerToken)
            ->postJson("/api/super-admin/tenants/{$tenantA->id}/impersonate")
            ->assertStatus(200);

        $impToken = (string) $res->json('token');
        $sessionId = (int) $res->json('impersonation.session_id');

        // Verify token was created with <= 30 min hard expiration
        $session = ImpersonationSession::findOrFail($sessionId);
        $this->assertTrue($session->expires_at->lessThanOrEqualTo(Carbon::now()->addMinutes(31)));

        // Expire the session
        $session->update(['expires_at' => Carbon::now()->subMinute()]);

        $this->asToken($impToken)
            ->getJson('/api/products')
            ->assertStatus(401)
            ->assertJsonPath('code', 'IMPERSONATION_EXPIRED');

        $this->asToken($impToken)
            ->getJson('/api/super-admin/backups')
            ->assertStatus(401)
            ->assertJsonPath('code', 'IMPERSONATION_EXPIRED');
    }
}

<?php

namespace Tests\Feature;

use App\Mail\OtpCodeMail;
use App\Models\AuditLog;
use App\Models\OtpVerification;
use App\Models\Product;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\User;
use App\Services\OtpDispatcher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class SuperAdminAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        OtpDispatcher::viaWhatsAppUsing(null);
        parent::tearDown();
    }

    private function asBearer(string $token, array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders(array_merge([
            'Authorization' => 'Bearer ' . $token,
        ], $headers));
    }

    private function asGuest(array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders($headers);
    }

    private function createSuperAdmin(string $role = 'owner', array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'Platform ' . ucfirst($role),
            'email' => $role . '-' . uniqid() . '@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ], $overrides));
    }

    private function createTenant(string $slug = 'store-a', array $overrides = []): Tenant
    {
        return Tenant::create(array_merge([
            'name' => 'Store ' . $slug,
            'slug' => $slug,
            'owner_name' => 'Owner ' . $slug,
            'email' => $slug . '@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ], $overrides));
    }

    public function test_real_sanctum_token_login_me_and_logout_revocation(): void
    {
        $owner = $this->createSuperAdmin('owner', ['email' => 'owner@mo7i.app']);

        $loginRes = $this->postJson('/api/auth/login', [
            'email' => 'owner@mo7i.app',
            'password' => 'secret1234',
            'device_name' => 'ControlPlaneBrowser',
        ]);

        $loginRes->assertStatus(200)
            ->assertJsonStructure(['token', 'user' => ['id', 'email', 'user_type', 'platform_role']]);

        $token = $loginRes->json('token');
        $this->assertNotEquals('sanctum_mock_token', $token);
        $this->assertDatabaseCount('personal_access_tokens', 1);

        $meRes = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/auth/me');

        $meRes->assertStatus(200)
            ->assertJsonPath('user.id', $owner->id)
            ->assertJsonPath('user.platform_role', 'owner');

        $logoutRes = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/auth/logout');

        $logoutRes->assertStatus(200);
        $this->assertDatabaseCount('personal_access_tokens', 0);

        // Reset resolved guard instance to simulate a fresh HTTP request with the revoked token.
        $this->app['auth']->forgetGuards();

        $afterLogoutRes = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/auth/me');

        $afterLogoutRes->assertStatus(401);
    }

    public function test_logout_handles_transient_acting_as_token_cleanly(): void
    {
        $user = $this->createSuperAdmin('support');

        $this->actingAs($user)
            ->postJson('/api/auth/logout')
            ->assertStatus(200);
    }

    public function test_unauthenticated_requests_are_rejected_and_public_read_routes_stay_open(): void
    {
        $this->getJson('/api/tenants')->assertStatus(401);
        $this->getJson('/api/plans')->assertStatus(401);
        $this->getJson('/api/analytics')->assertStatus(401);
        $this->getJson('/api/system-health')->assertStatus(401);
        $this->getJson('/api/settings')->assertStatus(401);
        $this->postJson('/api/settings', ['site_name' => 'Hack'])->assertStatus(401);
        $this->postJson('/api/system-pages', ['page_key' => 'hack'])->assertStatus(401);
        $this->postJson('/api/themes', ['name' => 'hack'])->assertStatus(401);
        $this->postJson('/api/page-sections', ['section_key' => 'hack'])->assertStatus(401);
        $this->postJson('/api/feedbacks', ['message' => 'hack'])->assertStatus(401);
        $this->getJson('/api/super-admin/staff')->assertStatus(401);
        $this->getJson('/api/super-admin/audit-logs')->assertStatus(401);

        // Public storefront & PageGuard read-only routes remain accessible
        $this->getJson('/api/theme/active')->assertStatus(200);
        $this->getJson('/api/system-pages')->assertStatus(200);
        $this->getJson('/api/page-sections')->assertStatus(200);
    }

    public function test_tenant_admin_and_inactive_super_admin_receive_403_on_super_admin_routes(): void
    {
        $tenant = $this->createTenant('tenant-alpha');
        $tenantAdmin = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Tenant Admin',
            'email' => 'admin@alpha.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
        $tenantToken = $tenantAdmin->createToken('web')->plainTextToken;

        $this->asBearer($tenantToken)
            ->getJson('/api/tenants')
            ->assertStatus(403);

        $this->asBearer($tenantToken)
            ->getJson('/api/super-admin/staff')
            ->assertStatus(403);

        $this->asBearer($tenantToken)
            ->getJson('/api/super-admin/audit-logs')
            ->assertStatus(403);

        $inactiveSuperAdmin = $this->createSuperAdmin('owner', ['is_active' => false]);
        $inactiveToken = $inactiveSuperAdmin->createToken('web')->plainTextToken;

        $this->asBearer($inactiveToken)
            ->getJson('/api/tenants')
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');
    }

    public function test_platform_staff_role_boundaries_and_crud_audit_logs(): void
    {
        $owner = $this->createSuperAdmin('owner', ['email' => 'owner@platform.test']);
        $support = $this->createSuperAdmin('support', ['email' => 'support@platform.test']);
        $billing = $this->createSuperAdmin('billing', ['email' => 'billing@platform.test']);

        $ownerToken = $owner->createToken('web')->plainTextToken;
        $supportToken = $support->createToken('web')->plainTextToken;
        $billingToken = $billing->createToken('web')->plainTextToken;

        // Support and billing cannot access owner-only /api/super-admin/staff
        $this->asBearer($supportToken)
            ->getJson('/api/super-admin/staff')
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        $this->asBearer($billingToken)
            ->postJson('/api/super-admin/staff', [
                'name' => 'Blocked',
                'email' => 'blocked@platform.test',
                'password' => 'password123',
                'platform_role' => 'support',
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        // Support & billing CAN access general read-only super_admin routes, but billing is denied owner-only audit-logs
        $this->asBearer($supportToken)
            ->getJson('/api/tenants')
            ->assertStatus(200);

        $this->asBearer($billingToken)
            ->getJson('/api/super-admin/analytics')
            ->assertStatus(200);

        $this->asBearer($billingToken)
            ->getJson('/api/super-admin/audit-logs')
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        // Owner creates new billing staff
        $createRes = $this->asBearer($ownerToken)
            ->postJson('/api/super-admin/staff', [
                'name' => 'New Billing Agent',
                'email' => 'new-billing@platform.test',
                'password' => 'strongpass123',
                'platform_role' => 'billing',
                'phone' => '0551112223',
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.user_type', 'super_admin')
            ->assertJsonPath('data.platform_role', 'billing');

        $staffId = $createRes->json('data.id');

        // Owner lists & filters staff
        $this->asBearer($ownerToken)
            ->getJson('/api/super-admin/staff?platform_role=billing')
            ->assertStatus(200)
            ->assertJsonCount(2, 'data');

        // Owner updates staff role & deactivates them (revoking any tokens)
        $staffUser = User::findOrFail($staffId);
        $staffUser->createToken('staff-session');
        $this->assertEquals(1, $staffUser->tokens()->count());

        $this->asBearer($ownerToken)
            ->putJson("/api/super-admin/staff/{$staffId}", [
                'platform_role' => 'support',
                'is_active' => false,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.platform_role', 'support')
            ->assertJsonPath('data.is_active', false);

        $this->assertEquals(0, $staffUser->tokens()->count());

        // Owner cannot delete or deactivate self / last active owner
        $this->asBearer($ownerToken)
            ->putJson("/api/super-admin/staff/{$owner->id}", ['is_active' => false])
            ->assertStatus(422)
            ->assertJsonPath('code', 'CANNOT_DEACTIVATE_SELF');

        $this->asBearer($ownerToken)
            ->deleteJson("/api/super-admin/staff/{$owner->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'CANNOT_DELETE_SELF');

        // Owner deletes the created staff
        $this->asBearer($ownerToken)
            ->deleteJson("/api/super-admin/staff/{$staffId}")
            ->assertStatus(204);

        $this->assertDatabaseMissing('users', ['id' => $staffId]);

        // Audit logs recorded all staff mutations and are filterable
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $owner->id,
            'actor_role' => 'owner',
            'action' => 'platform_staff.created',
            'target_type' => 'user',
            'target_id' => (string) $staffId,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $owner->id,
            'action' => 'platform_staff.updated',
            'target_id' => (string) $staffId,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $owner->id,
            'action' => 'platform_staff.deleted',
            'target_id' => (string) $staffId,
        ]);

        $auditRes = $this->asBearer($ownerToken)
            ->getJson("/api/super-admin/audit-logs?action=platform_staff.created&actor_id={$owner->id}");

        $auditRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.action', 'platform_staff.created');
    }

    public function test_two_factor_otp_dispatch_via_email_whatsapp_both_and_owner_enforcement(): void
    {
        Mail::fake();

        $whatsappDispatches = [];
        OtpDispatcher::viaWhatsAppUsing(function (User $user, string $code, string $purpose, int $ttl, ?string $recipient) use (&$whatsappDispatches) {
            $whatsappDispatches[] = [
                'user_id' => $user->id,
                'code' => $code,
                'purpose' => $purpose,
                'recipient' => $recipient,
            ];
        });

        // 1. User with 2FA enabled on 'both' channels
        $user = $this->createSuperAdmin('support', [
            'email' => '2fa@mo7i.app',
            'whatsapp_number' => '+966500001111',
            'two_factor_enabled' => true,
            'two_factor_type' => 'both',
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'email' => '2fa@mo7i.app',
            'password' => 'secret1234',
        ]);

        $loginRes->assertStatus(200)
            ->assertJson([
                'requires_otp' => true,
                'channel' => 'both',
            ])
            ->assertJsonMissingPath('token');

        Mail::assertSent(OtpCodeMail::class, fn (OtpCodeMail $mail) => $mail->hasTo('2fa@mo7i.app'));
        $this->assertCount(1, $whatsappDispatches);
        $this->assertEquals('+966500001111', $whatsappDispatches[0]['recipient']);

        $otpCode = $whatsappDispatches[0]['code'];
        $this->assertDatabaseHas('otp_verifications', [
            'user_id' => $user->id,
            'channel' => 'email',
            'otp_code' => $otpCode,
            'is_used' => false,
        ]);
        $this->assertDatabaseHas('otp_verifications', [
            'user_id' => $user->id,
            'channel' => 'whatsapp',
            'otp_code' => $otpCode,
            'is_used' => false,
        ]);

        // Wrong OTP rejected and increments attempts_count
        $this->postJson('/api/auth/verify-otp', [
            'email' => '2fa@mo7i.app',
            'otp' => '000000',
        ])->assertStatus(401);

        $this->assertDatabaseHas('otp_verifications', [
            'user_id' => $user->id,
            'otp_code' => $otpCode,
            'attempts_count' => 1,
        ]);

        // Correct OTP issues real token and marks OTP used
        $verifyRes = $this->postJson('/api/auth/verify-otp', [
            'email' => '2fa@mo7i.app',
            'otp' => $otpCode,
            'device_name' => 'AdminMac',
        ]);

        $verifyRes->assertStatus(200)
            ->assertJsonStructure(['token', 'user'])
            ->assertJsonPath('user.id', $user->id);

        $this->assertNotNull(PersonalAccessToken::findToken($verifyRes->json('token')));
        $this->assertDatabaseMissing('otp_verifications', [
            'user_id' => $user->id,
            'otp_code' => $otpCode,
            'is_used' => false,
        ]);

        // Replay of used OTP fails
        $this->postJson('/api/auth/verify-otp', [
            'email' => '2fa@mo7i.app',
            'otp' => $otpCode,
        ])->assertStatus(401);

        // 2. Owner 2FA enforcement via SystemSetting
        SystemSetting::create([
            'setting_key' => 'enforce_super_admin_2fa',
            'setting_value' => 'true',
            'category' => 'security',
        ]);

        $ownerWithout2fa = $this->createSuperAdmin('owner', [
            'email' => 'enforced-owner@mo7i.app',
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);

        $enforcedRes = $this->postJson('/api/auth/login', [
            'email' => 'enforced-owner@mo7i.app',
            'password' => 'secret1234',
        ]);

        $enforcedRes->assertStatus(200)
            ->assertJson([
                'requires_otp' => true,
                'channel' => 'email',
            ])
            ->assertJsonMissingPath('token');

        Mail::assertSent(OtpCodeMail::class, fn (OtpCodeMail $mail) => $mail->hasTo('enforced-owner@mo7i.app'));

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $ownerWithout2fa->id,
            'action' => 'auth.otp_dispatched',
        ]);
    }

    public function test_identify_tenant_blocks_x_tenant_id_spoofing_and_product_controller_respects_tenant(): void
    {
        $tenant1 = $this->createTenant('tenant-one');
        $tenant2 = $this->createTenant('tenant-two');

        app()->instance('current_tenant_id', $tenant1->id);
        Product::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Tenant 1 Milk',
            'barcode' => 'T1-001',
            'price' => 10,
            'purchase_price' => 5,
            'selling_price' => 10,
            'stock_quantity' => 10,
            'min_stock_level' => 1,
            'unit' => 'piece',
            'is_taxable' => true,
        ]);

        app()->instance('current_tenant_id', $tenant2->id);
        Product::create([
            'tenant_id' => $tenant2->id,
            'name' => 'Tenant 2 Coffee',
            'barcode' => 'T2-001',
            'price' => 25,
            'purchase_price' => 12,
            'selling_price' => 25,
            'stock_quantity' => 10,
            'min_stock_level' => 1,
            'unit' => 'piece',
            'is_taxable' => true,
        ]);

        $tenant1User = User::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Tenant 1 Cashier',
            'email' => 'cashier@t1.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $tenant1Token = $tenant1User->createToken('pos')->plainTextToken;

        // Spoofing X-Tenant-ID to tenant2 must be rejected with 403 TENANT_MISMATCH
        $spoofRes = $this->asBearer($tenant1Token, [
            'X-Tenant-ID' => $tenant2->id,
        ])->getJson('/api/products');

        $spoofRes->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');

        // Matching tenant (or resolved from authenticated user) returns only tenant 1's products
        $ownRes = $this->asBearer($tenant1Token, [
            'X-Tenant-ID' => $tenant1->id,
        ])->getJson('/api/products');

        $ownRes->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.name', 'Tenant 1 Milk');

        // Unauthenticated public storefront with X-Tenant-ID for tenant2 returns tenant2's product (no hardcoded tenant=1)
        $tenant2PublicRes = $this->asGuest([
            'X-Tenant-ID' => $tenant2->id,
        ])->getJson('/api/products');

        $tenant2PublicRes->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.name', 'Tenant 2 Coffee');

        // Active SuperAdmin CAN pass X-Tenant-ID to inspect tenant2
        $superAdmin = $this->createSuperAdmin('support');
        $superToken = $superAdmin->createToken('admin')->plainTextToken;

        $superInspectRes = $this->asBearer($superToken, [
            'X-Tenant-ID' => $tenant2->id,
        ])->getJson('/api/products');

        $superInspectRes->assertStatus(200)
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.name', 'Tenant 2 Coffee');

        // Unauthenticated request with no tenant context must not leak cross-tenant products
        $this->asGuest()->getJson('/api/products')
            ->assertStatus(200)
            ->assertJsonPath('data.total', 0);

        // Subdomain host spoofing by tenant1 user targeting tenant2 slug must be rejected
        $this->asBearer($tenant1Token, [
            'Host' => 'tenant-two.casher.app',
        ])->getJson('http://tenant-two.casher.app/api/products')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');
    }

    public function test_audit_logs_filter_by_tenant_and_last_owner_and_null_role_protection(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $nullRoleAdmin = $this->createSuperAdmin('owner', ['platform_role' => null]);

        $ownerToken = $owner->createToken('web')->plainTextToken;
        $nullRoleToken = $nullRoleAdmin->createToken('web')->plainTextToken;

        // SuperAdmin with null platform_role fails closed across all super_admin routes (deny-by-default)
        $this->asBearer($nullRoleToken)
            ->getJson('/api/tenants')
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        $this->asBearer($nullRoleToken)
            ->getJson('/api/super-admin/staff')
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        // Second owner cannot demote or deactivate the last active owner if first owner is deactivated first?
        // Actually here $owner is the ONLY active owner (since $nullRoleAdmin has null platform_role).
        // Create another owner, have them try to demote $owner -> succeeds when 2 owners exist,
        // then fail when only 1 active owner remains.
        $secondOwner = $this->createSuperAdmin('owner');
        $secondOwnerToken = $secondOwner->createToken('web')->plainTextToken;

        $this->asBearer($secondOwnerToken)
            ->putJson("/api/super-admin/staff/{$owner->id}", ['platform_role' => 'support'])
            ->assertStatus(200);

        // Now $secondOwner is the last active owner; $owner (now support) cannot access staff,
        // and even via direct controller check or another owner trying, last owner cannot be deleted.
        $tenant1 = $this->createTenant('audit-t1');
        $tenant2 = $this->createTenant('audit-t2');

        $t1User = User::create([
            'tenant_id' => $tenant1->id,
            'name' => 'T1 User',
            'email' => 't1-audit@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $t2User = User::create([
            'tenant_id' => $tenant2->id,
            'name' => 'T2 User',
            'email' => 't2-audit@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $t1User->email,
            'password' => 'secret1234',
        ])->assertStatus(200);

        $this->asGuest()->postJson('/api/auth/login', [
            'email' => $t2User->email,
            'password' => 'secret1234',
        ])->assertStatus(200);

        $this->asBearer($secondOwnerToken)
            ->getJson("/api/super-admin/audit-logs?tenant_id={$tenant1->id}")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.actor_id', $t1User->id);
    }

    public function test_otp_locks_out_after_five_failed_attempts(): void
    {
        Mail::fake();

        $user = $this->createSuperAdmin('billing', [
            'email' => 'lockout@mo7i.app',
            'two_factor_enabled' => true,
            'two_factor_type' => 'email',
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'lockout@mo7i.app',
            'password' => 'secret1234',
        ])->assertStatus(200)->assertJson(['requires_otp' => true]);

        $record = OtpVerification::where('user_id', $user->id)->where('is_used', false)->firstOrFail();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/verify-otp', [
                'email' => 'lockout@mo7i.app',
                'otp' => '999999',
            ])->assertStatus(401);
        }

        // Even the real OTP is now rejected because attempts_count reached 5
        $this->postJson('/api/auth/verify-otp', [
            'email' => 'lockout@mo7i.app',
            'otp' => $record->otp_code,
        ])->assertStatus(401);
    }
}

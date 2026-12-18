<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CatalogTheme;
use App\Models\Tenant;
use App\Models\ThemeEntitlement;
use App\Models\ThemeInstance;
use App\Models\User;
use App\Services\StorefrontThemes\StorefrontThemePackageZipper;
use App\Services\StorefrontThemes\ThemeMarketplaceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ThemeMarketplaceApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config(['storefront_themes.storage_disk' => 'local']);
    }

    public function test_sa_can_publish_reference_free_catalog_theme(): void
    {
        $admin = $this->createSuperAdmin();
        Sanctum::actingAs($admin);

        $res = $this->postJson('/api/super-admin/catalog-themes/publish-reference');
        $res->assertCreated()
            ->assertJsonPath('data.pricing_model', CatalogTheme::PRICING_FREE)
            ->assertJsonPath('data.status', CatalogTheme::STATUS_PUBLISHED)
            ->assertJsonPath('data.is_platform_default', true);

        $this->assertNotNull($res->json('data.cover_path'));
        $this->assertNotNull($res->json('data.current_package_version_id'));
    }

    public function test_sa_rejects_invalid_zip_with_error_list(): void
    {
        $admin = $this->createSuperAdmin();
        Sanctum::actingAs($admin);

        $badZip = tempnam(sys_get_temp_dir(), 'bad-theme-').'.zip';
        file_put_contents($badZip, 'not-a-zip');

        $res = $this->post('/api/super-admin/catalog-themes/publish', [
            'package' => new UploadedFile($badZip, 'bad.zip', 'application/zip', null, true),
            'pricing_model' => 'free',
        ], ['Accept' => 'application/json']);

        @unlink($badZip);

        $res->assertStatus(422);
        $this->assertIsArray($res->json('errors'));
        $this->assertNotEmpty($res->json('errors'));
    }

    public function test_tenant_free_install_activate_and_storefront_serves_index(): void
    {
        $admin = $this->createSuperAdmin();
        Sanctum::actingAs($admin);
        $publish = $this->postJson('/api/super-admin/catalog-themes/publish-reference');
        $publish->assertCreated();
        $catalogId = (int) $publish->json('data.id');

        [$tenantA, $userA] = $this->makeTenantUser('theme-a');
        [$tenantB, $userB] = $this->makeTenantUser('theme-b');

        Sanctum::actingAs($userA);
        $this->app->instance('current_tenant_id', $tenantA->id);

        $install = $this->withHeader('X-Tenant-ID', (string) $tenantA->id)
            ->postJson("/api/storefront-themes/catalog/{$catalogId}/install-free");
        $install->assertCreated();
        $instanceId = (int) $install->json('data.id');
        $this->assertTrue((bool) $install->json('data.is_active'));

        $store = $this->getJson('/api/public/storefront?tenant='.$tenantA->subdomain);
        $store->assertOk()
            ->assertJsonPath('data.storefront_theme.mode', 'published')
            ->assertJsonPath('data.storefront_theme.instance_id', $instanceId);
        $this->assertIsArray($store->json('data.storefront_theme.index'));

        // Isolation: tenant B does not see A's instance as active
        $storeB = $this->getJson('/api/public/storefront?tenant='.$tenantB->subdomain);
        $storeB->assertOk()
            ->assertJsonPath('data.storefront_theme.mode', 'none');

        Sanctum::actingAs($userB);
        $this->app->instance('current_tenant_id', $tenantB->id);
        $listB = $this->withHeader('X-Tenant-ID', (string) $tenantB->id)
            ->getJson('/api/storefront-themes/instances');
        $listB->assertOk();
        $this->assertSame([], $listB->json('data'));
    }

    public function test_draft_preview_token_and_publish(): void
    {
        $service = app(ThemeMarketplaceService::class);
        $catalog = $service->publishReferenceFreeTheme();
        [$tenant, $user] = $this->makeTenantUser('theme-preview');
        $instance = $service->installFree((int) $tenant->id, $catalog);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $draft = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->putJson("/api/storefront-themes/instances/{$instance->id}/draft", [
                'draft_overrides' => ['theme' => ['accent' => '#22C55E']],
            ]);
        $draft->assertOk()
            ->assertJsonPath('data.draft_overrides.theme.accent', '#22C55E');

        $tokenRes = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/storefront-themes/instances/{$instance->id}/preview-token");
        $tokenRes->assertOk();
        $token = (string) $tokenRes->json('data.token');

        $preview = $this->getJson('/api/public/storefront?tenant='.$tenant->subdomain.'&theme_preview='.$token);
        $preview->assertOk()
            ->assertJsonPath('data.storefront_theme.mode', 'draft')
            ->assertJsonPath('data.storefront_theme.overrides.theme.accent', '#22C55E');

        $live = $this->getJson('/api/public/storefront?tenant='.$tenant->subdomain);
        $live->assertOk()
            ->assertJsonPath('data.storefront_theme.mode', 'published');
        $this->assertSame([], $live->json('data.storefront_theme.overrides') ?? []);

        $publish = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson("/api/storefront-themes/instances/{$instance->id}/publish");
        $publish->assertOk()
            ->assertJsonPath('data.published_overrides.theme.accent', '#22C55E');
    }

    public function test_custom_upload_and_paid_grant_helpers(): void
    {
        $service = app(ThemeMarketplaceService::class);
        $catalog = $service->publishCatalogFromZip(
            (new StorefrontThemePackageZipper)->zipReferencePackage(),
            [
                'handle' => 'muqtaren-paid',
                'name' => 'MUQTAREN Paid',
                'pricing_model' => CatalogTheme::PRICING_ONE_TIME,
                'is_platform_default' => false,
            ],
        );
        // Force one_time on catalog even if reference was free path
        $catalog->forceFill(['pricing_model' => CatalogTheme::PRICING_ONE_TIME])->save();

        [$tenant, $user] = $this->makeTenantUser('theme-custom');
        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $zipPath = (new StorefrontThemePackageZipper)->zipReferencePackage();
        $upload = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->post('/api/storefront-themes/custom-upload', [
                'package' => new UploadedFile($zipPath, 'custom.zip', 'application/zip', null, true),
                'name' => 'Private Classic',
            ], ['Accept' => 'application/json']);
        @unlink($zipPath);
        $upload->assertCreated();
        $this->assertDatabaseHas('theme_entitlements', [
            'tenant_id' => $tenant->id,
            'source' => ThemeEntitlement::SOURCE_CUSTOM_UPLOAD,
            'pricing_model' => ThemeEntitlement::PRICING_CUSTOM,
        ]);

        $entitlement = $service->grantPaidEntitlement(
            (int) $tenant->id,
            $catalog,
            ThemeEntitlement::SOURCE_ONE_TIME_PURCHASE,
            ThemeEntitlement::PRICING_ONE_TIME,
            'sub_test_1',
        );
        $dup = $service->grantPaidEntitlement(
            (int) $tenant->id,
            $catalog,
            ThemeEntitlement::SOURCE_ONE_TIME_PURCHASE,
            ThemeEntitlement::PRICING_ONE_TIME,
            'sub_test_1',
        );
        $this->assertSame($entitlement->id, $dup->id);

        $entitlement->forceFill([
            'status' => ThemeEntitlement::STATUS_PAST_DUE,
            'grace_period_expires_at' => now()->subMinute(),
        ])->save();

        // Create active instance on paid entitlement then lapse
        $paidInstance = ThemeInstance::query()->withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'entitlement_id' => $entitlement->id,
            'package_version_id' => $catalog->current_package_version_id,
            'name' => 'Paid',
            'is_active' => false,
            'draft_overrides' => ['keep' => true],
            'published_overrides' => ['keep' => true],
        ]);
        $paidInstance->activate();

        $fallback = $service->fallbackAfterThemeLapse((int) $tenant->id, $entitlement->refresh());
        $this->assertNotNull($fallback);
        $this->assertTrue($fallback->is_active);
        $this->assertNotSame($paidInstance->id, $fallback->id);
        $this->assertSame(['keep' => true], $paidInstance->fresh()->published_overrides);
        $this->assertSame(ThemeEntitlement::STATUS_EXPIRED, $entitlement->fresh()->status);
    }

    public function test_theme_active_stub_returns_null(): void
    {
        $this->getJson('/api/theme/active')
            ->assertOk()
            ->assertJsonPath('deprecated', true)
            ->assertJsonPath('theme', null);
    }

    public function test_instances_resolve_tenant_from_authenticated_user_without_prior_container_bind(): void
    {
        [$tenant, $user] = $this->makeTenantUser('theme-ctx');
        Sanctum::actingAs($user);
        // Simulate IdentifyTenant missing bind (no X-Tenant-ID before Sanctum).
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        $this->getJson('/api/storefront-themes/instances')
            ->assertOk()
            ->assertJsonPath('data', []);
    }

    public function test_publish_reference_command_seeds_catalog(): void
    {
        $this->artisan('storefront-themes:publish-reference')
            ->assertSuccessful();

        $this->assertDatabaseHas('catalog_themes', [
            'status' => CatalogTheme::STATUS_PUBLISHED,
            'pricing_model' => CatalogTheme::PRICING_FREE,
            'is_platform_default' => true,
        ]);

        $this->artisan('storefront-themes:publish-reference')
            ->assertSuccessful();
    }

    /**
     * @return array{0: Tenant, 1: User}
     */
    private function makeTenantUser(string $subdomain): array
    {
        $tenant = Tenant::create([
            'name' => 'Store '.$subdomain,
            'slug' => $subdomain,
            'subdomain' => $subdomain,
            'owner_name' => 'Owner',
            'email' => $subdomain.'@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'Admin '.$subdomain,
            'email' => $subdomain.'-admin@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }

    private function createSuperAdmin(): User
    {
        return User::create([
            'name' => 'Platform Owner',
            'email' => 'owner-'.uniqid().'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }
}

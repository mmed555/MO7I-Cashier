<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CatalogTheme;
use App\Models\Tenant;
use App\Models\ThemeEntitlement;
use App\Models\ThemeInstance;
use App\Models\ThemePackageVersion;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ThemeMarketplaceSchemaTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;

    private Tenant $tenantB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenantA = $this->makeTenant('Theme Store A', 'theme-store-a', 'a@theme.test');
        $this->tenantB = $this->makeTenant('Theme Store B', 'theme-store-b', 'b@theme.test');
    }

    public function test_catalog_theme_and_package_version_can_be_created_and_read(): void
    {
        $catalog = CatalogTheme::factory()->published()->free()->create([
            'handle' => 'muqtaren-dawn',
            'name' => 'MUQTAREN Dawn',
            'cover_path' => 'storefront-themes/covers/dawn.webp',
        ]);

        $versionHash = hash('sha256', 'dawn-1.0.0');
        $package = ThemePackageVersion::factory()->forCatalog($catalog)->create([
            'version' => '1.0.0',
            'version_hash' => $versionHash,
            'storage_path' => ThemePackageVersion::buildStoragePath($catalog->id, $versionHash),
            'manifest_json' => [
                'schema_version' => 1,
                'name' => 'MUQTAREN Dawn',
                'handle' => 'muqtaren-dawn',
                'version' => '1.0.0',
                'author' => 'MUQTAREN',
                'rtl' => true,
                'templates' => ['index'],
            ],
        ]);

        $catalog->update(['current_package_version_id' => $package->id]);

        $this->assertDatabaseHas('catalog_themes', [
            'id' => $catalog->id,
            'handle' => 'muqtaren-dawn',
            'pricing_model' => CatalogTheme::PRICING_FREE,
            'status' => CatalogTheme::STATUS_PUBLISHED,
            'cover_path' => 'storefront-themes/covers/dawn.webp',
            'current_package_version_id' => $package->id,
        ]);

        $this->assertDatabaseHas('theme_package_versions', [
            'id' => $package->id,
            'catalog_theme_id' => $catalog->id,
            'version' => '1.0.0',
            'version_hash' => $versionHash,
            'storage_path' => "storefront-themes/{$catalog->id}/{$versionHash}/",
            'is_immutable' => true,
        ]);

        $reloaded = CatalogTheme::with('currentPackageVersion')->findOrFail($catalog->id);
        $this->assertTrue($reloaded->requiresCoverForPublish());
        $this->assertSame($package->id, $reloaded->currentPackageVersion->id);
        $this->assertSame('1.0.0', $reloaded->currentPackageVersion->manifest_json['version']);
    }

    public function test_entitlement_and_instance_create_read_with_draft_and_published_overrides(): void
    {
        [$catalog, $package] = $this->seedCatalogPackage();

        app()->instance('current_tenant_id', $this->tenantA->id);

        $entitlement = ThemeEntitlement::factory()
            ->forTenant($this->tenantA)
            ->freeInstall($catalog)
            ->create([
                'package_version_id' => $package->id,
            ]);

        $instance = ThemeInstance::factory()->create([
            'tenant_id' => $this->tenantA->id,
            'entitlement_id' => $entitlement->id,
            'package_version_id' => $package->id,
            'name' => 'Dawn — Main',
            'draft_overrides' => [
                'settings' => ['announcement' => 'مسودة'],
                'templates' => ['index' => [['id' => 'hero', 'type' => 'hero', 'disabled' => false]]],
            ],
            'published_overrides' => [
                'settings' => ['announcement' => 'منشور'],
                'templates' => [],
            ],
        ]);

        $this->assertDatabaseHas('theme_entitlements', [
            'id' => $entitlement->id,
            'tenant_id' => $this->tenantA->id,
            'catalog_theme_id' => $catalog->id,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
            'pricing_model' => ThemeEntitlement::PRICING_FREE,
        ]);

        $found = ThemeInstance::findOrFail($instance->id);
        $this->assertSame('مسودة', $found->draft_overrides['settings']['announcement']);
        $this->assertSame('منشور', $found->published_overrides['settings']['announcement']);

        $found->publishDraft();
        $this->assertSame('مسودة', $found->fresh()->published_overrides['settings']['announcement']);
        $this->assertTrue($entitlement->allowsNewInstances());
    }

    public function test_tenant_scope_isolates_entitlements_and_instances(): void
    {
        [$catalog, $package] = $this->seedCatalogPackage();

        app()->instance('current_tenant_id', $this->tenantA->id);
        $entitlementA = ThemeEntitlement::factory()
            ->forTenant($this->tenantA)
            ->freeInstall($catalog)
            ->create(['package_version_id' => $package->id]);
        ThemeInstance::factory()->create([
            'tenant_id' => $this->tenantA->id,
            'entitlement_id' => $entitlementA->id,
            'package_version_id' => $package->id,
            'name' => 'A Instance',
        ]);

        app()->instance('current_tenant_id', $this->tenantB->id);
        $entitlementB = ThemeEntitlement::factory()
            ->forTenant($this->tenantB)
            ->freeInstall($catalog)
            ->create(['package_version_id' => $package->id]);
        ThemeInstance::factory()->create([
            'tenant_id' => $this->tenantB->id,
            'entitlement_id' => $entitlementB->id,
            'package_version_id' => $package->id,
            'name' => 'B Instance',
        ]);

        $instanceBId = ThemeInstance::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->value('id');
        $this->assertNotNull($instanceBId);

        app()->instance('current_tenant_id', $this->tenantA->id);
        $this->assertCount(1, ThemeEntitlement::all());
        $this->assertCount(1, ThemeInstance::all());
        $this->assertSame('A Instance', ThemeInstance::first()->name);
        $this->assertNull(ThemeInstance::find($instanceBId));

        app()->instance('current_tenant_id', $this->tenantB->id);
        $this->assertCount(1, ThemeEntitlement::all());
        $this->assertCount(1, ThemeInstance::all());
        $this->assertSame('B Instance', ThemeInstance::first()->name);
    }

    public function test_custom_package_versions_are_isolated_per_tenant(): void
    {
        $hashA = hash('sha256', 'custom-a');
        $hashB = hash('sha256', 'custom-b');

        ThemePackageVersion::withoutGlobalScope('tenant_custom_packages')->create([
            'catalog_theme_id' => null,
            'tenant_id' => $this->tenantA->id,
            'version' => '1.0.0',
            'version_hash' => $hashA,
            'storage_path' => ThemePackageVersion::buildStoragePath(null, $hashA, $this->tenantA->id),
            'manifest_json' => ['name' => 'Custom A'],
            'is_immutable' => true,
        ]);

        ThemePackageVersion::withoutGlobalScope('tenant_custom_packages')->create([
            'catalog_theme_id' => null,
            'tenant_id' => $this->tenantB->id,
            'version' => '1.0.0',
            'version_hash' => $hashB,
            'storage_path' => ThemePackageVersion::buildStoragePath(null, $hashB, $this->tenantB->id),
            'manifest_json' => ['name' => 'Custom B'],
            'is_immutable' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenantA->id);
        $visibleA = ThemePackageVersion::query()->whereNotNull('tenant_id')->get();
        $this->assertCount(1, $visibleA);
        $this->assertSame('Custom A', $visibleA->first()->manifest_json['name']);

        app()->instance('current_tenant_id', $this->tenantB->id);
        $visibleB = ThemePackageVersion::query()->whereNotNull('tenant_id')->get();
        $this->assertCount(1, $visibleB);
        $this->assertSame('Custom B', $visibleB->first()->manifest_json['name']);
    }

    public function test_activate_enforces_exactly_one_active_instance_per_tenant(): void
    {
        [$catalog, $package] = $this->seedCatalogPackage();

        app()->instance('current_tenant_id', $this->tenantA->id);

        $entitlement = ThemeEntitlement::factory()
            ->forTenant($this->tenantA)
            ->freeInstall($catalog)
            ->create(['package_version_id' => $package->id]);

        $first = ThemeInstance::factory()->create([
            'tenant_id' => $this->tenantA->id,
            'entitlement_id' => $entitlement->id,
            'package_version_id' => $package->id,
            'name' => 'First',
        ]);
        $second = ThemeInstance::factory()->create([
            'tenant_id' => $this->tenantA->id,
            'entitlement_id' => $entitlement->id,
            'package_version_id' => $package->id,
            'name' => 'Second',
        ]);

        $first->activate();
        $this->assertTrue($first->fresh()->is_active);
        $this->assertFalse($second->fresh()->is_active);
        $this->assertSame($first->id, ThemeInstance::activeForTenant($this->tenantA->id)?->id);

        $second->activate();
        $this->assertFalse($first->fresh()->is_active);
        $this->assertTrue($second->fresh()->is_active);
        $this->assertSame($second->id, ThemeInstance::activeForTenant($this->tenantA->id)?->id);

        $this->assertSame(
            1,
            ThemeInstance::withoutGlobalScopes()
                ->where('tenant_id', $this->tenantA->id)
                ->where('is_active', true)
                ->count()
        );
    }

    public function test_db_unique_constraint_rejects_two_active_instances_for_same_tenant(): void
    {
        [$catalog, $package] = $this->seedCatalogPackage();

        app()->instance('current_tenant_id', $this->tenantA->id);

        $entitlement = ThemeEntitlement::factory()
            ->forTenant($this->tenantA)
            ->freeInstall($catalog)
            ->create(['package_version_id' => $package->id]);

        ThemeInstance::factory()->active()->create([
            'tenant_id' => $this->tenantA->id,
            'entitlement_id' => $entitlement->id,
            'package_version_id' => $package->id,
            'name' => 'Already Active',
            'active_tenant_key' => $this->tenantA->id,
        ]);

        $this->expectException(QueryException::class);

        // Bypass model saving hooks; still trip DB unique (partial index or active_tenant_key).
        ThemeInstance::withoutEvents(function () use ($entitlement, $package): void {
            ThemeInstance::query()->getModel()->newQueryWithoutScopes()->create([
                'tenant_id' => $this->tenantA->id,
                'entitlement_id' => $entitlement->id,
                'package_version_id' => $package->id,
                'name' => 'Second Active',
                'is_active' => true,
                'active_tenant_key' => $this->tenantA->id,
                'draft_overrides' => [],
                'published_overrides' => [],
                'activated_at' => now(),
            ]);
        });
    }

    /**
     * @return array{0: CatalogTheme, 1: ThemePackageVersion}
     */
    private function seedCatalogPackage(): array
    {
        $catalog = CatalogTheme::factory()->published()->free()->create([
            'handle' => 'muqtaren-ref-'.uniqid(),
            'cover_path' => 'storefront-themes/covers/ref.webp',
        ]);

        $versionHash = hash('sha256', 'ref-'.$catalog->id);
        $package = ThemePackageVersion::factory()->forCatalog($catalog)->create([
            'version' => '1.0.0',
            'version_hash' => $versionHash,
            'storage_path' => ThemePackageVersion::buildStoragePath($catalog->id, $versionHash),
        ]);

        $catalog->update(['current_package_version_id' => $package->id]);

        return [$catalog, $package];
    }

    private function makeTenant(string $name, string $slug, string $email): Tenant
    {
        return Tenant::create([
            'name' => $name,
            'slug' => $slug,
            'owner_name' => 'Owner',
            'email' => $email,
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);
    }
}

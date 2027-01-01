<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\CatalogTheme;
use App\Models\Tenant;
use App\Models\ThemePackageVersion;
use App\Services\StorefrontThemes\StorefrontThemePackageStorage;
use App\Services\StorefrontThemes\StorefrontThemePackageZipper;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Tests\TestCase;

final class ThemePackageIsolationTest extends TestCase
{
    use RefreshDatabase;

    private string $tempZip;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        config(['storefront_themes.storage_disk' => 'local']);

        $referenceRoot = dirname(__DIR__, 4).'/resources/storefront-themes/muqtaren-classic';
        $this->assertDirectoryExists($referenceRoot);

        $target = tempnam(sys_get_temp_dir(), 'mo7i_iso_zip_');
        $this->assertNotFalse($target);
        $this->tempZip = $target.'.zip';
        @unlink($target);

        (new StorefrontThemePackageZipper)->zipReferencePackage($this->tempZip, $referenceRoot);
    }

    protected function tearDown(): void
    {
        if (isset($this->tempZip) && is_file($this->tempZip)) {
            @unlink($this->tempZip);
        }

        parent::tearDown();
    }

    public function test_identical_zip_uploaded_by_two_tenants_and_catalog_remain_isolated(): void
    {
        $tenantA = $this->makeTenant('Store Alpha', 'store-alpha', 'alpha@test.local');
        $tenantB = $this->makeTenant('Store Beta', 'store-beta', 'beta@test.local');
        $catalog = CatalogTheme::factory()->published()->free()->create([
            'handle' => 'shared-pkg-catalog',
            'name' => 'Shared Catalog Theme',
        ]);

        $storage = new StorefrontThemePackageStorage;

        $resCatalog = $storage->storeCatalogPackage($catalog, $this->tempZip, ['require_preview_cover' => true]);
        $this->assertArrayHasKey('version', $resCatalog);
        /** @var ThemePackageVersion $catalogPkg */
        $catalogPkg = $resCatalog['version'];

        $resA = $storage->storeCustomPackage($tenantA->id, $this->tempZip, ['require_preview_cover' => false]);
        $this->assertArrayHasKey('version', $resA);
        /** @var ThemePackageVersion $pkgA */
        $pkgA = $resA['version'];

        $resB = $storage->storeCustomPackage($tenantB->id, $this->tempZip, ['require_preview_cover' => false]);
        $this->assertArrayHasKey('version', $resB);
        /** @var ThemePackageVersion $pkgB */
        $pkgB = $resB['version'];

        // All three records must share the same SHA-256 hash yet remain completely distinct rows & paths.
        $expectedHash = hash_file('sha256', $this->tempZip);
        $this->assertSame($expectedHash, $catalogPkg->version_hash);
        $this->assertSame($expectedHash, $pkgA->version_hash);
        $this->assertSame($expectedHash, $pkgB->version_hash);

        $this->assertCount(3, ThemePackageVersion::query()->withoutGlobalScopes()->get());
        $this->assertNotSame($catalogPkg->id, $pkgA->id);
        $this->assertNotSame($catalogPkg->id, $pkgB->id);
        $this->assertNotSame($pkgA->id, $pkgB->id);

        $catalogFresh = ThemePackageVersion::query()->withoutGlobalScopes()->findOrFail($catalogPkg->id);
        $this->assertSame($catalog->id, (int) $catalogFresh->catalog_theme_id);
        $this->assertNull($catalogFresh->tenant_id);
        $this->assertSame("storefront-themes/{$catalog->id}/{$expectedHash}/", $catalogFresh->storage_path);

        $pkgAFresh = ThemePackageVersion::query()->withoutGlobalScopes()->findOrFail($pkgA->id);
        $this->assertNull($pkgAFresh->catalog_theme_id);
        $this->assertSame($tenantA->id, (int) $pkgAFresh->tenant_id);
        $this->assertSame("storefront-themes/custom/{$tenantA->id}/{$expectedHash}/", $pkgAFresh->storage_path);

        $pkgBFresh = ThemePackageVersion::query()->withoutGlobalScopes()->findOrFail($pkgB->id);
        $this->assertNull($pkgBFresh->catalog_theme_id);
        $this->assertSame($tenantB->id, (int) $pkgBFresh->tenant_id);
        $this->assertSame("storefront-themes/custom/{$tenantB->id}/{$expectedHash}/", $pkgBFresh->storage_path);

        // Tenant A global scope sees catalog + Tenant A only, never Tenant B.
        app()->instance('current_tenant_id', $tenantA->id);
        $visibleToA = ThemePackageVersion::query()->pluck('id')->all();
        $this->assertContains($catalogPkg->id, $visibleToA);
        $this->assertContains($pkgA->id, $visibleToA);
        $this->assertNotContains($pkgB->id, $visibleToA);
    }

    public function test_same_tenant_reupload_is_idempotent_without_affecting_other_tenants(): void
    {
        $tenantA = $this->makeTenant('Store One', 'store-one', 'one@test.local');
        $tenantB = $this->makeTenant('Store Two', 'store-two', 'two@test.local');

        $storage = new StorefrontThemePackageStorage;
        $firstA = $storage->storeCustomPackage($tenantA->id, $this->tempZip)['version'];
        $firstB = $storage->storeCustomPackage($tenantB->id, $this->tempZip)['version'];
        $secondA = $storage->storeCustomPackage($tenantA->id, $this->tempZip)['version'];

        $this->assertSame($firstA->id, $secondA->id);
        $this->assertNotSame($firstA->id, $firstB->id);
        $this->assertCount(2, ThemePackageVersion::query()->withoutGlobalScopes()->get());
        $this->assertSame($tenantB->id, (int) $firstB->fresh()->tenant_id);
    }

    public function test_invalid_tenant_id_is_rejected_for_custom_package_upload(): void
    {
        $storage = new StorefrontThemePackageStorage;

        $this->expectException(InvalidArgumentException::class);
        $storage->storeCustomPackage(0, $this->tempZip);
    }

    public function test_db_unique_index_prevents_duplicate_hash_for_same_tenant(): void
    {
        $tenant = $this->makeTenant('Dup Store', 'dup-store', 'dup@test.local');
        $hash = hash('sha256', 'same-hash-same-tenant');

        ThemePackageVersion::query()->withoutGlobalScopes()->create([
            'catalog_theme_id' => null,
            'tenant_id' => $tenant->id,
            'version' => '1.0.0',
            'version_hash' => $hash,
            'storage_path' => ThemePackageVersion::buildStoragePath(null, $hash, $tenant->id),
            'manifest_json' => ['name' => 'First'],
            'is_immutable' => true,
        ]);

        $this->expectException(QueryException::class);

        ThemePackageVersion::query()->withoutGlobalScopes()->create([
            'catalog_theme_id' => null,
            'tenant_id' => $tenant->id,
            'version' => '1.0.1',
            'version_hash' => $hash,
            'storage_path' => ThemePackageVersion::buildStoragePath(null, $hash, $tenant->id),
            'manifest_json' => ['name' => 'Second'],
            'is_immutable' => true,
        ]);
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

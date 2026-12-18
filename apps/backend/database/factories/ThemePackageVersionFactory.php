<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\CatalogTheme;
use App\Models\ThemePackageVersion;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ThemePackageVersion>
 */
class ThemePackageVersionFactory extends Factory
{
    protected $model = ThemePackageVersion::class;

    public function definition(): array
    {
        $versionHash = hash('sha256', Str::uuid()->toString());

        return [
            'catalog_theme_id' => CatalogTheme::factory(),
            'tenant_id' => null,
            'version' => '1.0.0',
            'version_hash' => $versionHash,
            'storage_path' => ThemePackageVersion::buildStoragePath(0, $versionHash),
            'manifest_json' => [
                'schema_version' => 1,
                'name' => 'Demo Theme',
                'handle' => 'demo-theme',
                'version' => '1.0.0',
                'author' => 'MUQTAREN',
                'rtl' => true,
                'templates' => ['index'],
            ],
            'package_bytes' => 1024,
            'is_immutable' => true,
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (ThemePackageVersion $version): void {
            if ($version->catalog_theme_id) {
                $version->storage_path = ThemePackageVersion::buildStoragePath(
                    (int) $version->catalog_theme_id,
                    $version->version_hash,
                    $version->tenant_id ? (int) $version->tenant_id : null,
                );
            }
        })->afterCreating(function (ThemePackageVersion $version): void {
            $expected = ThemePackageVersion::buildStoragePath(
                $version->catalog_theme_id ? (int) $version->catalog_theme_id : null,
                $version->version_hash,
                $version->tenant_id ? (int) $version->tenant_id : null,
            );

            if ($version->storage_path !== $expected) {
                $version->forceFill(['storage_path' => $expected])->saveQuietly();
            }
        });
    }

    public function forCatalog(CatalogTheme $theme): static
    {
        return $this->state(fn (): array => [
            'catalog_theme_id' => $theme->id,
            'tenant_id' => null,
        ]);
    }

    public function customUpload(int $tenantId): static
    {
        return $this->state(function () use ($tenantId): array {
            $versionHash = hash('sha256', Str::uuid()->toString());

            return [
                'catalog_theme_id' => null,
                'tenant_id' => $tenantId,
                'version_hash' => $versionHash,
                'storage_path' => ThemePackageVersion::buildStoragePath(null, $versionHash, $tenantId),
            ];
        });
    }
}

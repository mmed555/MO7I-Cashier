<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use App\Models\CatalogTheme;
use App\Models\ThemePackageVersion;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use ZipArchive;

/**
 * Validates a zip, extracts it immutably under storefront-themes/{id}/{hash}/, and persists ThemePackageVersion.
 */
final class StorefrontThemePackageStorage
{
    public function __construct(
        private readonly StorefrontThemePackageValidator $validator = new StorefrontThemePackageValidator,
    ) {}

    /**
     * @param  array{require_preview_cover?: bool}  $options
     * @return array{version: ThemePackageVersion, validation: ThemePackageValidationResult}|array{validation: ThemePackageValidationResult}
     */
    public function storeCatalogPackage(
        CatalogTheme $catalogTheme,
        string $zipPath,
        array $options = ['require_preview_cover' => true],
    ): array {
        $validation = $this->validator->validate($zipPath, $options);
        if (! $validation->ok) {
            return ['validation' => $validation];
        }

        $manifest = $validation->manifest ?? [];
        $version = (string) ($manifest['version'] ?? '0.0.0');
        $versionHash = hash_file('sha256', $zipPath);
        if ($versionHash === false) {
            throw new RuntimeException('Unable to hash theme package zip.');
        }

        $storagePath = ThemePackageVersion::buildStoragePath((int) $catalogTheme->id, $versionHash);
        $this->extractZipToDisk($zipPath, $storagePath);

        $package = ThemePackageVersion::query()->withoutGlobalScopes()->updateOrCreate(
            [
                'catalog_theme_id' => $catalogTheme->id,
                'tenant_id' => null,
                'version_hash' => $versionHash,
            ],
            [
                'version' => $version,
                'storage_path' => $storagePath,
                'manifest_json' => $manifest,
                'package_bytes' => filesize($zipPath) ?: null,
                'is_immutable' => true,
            ],
        );

        $coverRelative = $this->resolveCoverRelativePath($storagePath);
        if ($coverRelative !== null) {
            $catalogTheme->forceFill(['cover_path' => $coverRelative])->save();
        }

        return [
            'validation' => $validation,
            'version' => $package,
        ];
    }

    /**
     * @param  array{require_preview_cover?: bool}  $options
     * @return array{version: ThemePackageVersion, validation: ThemePackageValidationResult}|array{validation: ThemePackageValidationResult}
     */
    public function storeCustomPackage(
        int $tenantId,
        string $zipPath,
        array $options = ['require_preview_cover' => false],
    ): array {
        if ($tenantId <= 0) {
            throw new \InvalidArgumentException('A valid positive tenant_id is required for custom theme packages.');
        }

        $validation = $this->validator->validate($zipPath, $options);
        if (! $validation->ok) {
            return ['validation' => $validation];
        }

        $manifest = $validation->manifest ?? [];
        $version = (string) ($manifest['version'] ?? '0.0.0');
        $versionHash = hash_file('sha256', $zipPath);
        if ($versionHash === false) {
            throw new RuntimeException('Unable to hash theme package zip.');
        }

        $storagePath = ThemePackageVersion::buildStoragePath(null, $versionHash, $tenantId);
        $this->extractZipToDisk($zipPath, $storagePath);

        $package = ThemePackageVersion::query()->withoutGlobalScopes()->updateOrCreate(
            [
                'catalog_theme_id' => null,
                'tenant_id' => $tenantId,
                'version_hash' => $versionHash,
            ],
            [
                'version' => $version,
                'storage_path' => $storagePath,
                'manifest_json' => $manifest,
                'package_bytes' => filesize($zipPath) ?: null,
                'is_immutable' => true,
            ],
        );

        return [
            'validation' => $validation,
            'version' => $package,
        ];
    }

    public function readPackageJson(string $storagePath, string $relativePath): ?array
    {
        $disk = Storage::disk($this->disk());
        $full = rtrim($storagePath, '/').'/'.ltrim($relativePath, '/');
        if (! $disk->exists($full)) {
            return null;
        }

        $raw = $disk->get($full);
        $decoded = json_decode($raw, true);

        return is_array($decoded) ? $decoded : null;
    }

    private function extractZipToDisk(string $zipPath, string $storagePath): void
    {
        $disk = Storage::disk($this->disk());
        $root = $disk->path(rtrim($storagePath, '/'));
        if (! is_dir($root) && ! mkdir($root, 0775, true) && ! is_dir($root)) {
            throw new RuntimeException("Unable to create theme storage directory: {$root}");
        }

        $zip = new ZipArchive;
        if ($zip->open($zipPath, ZipArchive::RDONLY) !== true) {
            throw new RuntimeException('Unable to open theme package zip for extraction.');
        }

        // Store original zip beside extracted tree for audit/reproducibility.
        $disk->put(rtrim($storagePath, '/').'/package.zip', file_get_contents($zipPath) ?: '');

        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name === false || str_ends_with($name, '/')) {
                continue;
            }
            $normalized = ltrim(str_replace('\\', '/', $name), '/');
            if ($normalized === '' || str_contains($normalized, '..')) {
                continue;
            }
            $contents = $zip->getFromIndex($i);
            if ($contents === false) {
                continue;
            }
            $disk->put(rtrim($storagePath, '/').'/'.$normalized, $contents);
        }

        $zip->close();
    }

    private function resolveCoverRelativePath(string $storagePath): ?string
    {
        $disk = Storage::disk($this->disk());
        foreach (['preview/cover.webp', 'preview/cover.png', 'preview/cover.jpg', 'preview/cover.jpeg'] as $candidate) {
            $full = rtrim($storagePath, '/').'/'.$candidate;
            if ($disk->exists($full)) {
                return $full;
            }
        }

        return null;
    }

    private function disk(): string
    {
        return (string) config('storefront_themes.storage_disk', 'local');
    }
}

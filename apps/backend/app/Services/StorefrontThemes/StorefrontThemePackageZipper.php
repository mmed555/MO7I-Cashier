<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use InvalidArgumentException;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;
use ZipArchive;

/**
 * Builds a contract-compliant .zip from a Storefront Theme Package source tree.
 */
final class StorefrontThemePackageZipper
{
    public function zipDirectory(string $sourceDirectory, ?string $destinationZip = null): string
    {
        $source = realpath($sourceDirectory);
        if ($source === false || ! is_dir($source)) {
            throw new InvalidArgumentException("Theme package source directory not found: {$sourceDirectory}");
        }

        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('PHP ZipArchive extension is not available.');
        }

        $zipPath = $destinationZip ?? (sys_get_temp_dir().'/storefront-theme-'.bin2hex(random_bytes(8)).'.zip');
        $zipDir = dirname($zipPath);
        if (! is_dir($zipDir) && ! mkdir($zipDir, 0775, true) && ! is_dir($zipDir)) {
            throw new RuntimeException("Unable to create zip destination directory: {$zipDir}");
        }

        $zip = new ZipArchive;
        $opened = $zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        if ($opened !== true) {
            throw new RuntimeException("Unable to open zip for writing: {$zipPath}");
        }

        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($source, RecursiveDirectoryIterator::SKIP_DOTS),
            RecursiveIteratorIterator::LEAVES_ONLY,
        );

        foreach ($iterator as $file) {
            if (! $file->isFile()) {
                continue;
            }

            $absolute = $file->getPathname();
            $relative = ltrim(str_replace('\\', '/', substr($absolute, strlen($source))), '/');
            $basename = basename($relative);
            if ($relative === '' || str_starts_with($basename, '.')) {
                continue;
            }

            // Authoring notes belong beside the package tree, not inside the zip contract.
            if (str_ends_with(strtolower($basename), '.md')) {
                continue;
            }

            $zip->addFile($absolute, $relative);
        }

        $zip->close();

        return $zipPath;
    }

    public function zipReferencePackage(?string $destinationZip = null, ?string $referencePath = null): string
    {
        $path = $referencePath;
        if ($path === null && function_exists('config')) {
            $configured = (string) config('storefront_themes.reference_package_path');
            if ($configured !== '' && is_dir($configured)) {
                $path = $configured;
            }
        }

        $path ??= dirname(__DIR__, 5).'/resources/storefront-themes/muqtaren-classic';

        return $this->zipDirectory($path, $destinationZip);
    }
}

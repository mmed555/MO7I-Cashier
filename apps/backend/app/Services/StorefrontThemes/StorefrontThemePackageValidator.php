<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use ZipArchive;

/**
 * Pure Storefront Theme Package validator.
 *
 * validate(zipPath) → accept metadata | structured error list (full-package reject).
 */
final class StorefrontThemePackageValidator
{
    private readonly int $maxZipBytes;

    private readonly int $maxFileBytes;

    private readonly int $maxEntries;

    private readonly int $maxTotalUncompressedBytes;

    private readonly float $maxCompressionRatio;

    private readonly string $schemaVersion;

    /** @var list<string> */
    private readonly array $allowedSectionTypes;

    /** @var list<string> */
    private readonly array $allowedSettingTypes;

    /** @var list<string> */
    private readonly array $allowedAssetExtensions;

    /** @var list<string> */
    private readonly array $allowedRootExtensions;

    /** @var list<string> */
    private readonly array $forbiddenExtensions;

    private readonly ThemeSvgSanitizer $svgSanitizer;

    /**
     * @param  array<string, mixed>  $config
     */
    public function __construct(
        ?array $config = null,
        ?ThemeSvgSanitizer $svgSanitizer = null,
    ) {
        $resolved = $config ?? (function_exists('config') ? (array) config('storefront_themes') : []);

        $this->maxZipBytes = (int) ($resolved['max_zip_bytes'] ?? 25 * 1024 * 1024);
        $this->maxFileBytes = (int) ($resolved['max_file_bytes'] ?? 5 * 1024 * 1024);
        $this->maxEntries = (int) ($resolved['max_entries'] ?? 200);
        $this->maxTotalUncompressedBytes = (int) ($resolved['max_total_uncompressed_bytes'] ?? 50 * 1024 * 1024);
        $this->maxCompressionRatio = (float) ($resolved['max_compression_ratio'] ?? 100.0);
        $this->schemaVersion = (string) ($resolved['schema_version'] ?? '1');
        $this->allowedSectionTypes = array_values(array_map('strval', $resolved['allowed_section_types'] ?? []));
        $this->allowedSettingTypes = array_values(array_map('strval', $resolved['allowed_setting_types'] ?? []));
        $this->allowedAssetExtensions = array_values(array_map('strval', $resolved['allowed_asset_extensions'] ?? [
            'png', 'jpg', 'jpeg', 'webp', 'svg', 'woff2', 'css',
        ]));
        $this->allowedRootExtensions = array_values(array_map('strval', $resolved['allowed_root_extensions'] ?? [
            'json', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'woff2', 'css',
        ]));
        $this->forbiddenExtensions = array_values(array_map('strval', $resolved['forbidden_extensions'] ?? [
            'js', 'jsx', 'ts', 'tsx', 'php', 'wasm',
        ]));
        $this->svgSanitizer = $svgSanitizer ?? new ThemeSvgSanitizer;
    }

    /**
     * @param  array{require_preview_cover?: bool}  $options
     */
    public function validate(string $zipPath, array $options = []): ThemePackageValidationResult
    {
        $errors = [];
        $requirePreviewCover = (bool) ($options['require_preview_cover'] ?? false);

        if (! is_file($zipPath)) {
            return ThemePackageValidationResult::reject([
                new ThemePackageValidationError('zip_missing', 'Theme package zip was not found.', $zipPath),
            ]);
        }

        $zipSize = filesize($zipPath);
        if ($zipSize === false) {
            return ThemePackageValidationResult::reject([
                new ThemePackageValidationError('zip_unreadable', 'Theme package zip could not be read.', $zipPath),
            ]);
        }

        if ($zipSize > $this->maxZipBytes) {
            $errors[] = new ThemePackageValidationError(
                'zip_too_large',
                sprintf('Zip exceeds the %d byte limit (%d bytes).', $this->maxZipBytes, $zipSize),
            );
        }

        if (! class_exists(ZipArchive::class)) {
            return ThemePackageValidationResult::reject([
                new ThemePackageValidationError('zip_extension_missing', 'PHP ZipArchive extension is not available.'),
            ]);
        }

        $zip = new ZipArchive;
        $opened = $zip->open($zipPath, ZipArchive::RDONLY);
        if ($opened !== true) {
            return ThemePackageValidationResult::reject([
                new ThemePackageValidationError('zip_invalid', 'File is not a readable zip archive.'),
            ]);
        }

        try {
            if ($zip->numFiles > $this->maxEntries) {
                return ThemePackageValidationResult::reject([
                    new ThemePackageValidationError(
                        'zip_too_many_entries',
                        sprintf('Zip exceeds the %d entry limit (%d entries).', $this->maxEntries, $zip->numFiles),
                    ),
                ]);
            }

            /** @var array<string, string> $entries path => contents */
            $entries = [];
            $totalUncompressedBytes = 0;

            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                if ($stat === false) {
                    $errors[] = new ThemePackageValidationError('zip_entry_unreadable', 'A zip entry could not be read.');

                    continue;
                }

                $name = str_replace('\\', '/', (string) ($stat['name'] ?? ''));
                if ($name === '' || str_ends_with($name, '/')) {
                    continue;
                }

                $pathError = $this->validateEntryPath($name);
                if ($pathError !== null) {
                    $errors[] = $pathError;

                    continue;
                }

                $size = (int) ($stat['size'] ?? 0);
                if ($size > $this->maxFileBytes) {
                    $errors[] = new ThemePackageValidationError(
                        'file_too_large',
                        sprintf('File exceeds the %d byte limit (%d bytes).', $this->maxFileBytes, $size),
                        $name,
                    );

                    continue;
                }

                $compSize = (int) ($stat['comp_size'] ?? 0);
                if ($compSize > 0 && ($size / $compSize) > $this->maxCompressionRatio) {
                    $errors[] = new ThemePackageValidationError(
                        'zip_bomb_ratio',
                        sprintf('File compression ratio exceeds the %.0f:1 limit.', $this->maxCompressionRatio),
                        $name,
                    );

                    continue;
                }

                $totalUncompressedBytes += $size;
                if ($totalUncompressedBytes > $this->maxTotalUncompressedBytes) {
                    $errors[] = new ThemePackageValidationError(
                        'zip_uncompressed_too_large',
                        sprintf('Total uncompressed zip size exceeds the %d byte limit.', $this->maxTotalUncompressedBytes),
                        $name,
                    );

                    break;
                }

                $extension = $this->extensionOf($name);
                if ($extension !== '' && in_array($extension, $this->forbiddenExtensions, true)) {
                    $errors[] = new ThemePackageValidationError(
                        'forbidden_extension',
                        sprintf('Extension .%s is forbidden in Storefront Theme Packages.', $extension),
                        $name,
                    );

                    continue;
                }

                if (! $this->isAllowedPathExtension($name, $extension)) {
                    $errors[] = new ThemePackageValidationError(
                        'disallowed_extension',
                        sprintf('Extension .%s is not allowed at this path.', $extension !== '' ? $extension : '(none)'),
                        $name,
                    );

                    continue;
                }

                $contents = $zip->getFromIndex($i);
                if ($contents === false) {
                    $errors[] = new ThemePackageValidationError(
                        'zip_entry_unreadable',
                        'Zip entry contents could not be extracted.',
                        $name,
                    );

                    continue;
                }

                $entries[$name] = $contents;

                if ($extension === 'svg') {
                    $svgResult = $this->svgSanitizer->sanitize($contents);
                    if (! ($svgResult['ok'] ?? false)) {
                        $errors[] = new ThemePackageValidationError(
                            'bad_svg',
                            (string) ($svgResult['reason'] ?? 'SVG failed sanitization.'),
                            $name,
                        );
                    }
                }

                if ($extension === 'css') {
                    foreach ($this->validateCss($contents, $name) as $cssError) {
                        $errors[] = $cssError;
                    }
                }

                if (in_array($extension, ['html', 'htm'], true) && preg_match('/<script\b/i', $contents) === 1) {
                    $errors[] = new ThemePackageValidationError(
                        'scripted_html',
                        'HTML with <script> is forbidden.',
                        $name,
                    );
                }
            }

            if (! array_key_exists('theme.json', $entries)) {
                $errors[] = new ThemePackageValidationError(
                    'missing_theme_json',
                    'theme.json is required at the archive root.',
                    'theme.json',
                );
            }

            if (! array_key_exists('locales/ar.json', $entries)) {
                $errors[] = new ThemePackageValidationError(
                    'missing_ar_locale',
                    'locales/ar.json is required.',
                    'locales/ar.json',
                );
            } else {
                $arDecoded = json_decode($entries['locales/ar.json'], true);
                if (! is_array($arDecoded)) {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_ar_locale',
                        'locales/ar.json must be valid JSON object.',
                        'locales/ar.json',
                    );
                }
            }

            $manifest = null;
            if (array_key_exists('theme.json', $entries)) {
                $decoded = json_decode($entries['theme.json'], true);
                if (! is_array($decoded)) {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_theme_json',
                        'theme.json must be valid JSON object.',
                        'theme.json',
                    );
                } else {
                    $manifest = $decoded;
                    foreach ($this->validateManifest($decoded, $entries) as $manifestError) {
                        $errors[] = $manifestError;
                    }
                }
            }

            if ($requirePreviewCover) {
                $hasCover = array_key_exists('preview/cover.webp', $entries)
                    || array_key_exists('preview/cover.png', $entries);
                if (! $hasCover) {
                    $errors[] = new ThemePackageValidationError(
                        'missing_preview_cover',
                        'preview/cover.webp or preview/cover.png is required for catalog publish.',
                        'preview/cover.png',
                    );
                }
            }

            foreach ($entries as $path => $contents) {
                if (! str_starts_with($path, 'sections/') || ! str_ends_with($path, '.json')) {
                    continue;
                }

                foreach ($this->validateSectionFile($path, $contents) as $sectionError) {
                    $errors[] = $sectionError;
                }
            }

            foreach ($entries as $path => $contents) {
                if (! str_starts_with($path, 'templates/') || ! str_ends_with($path, '.json')) {
                    continue;
                }

                foreach ($this->validateTemplateFile($path, $contents, $entries) as $templateError) {
                    $errors[] = $templateError;
                }
            }
        } finally {
            $zip->close();
        }

        if ($errors !== []) {
            // Full-package reject: never return ok with a subset of files.
            return ThemePackageValidationResult::reject($this->uniqueErrors($errors));
        }

        /** @var array<string, mixed> $manifest */
        return ThemePackageValidationResult::accept($manifest ?? [], array_keys($entries));
    }

    private function validateEntryPath(string $name): ?ThemePackageValidationError
    {
        if (str_starts_with($name, '/') || preg_match('#^[A-Za-z]:/#', $name) === 1) {
            return new ThemePackageValidationError(
                'path_traversal',
                'Absolute paths are forbidden in package zip entries.',
                $name,
            );
        }

        $parts = explode('/', $name);
        foreach ($parts as $part) {
            if ($part === '..') {
                return new ThemePackageValidationError(
                    'path_traversal',
                    'Path traversal segments are forbidden.',
                    $name,
                );
            }

            if ($part !== '' && str_starts_with($part, '.')) {
                return new ThemePackageValidationError(
                    'hidden_file',
                    'Hidden files are forbidden in Storefront Theme Packages.',
                    $name,
                );
            }
        }

        return null;
    }

    private function isAllowedPathExtension(string $path, string $extension): bool
    {
        if ($extension === '') {
            return false;
        }

        if (in_array($extension, $this->forbiddenExtensions, true)) {
            return false;
        }

        if (str_starts_with($path, 'assets/')) {
            return in_array($extension, $this->allowedAssetExtensions, true);
        }

        if (str_starts_with($path, 'preview/')) {
            return in_array($extension, ['png', 'jpg', 'jpeg', 'webp'], true);
        }

        if (
            $path === 'theme.json'
            || str_starts_with($path, 'templates/')
            || str_starts_with($path, 'sections/')
            || str_starts_with($path, 'locales/')
        ) {
            return $extension === 'json';
        }

        // Unexpected top-level / other folders: only known safe static extensions.
        return in_array($extension, $this->allowedRootExtensions, true);
    }

    private function extensionOf(string $path): string
    {
        $base = basename($path);
        $pos = strrpos($base, '.');
        if ($pos === false) {
            return '';
        }

        return strtolower(substr($base, $pos + 1));
    }

    /**
     * @return list<ThemePackageValidationError>
     */
    private function validateCss(string $css, string $path): array
    {
        $errors = [];

        if (str_contains($css, "\0")) {
            $errors[] = new ThemePackageValidationError(
                'css_unsafe_markup',
                'CSS contains null bytes.',
                $path,
            );
        }

        $normalized = $this->normalizeCssForInspection($css);

        if (preg_match('/<\s*\/?\s*(?:style|script)\b/i', $normalized) === 1) {
            $errors[] = new ThemePackageValidationError(
                'css_unsafe_markup',
                'CSS must not contain HTML style or script tags.',
                $path,
            );
        }

        if (preg_match('/@(?:import|namespace)\b/i', $normalized) === 1) {
            $errors[] = new ThemePackageValidationError(
                'css_external_import',
                'CSS @import/@namespace is forbidden; keep styles package-local.',
                $path,
            );
        }

        if (preg_match('/(?:expression\s*\(|behavior\s*:|-moz-binding\s*:)/i', $normalized) === 1) {
            $errors[] = new ThemePackageValidationError(
                'css_unsafe_expression',
                'CSS expression()/behavior/-moz-binding is forbidden.',
                $path,
            );
        }

        if (preg_match('/(?:(?:-webkit-)?image-set\s*\(|cross-fade\s*\(|\belement\s*\(|\bimage\s*\()/i', $normalized) === 1) {
            $errors[] = new ThemePackageValidationError(
                'css_external_url',
                'CSS image-set()/image()/cross-fade()/element() is forbidden.',
                $path,
            );
        }

        if (preg_match('/\burl\s*\([^)]*$/is', $normalized) === 1) {
            $errors[] = new ThemePackageValidationError(
                'css_external_url',
                'CSS contains a malformed url() reference.',
                $path,
            );
        } elseif (preg_match_all('/\burl\s*\(([^)]*)\)/is', $normalized, $matches, PREG_SET_ORDER) > 0) {
            foreach ($matches as $match) {
                $rawArg = trim($match[1] ?? '');
                $url = $rawArg;
                if (
                    strlen($rawArg) >= 2
                    && (($rawArg[0] === '"' && str_ends_with($rawArg, '"'))
                        || ($rawArg[0] === "'" && str_ends_with($rawArg, "'")))
                ) {
                    $url = trim(substr($rawArg, 1, -1));
                }

                if ($url === '' || str_starts_with($url, '#')) {
                    continue;
                }

                if (preg_match('/^var\(\s*--[a-zA-Z0-9_-]+\s*\)$/', $url) === 1) {
                    continue;
                }

                if ($this->isExternalCssUrl($url)) {
                    $errors[] = new ThemePackageValidationError(
                        'css_external_url',
                        'CSS url() must reference package-local assets only.',
                        $path,
                    );
                    break;
                }
            }
        }

        return $errors;
    }

    private function normalizeCssForInspection(string $css): string
    {
        // Remove ASCII control characters (except whitespace).
        $clean = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $css);

        // Iteratively strip CSS comments to defeat splitting like u/**/rl() or @im/**/port.
        do {
            $prev = $clean;
            $clean = (string) preg_replace('/\/\*.*?\*\//s', '', $clean);
        } while ($clean !== $prev);

        // Drop any unclosed comment tail safely.
        $unclosed = strpos($clean, '/*');
        if ($unclosed !== false) {
            $clean = substr($clean, 0, $unclosed);
        }

        // Decode CSS hex escapes and backslash-escaped characters (e.g. \75rl, \69mport).
        return $this->decodeCssEscapes($clean);
    }

    private function decodeCssEscapes(string $css): string
    {
        $decoded = preg_replace_callback(
            '/\\\\([0-9a-fA-F]{1,6})[\t\n\r\f ]?/',
            static function (array $m): string {
                $cp = (int) hexdec($m[1]);
                if ($cp <= 0 || $cp > 0x10FFFF) {
                    return '';
                }

                return mb_chr($cp, 'UTF-8') ?: '';
            },
            $css,
        ) ?? $css;

        return preg_replace('/\\\\([^\r\n\f0-9a-fA-F])/', '$1', $decoded) ?? $decoded;
    }

    private function isExternalCssUrl(string $url): bool
    {
        // Collapse internal whitespace when checking URI schemes (e.g. "j a v a s c r i p t :").
        $compact = strtolower((string) preg_replace('/\s+/', '', $url));

        if (str_contains($url, '\\') || str_starts_with($compact, '/') || str_starts_with($compact, '//')) {
            return true;
        }

        if (str_starts_with($compact, 'data:') || str_starts_with($compact, 'javascript:') || str_starts_with($compact, 'vbscript:')) {
            return true;
        }

        if (preg_match('#^[a-z][a-z0-9+.-]*:#i', $compact) === 1 || str_contains($compact, '://')) {
            return true;
        }

        // Reject path traversal segments in relative local URLs.
        $pathOnly = explode('?', explode('#', $url, 2)[0], 2)[0];
        foreach (explode('/', $pathOnly) as $segment) {
            if ($segment === '..') {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $manifest
     * @param  array<string, string>  $entries
     * @return list<ThemePackageValidationError>
     */
    private function validateManifest(array $manifest, array $entries): array
    {
        $errors = [];
        $required = ['schema_version', 'name', 'handle', 'version', 'author', 'rtl', 'locales', 'templates', 'settings_schema'];

        foreach ($required as $field) {
            if (! array_key_exists($field, $manifest)) {
                $errors[] = new ThemePackageValidationError(
                    'theme_json_missing_field',
                    sprintf('theme.json missing required field "%s".', $field),
                    'theme.json',
                );
            }
        }

        if (isset($manifest['schema_version']) && (string) $manifest['schema_version'] !== $this->schemaVersion) {
            $errors[] = new ThemePackageValidationError(
                'unsupported_schema_version',
                sprintf('Unsupported schema_version "%s"; expected "%s".', (string) $manifest['schema_version'], $this->schemaVersion),
                'theme.json',
            );
        }

        if (isset($manifest['handle']) && ! is_string($manifest['handle'])) {
            $errors[] = new ThemePackageValidationError('invalid_handle', 'theme.json handle must be a string.', 'theme.json');
        } elseif (isset($manifest['handle']) && preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', (string) $manifest['handle']) !== 1) {
            $errors[] = new ThemePackageValidationError(
                'invalid_handle',
                'theme.json handle must be a lowercase slug.',
                'theme.json',
            );
        }

        if (isset($manifest['rtl']) && ! is_bool($manifest['rtl'])) {
            $errors[] = new ThemePackageValidationError('invalid_rtl', 'theme.json rtl must be a boolean.', 'theme.json');
        }

        if (isset($manifest['locales'])) {
            if (! is_array($manifest['locales']) || $manifest['locales'] === []) {
                $errors[] = new ThemePackageValidationError(
                    'invalid_locales',
                    'theme.json locales must be a non-empty array.',
                    'theme.json',
                );
            } elseif (! in_array('ar', $manifest['locales'], true)) {
                $errors[] = new ThemePackageValidationError(
                    'locales_missing_ar',
                    'theme.json locales must include "ar".',
                    'theme.json',
                );
            }
        }

        if (isset($manifest['settings_schema']) && ! is_array($manifest['settings_schema'])) {
            $errors[] = new ThemePackageValidationError(
                'invalid_settings_schema',
                'theme.json settings_schema must be an array.',
                'theme.json',
            );
        } elseif (isset($manifest['settings_schema']) && is_array($manifest['settings_schema'])) {
            foreach ($this->validateSettingsSchema($manifest['settings_schema'], 'theme.json') as $settingError) {
                $errors[] = $settingError;
            }
        }

        if (! isset($manifest['templates']) || ! is_array($manifest['templates']) || $manifest['templates'] === []) {
            $errors[] = new ThemePackageValidationError(
                'invalid_templates',
                'theme.json templates must be a non-empty object.',
                'theme.json',
            );
        } else {
            if (! array_key_exists('index', $manifest['templates'])) {
                $errors[] = new ThemePackageValidationError(
                    'missing_index_template',
                    'theme.json templates must include "index".',
                    'theme.json',
                );
            }

            foreach ($manifest['templates'] as $key => $templatePath) {
                if (! is_string($templatePath) || $templatePath === '') {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_template_path',
                        sprintf('Template "%s" path must be a non-empty string.', (string) $key),
                        'theme.json',
                    );

                    continue;
                }

                $normalized = ltrim(str_replace('\\', '/', $templatePath), '/');
                if (! array_key_exists($normalized, $entries)) {
                    $errors[] = new ThemePackageValidationError(
                        'missing_template_file',
                        sprintf('Template file "%s" declared for "%s" is missing.', $normalized, (string) $key),
                        $normalized,
                    );
                }
            }
        }

        return $errors;
    }

    /**
     * @param  array<string, string>  $entries
     * @return list<ThemePackageValidationError>
     */
    private function validateTemplateFile(string $path, string $contents, array $entries): array
    {
        $errors = [];
        $decoded = json_decode($contents, true);
        if (! is_array($decoded)) {
            return [new ThemePackageValidationError('invalid_template_json', 'Template must be a JSON array.', $path)];
        }

        // Allow both a bare array and {"sections": [...]} shapes; contract uses ordered array.
        $instances = array_is_list($decoded) ? $decoded : (is_array($decoded['sections'] ?? null) ? $decoded['sections'] : null);
        if (! is_array($instances)) {
            return [new ThemePackageValidationError('invalid_template_json', 'Template must be a JSON array of section instances.', $path)];
        }

        foreach ($instances as $index => $instance) {
            if (! is_array($instance)) {
                $errors[] = new ThemePackageValidationError(
                    'invalid_section_instance',
                    sprintf('Section instance at index %d is invalid.', $index),
                    $path,
                );

                continue;
            }

            foreach (['id', 'type'] as $field) {
                if (! isset($instance[$field]) || ! is_string($instance[$field]) || $instance[$field] === '') {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_section_instance',
                        sprintf('Section instance at index %d missing "%s".', $index, $field),
                        $path,
                    );
                }
            }

            $type = isset($instance['type']) && is_string($instance['type']) ? $instance['type'] : null;
            if ($type !== null) {
                if (! in_array($type, $this->allowedSectionTypes, true)) {
                    $errors[] = new ThemePackageValidationError(
                        'unknown_section_type',
                        sprintf('Section type "%s" is not in the closed platform registry.', $type),
                        $path,
                    );
                }

                $sectionPath = 'sections/'.$type.'.json';
                if (! array_key_exists($sectionPath, $entries)) {
                    $errors[] = new ThemePackageValidationError(
                        'missing_section_definition',
                        sprintf('Section definition "%s" is missing for type "%s".', $sectionPath, $type),
                        $sectionPath,
                    );
                }
            }
        }

        return $errors;
    }

    /**
     * @return list<ThemePackageValidationError>
     */
    private function validateSectionFile(string $path, string $contents): array
    {
        $errors = [];
        $decoded = json_decode($contents, true);
        if (! is_array($decoded)) {
            return [new ThemePackageValidationError('invalid_section_json', 'Section must be a JSON object.', $path)];
        }

        foreach (['type', 'name', 'settings', 'settings_schema'] as $field) {
            if (! array_key_exists($field, $decoded)) {
                $errors[] = new ThemePackageValidationError(
                    'section_missing_field',
                    sprintf('Section missing required field "%s".', $field),
                    $path,
                );
            }
        }

        if (isset($decoded['type']) && is_string($decoded['type']) && ! in_array($decoded['type'], $this->allowedSectionTypes, true)) {
            $errors[] = new ThemePackageValidationError(
                'unknown_section_type',
                sprintf('Section type "%s" is not in the closed platform registry.', $decoded['type']),
                $path,
            );
        }

        if (isset($decoded['settings']) && ! is_array($decoded['settings'])) {
            $errors[] = new ThemePackageValidationError('invalid_section_settings', 'Section settings must be an object.', $path);
        }

        if (isset($decoded['settings_schema']) && is_array($decoded['settings_schema'])) {
            foreach ($this->validateSettingsSchema($decoded['settings_schema'], $path) as $settingError) {
                $errors[] = $settingError;
            }
        } elseif (isset($decoded['settings_schema'])) {
            $errors[] = new ThemePackageValidationError('invalid_settings_schema', 'settings_schema must be an array.', $path);
        }

        if (isset($decoded['blocks']) && is_array($decoded['blocks'])) {
            foreach ($decoded['blocks'] as $blockIndex => $block) {
                if (! is_array($block)) {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_block',
                        sprintf('Block at index %d is invalid.', $blockIndex),
                        $path,
                    );

                    continue;
                }

                if (! isset($block['type'], $block['name'], $block['settings_schema'])) {
                    $errors[] = new ThemePackageValidationError(
                        'invalid_block',
                        sprintf('Block at index %d missing type/name/settings_schema.', $blockIndex),
                        $path,
                    );

                    continue;
                }

                if (is_array($block['settings_schema'])) {
                    foreach ($this->validateSettingsSchema($block['settings_schema'], $path) as $blockSettingError) {
                        $errors[] = $blockSettingError;
                    }
                }
            }
        }

        return $errors;
    }

    /**
     * @param  array<int, mixed>  $schema
     * @return list<ThemePackageValidationError>
     */
    private function validateSettingsSchema(array $schema, string $path): array
    {
        $errors = [];

        foreach ($schema as $index => $field) {
            if (! is_array($field)) {
                $errors[] = new ThemePackageValidationError(
                    'invalid_setting_field',
                    sprintf('settings_schema[%d] must be an object.', $index),
                    $path,
                );

                continue;
            }

            $type = $field['type'] ?? null;
            if (! is_string($type) || $type === '') {
                $errors[] = new ThemePackageValidationError(
                    'invalid_setting_field',
                    sprintf('settings_schema[%d] missing type.', $index),
                    $path,
                );

                continue;
            }

            if (in_array($type, ['html', 'code'], true) || ! in_array($type, $this->allowedSettingTypes, true)) {
                $errors[] = new ThemePackageValidationError(
                    'forbidden_setting_type',
                    sprintf('Setting type "%s" is not allowed.', $type),
                    $path,
                );
            }

            if (! isset($field['id']) || ! is_string($field['id']) || $field['id'] === '') {
                $errors[] = new ThemePackageValidationError(
                    'invalid_setting_field',
                    sprintf('settings_schema[%d] missing id.', $index),
                    $path,
                );
            }
        }

        return $errors;
    }

    /**
     * @param  list<ThemePackageValidationError>  $errors
     * @return list<ThemePackageValidationError>
     */
    private function uniqueErrors(array $errors): array
    {
        $seen = [];
        $unique = [];

        foreach ($errors as $error) {
            $key = $error->code.'|'.$error->message.'|'.($error->path ?? '');
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $unique[] = $error;
        }

        return $unique;
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class CatalogMediaService
{
    private const ALLOWED_MIME_TYPES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
        'image/avif',
    ];

    public function __construct(
        private readonly RemoteUrlSecurityGuard $urlGuard,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function storeUploadedFile(
        UploadedFile $file,
        string $targetPrefix = 'catalog/products',
        ?UploadedFile $thumbnail = null,
    ): array {
        $uuid = (string) Str::uuid();
        $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'webp');
        if ($ext === 'jpeg') {
            $ext = 'jpg';
        }

        $disk = Storage::disk('public');
        $storedPath = $disk->putFileAs($targetPrefix, $file, "{$uuid}.{$ext}");

        $thumbnailPath = null;
        if ($thumbnail) {
            $thumbExt = strtolower($thumbnail->guessExtension() ?: $thumbnail->getClientOriginalExtension() ?: 'webp');
            if ($thumbExt === 'jpeg') {
                $thumbExt = 'jpg';
            }
            $thumbnailPath = $disk->putFileAs($targetPrefix, $thumbnail, "{$uuid}_thumb.{$thumbExt}");
        } else {
            $raw = @file_get_contents($file->getRealPath() ?: '');
            if (is_string($raw) && $raw !== '') {
                $thumbnailPath = $this->createThumbnailIfSupported($disk, $raw, $targetPrefix, $uuid);
            }
        }

        $url = '/api/media/' . $storedPath;
        $thumbnailUrl = $thumbnailPath ? '/api/media/' . $thumbnailPath : $url;

        return [
            'disk' => 'public',
            'path' => $storedPath,
            'thumbnail_path' => $thumbnailPath,
            'url' => $url,
            'thumbnail_url' => $thumbnailUrl,
            'mime_type' => $file->getMimeType() ?: 'image/' . $ext,
            'size_bytes' => (int) ($file->getSize() ?: 0),
        ];
    }

    /**
     * Copy/import a single image URL or storage path into the specified target prefix
     * (either 'catalog/products' or 'tenants/{id}/products').
     *
     * @return array<string, mixed>
     */
    public function copyOrImportImage(
        string $rawUrlOrPath,
        string $targetPrefix,
        ?string $existingThumbPath = null,
        ?string $altText = null,
        bool $isPrimary = false,
        int $sortOrder = 0,
    ): array {
        $clean = trim($rawUrlOrPath);
        if ($clean === '') {
            throw new RuntimeException('رابط الصورة فارغ.');
        }

        $disk = Storage::disk('public');
        $localPath = $this->extractSafeLocalPath($clean);

        // Already stored under the exact requested target prefix
        if ($localPath !== null && str_starts_with($localPath, $targetPrefix . '/') && $disk->exists($localPath)) {
            $thumbPath = $existingThumbPath && $this->isSafePath($existingThumbPath) && $disk->exists($existingThumbPath)
                ? $existingThumbPath
                : null;
            $url = '/api/media/' . $localPath;

            return [
                'disk' => 'public',
                'path' => $localPath,
                'thumbnail_path' => $thumbPath,
                'url' => $url,
                'thumbnail_url' => $thumbPath ? '/api/media/' . $thumbPath : $url,
                'alt_text' => $altText,
                'mime_type' => $this->detectMimeFromDisk($disk, $localPath),
                'size_bytes' => (int) $disk->size($localPath),
                'is_primary' => $isPrimary,
                'sort_order' => $sortOrder,
            ];
        }

        if ($localPath !== null) {
            if (!$disk->exists($localPath)) {
                throw new RuntimeException('ملف الصورة المرجعي غير موجود على الخادم.');
            }
            $binary = $disk->get($localPath);
            if (!is_string($binary) || $binary === '') {
                throw new RuntimeException('ملف الصورة المرجعي فارغ.');
            }
            $detectedMime = $this->detectMimeFromBytes($binary);
        } else {
            $downloaded = $this->urlGuard->fetchImageBytes($clean);
            $binary = $downloaded['body'];
            $detectedMime = $this->detectMimeFromBytes($binary);
        }

        $ext = $this->extensionForMime($detectedMime);
        $uuid = (string) Str::uuid();
        $storedPath = "{$targetPrefix}/{$uuid}.{$ext}";
        $disk->put($storedPath, $binary);

        $thumbnailPath = null;
        if ($existingThumbPath && $this->isSafePath($existingThumbPath) && $disk->exists($existingThumbPath)) {
            $thumbBytes = $disk->get($existingThumbPath);
            if (is_string($thumbBytes) && $thumbBytes !== '') {
                $thumbMime = $this->detectMimeFromBytes($thumbBytes, false);
                $thumbExt = $thumbMime ? $this->extensionForMime($thumbMime) : $ext;
                $thumbnailPath = "{$targetPrefix}/{$uuid}_thumb.{$thumbExt}";
                $disk->put($thumbnailPath, $thumbBytes);
            }
        }
        if ($thumbnailPath === null) {
            $thumbnailPath = $this->createThumbnailIfSupported($disk, $binary, $targetPrefix, $uuid);
        }

        $url = '/api/media/' . $storedPath;
        $thumbnailUrl = $thumbnailPath ? '/api/media/' . $thumbnailPath : $url;

        return [
            'disk' => 'public',
            'path' => $storedPath,
            'thumbnail_path' => $thumbnailPath,
            'url' => $url,
            'thumbnail_url' => $thumbnailUrl,
            'alt_text' => $altText,
            'mime_type' => $detectedMime,
            'size_bytes' => strlen($binary),
            'is_primary' => $isPrimary,
            'sort_order' => $sortOrder,
        ];
    }

    /**
     * Snapshot an array of images into `catalog/products` so global catalog entries
     * never break if an originating tenant modifies or deletes files.
     *
     * @param array<int, array<string, mixed>> $imagesInput
     * @return array<int, array<string, mixed>>
     */
    public function snapshotImagesToCatalog(array $imagesInput, ?string $fallbackAlt = null): array
    {
        $result = [];
        foreach (array_values($imagesInput) as $idx => $img) {
            $rawUrl = trim((string) ($img['url'] ?? $img['path'] ?? ''));
            if ($rawUrl === '') {
                continue;
            }
            $sourceRef = !empty($img['path']) && $this->isSafePath((string) $img['path'])
                ? '/api/media/' . ltrim((string) $img['path'], '/')
                : $rawUrl;

            $alt = isset($img['alt_text']) && trim((string) $img['alt_text']) !== ''
                ? Str::limit(trim((string) $img['alt_text']), 255, '')
                : ($fallbackAlt ? Str::limit(trim($fallbackAlt), 255, '') : null);

            try {
                $copied = $this->copyOrImportImage(
                    rawUrlOrPath: $sourceRef,
                    targetPrefix: 'catalog/products',
                    existingThumbPath: isset($img['thumbnail_path']) ? (string) $img['thumbnail_path'] : null,
                    altText: $alt,
                    isPrimary: (bool) ($img['is_primary'] ?? false),
                    sortOrder: isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
                );
                $result[] = $copied;
            } catch (\Throwable) {
                // If an external URL fails remote fetch during draft editing, keep safe HTTPS metadata only
                if (preg_match('#^https://#i', $rawUrl) === 1) {
                    $result[] = [
                        'disk' => 'external',
                        'path' => null,
                        'thumbnail_path' => null,
                        'url' => $rawUrl,
                        'thumbnail_url' => trim((string) ($img['thumbnail_url'] ?? '')) ?: $rawUrl,
                        'alt_text' => $alt,
                        'mime_type' => $img['mime_type'] ?? null,
                        'size_bytes' => isset($img['size_bytes']) ? (int) $img['size_bytes'] : null,
                        'is_primary' => (bool) ($img['is_primary'] ?? false),
                        'sort_order' => isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
                    ];
                }
            }
        }

        return $this->normalizePrimaryOrder($result);
    }

    /**
     * Copy catalog images into a tenant's private product media folder.
     *
     * @param array<int, array<string, mixed>> $imagesInput
     * @return array<int, array<string, mixed>>
     */
    public function copyImagesToTenant(array $imagesInput, int $tenantId, ?string $fallbackAlt = null): array
    {
        $prefix = "tenants/{$tenantId}/products";
        $result = [];

        foreach (array_values($imagesInput) as $idx => $img) {
            $rawUrl = trim((string) ($img['url'] ?? $img['path'] ?? ''));
            if ($rawUrl === '') {
                continue;
            }
            $sourceRef = !empty($img['path']) && $this->isSafePath((string) $img['path'])
                ? '/api/media/' . ltrim((string) $img['path'], '/')
                : $rawUrl;

            $alt = isset($img['alt_text']) && trim((string) $img['alt_text']) !== ''
                ? Str::limit(trim((string) $img['alt_text']), 255, '')
                : ($fallbackAlt ? Str::limit(trim($fallbackAlt), 255, '') : null);

            try {
                $result[] = $this->copyOrImportImage(
                    rawUrlOrPath: $sourceRef,
                    targetPrefix: $prefix,
                    existingThumbPath: isset($img['thumbnail_path']) ? (string) $img['thumbnail_path'] : null,
                    altText: $alt,
                    isPrimary: (bool) ($img['is_primary'] ?? false),
                    sortOrder: isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
                );
            } catch (\Throwable) {
                if (preg_match('#^https?://#i', $rawUrl) === 1 || str_starts_with($rawUrl, '/api/media/')) {
                    $result[] = [
                        'disk' => str_starts_with($rawUrl, '/api/media/') ? 'public' : 'external',
                        'path' => $img['path'] ?? null,
                        'thumbnail_path' => $img['thumbnail_path'] ?? null,
                        'url' => $rawUrl,
                        'thumbnail_url' => trim((string) ($img['thumbnail_url'] ?? '')) ?: $rawUrl,
                        'alt_text' => $alt,
                        'mime_type' => $img['mime_type'] ?? null,
                        'size_bytes' => isset($img['size_bytes']) ? (int) $img['size_bytes'] : null,
                        'is_primary' => (bool) ($img['is_primary'] ?? false),
                        'sort_order' => isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
                    ];
                }
            }
        }

        return $this->normalizePrimaryOrder($result);
    }

    /**
     * @param array<int, array<string, mixed>> $images
     * @return array<int, array<string, mixed>>
     */
    public function normalizePrimaryOrder(array $images): array
    {
        if ($images === []) {
            return [];
        }

        $hasPrimary = false;
        foreach ($images as $idx => &$entry) {
            $entry['sort_order'] = $idx;
            if (!empty($entry['is_primary']) && !$hasPrimary) {
                $entry['is_primary'] = true;
                $hasPrimary = true;
            } else {
                $entry['is_primary'] = false;
            }
        }
        unset($entry);

        if (!$hasPrimary) {
            $images[0]['is_primary'] = true;
        }

        return $images;
    }

    private function extractSafeLocalPath(string $rawUrl): ?string
    {
        $candidate = null;
        if (str_starts_with($rawUrl, '/api/media/')) {
            $candidate = ltrim(substr($rawUrl, strlen('/api/media/')), '/');
        } elseif ($this->isSafePath($rawUrl)) {
            $candidate = ltrim($rawUrl, '/');
        }

        return $candidate !== null && $this->isSafePath($candidate) ? $candidate : null;
    }

    private function isSafePath(string $cleanPath): bool
    {
        if (str_contains($cleanPath, '..') || str_contains($cleanPath, '\\') || str_contains($cleanPath, "\0")) {
            return false;
        }

        return preg_match('#^(?:tenants/\d+|catalog)/(?:products|categories|logos|general)/[A-Za-z0-9._-]+$#', $cleanPath) === 1;
    }

    private function detectMimeFromBytes(string $binary, bool $throwOnUnsupported = true): ?string
    {
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo->buffer($binary) ?: 'application/octet-stream';
        if (!in_array($detectedMime, self::ALLOWED_MIME_TYPES, true)) {
            if ($throwOnUnsupported) {
                throw new RuntimeException('نوع ملف الصورة غير مدعوم (' . $detectedMime . ').');
            }

            return null;
        }

        return $detectedMime;
    }

    private function detectMimeFromDisk($disk, string $path): ?string
    {
        $fullPath = $disk->path($path);
        $mime = @mime_content_type($fullPath);

        return is_string($mime) && in_array($mime, self::ALLOWED_MIME_TYPES, true) ? $mime : null;
    }

    private function extensionForMime(string $mime): string
    {
        return match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
            'image/avif' => 'avif',
            default => 'jpg',
        };
    }

    private function createThumbnailIfSupported($disk, string $binary, string $directory, string $uuid): ?string
    {
        if (!function_exists('imagecreatefromstring') || !function_exists('imagesx') || !function_exists('imagesy')) {
            return null;
        }

        $src = @imagecreatefromstring($binary);
        if (!$src) {
            return null;
        }

        $width = imagesx($src);
        $height = imagesy($src);
        if ($width <= 0 || $height <= 0) {
            imagedestroy($src);
            return null;
        }

        $scale = min(1, 320 / max($width, $height));
        $targetW = max(1, (int) round($width * $scale));
        $targetH = max(1, (int) round($height * $scale));

        $thumb = imagecreatetruecolor($targetW, $targetH);
        if (!$thumb) {
            imagedestroy($src);
            return null;
        }

        imagealphablending($thumb, false);
        imagesavealpha($thumb, true);
        imagecopyresampled($thumb, $src, 0, 0, 0, 0, $targetW, $targetH, $width, $height);

        ob_start();
        $thumbExt = null;
        if (function_exists('imagewebp') && @imagewebp($thumb, null, 78)) {
            $thumbExt = 'webp';
        } elseif (function_exists('imagejpeg') && @imagejpeg($thumb, null, 80)) {
            $thumbExt = 'jpg';
        }
        $thumbBytes = ob_get_clean();

        imagedestroy($src);
        imagedestroy($thumb);

        if (!$thumbExt || !is_string($thumbBytes) || $thumbBytes === '') {
            return null;
        }

        $thumbPath = "{$directory}/{$uuid}_thumb.{$thumbExt}";
        $disk->put($thumbPath, $thumbBytes);

        return $thumbPath;
    }
}

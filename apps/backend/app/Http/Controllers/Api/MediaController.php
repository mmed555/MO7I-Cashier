<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MediaSearch\ProductImageSearchService;
use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MediaController extends Controller
{
    public function __construct(
        private readonly ProductImageSearchService $imageSearchService,
        private readonly RemoteUrlSecurityGuard $urlGuard,
    ) {}

    private const ALLOWED_FOLDERS = ['products', 'categories', 'logos', 'stamps', 'general'];
    private const ALLOWED_MIME_TYPES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
        'image/avif',
    ];

    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (!$tenantId && $request->user()?->tenant_id) {
            $tenantId = (int) $request->user()->tenant_id;
        }

        return $tenantId ? (int) $tenantId : null;
    }

    public function search(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to search product media.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'q' => ['required', 'string', 'min:1', 'max:200'],
            'unit' => ['nullable', 'string', 'max:100'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'packshot' => ['nullable'],
            'force_web' => ['nullable'],
        ]);

        $packshot = $request->has('packshot')
            ? filter_var($request->input('packshot'), FILTER_VALIDATE_BOOLEAN)
            : true;
        $forceWeb = filter_var($request->input('force_web', false), FILTER_VALIDATE_BOOLEAN);

        $result = $this->imageSearchService->search(
            tenantId: $tenantId,
            userId: $request->user()?->id,
            query: (string) $validated['q'],
            unit: $validated['unit'] ?? null,
            barcode: $validated['barcode'] ?? null,
            packshot: $packshot,
            forceWeb: $forceWeb,
        );

        return response()->json([
            'status' => 'success',
            'data' => $result,
        ]);
    }

    public function importFromUrl(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to import media.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'url' => ['required', 'string', 'max:2048'],
            'folder' => ['nullable', 'string', 'in:' . implode(',', self::ALLOWED_FOLDERS)],
            'product_name' => ['nullable', 'string', 'max:255'],
            'unit_name' => ['nullable', 'string', 'max:100'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'source' => ['nullable', 'string', 'max:50'],
        ]);

        $folder = $validated['folder'] ?? 'products';
        $rawUrl = trim((string) $validated['url']);

        try {
            $binary = $this->loadValidatedImageBytes($rawUrl, $tenantId);
        } catch (RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
                'code' => 'MEDIA_IMPORT_REJECTED',
            ], 422);
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo->buffer($binary) ?: 'application/octet-stream';
        if (!in_array($detectedMime, self::ALLOWED_MIME_TYPES, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'الملف المستورد ليس صورة مدعومة (' . $detectedMime . ').',
                'code' => 'UNSUPPORTED_MEDIA_TYPE',
            ], 422);
        }

        $ext = match ($detectedMime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
            'image/avif' => 'avif',
            default => 'jpg',
        };

        $dimensions = @getimagesizefromstring($binary);
        $width = is_array($dimensions) && isset($dimensions[0]) ? (int) $dimensions[0] : null;
        $height = is_array($dimensions) && isset($dimensions[1]) ? (int) $dimensions[1] : null;

        $uuid = (string) Str::uuid();
        $directory = "tenants/{$tenantId}/{$folder}";
        $storedPath = "{$directory}/{$uuid}.{$ext}";
        $disk = Storage::disk('public');
        $disk->put($storedPath, $binary);

        $thumbnailPath = $this->createThumbnailIfSupported($disk, $binary, $directory, $uuid);

        $url = '/api/media/' . $storedPath;
        $thumbnailUrl = $thumbnailPath ? '/api/media/' . $thumbnailPath : $url;

        if (!empty($validated['product_name']) || !empty($validated['barcode'])) {
            $this->imageSearchService->recordSharedSelection(
                productName: (string) ($validated['product_name'] ?? ''),
                unitName: $validated['unit_name'] ?? null,
                barcode: $validated['barcode'] ?? null,
                imageUrl: $url,
                thumbnailUrl: $thumbnailUrl,
                width: $width,
                height: $height,
                source: (string) ($validated['source'] ?? 'shared_catalog'),
            );
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'disk' => 'public',
                'path' => $storedPath,
                'thumbnail_path' => $thumbnailPath,
                'url' => $url,
                'thumbnail_url' => $thumbnailUrl,
                'mime_type' => $detectedMime,
                'size_bytes' => strlen($binary),
                'width' => $width,
                'height' => $height,
            ],
        ], 201);
    }

    public function upload(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to upload media.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'file' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif,avif', 'max:8192'],
            'thumbnail' => ['nullable', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif,avif', 'max:2048'],
            'folder' => ['nullable', 'string', 'in:' . implode(',', self::ALLOWED_FOLDERS)],
        ]);

        $folder = $validated['folder'] ?? 'products';
        $file = $request->file('file');
        $uuid = (string) Str::uuid();
        $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'webp');
        if ($ext === 'jpeg') {
            $ext = 'jpg';
        }

        $directory = "tenants/{$tenantId}/{$folder}";
        $filename = "{$uuid}.{$ext}";
        $storedPath = Storage::disk('public')->putFileAs($directory, $file, $filename);

        $thumbnailPath = null;
        if ($request->hasFile('thumbnail')) {
            $thumbFile = $request->file('thumbnail');
            $thumbExt = strtolower($thumbFile->guessExtension() ?: $thumbFile->getClientOriginalExtension() ?: 'webp');
            if ($thumbExt === 'jpeg') {
                $thumbExt = 'jpg';
            }
            $thumbFilename = "{$uuid}_thumb.{$thumbExt}";
            $thumbnailPath = Storage::disk('public')->putFileAs($directory, $thumbFile, $thumbFilename);
        }

        $url = '/api/media/' . $storedPath;
        $thumbnailUrl = $thumbnailPath ? '/api/media/' . $thumbnailPath : $url;

        return response()->json([
            'status' => 'success',
            'data' => [
                'disk' => 'public',
                'path' => $storedPath,
                'thumbnail_path' => $thumbnailPath,
                'url' => $url,
                'thumbnail_url' => $thumbnailUrl,
                'mime_type' => $file->getMimeType() ?: 'image/' . $ext,
                'size_bytes' => (int) ($file->getSize() ?: 0),
            ],
        ], 201);
    }

    public function show(Request $request, string $path): BinaryFileResponse|JsonResponse
    {
        $cleanPath = ltrim($path, '/');

        if (!$this->isSafeTenantMediaPath($cleanPath)) {
            return response()->json(['message' => 'Invalid media path.'], 404);
        }

        $isStamp = $this->isStampMediaPath($cleanPath);
        if ($isStamp) {
            $user = $request->user() ?? auth('sanctum')->user();
            if (!$user) {
                return response()->json(['message' => 'Authentication required to access stamp assets.'], 401);
            }

            $isDirectSuperAdmin = $this->isDirectSuperAdmin($request, $user);
            if (!$isDirectSuperAdmin) {
                $pathTenantId = $this->extractTenantIdFromMediaPath($cleanPath);
                $currentTenantId = $this->resolveTenantId($request);
                if ($pathTenantId === null || $currentTenantId === null || $pathTenantId !== $currentTenantId) {
                    return response()->json(['message' => 'Forbidden.'], 403);
                }
            }
        }

        $disk = Storage::disk('public');
        if (!$disk->exists($cleanPath)) {
            return response()->json(['message' => 'Media file not found.'], 404);
        }

        $fullPath = $disk->path($cleanPath);
        $mime = mime_content_type($fullPath) ?: 'application/octet-stream';
        if (!in_array($mime, self::ALLOWED_MIME_TYPES, true)) {
            return response()->json(['message' => 'Unsupported media type.'], 415);
        }

        $response = response()->file($fullPath, [
            'Content-Type' => $mime,
        ]);

        if ($isStamp) {
            $response->setPrivate();
            $response->setMaxAge(300);
        } else {
            $response->setPublic();
            $response->setMaxAge(31536000);
            $response->setImmutable();
        }

        return $response;
    }

    private function isStampMediaPath(string $cleanPath): bool
    {
        return preg_match('#^(?:tenants/\d+|catalog)/stamps/#i', $cleanPath) === 1;
    }

    private function extractTenantIdFromMediaPath(string $cleanPath): ?int
    {
        if (preg_match('#^tenants/(\d+)/#', $cleanPath, $matches) === 1) {
            return (int) $matches[1];
        }

        return null;
    }

    private function isDirectSuperAdmin(Request $request, $user): bool
    {
        if (
            ($user->user_type ?? null) !== 'super_admin'
            || !(bool) ($user->is_active ?? false)
            || $request->attributes->has('impersonation_session')
        ) {
            return false;
        }

        $token = method_exists($user, 'currentAccessToken') ? $user->currentAccessToken() : null;
        $abilities = is_array($token?->abilities ?? null) ? $token->abilities : [];

        return !in_array('impersonation', $abilities, true)
            && !in_array('tenant:impersonate', $abilities, true)
            && !(is_string($token?->name ?? null) && str_starts_with($token->name, 'impersonation:'));
    }

    private function isSafeTenantMediaPath(string $cleanPath): bool
    {
        if (str_contains($cleanPath, '..') || str_contains($cleanPath, '\\') || str_contains($cleanPath, "\0")) {
            return false;
        }

        $folders = implode('|', self::ALLOWED_FOLDERS);

        return preg_match('#^tenants/\d+/(?:' . $folders . ')/[A-Za-z0-9._-]+$#', $cleanPath) === 1
            || preg_match('#^catalog/(?:' . $folders . ')/[A-Za-z0-9._-]+$#', $cleanPath) === 1;
    }

    private function loadValidatedImageBytes(string $rawUrl, int $tenantId): string
    {
        if (str_starts_with($rawUrl, '/api/media/')) {
            $cleanPath = ltrim(substr($rawUrl, strlen('/api/media/')), '/');
            if (!$this->isSafeTenantMediaPath($cleanPath)) {
                throw new RuntimeException('مسار الصورة المحلية غير صالح.');
            }
            $pathTenantId = $this->extractTenantIdFromMediaPath($cleanPath);
            if ($pathTenantId !== null && $pathTenantId !== $tenantId) {
                throw new RuntimeException('غير مصرح بالوصول إلى وسائط متجر آخر.');
            }
            if ($pathTenantId === null && $this->isStampMediaPath($cleanPath)) {
                throw new RuntimeException('مسار الصورة المحلية غير صالح.');
            }
            $disk = Storage::disk('public');
            if (!$disk->exists($cleanPath)) {
                throw new RuntimeException('ملف الصورة غير موجود في المكتبة المشتركة.');
            }
            $contents = $disk->get($cleanPath);
            if (!is_string($contents) || $contents === '') {
                throw new RuntimeException('ملف الصورة فارغ.');
            }
            if (strlen($contents) > RemoteUrlSecurityGuard::MAX_IMAGE_BYTES) {
                throw new RuntimeException('حجم الصورة يتجاوز الحد الأقصى المسموح به (8 ميجابايت).');
            }

            return $contents;
        }

        $downloaded = $this->urlGuard->fetchImageBytes($rawUrl);

        return $downloaded['body'];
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

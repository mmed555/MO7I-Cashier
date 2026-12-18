<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MediaController extends Controller
{
    private const ALLOWED_FOLDERS = ['products', 'categories', 'logos', 'general'];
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

    public function show(string $path): BinaryFileResponse|JsonResponse
    {
        $cleanPath = ltrim($path, '/');

        if (
            str_contains($cleanPath, '..') ||
            str_contains($cleanPath, '\\') ||
            str_contains($cleanPath, "\0") ||
            !preg_match('#^tenants/\d+/(?:' . implode('|', self::ALLOWED_FOLDERS) . ')/[A-Za-z0-9._-]+$#', $cleanPath)
        ) {
            return response()->json(['message' => 'Invalid media path.'], 404);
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

        return response()->file($fullPath, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}

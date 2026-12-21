<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class BrandController extends Controller
{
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

    private function normalizeBrandName(string $raw): string
    {
        $collapsed = preg_replace('/\s+/u', ' ', trim($raw));

        return is_string($collapsed) ? $collapsed : trim($raw);
    }

    private function generateUniqueSlug(int $tenantId, string $source, ?int $ignoreBrandId = null): string
    {
        $normalized = $this->normalizeBrandName($source);
        $base = Str::slug($normalized);
        if ($base === '') {
            $base = 'brand-' . substr(sha1(mb_strtolower($normalized, 'UTF-8')), 0, 10);
        }

        $base = substr($base, 0, 128);
        $candidate = $base;
        $counter = 2;

        while (true) {
            $exists = Brand::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('slug', $candidate)
                ->when($ignoreBrandId !== null, fn ($q) => $q->where('id', '!=', $ignoreBrandId))
                ->exists();

            if (!$exists) {
                return $candidate;
            }

            $candidate = $base . '-' . $counter;
            $counter++;
        }
    }

    private function appendCounts(Brand $brand, int $tenantId): Brand
    {
        $productsCount = Schema::hasTable('products') && Schema::hasColumn('products', 'brand_id')
            ? (int) DB::table('products')
                ->where('tenant_id', $tenantId)
                ->where('brand_id', (int) $brand->id)
                ->count()
            : 0;

        $familiesCount = Schema::hasTable('product_families')
            ? (int) DB::table('product_families')
                ->where('tenant_id', $tenantId)
                ->where('brand_id', (int) $brand->id)
                ->count()
            : 0;

        $brand->setAttribute('products_count', $productsCount);
        $brand->setAttribute('families_count', $familiesCount);

        return $brand;
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $hasFamiliesTable = Schema::hasTable('product_families');
        $hasBrandFk = Schema::hasTable('products') && Schema::hasColumn('products', 'brand_id');

        $query = Brand::withoutGlobalScopes()->where('tenant_id', $tenantId);

        if ($hasBrandFk) {
            $query->withCount(['products' => fn ($q) => $q->withoutGlobalScopes()->where('tenant_id', $tenantId)]);
        }

        if ($hasFamiliesTable) {
            $query->withCount(['families' => fn ($q) => $q->withoutGlobalScopes()->where('tenant_id', $tenantId)]);
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->query('search')), 'UTF-8');
            if ($term !== '') {
                $like = "%{$term}%";
                $query->where(function ($sub) use ($like): void {
                    $sub->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", [$like])
                        ->orWhereRaw("LOWER(COALESCE(name_en, '')) LIKE ?", [$like])
                        ->orWhereRaw("LOWER(COALESCE(slug, '')) LIKE ?", [$like]);
                });
            }
        }

        $brands = $query
            ->orderBy('sort_order')
            ->orderBy('name')
            ->orderBy('id')
            ->get()
            ->map(function (Brand $brand) use ($hasBrandFk, $hasFamiliesTable): Brand {
                if (!$hasBrandFk) {
                    $brand->setAttribute('products_count', 0);
                }
                if (!$hasFamiliesTable) {
                    $brand->setAttribute('families_count', 0);
                }

                return $brand;
            });

        return response()->json([
            'status' => 'success',
            'data' => $brands,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'name_en' => ['nullable', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:140'],
            'logo_url' => ['nullable', 'string', 'max:1000'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $name = $this->normalizeBrandName((string) $validated['name']);
        $nameEn = isset($validated['name_en']) && trim((string) $validated['name_en']) !== ''
            ? $this->normalizeBrandName((string) $validated['name_en'])
            : null;
        $slugSource = isset($validated['slug']) && trim((string) $validated['slug']) !== ''
            ? (string) $validated['slug']
            : ($nameEn ?: $name);

        $brand = Brand::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'name' => $name,
            'name_en' => $nameEn,
            'slug' => $this->generateUniqueSlug($tenantId, $slugSource),
            'logo_url' => isset($validated['logo_url']) && trim((string) $validated['logo_url']) !== ''
                ? trim((string) $validated['logo_url'])
                : null,
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء العلامة التجارية بنجاح.',
            'data' => $this->appendCounts($brand, $tenantId),
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $brand = Brand::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $this->appendCounts($brand, $tenantId),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $brand = Brand::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'name_en' => ['nullable', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:140'],
            'logo_url' => ['nullable', 'string', 'max:1000'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $oldName = (string) $brand->name;
        $updates = [];

        if (array_key_exists('name', $validated)) {
            $updates['name'] = $this->normalizeBrandName((string) $validated['name']);
        }
        if (array_key_exists('name_en', $validated)) {
            $updates['name_en'] = $validated['name_en'] !== null && trim((string) $validated['name_en']) !== ''
                ? $this->normalizeBrandName((string) $validated['name_en'])
                : null;
        }
        if (array_key_exists('slug', $validated) && trim((string) $validated['slug']) !== '') {
            $updates['slug'] = $this->generateUniqueSlug($tenantId, (string) $validated['slug'], (int) $brand->id);
        }
        if (array_key_exists('logo_url', $validated)) {
            $updates['logo_url'] = $validated['logo_url'] !== null && trim((string) $validated['logo_url']) !== ''
                ? trim((string) $validated['logo_url'])
                : null;
        }
        if (array_key_exists('sort_order', $validated)) {
            $updates['sort_order'] = (int) $validated['sort_order'];
        }
        if (array_key_exists('is_active', $validated)) {
            $updates['is_active'] = (bool) $validated['is_active'];
        }

        DB::transaction(function () use ($brand, $updates, $oldName, $tenantId): void {
            if ($updates !== []) {
                $brand->update($updates);
            }

            if (
                isset($updates['name'])
                && $updates['name'] !== $oldName
                && Schema::hasTable('products')
                && Schema::hasColumn('products', 'brand_id')
                && Schema::hasColumn('products', 'brand')
            ) {
                DB::table('products')
                    ->where('tenant_id', $tenantId)
                    ->where('brand_id', (int) $brand->id)
                    ->update([
                        'brand' => $updates['name'],
                        'updated_at' => now(),
                    ]);
            }
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث العلامة التجارية بنجاح.',
            'data' => $this->appendCounts($brand->fresh() ?? $brand, $tenantId),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $brand = Brand::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $hasBrandFk = Schema::hasTable('products') && Schema::hasColumn('products', 'brand_id');
        $hasFamiliesTable = Schema::hasTable('product_families');

        $productsCount = $hasBrandFk
            ? (int) DB::table('products')
                ->where('tenant_id', $tenantId)
                ->where('brand_id', (int) $brand->id)
                ->count()
            : 0;

        $familiesCount = $hasFamiliesTable
            ? (int) DB::table('product_families')
                ->where('tenant_id', $tenantId)
                ->where('brand_id', (int) $brand->id)
                ->count()
            : 0;

        if (($productsCount > 0 || $familiesCount > 0) && !$request->boolean('force')) {
            return response()->json([
                'status' => 'error',
                'code' => 'BRAND_IN_USE',
                'message' => 'لا يمكن حذف العلامة التجارية لأنها مرتبطة بمنتجات أو عائلات منتجات. استخدم ?force=1 لفك الارتباط والحذف.',
                'products_count' => $productsCount,
                'families_count' => $familiesCount,
            ], 409);
        }

        DB::transaction(function () use ($brand, $tenantId, $hasBrandFk, $hasFamiliesTable): void {
            if ($hasBrandFk) {
                DB::table('products')
                    ->where('tenant_id', $tenantId)
                    ->where('brand_id', (int) $brand->id)
                    ->update([
                        'brand_id' => null,
                        'updated_at' => now(),
                    ]);
            }

            if ($hasFamiliesTable) {
                DB::table('product_families')
                    ->where('tenant_id', $tenantId)
                    ->where('brand_id', (int) $brand->id)
                    ->update([
                        'brand_id' => null,
                        'updated_at' => now(),
                    ]);
            }

            $brand->delete();
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف العلامة التجارية بنجاح.',
        ]);
    }
}

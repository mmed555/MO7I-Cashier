<?php

namespace App\Http\Controllers;

use App\Models\Brand;
use App\Models\GlobalCatalogProduct;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductFamily;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Catalog\CatalogMediaService;
use App\Services\Catalog\ProductBarcodeService;
use App\Services\Catalog\ProductFamilyService;
use App\Services\QuotaGuardService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
        private readonly CatalogMediaService $catalogMedia,
        private readonly ProductBarcodeService $barcodeService,
        private readonly ProductFamilyService $familyService,
    ) {
    }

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

    private function resolveTenantProductSequence(Product $product): int
    {
        if (!$product->tenant_id) {
            return (int) $product->id;
        }

        return (int) Product::withoutGlobalScopes()
            ->where('tenant_id', (int) $product->tenant_id)
            ->where('id', '<=', (int) $product->id)
            ->count();
    }

    private function generateNextTenantSku(int $tenantId): string
    {
        $existingSkus = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('sku')
            ->pluck('sku');

        $maxNumber = 0;
        foreach ($existingSkus as $existingSku) {
            if (preg_match('/^PRD-(\d+)$/i', (string) $existingSku, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNumber) {
                    $maxNumber = $num;
                }
            }
        }

        $count = (int) Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->count();
        $nextNumber = max($maxNumber + 1, $count);

        do {
            $candidate = 'PRD-' . str_pad((string) $nextNumber, 4, '0', STR_PAD_LEFT);
            $exists = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('sku', $candidate)
                ->exists();
            if ($exists) {
                $nextNumber++;
            }
        } while ($exists);

        return $candidate;
    }

    private function formatImage(ProductImage $image): array
    {
        return [
            'id' => $image->id,
            'product_id' => $image->product_id,
            'product_unit_id' => $image->product_unit_id,
            'disk' => $image->disk,
            'path' => $image->path,
            'thumbnail_path' => $image->thumbnail_path,
            'url' => $image->url,
            'thumbnail_url' => $image->thumbnail_url ?: $image->url,
            'alt_text' => $image->alt_text,
            'mime_type' => $image->mime_type,
            'size_bytes' => $image->size_bytes,
            'is_primary' => (bool) $image->is_primary,
            'sort_order' => (int) $image->sort_order,
        ];
    }

    /**
     * Precompute 1-based tenant product sequences in a single query when any product is missing SKU.
     *
     * @param \Illuminate\Support\Collection<int, Product> $products
     * @return array<int, int>
     */
    private function resolveTenantProductSequenceMap(int $tenantId, $products): array
    {
        $needsFallback = $products->contains(fn (Product $p) => empty($p->sku));
        if (!$needsFallback) {
            return [];
        }

        $ids = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->orderBy('id', 'asc')
            ->pluck('id');

        $map = [];
        foreach ($ids as $idx => $id) {
            $map[(int) $id] = $idx + 1;
        }

        return $map;
    }

    private function formatUnit(ProductUnit $unit, float $stockQty, bool $compact = false): array
    {
        $unitImages = $unit->relationLoaded('images') ? $unit->images : $unit->images()->get();
        $unitBarcodes = $unit->relationLoaded('barcodes') ? $unit->barcodes : $unit->barcodes()->get();
        $primaryImg = $unitImages->firstWhere('is_primary', true) ?? $unitImages->first();
        $primaryUrl = $primaryImg?->url ?? ($unit->image ?: null);
        $thumbUrl = $primaryImg?->thumbnail_url ?? $primaryUrl;
        $factor = max(0.0001, (float) ($unit->factor ?? 1));

        $data = [
            'id' => $unit->id,
            'product_id' => $unit->product_id,
            'name' => $unit->name,
            'unit_type' => $unit->unit_type ?: 'base',
            'parent_unit_name' => $unit->parent_unit_name,
            'factor' => (float) ($unit->factor ?? 1),
            'barcode' => $unit->barcode,
            'barcodes' => $unitBarcodes->map(fn ($bc) => [
                'id' => $bc->id,
                'product_unit_id' => $bc->product_unit_id,
                'barcode' => $bc->barcode,
                'type' => $bc->type,
                'is_primary' => (bool) $bc->is_primary,
            ])->values()->all(),
            'is_default_sale' => (bool) $unit->is_default_sale,
            'is_default_purchase' => (bool) $unit->is_default_purchase,
            'show_in_store' => (bool) $unit->show_in_store,
            'purchase_price' => (float) ($unit->purchase_price ?? 0),
            'selling_price' => (float) ($unit->selling_price ?? 0),
            'half_wholesale_price' => $unit->half_wholesale_price !== null ? (float) $unit->half_wholesale_price : null,
            'wholesale_price' => $unit->wholesale_price !== null ? (float) $unit->wholesale_price : null,
            'min_price' => $unit->min_price !== null ? (float) $unit->min_price : null,
            'image' => $primaryUrl,
            'image_url' => $primaryUrl,
            'thumbnail_url' => $thumbUrl,
            'images' => $compact ? [] : $unitImages->map(fn (ProductImage $img) => $this->formatImage($img))->values()->all(),
            'available_stock' => round($stockQty / $factor, 3),
            'sort_order' => (int) $unit->sort_order,
        ];

        return $this->stripCostFieldsIfUnauthorized($data);
    }

    private function formatProduct(Product $product, ?int $precomputedSequence = null, bool $compact = false): array
    {
        $product->loadMissing(['images', 'units.images', 'units.barcodes']);

        $salePrice = $product->selling_price ?? $product->sale_price ?? $product->price ?? 0;
        $stockQty = (float) ($product->stock_quantity ?? 0);
        if (!empty($product->sku)) {
            $sku = $product->sku;
        } else {
            $seq = $precomputedSequence ?? $this->resolveTenantProductSequence($product);
            $sku = 'PRD-' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
        }

        $productImages = $compact
            ? []
            : $product->images
                ->map(fn (ProductImage $img) => $this->formatImage($img))
                ->values()
                ->all();

        $formattedUnits = $product->units
            ->map(fn (ProductUnit $unit) => $this->formatUnit($unit, $stockQty, $compact))
            ->values()
            ->all();

        if ($formattedUnits === []) {
            $formattedUnits = [[
                'id' => null,
                'product_id' => $product->id,
                'name' => $product->unit ?: 'قطعة',
                'unit_type' => 'base',
                'parent_unit_name' => null,
                'factor' => 1.0,
                'barcode' => $product->barcode,
                'is_default_sale' => true,
                'is_default_purchase' => true,
                'show_in_store' => true,
                'purchase_price' => (float) ($product->purchase_price ?? 0),
                'selling_price' => (float) $salePrice,
                'half_wholesale_price' => $product->half_wholesale_price !== null ? (float) $product->half_wholesale_price : null,
                'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
                'min_price' => $product->min_price !== null ? (float) $product->min_price : null,
                'image' => $product->image ?: null,
                'image_url' => $product->image ?: null,
                'thumbnail_url' => $product->image ?: null,
                'images' => [],
                'available_stock' => round($stockQty, 3),
                'sort_order' => 0,
            ]];
        }

        $primaryProductImage = $product->images->firstWhere('is_primary', true) ?? $product->images->first();
        $defaultSaleUnit = collect($formattedUnits)->firstWhere('is_default_sale', true) ?? $formattedUnits[0] ?? null;

        $resolvedImageUrl = $primaryProductImage?->url
            ?? ($product->image ?: null)
            ?? ($defaultSaleUnit['image_url'] ?? null)
            ?? collect($formattedUnits)->pluck('image_url')->filter()->first();

        $resolvedThumbnailUrl = $primaryProductImage?->thumbnail_url
            ?? $primaryProductImage?->url
            ?? ($defaultSaleUnit['thumbnail_url'] ?? null)
            ?? $resolvedImageUrl;

        $brandRelation = $product->relationLoaded('brand') ? $product->getRelation('brand') : null;
        $brandName = $brandRelation instanceof Brand
            ? $brandRelation->name
            : (is_string($product->getRawOriginal('brand')) ? $product->getRawOriginal('brand') : (is_string($product->brand) ? $product->brand : null));

        $brandDetails = $brandRelation instanceof Brand ? [
            'id' => $brandRelation->id,
            'name' => $brandRelation->name,
            'name_en' => $brandRelation->name_en,
            'slug' => $brandRelation->slug,
            'logo_url' => $brandRelation->logo_url,
        ] : null;

        if ($compact) {
            return $this->stripCostFieldsIfUnauthorized([
                'id' => $product->id,
                'tenant_id' => $product->tenant_id,
                'product_family_id' => $product->product_family_id,
                'variant_signature' => $product->variant_signature,
                'name' => $product->name,
                'name_en' => $product->name_en,
                'sku' => $sku,
                'barcode' => $product->barcode,
                'brand' => $brandName,
                'brand_id' => $product->brand_id,
                'brand_details' => $brandDetails,
                'category' => $product->category,
                'category_id' => $product->category_id,
                'category_name' => $product->category ?? 'عام',
                'unit' => $product->unit,
                'sale_price' => (float) $salePrice,
                'price' => (float) ($product->price ?? $salePrice),
                'selling_price' => (float) ($product->selling_price ?? $salePrice),
                'purchase_price' => (float) ($product->purchase_price ?? 0),
                'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
                'half_wholesale_price' => $product->half_wholesale_price !== null ? (float) $product->half_wholesale_price : null,
                'min_price' => $product->min_price !== null ? (float) $product->min_price : null,
                'stock_quantity' => $stockQty,
                'min_stock_level' => (float) ($product->min_stock_level ?? 0),
                'reorder_point' => (float) ($product->reorder_point ?? 0),
                'reorder_quantity' => (float) ($product->reorder_quantity ?? 0),
                'product_type' => (string) ($product->product_type ?? 'standard'),
                'is_scale_item' => (bool) ($product->is_scale_item ?? false),
                'expiry_date' => $product->expiry_date ? (string) substr((string) $product->expiry_date, 0, 10) : null,
                'is_taxable' => (bool) ($product->is_taxable ?? true),
                'show_in_store' => (bool) ($product->show_in_store ?? true),
                'allow_online_order' => (bool) ($product->allow_online_order ?? true),
                'is_active' => (bool) ($product->is_active ?? true),
                'image' => $resolvedImageUrl,
                'image_url' => $resolvedImageUrl,
                'thumbnail_url' => $resolvedThumbnailUrl,
                'images' => [],
                'units' => $formattedUnits,
            ]);
        }

        return $this->stripCostFieldsIfUnauthorized(array_merge($product->toArray(), [
            'brand' => $brandName,
            'brand_id' => $product->brand_id,
            'brand_details' => $brandDetails,
            'sku' => $sku,
            'sale_price' => (float) $salePrice,
            'price' => (float) ($product->price ?? $salePrice),
            'selling_price' => (float) ($product->selling_price ?? $salePrice),
            'purchase_price' => (float) ($product->purchase_price ?? 0),
            'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
            'half_wholesale_price' => $product->half_wholesale_price !== null ? (float) $product->half_wholesale_price : null,
            'min_price' => $product->min_price !== null ? (float) $product->min_price : null,
            'stock_quantity' => $stockQty,
            'min_stock_level' => (float) ($product->min_stock_level ?? 0),
            'reorder_point' => (float) ($product->reorder_point ?? 0),
            'reorder_quantity' => (float) ($product->reorder_quantity ?? 0),
            'product_type' => (string) ($product->product_type ?? 'standard'),
            'allow_online_order' => (bool) ($product->allow_online_order ?? true),
            'category_name' => $product->category ?? 'عام',
            'image' => $resolvedImageUrl,
            'image_url' => $resolvedImageUrl,
            'thumbnail_url' => $resolvedThumbnailUrl,
            'images' => $productImages,
            'units' => $formattedUnits,
        ]));
    }

    /**
     * Strip commercial cost & margin fields unless the authenticated user holds view_cost_price (MO7I-SEC-012).
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function stripCostFieldsIfUnauthorized(array $payload): array
    {
        if ($this->canViewCostPrices()) {
            return $payload;
        }

        unset(
            $payload['purchase_price'],
            $payload['cost_price'],
            $payload['wholesale_price'],
            $payload['half_wholesale_price'],
            $payload['min_price'],
        );

        return $payload;
    }

    private function canViewCostPrices(): bool
    {
        $user = auth()->user();
        if (!$user || !$user->is_active) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        if (!empty($user->role_id)) {
            $role = \App\Models\Role::find($user->role_id);

            return $role !== null
                && $role->is_active
                && ($role->tenant_id === null || (int) $role->tenant_id === (int) $user->tenant_id)
                && $role->hasActionPermission('view_cost_price');
        }

        return in_array($user->user_type, ['admin', 'owner', 'tenant_admin'], true);
    }

    /**
     * @return array<string, mixed>
     */
    private function productValidationRules(int $tenantId, bool $isUpdate = false): array
    {
        return [
            'name' => $isUpdate ? ['sometimes', 'required', 'string', 'max:255'] : ['required', 'string', 'max:255'],
            'name_en' => ['nullable', 'string', 'max:255'],
            'global_catalog_product_id' => [
                'nullable',
                'integer',
                Rule::exists('global_catalog_products', 'id')->where(fn ($q) => $q->where('status', GlobalCatalogProduct::STATUS_APPROVED)),
            ],
            'price' => ['nullable', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'half_wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'min_price' => ['nullable', 'numeric', 'min:0'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'sku' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'description' => ['nullable', 'string'],
            'stock_quantity' => ['nullable', 'numeric'],
            'min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'reorder_point' => ['nullable', 'numeric', 'min:0'],
            'reorder_quantity' => ['nullable', 'numeric', 'min:0'],
            'product_type' => ['nullable', 'string', 'in:standard,weighted,expiry,weighted_expiry,service'],
            'unit' => ['nullable', 'string', 'max:50'],
            'brand' => ['nullable', 'string', 'max:120'],
            'brand_id' => [
                'nullable',
                'integer',
                Rule::exists('brands', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'product_family_id' => [
                'nullable',
                'integer',
                Rule::exists('product_families', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'expiry_date' => ['nullable', 'date'],
            'is_taxable' => ['nullable', 'boolean'],
            'is_scale_item' => ['nullable', 'boolean'],
            'show_in_store' => ['nullable', 'boolean'],
            'allow_online_order' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'image' => ['nullable', 'string', 'max:1000'],
            'image_url' => ['nullable', 'string', 'max:1000'],
            'images' => ['nullable', 'array'],
            'images.*.url' => ['required', 'string', 'max:1000'],
            'images.*.thumbnail_url' => ['nullable', 'string', 'max:1000'],
            'images.*.path' => ['nullable', 'string', 'max:500'],
            'images.*.thumbnail_path' => ['nullable', 'string', 'max:500'],
            'images.*.disk' => ['nullable', 'string', 'max:32'],
            'images.*.alt_text' => ['nullable', 'string', 'max:255'],
            'images.*.mime_type' => ['nullable', 'string', 'max:100'],
            'images.*.size_bytes' => ['nullable', 'integer', 'min:0'],
            'images.*.is_primary' => ['nullable', 'boolean'],
            'images.*.sort_order' => ['nullable', 'integer'],
            'units' => ['nullable', 'array'],
            'units.*.id' => ['nullable', 'integer'],
            'units.*.name' => ['required', 'string', 'max:100'],
            'units.*.unit_type' => ['nullable', 'string', 'in:base,large'],
            'units.*.parent_unit_name' => ['nullable', 'string', 'max:100'],
            'units.*.factor' => ['nullable', 'numeric', 'min:0.0001'],
            'units.*.barcode' => ['nullable', 'string', 'max:100'],
            'units.*.barcodes' => ['nullable', 'array'],
            'units.*.barcodes.*.barcode' => ['required', 'string', 'max:100'],
            'units.*.barcodes.*.type' => ['nullable', 'string', 'in:manufacturer,carton,internal,alias'],
            'units.*.barcodes.*.is_primary' => ['nullable', 'boolean'],
            'units.*.is_default_sale' => ['nullable', 'boolean'],
            'units.*.is_default_purchase' => ['nullable', 'boolean'],
            'units.*.show_in_store' => ['nullable', 'boolean'],
            'units.*.purchase_price' => ['nullable', 'numeric', 'min:0'],
            'units.*.selling_price' => ['nullable', 'numeric', 'min:0'],
            'units.*.half_wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'units.*.wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'units.*.min_price' => ['nullable', 'numeric', 'min:0'],
            'units.*.image' => ['nullable', 'string', 'max:1000'],
            'units.*.image_url' => ['nullable', 'string', 'max:1000'],
            'units.*.images' => ['nullable', 'array'],
            'units.*.images.*.url' => ['required', 'string', 'max:1000'],
            'units.*.images.*.thumbnail_url' => ['nullable', 'string', 'max:1000'],
            'units.*.images.*.path' => ['nullable', 'string', 'max:500'],
            'units.*.images.*.thumbnail_path' => ['nullable', 'string', 'max:500'],
            'units.*.images.*.disk' => ['nullable', 'string', 'max:32'],
            'units.*.images.*.alt_text' => ['nullable', 'string', 'max:255'],
            'units.*.images.*.mime_type' => ['nullable', 'string', 'max:100'],
            'units.*.images.*.size_bytes' => ['nullable', 'integer', 'min:0'],
            'units.*.images.*.is_primary' => ['nullable', 'boolean'],
            'units.*.images.*.sort_order' => ['nullable', 'integer'],
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $imagesInput
     */
    private function syncImageGallery(
        int $tenantId,
        int $productId,
        ?int $unitId,
        array $imagesInput,
    ): ?string {
        $query = ProductImage::where('tenant_id', $tenantId)
            ->where('product_id', $productId);
        if ($unitId === null) {
            $query->whereNull('product_unit_id');
        } else {
            $query->where('product_unit_id', $unitId);
        }
        $query->delete();

        $normalized = [];
        foreach ($imagesInput as $idx => $img) {
            $url = trim((string) ($img['url'] ?? ''));
            if ($url === '') {
                continue;
            }
            $rawPath = isset($img['path']) && trim((string) $img['path']) !== '' ? trim((string) $img['path']) : null;
            if (str_starts_with($url, '/api/media/catalog/') || ($rawPath !== null && str_starts_with($rawPath, 'catalog/'))) {
                try {
                    $copied = $this->catalogMedia->copyOrImportImage(
                        rawUrlOrPath: $rawPath ? '/api/media/' . ltrim($rawPath, '/') : $url,
                        targetPrefix: "tenants/{$tenantId}/products",
                        existingThumbPath: isset($img['thumbnail_path']) ? (string) $img['thumbnail_path'] : null,
                        altText: isset($img['alt_text']) ? Str::limit(trim((string) $img['alt_text']), 255, '') : null,
                        isPrimary: (bool) ($img['is_primary'] ?? false),
                        sortOrder: isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
                    );
                    $normalized[] = $copied;
                    continue;
                } catch (\Throwable) {
                    // Fall back to provided metadata if file read fails
                }
            }
            $normalized[] = [
                'url' => $url,
                'thumbnail_url' => trim((string) ($img['thumbnail_url'] ?? '')) ?: $url,
                'path' => $rawPath,
                'thumbnail_path' => isset($img['thumbnail_path']) && trim((string) $img['thumbnail_path']) !== '' ? trim((string) $img['thumbnail_path']) : null,
                'disk' => trim((string) ($img['disk'] ?? '')) ?: (str_starts_with($url, '/api/media/') ? 'public' : 'external'),
                'alt_text' => isset($img['alt_text']) ? Str::limit(trim((string) $img['alt_text']), 255, '') : null,
                'mime_type' => isset($img['mime_type']) ? Str::limit(trim((string) $img['mime_type']), 100, '') : null,
                'size_bytes' => isset($img['size_bytes']) ? (int) $img['size_bytes'] : null,
                'is_primary' => (bool) ($img['is_primary'] ?? false),
                'sort_order' => isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
            ];
        }

        if ($normalized === []) {
            return null;
        }

        $hasPrimary = false;
        foreach ($normalized as &$entry) {
            if ($entry['is_primary'] && !$hasPrimary) {
                $hasPrimary = true;
            } else {
                $entry['is_primary'] = false;
            }
        }
        unset($entry);

        if (!$hasPrimary) {
            $normalized[0]['is_primary'] = true;
        }

        $primaryUrl = null;
        foreach ($normalized as $entry) {
            $created = ProductImage::create(array_merge($entry, [
                'tenant_id' => $tenantId,
                'product_id' => $productId,
                'product_unit_id' => $unitId,
            ]));
            if ($created->is_primary) {
                $primaryUrl = $created->url;
            }
        }

        return $primaryUrl ?? $normalized[0]['url'];
    }

    private function syncUnitsAndImages(
        Product $product,
        int $tenantId,
        array $validated,
        bool $isUpdate,
    ): void {
        $primaryProductImage = null;

        if (array_key_exists('images', $validated)) {
            $primaryProductImage = $this->syncImageGallery(
                $tenantId,
                $product->id,
                null,
                is_array($validated['images']) ? $validated['images'] : [],
            );
        } elseif (array_key_exists('image_url', $validated) || array_key_exists('image', $validated)) {
            $singleUrl = trim((string) ($validated['image_url'] ?? $validated['image'] ?? ''));
            $primaryProductImage = $this->syncImageGallery(
                $tenantId,
                $product->id,
                null,
                $singleUrl !== '' ? [['url' => $singleUrl, 'is_primary' => true]] : [],
            );
        } else {
            $existingPrimary = ProductImage::where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->whereNull('product_unit_id')
                ->orderByDesc('is_primary')
                ->orderBy('sort_order')
                ->first();
            $primaryProductImage = $existingPrimary?->url ?? ($product->image ?: null);
        }

        $unitsInput = $validated['units'] ?? null;
        if (is_array($unitsInput) && count($unitsInput) > 0) {
            $hasDefaultSale = collect($unitsInput)->contains(fn ($u) => !empty($u['is_default_sale']));
            $hasDefaultPurchase = collect($unitsInput)->contains(fn ($u) => !empty($u['is_default_purchase']));
            $keptUnitIds = [];
            $defaultSaleUnit = null;

            foreach (array_values($unitsInput) as $idx => $u) {
                $unitId = isset($u['id']) ? (int) $u['id'] : null;
                $unitName = trim((string) $u['name']);
                $unit = null;
                if ($unitId) {
                    $unit = ProductUnit::where('tenant_id', $tenantId)
                        ->where('product_id', $product->id)
                        ->find($unitId);
                }
                if (!$unit && $unitName !== '') {
                    $unit = ProductUnit::where('tenant_id', $tenantId)
                        ->where('product_id', $product->id)
                        ->where('name', $unitName)
                        ->when($keptUnitIds !== [], fn ($q) => $q->whereNotIn('id', $keptUnitIds))
                        ->orderBy('id')
                        ->first();
                }

                $isDefaultSale = $hasDefaultSale ? !empty($u['is_default_sale']) : ($idx === 0);
                $isDefaultPurchase = $hasDefaultPurchase ? !empty($u['is_default_purchase']) : ($idx === 0);
                $unitType = ($u['unit_type'] ?? null) === 'large' || ($idx > 0 && ($u['unit_type'] ?? null) !== 'base')
                    ? 'large'
                    : 'base';
                $factor = $unitType === 'base' ? 1.0 : max(0.0001, (float) ($u['factor'] ?? 1));

                $attributes = [
                    'tenant_id' => $tenantId,
                    'product_id' => $product->id,
                    'name' => trim((string) $u['name']),
                    'unit_type' => $unitType,
                    'parent_unit_name' => isset($u['parent_unit_name']) ? trim((string) $u['parent_unit_name']) ?: null : null,
                    'factor' => $factor,
                    'barcode' => isset($u['barcode']) && trim((string) $u['barcode']) !== '' ? trim((string) $u['barcode']) : null,
                    'is_default_sale' => $isDefaultSale,
                    'is_default_purchase' => $isDefaultPurchase,
                    'show_in_store' => array_key_exists('show_in_store', $u) ? (bool) $u['show_in_store'] : true,
                    'purchase_price' => (float) ($u['purchase_price'] ?? 0),
                    'selling_price' => (float) ($u['selling_price'] ?? 0),
                    'half_wholesale_price' => array_key_exists('half_wholesale_price', $u) && $u['half_wholesale_price'] !== null
                        ? (float) $u['half_wholesale_price']
                        : null,
                    'wholesale_price' => array_key_exists('wholesale_price', $u) && $u['wholesale_price'] !== null
                        ? (float) $u['wholesale_price']
                        : null,
                    'min_price' => array_key_exists('min_price', $u) && $u['min_price'] !== null
                        ? (float) $u['min_price']
                        : null,
                    'sort_order' => $idx,
                ];

                if ($unit) {
                    $unit->update($attributes);
                } else {
                    $unit = ProductUnit::create($attributes);
                }

                $unitPrimaryImage = null;
                if (array_key_exists('images', $u)) {
                    $unitPrimaryImage = $this->syncImageGallery(
                        $tenantId,
                        $product->id,
                        $unit->id,
                        is_array($u['images']) ? $u['images'] : [],
                    );
                } elseif (array_key_exists('image_url', $u) || array_key_exists('image', $u)) {
                    $singleUnitUrl = trim((string) ($u['image_url'] ?? $u['image'] ?? ''));
                    $unitPrimaryImage = $this->syncImageGallery(
                        $tenantId,
                        $product->id,
                        $unit->id,
                        $singleUnitUrl !== '' ? [['url' => $singleUnitUrl, 'is_primary' => true]] : [],
                    );
                } else {
                    $existingUnitImg = ProductImage::where('tenant_id', $tenantId)
                        ->where('product_id', $product->id)
                        ->where('product_unit_id', $unit->id)
                        ->orderByDesc('is_primary')
                        ->orderBy('sort_order')
                        ->first();
                    $unitPrimaryImage = $existingUnitImg?->url;
                }

                $unit->update([
                    'image' => $unitPrimaryImage && strlen($unitPrimaryImage) <= 500 ? $unitPrimaryImage : null,
                ]);

                if (array_key_exists('barcodes', $u) && is_array($u['barcodes'])) {
                    $this->barcodeService->syncUnitBarcodes($tenantId, $unit, $u['barcodes']);
                } elseif (array_key_exists('barcode', $u)) {
                    $singleCode = trim((string) ($u['barcode'] ?? ''));
                    $this->barcodeService->syncUnitBarcodes(
                        $tenantId,
                        $unit,
                        $singleCode !== '' ? [['barcode' => $singleCode, 'type' => $unitType === 'large' ? 'carton' : 'manufacturer', 'is_primary' => true]] : [],
                    );
                }

                $keptUnitIds[] = $unit->id;
                if ($isDefaultSale || $defaultSaleUnit === null) {
                    $defaultSaleUnit = $unit;
                }
            }

            ProductUnit::where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->whereNotIn('id', $keptUnitIds)
                ->delete();

            if ($defaultSaleUnit) {
                $product->unit = $defaultSaleUnit->name;
                $product->barcode = $defaultSaleUnit->barcode;
                $product->purchase_price = $defaultSaleUnit->purchase_price;
                $product->selling_price = $defaultSaleUnit->selling_price;
                $product->sale_price = $defaultSaleUnit->selling_price;
                $product->price = $defaultSaleUnit->selling_price;
                $product->wholesale_price = $defaultSaleUnit->wholesale_price;
                $product->half_wholesale_price = $defaultSaleUnit->half_wholesale_price;
                $product->min_price = $defaultSaleUnit->min_price;
            }
        } elseif (!$isUpdate || ProductUnit::where('tenant_id', $tenantId)->where('product_id', $product->id)->count() === 0) {
            ProductUnit::create([
                'tenant_id' => $tenantId,
                'product_id' => $product->id,
                'name' => $product->unit ?: 'قطعة',
                'unit_type' => 'base',
                'parent_unit_name' => null,
                'factor' => 1.0,
                'barcode' => $product->barcode,
                'is_default_sale' => true,
                'is_default_purchase' => true,
                'show_in_store' => true,
                'purchase_price' => (float) ($product->purchase_price ?? 0),
                'selling_price' => (float) ($product->selling_price ?? $product->price ?? 0),
                'half_wholesale_price' => $product->half_wholesale_price,
                'wholesale_price' => $product->wholesale_price,
                'min_price' => $product->min_price,
                'image' => $primaryProductImage && strlen($primaryProductImage) <= 500 ? $primaryProductImage : null,
                'sort_order' => 0,
            ]);
        } else {
            $defaultUnit = ProductUnit::where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->orderByDesc('is_default_sale')
                ->orderBy('id')
                ->first();
            if ($defaultUnit) {
                $defaultUnit->update([
                    'name' => $product->unit ?: $defaultUnit->name,
                    'barcode' => $product->barcode,
                    'purchase_price' => (float) ($product->purchase_price ?? $defaultUnit->purchase_price),
                    'selling_price' => (float) ($product->selling_price ?? $product->price ?? $defaultUnit->selling_price),
                    'half_wholesale_price' => $product->half_wholesale_price,
                    'wholesale_price' => $product->wholesale_price,
                    'min_price' => $product->min_price,
                ]);
            }
        }

        $fallbackUnitImage = ProductUnit::where('tenant_id', $tenantId)
            ->where('product_id', $product->id)
            ->whereNotNull('image')
            ->orderByDesc('is_default_sale')
            ->orderBy('sort_order')
            ->value('image');

        $finalImage = $primaryProductImage ?: $fallbackUnitImage;
        $product->image = $finalImage && strlen($finalImage) <= 255 ? $finalImage : null;
        $product->save();
    }

    public function index(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);

        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [
                    'data' => [],
                    'total' => 0,
                ],
            ]);
        }

        $isPosCompact = $request->boolean('pos_compact');
        $groupByFamily = $request->boolean('group_by_family');
        $isPosQuickPick = $request->boolean('pos_quick_pick');

        $query = Product::query()->with(['images', 'units.images', 'units.barcodes', 'brand']);

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->query('category_id'));
        } elseif ($request->filled('category') && $request->category !== 'الكل') {
            $query->where('category', $request->category);
        }

        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->query('brand_id'));
        } elseif ($request->filled('brand') && $request->brand !== 'الكل') {
            $query->where('brand', $request->brand);
        }

        if ($request->filled('family_id')) {
            $query->where('product_family_id', (int) $request->query('family_id'));
        }

        $searchTerm = $request->filled('search')
            ? mb_strtolower(trim((string) $request->search), 'UTF-8')
            : null;

        if ($searchTerm !== null && $searchTerm !== '') {
            $query->where(function ($q) use ($searchTerm) {
                $q->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$searchTerm}%"])
                    ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', ["%{$searchTerm}%"])
                    ->orWhereHas('units', function ($uq) use ($searchTerm) {
                        $uq->whereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"])
                            ->orWhereHas('barcodes', function ($bq) use ($searchTerm) {
                                $bq->whereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"]);
                            });
                    });
            });
        }

        if ($isPosQuickPick) {
            $query->where('stock_quantity', '>', 0)
                ->where(function ($barcodeQuery) {
                    $barcodeQuery->whereNull('barcode')->orWhere('barcode', '');
                })
                ->whereDoesntHave('units', function ($unitQuery) {
                    $unitQuery->whereNotNull('barcode')->where('barcode', '!=', '');
                })
                ->whereDoesntHave('units.barcodes', function ($registeredQuery) {
                    $registeredQuery->whereNotNull('barcode')->where('barcode', '!=', '');
                });
        }

        $excludeFamilyMembersFromList = $isPosCompact && $groupByFamily && !$request->filled('family_id') && !$isPosQuickPick;
        if ($excludeFamilyMembersFromList) {
            $query->whereNull('product_family_id');
        }

        $sortByName = $isPosCompact || $request->query('sort') === 'name_asc';
        if ($sortByName) {
            $query->orderBy('name', 'asc')->orderBy('id', 'asc');
        } else {
            $query->orderBy('id', 'asc');
        }

        $paginator = null;
        if ($isPosCompact && $request->filled('per_page')) {
            $perPage = min(max((int) $request->query('per_page', 120), 1), 500);
            $paginator = $query->paginate($perPage);
            $productModels = collect($paginator->items());
        } else {
            $productModels = $query->get();
        }

        $seqMap = $this->resolveTenantProductSequenceMap($tenantId, $productModels);
        $products = $productModels->map(
            fn (Product $product) => $this->formatProduct($product, $seqMap[(int) $product->id] ?? null, $isPosCompact)
        );

        $payload = [
            'data' => $products,
            'total' => $paginator ? $paginator->total() : $products->count(),
        ];

        if ($paginator) {
            $payload['current_page'] = $paginator->currentPage();
            $payload['last_page'] = $paginator->lastPage();
            $payload['per_page'] = $paginator->perPage();
        }

        if ($groupByFamily && !$isPosQuickPick) {
            if ($excludeFamilyMembersFromList) {
                $page = max(1, (int) $request->query('page', 1));
                if ($page > 1) {
                    $payload['families'] = [];
                } else {
                    $familyQuery = ProductFamily::query()->where('tenant_id', $tenantId);

                    if ($request->filled('category_id')) {
                        $familyQuery->where('category_id', (int) $request->query('category_id'));
                    } elseif ($request->filled('category') && $request->category !== 'الكل') {
                        $categoryName = (string) $request->category;
                        $familyQuery->where(function ($fq) use ($categoryName) {
                            $fq->whereHas('category', fn ($cq) => $cq->where('name', $categoryName))
                                ->orWhereHas('products', fn ($pq) => $pq->where('category', $categoryName));
                        });
                    }

                    if ($request->filled('brand_id')) {
                        $familyQuery->where('brand_id', (int) $request->query('brand_id'));
                    } elseif ($request->filled('brand') && $request->brand !== 'الكل') {
                        $brandName = (string) $request->brand;
                        $familyQuery->where(function ($fq) use ($brandName) {
                            $fq->whereHas('brand', fn ($bq) => $bq->where('name', $brandName))
                                ->orWhereHas('products', fn ($pq) => $pq->where('brand', $brandName));
                        });
                    }

                    if ($searchTerm !== null && $searchTerm !== '') {
                        $familyQuery->where(function ($fq) use ($searchTerm) {
                            $fq->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                ->orWhereRaw('LOWER(COALESCE(name_en, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                ->orWhereHas('products', function ($pq) use ($searchTerm) {
                                    $pq->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                        ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                        ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                        ->orWhereHas('units', function ($uq) use ($searchTerm) {
                                            $uq->whereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"])
                                                ->orWhereHas('barcodes', function ($bq) use ($searchTerm) {
                                                    $bq->whereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$searchTerm}%"]);
                                                });
                                        });
                                });
                        });
                    }

                    $familyModels = $familyQuery
                        ->with(['brand', 'category', 'attributes.values', 'products.images', 'products.units.images'])
                        ->orderBy('name')
                        ->get();

                    $payload['families'] = $this->familyService->formatFamiliesCollection($familyModels, true);
                }
            } else {
                $familyIds = $productModels->pluck('product_family_id')->filter()->unique()->values()->all();
                if ($familyIds === []) {
                    $payload['families'] = [];
                } else {
                    $familyModels = ProductFamily::query()
                        ->where('tenant_id', $tenantId)
                        ->whereIn('id', $familyIds)
                        ->with(['brand', 'category', 'attributes.values', 'products.images', 'products.units.images'])
                        ->orderBy('name')
                        ->get();
                    $payload['families'] = $this->familyService->formatFamiliesCollection($familyModels, $isPosCompact);
                }
            }
        }

        return response()->json([
            'status' => 'success',
            'data' => $payload,
        ]);
    }

    public function show(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::with(['images', 'units.images'])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $this->formatProduct($product),
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);

        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to create products.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate($this->productValidationRules((int) $tenantId, false));

        if (!empty($validated['category_id']) && empty($validated['category'])) {
            $cat = ProductCategory::where('tenant_id', $tenantId)->find($validated['category_id']);
            if ($cat) {
                $validated['category'] = $cat->name;
            }
        }

        if (!empty($validated['brand_id'])) {
            $brandModel = Brand::where('tenant_id', $tenantId)->find($validated['brand_id']);
            if ($brandModel) {
                $validated['brand'] = $brandModel->name;
            }
        }

        $resolvedPrice = $validated['selling_price'] ?? $validated['sale_price'] ?? $validated['price'] ?? 0;
        $validated['price'] = $validated['price'] ?? $resolvedPrice;
        $validated['selling_price'] = $validated['selling_price'] ?? $resolvedPrice;
        $validated['sale_price'] = $validated['sale_price'] ?? $resolvedPrice;

        $this->quotaGuard->ensureWithinLimit($tenantId, 'products');

        $product = DB::transaction(function () use ($validated, $tenantId, $request) {
            if (empty($validated['sku'])) {
                $validated['sku'] = $this->generateNextTenantSku((int) $tenantId);
            }

            $productAttributes = collect($validated)
                ->except(['units', 'images', 'image_url'])
                ->all();
            if (isset($productAttributes['image']) && strlen((string) $productAttributes['image']) > 255) {
                $productAttributes['image'] = null;
            }

            $product = Product::create(array_merge($productAttributes, [
                'tenant_id' => $tenantId,
            ]));

            $this->syncUnitsAndImages($product, (int) $tenantId, $validated, false);

            $openingStock = round((float) ($product->stock_quantity ?? 0), 3);
            if ($openingStock > 0) {
                $warehouse = Warehouse::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('status', 'active')
                    ->orderBy('id')
                    ->first()
                    ?? Warehouse::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->orderBy('id')
                        ->first();

                if (!$warehouse) {
                    $warehouse = Warehouse::create([
                        'tenant_id' => $tenantId,
                        'code' => 'WH-MAIN-' . $tenantId,
                        'name' => 'المستودع الرئيسي',
                        'keeper_id' => $request->user()?->id,
                        'status' => 'active',
                    ]);
                }

                $inventory = WarehouseInventory::firstOrNew([
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                ]);
                $inventory->tenant_id = $tenantId;
                $inventory->quantity = $openingStock;
                $inventory->reserved_quantity = (float) ($inventory->reserved_quantity ?? 0);
                $inventory->save();

                StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'type' => 'in',
                    'quantity' => $openingStock,
                    'balance_after' => $inventory->quantity,
                    'reference_type' => 'opening_stock',
                    'reference_id' => $product->id,
                    'notes' => 'رصيد افتتاحي عند إنشاء الصنف',
                    'created_by' => $request->user()?->id,
                ]);
            }

            if (!empty($product->global_catalog_product_id)) {
                GlobalCatalogProduct::where('id', (int) $product->global_catalog_product_id)
                    ->increment('imports_count');
            }

            return $product->fresh(['images', 'units.images']);
        });

        return response()->json([
            'status' => 'success',
            'data' => $this->formatProduct($product),
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);

        $validated = $request->validate($this->productValidationRules((int) $tenantId, true));

        if (!empty($validated['category_id']) && !array_key_exists('category', $validated)) {
            $cat = ProductCategory::where('tenant_id', $tenantId)->find($validated['category_id']);
            if ($cat) {
                $validated['category'] = $cat->name;
            }
        }

        if (array_key_exists('brand_id', $validated)) {
            if ($validated['brand_id']) {
                $brandModel = Brand::where('tenant_id', $tenantId)->find($validated['brand_id']);
                if ($brandModel) {
                    $validated['brand'] = $brandModel->name;
                }
            } elseif (!array_key_exists('brand', $validated)) {
                $validated['brand'] = null;
            }
        }

        $resolvedPrice = $validated['selling_price'] ?? $validated['sale_price'] ?? $validated['price'] ?? null;
        if ($resolvedPrice !== null) {
            $validated['price'] = $validated['price'] ?? $resolvedPrice;
            $validated['selling_price'] = $validated['selling_price'] ?? $resolvedPrice;
            $validated['sale_price'] = $validated['sale_price'] ?? $resolvedPrice;
        }

        $updated = DB::transaction(function () use ($product, $validated, $tenantId) {
            $productAttributes = collect($validated)
                ->except(['units', 'images', 'image_url'])
                ->all();
            if (isset($productAttributes['image']) && strlen((string) $productAttributes['image']) > 255) {
                $productAttributes['image'] = null;
            }

            if ($productAttributes !== []) {
                $product->update($productAttributes);
            }

            $this->syncUnitsAndImages($product, (int) $tenantId, $validated, true);

            return $product->fresh(['images', 'units.images']);
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات الصنف بنجاح.',
            'data' => $this->formatProduct($updated),
        ]);
    }

    public function destroy(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);
        $product->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الصنف بنجاح.',
        ]);
    }

    public function movements(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);

        $transactions = StockTransaction::with(['warehouse:id,name,code', 'creator:id,name'])
            ->where('product_id', $product->id)
            ->orderByDesc('id')
            ->paginate((int) $request->input('per_page', 50));

        return response()->json([
            'status' => 'success',
            'product' => $this->formatProduct($product),
            'data' => $transactions,
        ]);
    }

    public function indexCategories(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['status' => 'success', 'data' => []]);
        }

        $categories = ProductCategory::query()
            ->withCount('products')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        // Fallback: if product_categories has no rows yet, include distinct legacy product.category names
        if ($categories->isEmpty()) {
            $legacyNames = Product::query()
                ->whereNotNull('category')
                ->where('category', '!=', '')
                ->distinct()
                ->pluck('category');

            foreach ($legacyNames as $idx => $name) {
                $cat = ProductCategory::create([
                    'tenant_id' => $tenantId,
                    'name' => $name,
                    'slug' => Str::slug($name) ?: ('cat-' . ($idx + 1)),
                    'sort_order' => $idx,
                    'is_active' => true,
                ]);
                Product::where('category', $name)->whereNull('category_id')->update(['category_id' => $cat->id]);
            }

            $categories = ProductCategory::query()
                ->withCount('products')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();
        }

        $this->backfillCategoryCodes($tenantId, $categories);

        return response()->json([
            'status' => 'success',
            'data' => $categories,
        ]);
    }

    /**
     * Next free "CAT-###" code, numbered per tenant (never from the global row id).
     */
    private function nextCategoryCode(int $tenantId): string
    {
        $used = ProductCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('code')
            ->pluck('code')
            ->all();

        $next = ProductCategory::withoutGlobalScopes()->where('tenant_id', $tenantId)->count() + 1;
        do {
            $code = 'CAT-' . str_pad((string) $next, 3, '0', STR_PAD_LEFT);
            $next++;
        } while (in_array($code, $used, true));

        return $code;
    }

    /**
     * Give legacy categories without a code a stable per-tenant code, in display order.
     *
     * @param  \Illuminate\Support\Collection<int, ProductCategory>  $categories
     */
    private function backfillCategoryCodes(int $tenantId, $categories): void
    {
        $used = $categories->pluck('code')->filter()->all();
        $counter = 1;

        foreach ($categories as $category) {
            if (filled($category->code)) {
                continue;
            }
            do {
                $code = 'CAT-' . str_pad((string) $counter, 3, '0', STR_PAD_LEFT);
                $counter++;
            } while (in_array($code, $used, true));

            $used[] = $code;
            ProductCategory::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($category->id)
                ->update(['code' => $code]);
            $category->code = $code;
        }
    }

    public function storeCategory(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'name_en' => ['nullable', 'string', 'max:150'],
            'parent_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'code' => ['nullable', 'string', 'max:60'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $category = ProductCategory::create([
            'tenant_id' => $tenantId,
            'parent_id' => $validated['parent_id'] ?? null,
            'name' => trim($validated['name']),
            'name_en' => $validated['name_en'] ?? null,
            'slug' => Str::slug($validated['name']) ?: ('cat-' . Str::lower(Str::random(6))),
            'code' => filled($validated['code'] ?? null) ? $validated['code'] : $this->nextCategoryCode($tenantId),
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء التصنيف بنجاح.',
            'data' => $category->loadCount('products'),
        ], 201);
    }

    public function updateCategory(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $category = ProductCategory::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'name_en' => ['nullable', 'string', 'max:150'],
            'parent_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'code' => ['nullable', 'string', 'max:60'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $oldName = $category->name;
        $category->update($validated);

        if (isset($validated['name']) && $validated['name'] !== $oldName) {
            Product::where('category_id', $category->id)->update(['category' => $category->name]);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث التصنيف بنجاح.',
            'data' => $category->fresh()->loadCount('products'),
        ]);
    }

    public function destroyCategory(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $category = ProductCategory::findOrFail($id);
        Product::where('category_id', $category->id)->update(['category_id' => null]);
        $category->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف التصنيف بنجاح.',
        ]);
    }

    public function bulkImportMedia(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $request->validate([
            'zip_file' => ['nullable', 'file', 'mimes:zip', 'max:51200'],
            'csv_file' => ['nullable', 'file', 'mimes:csv,txt', 'max:5120'],
            'dry_run' => ['nullable'],
        ]);

        if (!$request->hasFile('zip_file') && !$request->hasFile('csv_file')) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى إرفاق أرشيف ZIP أو ملف CSV للاستيراد.',
            ], 422);
        }

        $dryRun = filter_var($request->input('dry_run', false), FILTER_VALIDATE_BOOLEAN);
        $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
        $allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

        $products = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['units' => fn ($q) => $q->withoutGlobalScopes()->where('tenant_id', $tenantId)])
            ->get();

        $unitsByBarcode = [];
        $unitsBySkuAndName = [];
        $productsBySku = [];
        $productsByBarcode = [];

        foreach ($products as $product) {
            if (filled($product->sku)) {
                $productsBySku[mb_strtolower(trim((string) $product->sku), 'UTF-8')] = $product;
            }
            if (filled($product->barcode)) {
                $productsByBarcode[mb_strtolower(trim((string) $product->barcode), 'UTF-8')] = $product;
            }
            foreach ($product->units as $unit) {
                if (filled($unit->barcode)) {
                    $unitsByBarcode[mb_strtolower(trim((string) $unit->barcode), 'UTF-8')] = [$product, $unit];
                }
                if (filled($product->sku) && filled($unit->name)) {
                    $key = mb_strtolower(trim((string) $product->sku) . '__' . trim((string) $unit->name), 'UTF-8');
                    $unitsBySkuAndName[$key] = [$product, $unit];
                }
            }
        }

        // Load ZIP archive entries if provided
        $zipEntries = [];
        if ($request->hasFile('zip_file')) {
            if (!class_exists(\ZipArchive::class)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'PHP ZipArchive extension is not available.',
                ], 500);
            }

            $zip = new \ZipArchive();
            $zipRealPath = $request->file('zip_file')->getRealPath();
            if ($zip->open($zipRealPath) !== true) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تعذر فتح ملف ZIP المرفق.',
                ], 422);
            }

            $maxEntries = 200;
            $maxFileBytes = 10 * 1024 * 1024;
            $maxTotalUncompressedBytes = 50 * 1024 * 1024;
            $maxCompressionRatio = 100.0;

            if ($zip->numFiles > $maxEntries) {
                $zip->close();
                return response()->json([
                    'status' => 'error',
                    'message' => "ملف ZIP يتجاوز الحد الأقصى لعدد الملفات ({$maxEntries}).",
                ], 422);
            }

            $totalUncompressedBytes = 0;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                if ($stat === false) {
                    continue;
                }
                $entryName = (string) ($stat['name'] ?? '');
                if (str_ends_with($entryName, '/')) {
                    continue;
                }
                if (str_starts_with($entryName, '__MACOSX/') || str_starts_with(basename($entryName), '.')) {
                    continue;
                }
                if (str_contains($entryName, '..') || str_contains($entryName, '\\') || str_contains($entryName, "\0")) {
                    $zipEntries[] = [
                        'name' => $entryName,
                        'basename' => basename($entryName),
                        'unsafe' => true,
                        'bytes' => null,
                    ];
                    continue;
                }

                $entrySize = (int) ($stat['size'] ?? 0);
                $compSize = (int) ($stat['comp_size'] ?? 0);
                if ($entrySize > $maxFileBytes || ($compSize > 0 && ($entrySize / $compSize) > $maxCompressionRatio)) {
                    $zip->close();
                    return response()->json([
                        'status' => 'error',
                        'message' => "أحد ملفات ZIP يتجاوز الحد المسموح للحجم أو نسبة الضغط ({$entryName}).",
                    ], 422);
                }

                $totalUncompressedBytes += $entrySize;
                if ($totalUncompressedBytes > $maxTotalUncompressedBytes) {
                    $zip->close();
                    return response()->json([
                        'status' => 'error',
                        'message' => 'إجمالي حجم ملفات ZIP بعد فك الضغط يتجاوز الحد الأقصى المسموح به (50MB).',
                    ], 422);
                }

                $bytes = $zip->getFromIndex($i);
                $zipEntries[] = [
                    'name' => $entryName,
                    'basename' => basename($entryName),
                    'unsafe' => false,
                    'bytes' => is_string($bytes) ? $bytes : null,
                ];
            }
            $zip->close();
        }

        $zipLookup = [];
        foreach ($zipEntries as $entry) {
            $zipLookup[mb_strtolower($entry['name'], 'UTF-8')] = $entry;
            $zipLookup[mb_strtolower($entry['basename'], 'UTF-8')] = $entry;
        }

        $validateBytes = function (?string $bytes, string $filename) use ($allowedExtensions, $allowedMimes): array {
            $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
            if ($ext === '' || !in_array($ext, $allowedExtensions, true)) {
                return [false, null, "امتداد الملف غير مسموح به ({$ext})."];
            }
            if ($bytes === null || $bytes === '') {
                return [false, null, 'ملف الصورة فارغ أو تعذر قراءته.'];
            }
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $mime = (string) $finfo->buffer($bytes);
            if (!in_array($mime, $allowedMimes, true)) {
                return [false, $mime, "محتوى الملف الفعلي ({$mime}) لا يطابق صورة صالحة."];
            }
            return [true, $mime, null];
        };

        $itemsReport = [];
        $summary = [
            'total' => 0,
            'matched_units' => 0,
            'matched_products' => 0,
            'unmatched' => 0,
            'rejected' => 0,
            'imported' => 0,
        ];

        $commitImage = function (
            Product $product,
            ?ProductUnit $unit,
            ?string $bytes,
            ?string $externalUrl,
            string $ext,
            string $mime,
            bool $isPrimary,
            int $sortOrder
        ) use ($tenantId, $dryRun): ?string {
            if ($dryRun) {
                return $externalUrl ?: '/api/media/tenants/' . $tenantId . '/products/preview.' . $ext;
            }

            $storedPath = null;
            $url = $externalUrl;
            $sizeBytes = $bytes !== null ? strlen($bytes) : null;

            if ($bytes !== null) {
                $normalizedExt = $ext === 'jpeg' ? 'jpg' : $ext;
                $filename = (string) Str::uuid() . '.' . $normalizedExt;
                $storedPath = "tenants/{$tenantId}/products/{$filename}";
                Storage::disk('public')->put($storedPath, $bytes);
                $url = '/api/media/' . $storedPath;
            }

            if (!$url) {
                return null;
            }

            DB::transaction(function () use ($tenantId, $product, $unit, $storedPath, $url, $mime, $sizeBytes, $isPrimary, $sortOrder) {
                $existingQuery = ProductImage::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', $product->id);
                if ($unit) {
                    $existingQuery->where('product_unit_id', $unit->id);
                } else {
                    $existingQuery->whereNull('product_unit_id');
                }
                $hasAny = (clone $existingQuery)->exists();
                $makePrimary = $isPrimary || !$hasAny;

                if ($makePrimary) {
                    (clone $existingQuery)->update(['is_primary' => false]);
                }

                ProductImage::create([
                    'tenant_id' => $tenantId,
                    'product_id' => $product->id,
                    'product_unit_id' => $unit?->id,
                    'disk' => $storedPath ? 'public' : 'external',
                    'path' => $storedPath,
                    'thumbnail_path' => $storedPath,
                    'url' => $url,
                    'thumbnail_url' => $url,
                    'mime_type' => $mime ?: 'image/jpeg',
                    'size_bytes' => $sizeBytes,
                    'is_primary' => $makePrimary,
                    'sort_order' => $sortOrder,
                ]);

                if ($unit) {
                    if ($makePrimary || blank($unit->image)) {
                        $unit->update(['image' => Str::limit($url, 500, '')]);
                    }
                    if (blank($product->image)) {
                        $product->update(['image' => Str::limit($url, 255, '')]);
                    }
                } elseif ($makePrimary || blank($product->image)) {
                    $product->update(['image' => Str::limit($url, 255, '')]);
                }
            });

            return $url;
        };

        if ($request->hasFile('csv_file')) {
            $csvRaw = file_get_contents($request->file('csv_file')->getRealPath()) ?: '';
            $csvRaw = preg_replace('/^\xEF\xBB\xBF/', '', $csvRaw) ?? $csvRaw;
            $lines = preg_split("/\r\n|\n|\r/", trim($csvRaw)) ?: [];

            if (count($lines) > 1) {
                $headers = array_map(
                    fn ($h) => mb_strtolower(trim((string) $h), 'UTF-8'),
                    str_getcsv(array_shift($lines))
                );

                foreach ($lines as $rowIdx => $line) {
                    if (trim($line) === '') {
                        continue;
                    }
                    $summary['total']++;
                    $cols = str_getcsv($line);
                    $row = [];
                    foreach ($headers as $idx => $key) {
                        $row[$key] = trim((string) ($cols[$idx] ?? ''));
                    }

                    $skuVal = mb_strtolower($row['sku'] ?? '', 'UTF-8');
                    $prodBarcodeVal = mb_strtolower($row['product_barcode'] ?? '', 'UTF-8');
                    $unitBarcodeVal = mb_strtolower($row['unit_barcode'] ?? '', 'UTF-8');
                    $unitNameVal = mb_strtolower($row['unit_name'] ?? '', 'UTF-8');
                    $imageRef = $row['image'] ?? ($row['image_url'] ?? '');
                    $isPrimary = in_array(mb_strtolower($row['is_primary'] ?? '1', 'UTF-8'), ['1', 'true', 'yes', 'y'], true);

                    $targetProduct = null;
                    $targetUnit = null;

                    if ($unitBarcodeVal !== '' && isset($unitsByBarcode[$unitBarcodeVal])) {
                        [$targetProduct, $targetUnit] = $unitsByBarcode[$unitBarcodeVal];
                    } elseif ($skuVal !== '' && $unitNameVal !== '' && isset($unitsBySkuAndName[$skuVal . '__' . $unitNameVal])) {
                        [$targetProduct, $targetUnit] = $unitsBySkuAndName[$skuVal . '__' . $unitNameVal];
                    } elseif ($skuVal !== '' && isset($productsBySku[$skuVal])) {
                        $targetProduct = $productsBySku[$skuVal];
                    } elseif ($prodBarcodeVal !== '' && isset($productsByBarcode[$prodBarcodeVal])) {
                        $targetProduct = $productsByBarcode[$prodBarcodeVal];
                    }

                    if (!$targetProduct) {
                        $summary['unmatched']++;
                        $itemsReport[] = [
                            'source' => "CSV #" . ($rowIdx + 2) . " ({$imageRef})",
                            'status' => 'unmatched',
                            'target_type' => null,
                            'product_id' => null,
                            'product_name' => null,
                            'unit_id' => null,
                            'unit_name' => null,
                            'url' => null,
                            'reason' => 'لم يتم العثور على صنف أو وحدة مطابقة في بيانات المتجر.',
                        ];
                        continue;
                    }

                    if ($imageRef === '') {
                        $summary['rejected']++;
                        $itemsReport[] = [
                            'source' => "CSV #" . ($rowIdx + 2),
                            'status' => 'rejected',
                            'target_type' => $targetUnit ? 'unit' : 'product',
                            'product_id' => $targetProduct->id,
                            'product_name' => $targetProduct->name,
                            'unit_id' => $targetUnit?->id,
                            'unit_name' => $targetUnit?->name,
                            'url' => null,
                            'reason' => 'عمود الصورة فارغ.',
                        ];
                        continue;
                    }

                    $bytes = null;
                    $ext = strtolower(pathinfo(parse_url($imageRef, PHP_URL_PATH) ?: $imageRef, PATHINFO_EXTENSION) ?: 'jpg');
                    $mime = 'external/url';
                    $externalUrl = null;

                    if (preg_match('#^https?://#i', $imageRef)) {
                        if (!filter_var($imageRef, FILTER_VALIDATE_URL)) {
                            $summary['rejected']++;
                            $itemsReport[] = [
                                'source' => $imageRef,
                                'status' => 'rejected',
                                'target_type' => $targetUnit ? 'unit' : 'product',
                                'product_id' => $targetProduct->id,
                                'product_name' => $targetProduct->name,
                                'unit_id' => $targetUnit?->id,
                                'unit_name' => $targetUnit?->name,
                                'url' => null,
                                'reason' => 'رابط الصورة غير صالح.',
                            ];
                            continue;
                        }
                        $externalUrl = $imageRef;
                    } else {
                        $entry = $zipLookup[mb_strtolower($imageRef, 'UTF-8')]
                            ?? $zipLookup[mb_strtolower(basename($imageRef), 'UTF-8')]
                            ?? null;
                        if (!$entry || $entry['unsafe']) {
                            $summary['rejected']++;
                            $itemsReport[] = [
                                'source' => $imageRef,
                                'status' => 'rejected',
                                'target_type' => $targetUnit ? 'unit' : 'product',
                                'product_id' => $targetProduct->id,
                                'product_name' => $targetProduct->name,
                                'unit_id' => $targetUnit?->id,
                                'unit_name' => $targetUnit?->name,
                                'url' => null,
                                'reason' => !$entry ? 'الملف غير موجود داخل أرشيف ZIP.' : 'مسار الملف غير آمن.',
                            ];
                            continue;
                        }
                        [$ok, $detectedMime, $err] = $validateBytes($entry['bytes'], $entry['basename']);
                        if (!$ok) {
                            $summary['rejected']++;
                            $itemsReport[] = [
                                'source' => $entry['name'],
                                'status' => 'rejected',
                                'target_type' => $targetUnit ? 'unit' : 'product',
                                'product_id' => $targetProduct->id,
                                'product_name' => $targetProduct->name,
                                'unit_id' => $targetUnit?->id,
                                'unit_name' => $targetUnit?->name,
                                'url' => null,
                                'reason' => $err,
                            ];
                            continue;
                        }
                        $bytes = $entry['bytes'];
                        $mime = (string) $detectedMime;
                    }

                    $savedUrl = $commitImage($targetProduct, $targetUnit, $bytes, $externalUrl, $ext, $mime, $isPrimary, $rowIdx);
                    if ($targetUnit) {
                        $summary['matched_units']++;
                    } else {
                        $summary['matched_products']++;
                    }
                    if (!$dryRun) {
                        $summary['imported']++;
                    }

                    $itemsReport[] = [
                        'source' => $imageRef,
                        'status' => $targetUnit ? 'matched_unit' : 'matched_product',
                        'target_type' => $targetUnit ? 'unit' : 'product',
                        'product_id' => $targetProduct->id,
                        'product_name' => $targetProduct->name,
                        'unit_id' => $targetUnit?->id,
                        'unit_name' => $targetUnit?->name,
                        'url' => $savedUrl,
                        'reason' => null,
                    ];
                }
            }
        } else {
            // ZIP-only automatic filename matching mode
            foreach ($zipEntries as $idx => $entry) {
                $summary['total']++;
                if ($entry['unsafe']) {
                    $summary['rejected']++;
                    $itemsReport[] = [
                        'source' => $entry['name'],
                        'status' => 'rejected',
                        'target_type' => null,
                        'product_id' => null,
                        'product_name' => null,
                        'unit_id' => null,
                        'unit_name' => null,
                        'url' => null,
                        'reason' => 'مسار ملف غير آمن (Path traversal).',
                    ];
                    continue;
                }

                [$ok, $mime, $err] = $validateBytes($entry['bytes'], $entry['basename']);
                if (!$ok) {
                    $summary['rejected']++;
                    $itemsReport[] = [
                        'source' => $entry['name'],
                        'status' => 'rejected',
                        'target_type' => null,
                        'product_id' => null,
                        'product_name' => null,
                        'unit_id' => null,
                        'unit_name' => null,
                        'url' => null,
                        'reason' => $err,
                    ];
                    continue;
                }

                $ext = strtolower(pathinfo($entry['basename'], PATHINFO_EXTENSION));
                $stem = pathinfo($entry['basename'], PATHINFO_FILENAME);
                $sortOrder = 0;
                $baseKey = $stem;
                if (preg_match('/^(.+?)_(\d+)$/u', $stem, $m)) {
                    $baseKey = $m[1];
                    $sortOrder = max(0, (int) $m[2] - 1);
                }

                $lookupKey = mb_strtolower(trim($baseKey), 'UTF-8');
                $targetProduct = null;
                $targetUnit = null;

                if (isset($unitsByBarcode[$lookupKey])) {
                    [$targetProduct, $targetUnit] = $unitsByBarcode[$lookupKey];
                } elseif (isset($unitsBySkuAndName[$lookupKey])) {
                    [$targetProduct, $targetUnit] = $unitsBySkuAndName[$lookupKey];
                } elseif (isset($productsBySku[$lookupKey])) {
                    $targetProduct = $productsBySku[$lookupKey];
                } elseif (isset($productsByBarcode[$lookupKey])) {
                    $targetProduct = $productsByBarcode[$lookupKey];
                }

                if (!$targetProduct) {
                    $summary['unmatched']++;
                    $itemsReport[] = [
                        'source' => $entry['name'],
                        'status' => 'unmatched',
                        'target_type' => null,
                        'product_id' => null,
                        'product_name' => null,
                        'unit_id' => null,
                        'unit_name' => null,
                        'url' => null,
                        'reason' => "لم يتطابق اسم الملف ({$baseKey}) مع أي باركود وحدة أو SKU.",
                    ];
                    continue;
                }

                $isPrimary = $sortOrder === 0;
                $savedUrl = $commitImage($targetProduct, $targetUnit, $entry['bytes'], null, $ext, (string) $mime, $isPrimary, $sortOrder);
                if ($targetUnit) {
                    $summary['matched_units']++;
                } else {
                    $summary['matched_products']++;
                }
                if (!$dryRun) {
                    $summary['imported']++;
                }

                $itemsReport[] = [
                    'source' => $entry['name'],
                    'status' => $targetUnit ? 'matched_unit' : 'matched_product',
                    'target_type' => $targetUnit ? 'unit' : 'product',
                    'product_id' => $targetProduct->id,
                    'product_name' => $targetProduct->name,
                    'unit_id' => $targetUnit?->id,
                    'unit_name' => $targetUnit?->name,
                    'url' => $savedUrl,
                    'reason' => null,
                ];
            }
        }

        return response()->json([
            'status' => 'success',
            'dry_run' => $dryRun,
            'summary' => $summary,
            'items' => $itemsReport,
        ]);
    }
}

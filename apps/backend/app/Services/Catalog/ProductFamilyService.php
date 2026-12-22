<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductAttribute;
use App\Models\ProductAttributeValue;
use App\Models\ProductCategory;
use App\Models\ProductFamily;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProductFamilyService
{
    public function __construct(
        private readonly ProductBarcodeService $barcodeService,
    ) {
    }

    /**
     * Compute canonical sorted variant signature: "{attrId}:{valId}|...".
     * Order-independent so {flavor:1, size:2} and {size:2, flavor:1} match.
     *
     * @param array<int|string, mixed> $attributeValuePairs
     */
    public function computeVariantSignature(array $attributeValuePairs): string
    {
        $normalized = [];

        foreach ($attributeValuePairs as $key => $entry) {
            if (is_array($entry)) {
                $attrId = (int) ($entry['attribute_id'] ?? 0);
                $valId = (int) ($entry['attribute_value_id'] ?? $entry['value_id'] ?? 0);
            } else {
                $attrId = (int) $key;
                $valId = (int) $entry;
            }

            if ($attrId <= 0 || $valId <= 0) {
                throw ValidationException::withMessages([
                    'attribute_values' => ['يجب تحديد معرّف الخاصية وقيمتها بشكل صحيح.'],
                ]);
            }

            $normalized[$attrId] = $valId;
        }

        if ($normalized === []) {
            throw ValidationException::withMessages([
                'attribute_values' => ['يجب اختيار قيمة واحدة على الأقل لكل متغير داخل العائلة.'],
            ]);
        }

        ksort($normalized, SORT_NUMERIC);

        $parts = [];
        foreach ($normalized as $attrId => $valId) {
            $parts[] = "{$attrId}:{$valId}";
        }

        return implode('|', $parts);
    }

    private ?bool $hasAssignmentsTable = null;
    private ?bool $hasBarcodesTable = null;

    private function hasAssignmentsTable(): bool
    {
        return $this->hasAssignmentsTable ??= Schema::hasTable('product_attribute_value_assignments');
    }

    private function hasBarcodesTable(): bool
    {
        return $this->hasBarcodesTable ??= Schema::hasTable('product_barcodes');
    }

    /**
     * Build rich DTOs for a collection of ProductFamily models using batched queries (no N+1).
     *
     * @param Collection<int, ProductFamily> $families
     * @return array<int, array<string, mixed>>
     */
    public function formatFamiliesCollection(Collection $families, bool $compact = false): array
    {
        if ($families->isEmpty()) {
            return [];
        }

        $relations = [
            'brand',
            'category',
            'attributes.values',
            'products.images',
            'products.units.images',
        ];
        if (method_exists($families, 'loadMissing')) {
            $families->loadMissing($relations);
        } else {
            foreach ($families as $family) {
                $family->loadMissing($relations);
            }
        }

        $tenantId = (int) $families->first()->tenant_id;
        $allProducts = $families->flatMap(fn (ProductFamily $f) => $f->products);
        $allProductIds = $allProducts->pluck('id')->map(fn ($id) => (int) $id)->unique()->values()->all();
        $allUnitIds = $allProducts
            ->flatMap(fn (Product $p) => $p->units->pluck('id'))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $assignmentsByProduct = [];
        $usedValuesByProductAndAttr = [];
        if ($allProductIds !== [] && $this->hasAssignmentsTable()) {
            $rows = DB::table('product_attribute_value_assignments as pava')
                ->join('product_attributes as pa', 'pa.id', '=', 'pava.attribute_id')
                ->join('product_attribute_values as pav', 'pav.id', '=', 'pava.attribute_value_id')
                ->where('pava.tenant_id', $tenantId)
                ->whereIn('pava.product_id', $allProductIds)
                ->select([
                    'pava.product_id',
                    'pava.attribute_id',
                    'pa.name as attribute_name',
                    'pa.code as attribute_code',
                    'pa.sort_order as attribute_sort_order',
                    'pava.attribute_value_id',
                    'pav.value as value',
                    'pav.color_hex as color_hex',
                    'pav.sort_order as value_sort_order',
                ])
                ->orderBy('pa.sort_order')
                ->orderBy('pa.id')
                ->get();

            foreach ($rows as $row) {
                $pid = (int) $row->product_id;
                $aid = (int) $row->attribute_id;
                $vid = (int) $row->attribute_value_id;

                $assignmentsByProduct[$pid][] = [
                    'attribute_id' => $aid,
                    'attribute_name' => (string) $row->attribute_name,
                    'attribute_code' => (string) $row->attribute_code,
                    'attribute_value_id' => $vid,
                    'value' => (string) $row->value,
                    'color_hex' => $row->color_hex,
                ];

                $usedValuesByProductAndAttr[$pid][$aid][$vid] = [
                    'id' => $vid,
                    'attribute_id' => $aid,
                    'value' => (string) $row->value,
                    'color_hex' => $row->color_hex,
                    'sort_order' => (int) $row->value_sort_order,
                ];
            }
        }

        $barcodesByUnit = [];
        if ($allUnitIds !== [] && $this->hasBarcodesTable()) {
            $barcodeRows = DB::table('product_barcodes')
                ->where('tenant_id', $tenantId)
                ->whereIn('product_unit_id', $allUnitIds)
                ->orderByDesc('is_primary')
                ->orderBy('id')
                ->get();

            foreach ($barcodeRows as $bRow) {
                $uid = (int) $bRow->product_unit_id;
                $barcodesByUnit[$uid][] = [
                    'id' => (int) $bRow->id,
                    'product_unit_id' => $uid,
                    'barcode' => (string) $bRow->barcode,
                    'type' => (string) ($bRow->type ?? 'manufacturer'),
                    'is_primary' => (bool) $bRow->is_primary,
                ];
            }
        }

        return $families->map(function (ProductFamily $family) use (
            $assignmentsByProduct,
            $usedValuesByProductAndAttr,
            $barcodesByUnit,
            $compact
        ): array {
            return $this->assembleFamilyDto(
                $family,
                $assignmentsByProduct,
                $usedValuesByProductAndAttr,
                $barcodesByUnit,
                $compact
            );
        })->values()->all();
    }

    /**
     * Build a rich DTO for a ProductFamily including brand, category, axes, summary metrics, and member SKUs.
     *
     * @return array<string, mixed>
     */
    public function formatFamily(ProductFamily $family): array
    {
        $batch = $this->formatFamiliesCollection(collect([$family]), false);
        return $batch[0];
    }

    /**
     * @param array<int, array<int, array<string, mixed>>> $assignmentsByProduct
     * @param array<int, array<int, array<int, array<string, mixed>>>> $usedValuesByProductAndAttr
     * @param array<int, array<int, array<string, mixed>>> $barcodesByUnit
     * @return array<string, mixed>
     */
    private function assembleFamilyDto(
        ProductFamily $family,
        array $assignmentsByProduct,
        array $usedValuesByProductAndAttr,
        array $barcodesByUnit,
        bool $compact = false
    ): array {
        $tenantId = (int) $family->tenant_id;
        /** @var Collection<int, Product> $products */
        $products = $family->products;

        $usedValueIdsByAttribute = [];
        foreach ($products as $p) {
            $pid = (int) $p->id;
            foreach ($usedValuesByProductAndAttr[$pid] ?? [] as $aid => $vals) {
                foreach ($vals as $vid => $valDto) {
                    $usedValueIdsByAttribute[$aid][$vid] = $valDto;
                }
            }
        }

        $members = [];
        $totalStock = 0.0;
        $activeCount = 0;
        $prices = [];

        foreach ($products as $product) {
            $pid = (int) $product->id;
            $stockQty = (float) ($product->stock_quantity ?? 0);
            $isActive = (bool) ($product->is_active ?? true);
            $salePrice = (float) ($product->selling_price ?? $product->sale_price ?? $product->price ?? 0);

            if ($isActive) {
                $activeCount++;
                $totalStock += $stockQty;
                $prices[] = $salePrice;
            }

            $formattedUnits = $product->units->map(function (ProductUnit $unit) use ($stockQty, $barcodesByUnit, $compact) {
                $uid = (int) $unit->id;
                $factor = max(0.0001, (float) ($unit->factor ?? 1));
                $primaryImg = $unit->images->firstWhere('is_primary', true) ?? $unit->images->first();
                $imageUrl = $primaryImg?->url ?? ($unit->image ?: null);
                $unitImages = $compact
                    ? []
                    : $unit->images->map(fn (ProductImage $img) => $this->formatImage($img))->values()->all();

                $unitBarcodes = $barcodesByUnit[$uid] ?? [];
                if ($unitBarcodes === [] && !empty($unit->barcode)) {
                    $unitBarcodes = [[
                        'id' => null,
                        'product_unit_id' => $uid,
                        'barcode' => (string) $unit->barcode,
                        'type' => ($unit->unit_type === 'large') ? 'carton' : 'manufacturer',
                        'is_primary' => true,
                    ]];
                }

                return [
                    'id' => $uid,
                    'product_id' => (int) $unit->product_id,
                    'name' => (string) $unit->name,
                    'unit_type' => (string) ($unit->unit_type ?: 'base'),
                    'parent_unit_name' => $unit->parent_unit_name,
                    'factor' => (float) ($unit->factor ?? 1),
                    'barcode' => $unit->barcode,
                    'barcodes' => $unitBarcodes,
                    'is_default_sale' => (bool) $unit->is_default_sale,
                    'is_default_purchase' => (bool) $unit->is_default_purchase,
                    'show_in_store' => (bool) $unit->show_in_store,
                    'purchase_price' => (float) ($unit->purchase_price ?? 0),
                    'selling_price' => (float) ($unit->selling_price ?? 0),
                    'half_wholesale_price' => $unit->half_wholesale_price !== null ? (float) $unit->half_wholesale_price : null,
                    'wholesale_price' => $unit->wholesale_price !== null ? (float) $unit->wholesale_price : null,
                    'min_price' => $unit->min_price !== null ? (float) $unit->min_price : null,
                    'image' => $imageUrl,
                    'image_url' => $imageUrl,
                    'thumbnail_url' => $primaryImg?->thumbnail_url ?? $imageUrl,
                    'images' => $unitImages,
                    'available_stock' => round($stockQty / $factor, 3),
                    'sort_order' => (int) $unit->sort_order,
                ];
            })->values()->all();

            $primaryImg = $product->images->firstWhere('is_primary', true) ?? $product->images->first();
            $memberImageUrl = $primaryImg?->url ?? ($product->image ?: $family->primary_image_url);
            $memberImages = $compact
                ? []
                : $product->images->map(fn (ProductImage $img) => $this->formatImage($img))->values()->all();

            $members[] = [
                'id' => $pid,
                'product_family_id' => $product->product_family_id !== null ? (int) $product->product_family_id : null,
                'variant_signature' => $product->variant_signature,
                'name' => (string) $product->name,
                'sku' => $product->sku,
                'barcode' => $product->barcode,
                'brand_id' => $product->brand_id !== null ? (int) $product->brand_id : null,
                'brand' => $product->brand,
                'category_id' => $product->category_id !== null ? (int) $product->category_id : null,
                'category' => $product->category,
                'unit' => $product->unit,
                'price' => (float) ($product->price ?? $salePrice),
                'selling_price' => (float) ($product->selling_price ?? $salePrice),
                'sale_price' => $salePrice,
                'purchase_price' => (float) ($product->purchase_price ?? 0),
                'half_wholesale_price' => $product->half_wholesale_price !== null ? (float) $product->half_wholesale_price : null,
                'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
                'min_price' => $product->min_price !== null ? (float) $product->min_price : null,
                'stock_quantity' => $stockQty,
                'min_stock_level' => (float) ($product->min_stock_level ?? 0),
                'reorder_quantity' => (float) ($product->reorder_quantity ?? 0),
                'product_type' => (string) ($product->product_type ?? 'standard'),
                'is_scale_item' => (bool) ($product->is_scale_item ?? false),
                'expiry_date' => $product->expiry_date ? (string) substr((string) $product->expiry_date, 0, 10) : null,
                'is_taxable' => (bool) ($product->is_taxable ?? true),
                'show_in_store' => (bool) ($product->show_in_store ?? true),
                'allow_online_order' => (bool) ($product->allow_online_order ?? true),
                'is_active' => $isActive,
                'image' => $memberImageUrl,
                'image_url' => $memberImageUrl,
                'thumbnail_url' => $primaryImg?->thumbnail_url ?? $memberImageUrl,
                'images' => $memberImages,
                'attribute_values' => $assignmentsByProduct[$pid] ?? [],
                'units' => $formattedUnits,
                'barcodes' => collect($formattedUnits)->flatMap(fn (array $u) => $u['barcodes'])->values()->all(),
            ];
        }

        // If all members are inactive, still expose min/max price across all members.
        if ($prices === [] && $members !== []) {
            $prices = array_column($members, 'selling_price');
        }

        $axes = $family->attributes->map(function (ProductAttribute $attr) use ($usedValueIdsByAttribute) {
            $aid = (int) $attr->id;
            $selectedValues = array_values($usedValueIdsByAttribute[$aid] ?? []);
            usort($selectedValues, function (array $a, array $b) {
                $cmp = $a['sort_order'] <=> $b['sort_order'];
                return $cmp !== 0 ? $cmp : ($a['id'] <=> $b['id']);
            });

            return [
                'id' => $aid,
                'name' => (string) $attr->name,
                'code' => (string) $attr->code,
                'sort_order' => (int) ($attr->pivot->sort_order ?? $attr->sort_order ?? 0),
                'values' => $selectedValues,
            ];
        })->values()->all();

        $brand = $family->brand;
        $category = $family->category;

        return [
            'id' => (int) $family->id,
            'tenant_id' => $tenantId,
            'name' => (string) $family->name,
            'name_en' => $family->name_en,
            'slug' => (string) $family->slug,
            'description' => $family->description,
            'category_id' => $family->category_id !== null ? (int) $family->category_id : null,
            'category' => $category ? [
                'id' => (int) $category->id,
                'name' => (string) $category->name,
                'name_en' => $category->name_en,
                'slug' => $category->slug,
            ] : null,
            'brand_id' => $family->brand_id !== null ? (int) $family->brand_id : null,
            'brand' => $brand ? [
                'id' => (int) $brand->id,
                'name' => (string) $brand->name,
                'name_en' => $brand->name_en,
                'slug' => $brand->slug,
                'logo_url' => $brand->logo_url,
            ] : null,
            'primary_image_url' => $family->primary_image_url,
            'images' => is_array($family->images_json) ? array_values($family->images_json) : ($family->primary_image_url ? [['url' => $family->primary_image_url, 'is_primary' => true, 'sort_order' => 0]] : []),
            'is_taxable' => (bool) $family->is_taxable,
            'show_in_store' => (bool) $family->show_in_store,
            'allow_online_order' => (bool) ($family->allow_online_order ?? true),
            'product_type' => (string) ($family->product_type ?? 'standard'),
            'is_scale_item' => (bool) ($family->is_scale_item ?? false),
            'default_min_stock_level' => (float) ($family->default_min_stock_level ?? 0),
            'reorder_quantity' => (float) ($family->reorder_quantity ?? 0),
            'expiry_date' => $family->expiry_date ? (string) substr((string) $family->expiry_date, 0, 10) : null,
            'is_active' => (bool) $family->is_active,
            'axes' => $axes,
            'members_count' => count($members),
            'active_members_count' => $activeCount,
            'total_stock_quantity' => round($totalStock, 3),
            'price_min' => $prices !== [] ? min($prices) : null,
            'price_max' => $prices !== [] ? max($prices) : null,
            'members' => $members,
            'created_at' => $family->created_at?->toISOString(),
            'updated_at' => $family->updated_at?->toISOString(),
        ];
    }

    /**
     * Atomically create a ProductFamily, attach axes, generate pure SKU products,
     * assign attribute values, create product_units, and register product_barcodes.
     *
     * @param array<string, mixed> $payload
     */
    public function createFamilyWithSkus(int $tenantId, array $payload): ProductFamily
    {
        return DB::transaction(function () use ($tenantId, $payload): ProductFamily {
            $brand = $this->resolveTenantBrand($tenantId, $payload['brand_id'] ?? null);
            $category = $this->resolveTenantCategory($tenantId, $payload['category_id'] ?? null);

            $name = trim((string) ($payload['name'] ?? ''));
            if ($name === '') {
                throw ValidationException::withMessages([
                    'name' => ['اسم عائلة المنتج مطلوب.'],
                ]);
            }

            $slugSource = trim((string) ($payload['slug'] ?? '')) !== ''
                ? (string) $payload['slug']
                : $name;
            $slug = $this->generateUniqueSlug($tenantId, $slugSource);

            $normalizedImages = $this->normalizeImagesInput($payload['images'] ?? $payload['images_json'] ?? null);
            $primaryImageUrl = $payload['primary_image_url'] ?? $this->pickPrimaryImageUrl($normalizedImages);
            $productType = in_array(($payload['product_type'] ?? 'standard'), ['standard', 'weighted', 'expiry', 'weighted_expiry', 'service'], true)
                ? (string) ($payload['product_type'] ?? 'standard')
                : 'standard';
            $isScaleItem = array_key_exists('is_scale_item', $payload)
                ? (bool) $payload['is_scale_item']
                : in_array($productType, ['weighted', 'weighted_expiry'], true);

            $family = ProductFamily::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'name' => $name,
                'name_en' => isset($payload['name_en']) && trim((string) $payload['name_en']) !== ''
                    ? trim((string) $payload['name_en'])
                    : null,
                'slug' => $slug,
                'description' => $payload['description'] ?? null,
                'category_id' => $category?->id,
                'brand_id' => $brand?->id,
                'primary_image_url' => $primaryImageUrl,
                'images_json' => $normalizedImages !== [] ? $normalizedImages : null,
                'is_taxable' => array_key_exists('is_taxable', $payload) ? (bool) $payload['is_taxable'] : true,
                'show_in_store' => array_key_exists('show_in_store', $payload) ? (bool) $payload['show_in_store'] : true,
                'allow_online_order' => array_key_exists('allow_online_order', $payload) ? (bool) $payload['allow_online_order'] : true,
                'product_type' => $productType,
                'is_scale_item' => $isScaleItem,
                'default_min_stock_level' => (float) ($payload['default_min_stock_level'] ?? 0),
                'reorder_quantity' => (float) ($payload['reorder_quantity'] ?? 0),
                'expiry_date' => !empty($payload['expiry_date']) ? (string) $payload['expiry_date'] : null,
                'is_active' => array_key_exists('is_active', $payload) ? (bool) $payload['is_active'] : true,
            ]);

            $skusPayload = $payload['skus'] ?? $payload['variants'] ?? [];
            if (!is_array($skusPayload)) {
                $skusPayload = [];
            }

            $explicitAttributeIds = array_values(array_unique(array_filter(
                array_map('intval', is_array($payload['attribute_ids'] ?? null) ? $payload['attribute_ids'] : []),
                fn (int $id) => $id > 0
            )));

            [$normalizedSkus, $axisOrder] = $this->validateAndNormalizeSkusPayload(
                $tenantId,
                $skusPayload,
                $explicitAttributeIds,
                []
            );

            $this->syncFamilyAxes($tenantId, $family, $axisOrder);

            foreach ($normalizedSkus as $skuData) {
                $this->createMemberSku($tenantId, $family, $skuData, $brand, $category, $axisOrder);
            }

            return $family->fresh([
                'brand',
                'category',
                'attributes.values',
                'products.images',
                'products.units.images',
            ]);
        });
    }

    /**
     * Update family metadata, add new SKU combinations, update existing SKUs cleanly,
     * and soft-deactivate removed SKUs that are referenced by sales/purchase item tables.
     *
     * @param array<string, mixed> $payload
     */
    public function updateFamilyWithSkus(int $tenantId, ProductFamily $family, array $payload): ProductFamily
    {
        if ((int) $family->tenant_id !== $tenantId) {
            throw ValidationException::withMessages([
                'family' => ['العائلة غير تابعة لهذا المتجر.'],
            ]);
        }

        return DB::transaction(function () use ($tenantId, $family, $payload): ProductFamily {
            $brand = array_key_exists('brand_id', $payload)
                ? $this->resolveTenantBrand($tenantId, $payload['brand_id'])
                : ($family->brand_id ? Brand::withoutGlobalScopes()->where('tenant_id', $tenantId)->find($family->brand_id) : null);

            $category = array_key_exists('category_id', $payload)
                ? $this->resolveTenantCategory($tenantId, $payload['category_id'])
                : ($family->category_id ? ProductCategory::withoutGlobalScopes()->where('tenant_id', $tenantId)->find($family->category_id) : null);

            $updates = [];
            if (array_key_exists('name', $payload)) {
                $newName = trim((string) $payload['name']);
                if ($newName === '') {
                    throw ValidationException::withMessages([
                        'name' => ['اسم عائلة المنتج لا يمكن أن يكون فارغاً.'],
                    ]);
                }
                $updates['name'] = $newName;
            }
            if (array_key_exists('name_en', $payload)) {
                $updates['name_en'] = $payload['name_en'] !== null && trim((string) $payload['name_en']) !== ''
                    ? trim((string) $payload['name_en'])
                    : null;
            }
            if (array_key_exists('slug', $payload) && trim((string) $payload['slug']) !== '') {
                $updates['slug'] = $this->generateUniqueSlug($tenantId, (string) $payload['slug'], (int) $family->id);
            }
            if (array_key_exists('description', $payload)) {
                $updates['description'] = $payload['description'];
            }
            if (array_key_exists('brand_id', $payload)) {
                $updates['brand_id'] = $brand?->id;
            }
            if (array_key_exists('category_id', $payload)) {
                $updates['category_id'] = $category?->id;
            }
            if (array_key_exists('primary_image_url', $payload)) {
                $updates['primary_image_url'] = $payload['primary_image_url'];
            }
            if (array_key_exists('images', $payload) || array_key_exists('images_json', $payload)) {
                $normalizedImages = $this->normalizeImagesInput($payload['images'] ?? $payload['images_json'] ?? null);
                $updates['images_json'] = $normalizedImages !== [] ? $normalizedImages : null;
                if (!array_key_exists('primary_image_url', $payload)) {
                    $updates['primary_image_url'] = $this->pickPrimaryImageUrl($normalizedImages);
                }
            }
            if (array_key_exists('product_type', $payload)) {
                $pt = (string) ($payload['product_type'] ?? 'standard');
                $updates['product_type'] = in_array($pt, ['standard', 'weighted', 'expiry', 'weighted_expiry', 'service'], true) ? $pt : 'standard';
            }
            if (array_key_exists('default_min_stock_level', $payload)) {
                $updates['default_min_stock_level'] = (float) ($payload['default_min_stock_level'] ?? 0);
            }
            if (array_key_exists('reorder_quantity', $payload)) {
                $updates['reorder_quantity'] = (float) ($payload['reorder_quantity'] ?? 0);
            }
            if (array_key_exists('expiry_date', $payload)) {
                $updates['expiry_date'] = !empty($payload['expiry_date']) ? (string) $payload['expiry_date'] : null;
            }
            foreach (['is_taxable', 'show_in_store', 'allow_online_order', 'is_scale_item', 'is_active'] as $boolField) {
                if (array_key_exists($boolField, $payload)) {
                    $updates[$boolField] = (bool) $payload[$boolField];
                }
            }

            if ($updates !== []) {
                $family->update($updates);
            }

            $hasSkusPayload = array_key_exists('skus', $payload) || array_key_exists('variants', $payload);
            $existingProducts = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_family_id', $family->id)
                ->with('units')
                ->get();

            if ($hasSkusPayload) {
                $skusPayload = $payload['skus'] ?? $payload['variants'] ?? [];
                if (!is_array($skusPayload)) {
                    $skusPayload = [];
                }

                $existingById = $existingProducts->keyBy(fn (Product $p) => (int) $p->id);
                $existingBySig = $existingProducts
                    ->filter(fn (Product $p) => !empty($p->variant_signature))
                    ->keyBy(fn (Product $p) => (string) $p->variant_signature);

                // Collect unit IDs belonging to SKUs targeted in this update so barcode uniqueness ignores self.
                $ignoreUnitIdsByBarcode = [];
                foreach ($skusPayload as $rawSku) {
                    if (!is_array($rawSku)) {
                        continue;
                    }
                    $matchedProduct = null;
                    if (!empty($rawSku['id']) && $existingById->has((int) $rawSku['id'])) {
                        $matchedProduct = $existingById->get((int) $rawSku['id']);
                    } else {
                        $rawPairs = $rawSku['attribute_values'] ?? $rawSku['attributes'] ?? [];
                        if (is_array($rawPairs) && $rawPairs !== []) {
                            $pairMap = [];
                            foreach ($rawPairs as $key => $entry) {
                                if (is_array($entry)) {
                                    $aid = (int) ($entry['attribute_id'] ?? 0);
                                    $vid = (int) ($entry['attribute_value_id'] ?? $entry['value_id'] ?? 0);
                                } else {
                                    $aid = (int) $key;
                                    $vid = (int) $entry;
                                }
                                if ($aid > 0 && $vid > 0) {
                                    $pairMap[$aid] = $vid;
                                }
                            }
                            if ($pairMap !== []) {
                                $sig = $this->computeVariantSignature($pairMap);
                                if ($existingBySig->has($sig)) {
                                    $matchedProduct = $existingBySig->get($sig);
                                }
                            }
                        }
                    }

                    if (!$matchedProduct) {
                        continue;
                    }

                    foreach (($rawSku['units'] ?? []) as $rawUnit) {
                        if (!is_array($rawUnit)) {
                            continue;
                        }
                        $unitModel = null;
                        if (!empty($rawUnit['id'])) {
                            $unitModel = $matchedProduct->units->firstWhere('id', (int) $rawUnit['id']);
                        }
                        if (!$unitModel && isset($rawUnit['name']) && trim((string) $rawUnit['name']) !== '') {
                            $unitModel = $matchedProduct->units->firstWhere('name', trim((string) $rawUnit['name']));
                        }
                        if (!$unitModel && !empty($rawUnit['unit_type'])) {
                            $unitModel = $matchedProduct->units->firstWhere('unit_type', (string) $rawUnit['unit_type']);
                        }
                        if ($unitModel) {
                            foreach ($this->extractBarcodeEntriesFromUnit($rawUnit) as $bEntry) {
                                $ignoreUnitIdsByBarcode[$bEntry['barcode']] = (int) $unitModel->id;
                            }
                        }
                    }
                }

                $explicitAttributeIds = is_array($payload['attribute_ids'] ?? null)
                    ? array_values(array_unique(array_filter(array_map('intval', $payload['attribute_ids']), fn (int $id) => $id > 0)))
                    : DB::table('product_family_attributes')
                        ->where('tenant_id', $tenantId)
                        ->where('product_family_id', $family->id)
                        ->orderBy('sort_order')
                        ->orderBy('attribute_id')
                        ->pluck('attribute_id')
                        ->map(fn ($id) => (int) $id)
                        ->all();

                [$normalizedSkus, $axisOrder] = $this->validateAndNormalizeSkusPayload(
                    $tenantId,
                    $skusPayload,
                    $explicitAttributeIds,
                    $ignoreUnitIdsByBarcode
                );

                $this->syncFamilyAxes($tenantId, $family, $axisOrder);

                $keptProductIds = [];
                foreach ($normalizedSkus as $skuData) {
                    $target = null;
                    if (!empty($skuData['id']) && $existingById->has((int) $skuData['id'])) {
                        $target = $existingById->get((int) $skuData['id']);
                    } elseif ($existingBySig->has($skuData['variant_signature'])) {
                        $target = $existingBySig->get($skuData['variant_signature']);
                    }

                    if ($target !== null) {
                        // Guard against colliding signature with a different member SKU.
                        $collision = $existingProducts->first(
                            fn (Product $p) => (int) $p->id !== (int) $target->id
                                && (string) $p->variant_signature === $skuData['variant_signature']
                        );
                        if ($collision !== null) {
                            throw ValidationException::withMessages([
                                'skus' => ["توجد تركيبة مكررة داخل العائلة: {$skuData['variant_signature']}"],
                            ]);
                        }

                        $this->updateMemberSku($tenantId, $family, $target, $skuData, $brand, $category, $axisOrder);
                        $keptProductIds[] = (int) $target->id;
                    } else {
                        $created = $this->createMemberSku($tenantId, $family, $skuData, $brand, $category, $axisOrder);
                        $keptProductIds[] = (int) $created->id;
                    }
                }

                $removedProducts = $existingProducts->reject(
                    fn (Product $p) => in_array((int) $p->id, $keptProductIds, true)
                );

                foreach ($removedProducts as $removed) {
                    $this->removeOrDeactivateSku($tenantId, $removed);
                }
            } else {
                // No SKUs array sent — still sync attribute axes if provided, and mirror changed brand/category.
                if (is_array($payload['attribute_ids'] ?? null)) {
                    $explicitAttributeIds = array_values(array_unique(array_filter(
                        array_map('intval', $payload['attribute_ids']),
                        fn (int $id) => $id > 0
                    )));
                    $this->syncFamilyAxes($tenantId, $family, $explicitAttributeIds);
                }

                $memberMirror = [];
                if (array_key_exists('brand_id', $payload)) {
                    $memberMirror['brand_id'] = $brand?->id;
                    $memberMirror['brand'] = $brand?->name;
                }
                if (array_key_exists('category_id', $payload)) {
                    $memberMirror['category_id'] = $category?->id;
                    $memberMirror['category'] = $category?->name;
                }
                if ($memberMirror !== [] && $existingProducts->isNotEmpty()) {
                    Product::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->where('product_family_id', $family->id)
                        ->update($memberMirror);
                }
            }

            return $family->fresh([
                'brand',
                'category',
                'attributes.values',
                'products.images',
                'products.units.images',
            ]);
        });
    }

    /**
     * Atomically update unit prices across all family member SKUs linked to a specific attribute value
     * (e.g., all "50جم" SKUs across every flavor) and mirror default-sale unit prices onto products.
     *
     * @param array<int, array<string, mixed>> $rules
     * @return array{updated_products_count: int, updated_units_count: int, product_ids: array<int, int>}
     */
    public function bulkUpdatePricesByAttributeValue(
        int $tenantId,
        ProductFamily $family,
        int $attributeValueId,
        array $rules
    ): array {
        if ((int) $family->tenant_id !== $tenantId) {
            throw ValidationException::withMessages([
                'family' => ['العائلة غير تابعة لهذا المتجر.'],
            ]);
        }

        return DB::transaction(function () use ($tenantId, $family, $attributeValueId, $rules): array {
            $attrValue = ProductAttributeValue::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->find($attributeValueId);

            if (!$attrValue) {
                throw ValidationException::withMessages([
                    'attribute_value_id' => ['قيمة الخاصية المحددة غير موجودة ضمن هذا المتجر.'],
                ]);
            }

            if ($rules === []) {
                throw ValidationException::withMessages([
                    'rules' => ['يجب إرسال قاعدة تسعير واحدة على الأقل.'],
                ]);
            }

            $matchingProductIds = DB::table('product_attribute_value_assignments as pava')
                ->join('products as p', 'p.id', '=', 'pava.product_id')
                ->where('pava.tenant_id', $tenantId)
                ->where('p.tenant_id', $tenantId)
                ->where('p.product_family_id', $family->id)
                ->where('pava.attribute_value_id', $attributeValueId)
                ->pluck('p.id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();

            if ($matchingProductIds === []) {
                return [
                    'updated_products_count' => 0,
                    'updated_units_count' => 0,
                    'product_ids' => [],
                ];
            }

            $products = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $matchingProductIds)
                ->with('units')
                ->orderBy('id')
                ->get();

            $allowedFields = [
                'selling_price',
                'purchase_price',
                'half_wholesale_price',
                'wholesale_price',
                'min_price',
                'factor',
            ];

            $updatedProductIds = [];
            $updatedUnitIds = [];

            foreach ($products as $product) {
                $productTouched = false;

                foreach ($product->units as $unit) {
                    foreach ($rules as $rule) {
                        if (!is_array($rule)) {
                            continue;
                        }

                        if (!$this->unitMatchesRule($unit, $rule)) {
                            continue;
                        }

                        $unitUpdates = [];
                        foreach ($allowedFields as $field) {
                            if (!array_key_exists($field, $rule)) {
                                continue;
                            }
                            $val = $rule[$field];
                            if ($val === null) {
                                if (in_array($field, ['half_wholesale_price', 'wholesale_price', 'min_price'], true)) {
                                    $unitUpdates[$field] = null;
                                }
                                continue;
                            }
                            $num = (float) $val;
                            if ($field === 'factor') {
                                $unitUpdates[$field] = max(0.0001, $num);
                            } else {
                                $unitUpdates[$field] = max(0.0, $num);
                            }
                        }

                        if ($unitUpdates !== []) {
                            $unit->update($unitUpdates);
                            $updatedUnitIds[(int) $unit->id] = (int) $unit->id;
                            $productTouched = true;
                        }
                    }
                }

                if ($productTouched) {
                    $defaultSaleUnit = $product->units->firstWhere('is_default_sale', true)
                        ?? $product->units->first();

                    if ($defaultSaleUnit) {
                        $defaultSaleUnit->refresh();
                        $this->mirrorDefaultUnitToProduct($product, $defaultSaleUnit);
                        $product->save();
                    }

                    $updatedProductIds[(int) $product->id] = (int) $product->id;
                }
            }

            return [
                'updated_products_count' => count($updatedProductIds),
                'updated_units_count' => count($updatedUnitIds),
                'product_ids' => array_values($updatedProductIds),
            ];
        });
    }

    /**
     * Soft-deactivate a family and unlink or deactivate member SKUs cleanly without breaking invoices.
     */
    public function deactivateFamily(int $tenantId, ProductFamily $family, bool $unlinkMembers = false): void
    {
        if ((int) $family->tenant_id !== $tenantId) {
            throw ValidationException::withMessages([
                'family' => ['العائلة غير تابعة لهذا المتجر.'],
            ]);
        }

        DB::transaction(function () use ($tenantId, $family, $unlinkMembers): void {
            $family->update([
                'is_active' => false,
                'show_in_store' => false,
            ]);

            if ($unlinkMembers) {
                Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_family_id', $family->id)
                    ->update([
                        'product_family_id' => null,
                        'variant_signature' => null,
                    ]);
            } elseif (Schema::hasColumn('products', 'is_active')) {
                $updates = ['is_active' => false];
                if (Schema::hasColumn('products', 'show_in_store')) {
                    $updates['show_in_store'] = false;
                }
                Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_family_id', $family->id)
                    ->update($updates);
            }
        });
    }

    /**
     * Generate a tenant-unique slug that preserves Unicode/Arabic letters.
     */
    public function generateUniqueSlug(int $tenantId, string $source, ?int $ignoreFamilyId = null): string
    {
        $base = mb_strtolower(trim($source), 'UTF-8');
        $base = preg_replace('/[^\p{L}\p{N}]+/u', '-', $base) ?? '';
        $base = trim($base, '-');
        if ($base === '') {
            $base = 'family-' . strtolower(Str::random(6));
        }
        $base = mb_substr($base, 0, 200, 'UTF-8');

        $candidate = $base;
        $suffix = 2;

        while (true) {
            $exists = ProductFamily::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('slug', $candidate)
                ->when($ignoreFamilyId !== null, fn ($q) => $q->where('id', '!=', $ignoreFamilyId))
                ->exists();

            if (!$exists) {
                return $candidate;
            }

            $suffixStr = '-' . $suffix;
            $candidate = mb_substr($base, 0, 220 - mb_strlen($suffixStr, 'UTF-8'), 'UTF-8') . $suffixStr;
            $suffix++;
        }
    }

    private function resolveTenantBrand(int $tenantId, mixed $brandId): ?Brand
    {
        if ($brandId === null || $brandId === '') {
            return null;
        }

        $brand = Brand::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->find((int) $brandId);

        if (!$brand) {
            throw ValidationException::withMessages([
                'brand_id' => ['العلامة التجارية المحددة غير موجودة ضمن هذا المتجر.'],
            ]);
        }

        return $brand;
    }

    private function resolveTenantCategory(int $tenantId, mixed $categoryId): ?ProductCategory
    {
        if ($categoryId === null || $categoryId === '') {
            return null;
        }

        $category = ProductCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->find((int) $categoryId);

        if (!$category) {
            throw ValidationException::withMessages([
                'category_id' => ['الفئة المحددة غير موجودة ضمن هذا المتجر.'],
            ]);
        }

        return $category;
    }

    /**
     * @param array<int, mixed> $skusPayload
     * @param array<int, int> $explicitAttributeIds
     * @param array<string, int> $ignoreUnitIdsByBarcode
     * @return array{0: array<int, array<string, mixed>>, 1: array<int, int>}
     */
    private function validateAndNormalizeSkusPayload(
        int $tenantId,
        array $skusPayload,
        array $explicitAttributeIds,
        array $ignoreUnitIdsByBarcode
    ): array {
        // Validate explicit attributes belong to tenant.
        if ($explicitAttributeIds !== []) {
            $validAttrCount = ProductAttribute::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $explicitAttributeIds)
                ->count();
            if ($validAttrCount !== count($explicitAttributeIds)) {
                throw ValidationException::withMessages([
                    'attribute_ids' => ['إحدى الخصائص المحددة غير موجودة ضمن هذا المتجر.'],
                ]);
            }
        }

        // Collect all referenced attribute value IDs for a single batch query.
        $allValueIds = [];
        foreach ($skusPayload as $rawSku) {
            if (!is_array($rawSku)) {
                continue;
            }
            $pairs = $rawSku['attribute_values'] ?? [];
            if (!is_array($pairs)) {
                continue;
            }
            foreach ($pairs as $entry) {
                if (is_array($entry)) {
                    $vid = (int) ($entry['attribute_value_id'] ?? $entry['value_id'] ?? 0);
                } else {
                    $vid = (int) $entry;
                }
                if ($vid > 0) {
                    $allValueIds[$vid] = $vid;
                }
            }
        }

        /** @var Collection<int, ProductAttributeValue> $valuesMap */
        $valuesMap = $allValueIds === []
            ? collect()
            : ProductAttributeValue::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', array_values($allValueIds))
                ->get()
                ->keyBy(fn (ProductAttributeValue $v) => (int) $v->id);

        $axisOrder = $explicitAttributeIds;
        $seenSignatures = [];
        $seenBarcodes = [];
        $normalizedSkus = [];

        foreach ($skusPayload as $idx => $rawSku) {
            if (!is_array($rawSku)) {
                continue;
            }

            $rawPairs = $rawSku['attribute_values'] ?? [];
            if (!is_array($rawPairs) || $rawPairs === []) {
                throw ValidationException::withMessages([
                    "skus.{$idx}.attribute_values" => ['يجب تحديد قيم الخصائص لكل متغير (SKU).'],
                ]);
            }

            $pairMap = [];
            $valueModels = [];
            foreach ($rawPairs as $key => $entry) {
                if (is_array($entry)) {
                    $aid = (int) ($entry['attribute_id'] ?? 0);
                    $vid = (int) ($entry['attribute_value_id'] ?? $entry['value_id'] ?? 0);
                } else {
                    $aid = (int) $key;
                    $vid = (int) $entry;
                }

                $valModel = $valuesMap->get($vid);
                if (!$valModel) {
                    throw ValidationException::withMessages([
                        "skus.{$idx}.attribute_values" => ["قيمة الخاصية رقم {$vid} غير موجودة ضمن هذا المتجر."],
                    ]);
                }

                if ($aid <= 0) {
                    $aid = (int) $valModel->attribute_id;
                } elseif ((int) $valModel->attribute_id !== $aid) {
                    throw ValidationException::withMessages([
                        "skus.{$idx}.attribute_values" => ["القيمة «{$valModel->value}» لا تنتمي إلى الخاصية رقم {$aid}."],
                    ]);
                }

                $pairMap[$aid] = $vid;
                $valueModels[$aid] = $valModel;

                if (!in_array($aid, $axisOrder, true)) {
                    $axisOrder[] = $aid;
                }
            }

            $signature = $this->computeVariantSignature($pairMap);
            if (isset($seenSignatures[$signature])) {
                throw ValidationException::withMessages([
                    "skus.{$idx}.attribute_values" => ["توجد تركيبة متغير مكررة داخل الطلب ({$signature})."],
                ]);
            }
            $seenSignatures[$signature] = $idx;

            $unitsInput = $rawSku['units'] ?? [];
            if (!is_array($unitsInput)) {
                $unitsInput = [];
            }

            $normalizedUnits = [];
            foreach ($unitsInput as $uIdx => $rawUnit) {
                if (!is_array($rawUnit)) {
                    continue;
                }

                $barcodeEntries = $this->extractBarcodeEntriesFromUnit($rawUnit);
                $ignoreUnitId = isset($rawUnit['id']) && (int) $rawUnit['id'] > 0 ? (int) $rawUnit['id'] : null;

                foreach ($barcodeEntries as $bEntry) {
                    $code = $bEntry['barcode'];
                    if (isset($seenBarcodes[$code])) {
                        throw ValidationException::withMessages([
                            "skus.{$idx}.units.{$uIdx}.barcode" => ["الباركود «{$code}» مكرر داخل نفس الطلب."],
                        ]);
                    }
                    $seenBarcodes[$code] = true;

                    $effectiveIgnoreUnitId = $ignoreUnitId ?? ($ignoreUnitIdsByBarcode[$code] ?? null);
                    $availability = $this->barcodeService->isAvailable(
                        $tenantId,
                        $code,
                        null,
                        $effectiveIgnoreUnitId
                    );

                    if (!($availability['available'] ?? false)) {
                        $conflict = $availability['conflict'] ?? null;
                        $conflictName = is_array($conflict) ? ($conflict['product_name'] ?? '') : '';
                        $detail = $conflictName !== '' ? " (مستخدم مع: {$conflictName})" : '';
                        throw ValidationException::withMessages([
                            "skus.{$idx}.units.{$uIdx}.barcode" => ["الباركود «{$code}» مستخدم مسبقاً في هذا المتجر{$detail}."],
                        ]);
                    }
                }

                $unitData = $rawUnit;
                $unitData['_barcodes'] = $barcodeEntries;
                $normalizedUnits[] = $unitData;
            }

            // If no units provided but a SKU-level barcode was given, validate it too.
            if ($normalizedUnits === [] && !empty($rawSku['barcode'])) {
                $code = trim((string) $rawSku['barcode']);
                if ($code !== '') {
                    if (isset($seenBarcodes[$code])) {
                        throw ValidationException::withMessages([
                            "skus.{$idx}.barcode" => ["الباركود «{$code}» مكرر داخل نفس الطلب."],
                        ]);
                    }
                    $seenBarcodes[$code] = true;

                    $availability = $this->barcodeService->isAvailable($tenantId, $code);
                    if (!($availability['available'] ?? false)) {
                        throw ValidationException::withMessages([
                            "skus.{$idx}.barcode" => ["الباركود «{$code}» مستخدم مسبقاً في هذا المتجر."],
                        ]);
                    }
                }
            }

            $normalizedSkus[] = array_merge($rawSku, [
                'variant_signature' => $signature,
                '_pair_map' => $pairMap,
                '_value_models' => $valueModels,
                'units' => $normalizedUnits,
            ]);
        }

        return [$normalizedSkus, $axisOrder];
    }

    /**
     * @param array<int, int> $axisOrder
     */
    private function syncFamilyAxes(int $tenantId, ProductFamily $family, array $axisOrder): void
    {
        if (!Schema::hasTable('product_family_attributes')) {
            return;
        }

        DB::table('product_family_attributes')
            ->where('product_family_id', $family->id)
            ->delete();

        $rows = [];
        foreach (array_values($axisOrder) as $sortOrder => $attrId) {
            $rows[] = [
                'tenant_id' => $tenantId,
                'product_family_id' => $family->id,
                'attribute_id' => (int) $attrId,
                'sort_order' => $sortOrder,
            ];
        }

        if ($rows !== []) {
            DB::table('product_family_attributes')->insert($rows);
        }
    }

    /**
     * @param array<string, mixed> $skuData
     * @param array<int, int> $axisOrder
     */
    private function createMemberSku(
        int $tenantId,
        ProductFamily $family,
        array $skuData,
        ?Brand $brand,
        ?ProductCategory $category,
        array $axisOrder
    ): Product {
        $name = $this->resolveSkuName($family, $skuData, $axisOrder);
        $skuCode = isset($skuData['sku']) && trim((string) $skuData['sku']) !== ''
            ? trim((string) $skuData['sku'])
            : $this->generateNextTenantSku($tenantId);

        $baseSalePrice = (float) ($skuData['selling_price'] ?? $skuData['sale_price'] ?? $skuData['price'] ?? 0);
        $stockQty = (float) ($skuData['stock_quantity'] ?? $skuData['opening_stock'] ?? 0);

        $productAttrs = [
            'tenant_id' => $tenantId,
            'product_family_id' => $family->id,
            'variant_signature' => (string) $skuData['variant_signature'],
            'name' => $name,
            'sku' => $skuCode,
            'barcode' => isset($skuData['barcode']) && trim((string) $skuData['barcode']) !== ''
                ? trim((string) $skuData['barcode'])
                : null,
            'description' => $skuData['description'] ?? $family->description,
            'brand_id' => $brand?->id,
            'brand' => $brand?->name,
            'category_id' => $category?->id,
            'category' => $category?->name,
            'price' => $baseSalePrice,
            'selling_price' => $baseSalePrice,
            'sale_price' => $baseSalePrice,
            'purchase_price' => (float) ($skuData['purchase_price'] ?? 0),
            'wholesale_price' => array_key_exists('wholesale_price', $skuData) ? $skuData['wholesale_price'] : null,
            'half_wholesale_price' => array_key_exists('half_wholesale_price', $skuData) ? $skuData['half_wholesale_price'] : null,
            'min_price' => array_key_exists('min_price', $skuData) ? $skuData['min_price'] : null,
            'stock_quantity' => $stockQty,
            'min_stock_level' => array_key_exists('min_stock_level', $skuData)
                ? (float) $skuData['min_stock_level']
                : (float) ($family->default_min_stock_level ?? 0),
            'reorder_quantity' => array_key_exists('reorder_quantity', $skuData)
                ? (float) $skuData['reorder_quantity']
                : (float) ($family->reorder_quantity ?? 0),
            'product_type' => isset($skuData['product_type']) && in_array((string) $skuData['product_type'], ['standard', 'weighted', 'expiry', 'weighted_expiry', 'service'], true)
                ? (string) $skuData['product_type']
                : (string) ($family->product_type ?? 'standard'),
            'expiry_date' => array_key_exists('expiry_date', $skuData)
                ? (!empty($skuData['expiry_date']) ? (string) $skuData['expiry_date'] : null)
                : ($family->expiry_date ? (string) substr((string) $family->expiry_date, 0, 10) : null),
            'unit' => isset($skuData['unit']) && trim((string) $skuData['unit']) !== ''
                ? trim((string) $skuData['unit'])
                : 'قطعة',
            'is_taxable' => array_key_exists('is_taxable', $skuData) ? (bool) $skuData['is_taxable'] : (bool) $family->is_taxable,
            'is_scale_item' => array_key_exists('is_scale_item', $skuData) ? (bool) $skuData['is_scale_item'] : (bool) ($family->is_scale_item ?? false),
            'show_in_store' => array_key_exists('show_in_store', $skuData) ? (bool) $skuData['show_in_store'] : (bool) $family->show_in_store,
            'allow_online_order' => array_key_exists('allow_online_order', $skuData) ? (bool) $skuData['allow_online_order'] : (bool) ($family->allow_online_order ?? true),
            'is_active' => array_key_exists('is_active', $skuData) ? (bool) $skuData['is_active'] : (bool) ($family->is_active ?? true),
            'image' => isset($skuData['image']) && is_string($skuData['image']) && trim($skuData['image']) !== '' && strlen($skuData['image']) <= 255
                ? trim($skuData['image'])
                : ($family->primary_image_url && strlen($family->primary_image_url) <= 255 ? $family->primary_image_url : null),
        ];

        try {
            $product = Product::withoutGlobalScopes()->create($productAttrs);
        } catch (QueryException $e) {
            if ($this->isUniqueViolation($e)) {
                throw ValidationException::withMessages([
                    'skus' => ["تعارض في قاعدة البيانات أثناء إنشاء المتغير ({$skuData['variant_signature']})."],
                ]);
            }
            throw $e;
        }

        $this->syncProductAttributeAssignments($tenantId, (int) $product->id, $skuData['_pair_map']);
        $this->syncMemberUnitsAndBarcodes($tenantId, $product, $skuData['units'] ?? []);
        $this->syncMemberImages($tenantId, $product, $skuData, $family);

        return $product;
    }

    /**
     * @param array<string, mixed> $skuData
     * @param array<int, int> $axisOrder
     */
    private function updateMemberSku(
        int $tenantId,
        ProductFamily $family,
        Product $product,
        array $skuData,
        ?Brand $brand,
        ?ProductCategory $category,
        array $axisOrder
    ): void {
        $updates = [
            'variant_signature' => (string) $skuData['variant_signature'],
            'brand_id' => $brand?->id,
            'brand' => $brand?->name,
            'category_id' => $category?->id,
            'category' => $category?->name,
        ];

        if (isset($skuData['name']) && trim((string) $skuData['name']) !== '') {
            $updates['name'] = trim((string) $skuData['name']);
        } elseif ($product->name === '') {
            $updates['name'] = $this->resolveSkuName($family, $skuData, $axisOrder);
        }

        if (isset($skuData['sku']) && trim((string) $skuData['sku']) !== '') {
            $updates['sku'] = trim((string) $skuData['sku']);
        }

        foreach (['description', 'wholesale_price', 'half_wholesale_price', 'min_price'] as $nullableField) {
            if (array_key_exists($nullableField, $skuData)) {
                $updates[$nullableField] = $skuData[$nullableField];
            }
        }

        if (array_key_exists('stock_quantity', $skuData)) {
            $updates['stock_quantity'] = (float) $skuData['stock_quantity'];
        }
        if (array_key_exists('min_stock_level', $skuData)) {
            $updates['min_stock_level'] = (float) $skuData['min_stock_level'];
        }
        if (array_key_exists('reorder_quantity', $skuData)) {
            $updates['reorder_quantity'] = (float) $skuData['reorder_quantity'];
        }
        if (array_key_exists('product_type', $skuData)) {
            $pt = (string) ($skuData['product_type'] ?? 'standard');
            $updates['product_type'] = in_array($pt, ['standard', 'weighted', 'expiry', 'weighted_expiry', 'service'], true) ? $pt : 'standard';
        }
        if (array_key_exists('expiry_date', $skuData)) {
            $updates['expiry_date'] = !empty($skuData['expiry_date']) ? (string) $skuData['expiry_date'] : null;
        }
        if (array_key_exists('purchase_price', $skuData)) {
            $updates['purchase_price'] = (float) $skuData['purchase_price'];
        }
        if (array_key_exists('selling_price', $skuData) || array_key_exists('sale_price', $skuData) || array_key_exists('price', $skuData)) {
            $sp = (float) ($skuData['selling_price'] ?? $skuData['sale_price'] ?? $skuData['price']);
            $updates['selling_price'] = $sp;
            $updates['sale_price'] = $sp;
            $updates['price'] = $sp;
        }
        if (array_key_exists('image', $skuData) && is_string($skuData['image']) && strlen($skuData['image']) <= 255) {
            $updates['image'] = trim($skuData['image']) !== '' ? trim($skuData['image']) : null;
        }
        foreach (['is_taxable', 'is_scale_item', 'show_in_store', 'allow_online_order', 'is_active'] as $boolField) {
            if (array_key_exists($boolField, $skuData)) {
                $updates[$boolField] = (bool) $skuData[$boolField];
            }
        }

        try {
            $product->update($updates);
        } catch (QueryException $e) {
            if ($this->isUniqueViolation($e)) {
                throw ValidationException::withMessages([
                    'skus' => ["توجد تركيبة متغير مكررة داخل العائلة ({$skuData['variant_signature']})."],
                ]);
            }
            throw $e;
        }

        $this->syncProductAttributeAssignments($tenantId, (int) $product->id, $skuData['_pair_map']);

        if (!empty($skuData['units'])) {
            $this->syncMemberUnitsAndBarcodes($tenantId, $product, $skuData['units']);
        }
        if (array_key_exists('images', $skuData) || array_key_exists('image', $skuData)) {
            $this->syncMemberImages($tenantId, $product, $skuData, $family);
        }
    }

    /**
     * @param array<int, int> $pairMap
     */
    private function syncProductAttributeAssignments(int $tenantId, int $productId, array $pairMap): void
    {
        if (!Schema::hasTable('product_attribute_value_assignments')) {
            return;
        }

        DB::table('product_attribute_value_assignments')
            ->where('tenant_id', $tenantId)
            ->where('product_id', $productId)
            ->delete();

        $rows = [];
        foreach ($pairMap as $attrId => $valId) {
            $rows[] = [
                'tenant_id' => $tenantId,
                'product_id' => $productId,
                'attribute_id' => (int) $attrId,
                'attribute_value_id' => (int) $valId,
            ];
        }

        if ($rows !== []) {
            DB::table('product_attribute_value_assignments')->insert($rows);
        }
    }

    /**
     * @param array<int, array<string, mixed>> $unitsInput
     */
    private function syncMemberUnitsAndBarcodes(int $tenantId, Product $product, array $unitsInput): void
    {
        if ($unitsInput === []) {
            // Ensure at least one default base unit exists for every SKU.
            $existingDefault = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->orderByDesc('is_default_sale')
                ->orderBy('id')
                ->first();

            if (!$existingDefault) {
                $existingDefault = ProductUnit::withoutGlobalScopes()->create([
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
                    'sort_order' => 0,
                ]);
            }

            if (!empty($product->barcode)) {
                $this->barcodeService->syncUnitBarcodes($tenantId, $existingDefault, [[
                    'barcode' => trim((string) $product->barcode),
                    'type' => 'manufacturer',
                    'is_primary' => true,
                ]]);
            }

            return;
        }

        $keptUnitIds = [];
        $defaultSaleUnit = null;
        $hasExplicitDefaultSale = collect($unitsInput)->contains(fn (array $u) => !empty($u['is_default_sale']));

        foreach (array_values($unitsInput) as $sortIdx => $u) {
            $unitId = isset($u['id']) && (int) $u['id'] > 0 ? (int) $u['id'] : null;
            $unitType = in_array(($u['unit_type'] ?? 'base'), ['base', 'large'], true)
                ? (string) ($u['unit_type'] ?? 'base')
                : 'base';
            $unitName = trim((string) ($u['name'] ?? ($unitType === 'large' ? 'كرتونة' : ($product->unit ?: 'قطعة'))));
            $unit = null;
            if ($unitId !== null) {
                $unit = ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', $product->id)
                    ->find($unitId);
            }
            if (!$unit && $unitName !== '') {
                $unit = ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', $product->id)
                    ->where('name', $unitName)
                    ->when($keptUnitIds !== [], fn ($q) => $q->whereNotIn('id', $keptUnitIds))
                    ->orderBy('id')
                    ->first();
            }
            $factor = $unitType === 'base' ? 1.0 : max(0.0001, (float) ($u['factor'] ?? 1));
            $isDefaultSale = $hasExplicitDefaultSale
                ? (bool) ($u['is_default_sale'] ?? false)
                : ($sortIdx === 0);

            $barcodeEntries = $u['_barcodes'] ?? $this->extractBarcodeEntriesFromUnit($u);
            $primaryBarcode = $this->pickPrimaryBarcode($barcodeEntries);

            $attributes = [
                'tenant_id' => $tenantId,
                'product_id' => $product->id,
                'name' => $unitName,
                'unit_type' => $unitType,
                'parent_unit_name' => $u['parent_unit_name'] ?? null,
                'factor' => $factor,
                'barcode' => $primaryBarcode,
                'is_default_sale' => $isDefaultSale,
                'is_default_purchase' => array_key_exists('is_default_purchase', $u)
                    ? (bool) $u['is_default_purchase']
                    : $isDefaultSale,
                'show_in_store' => array_key_exists('show_in_store', $u)
                    ? (bool) $u['show_in_store']
                    : true,
                'purchase_price' => (float) ($u['purchase_price'] ?? 0),
                'selling_price' => (float) ($u['selling_price'] ?? $u['price'] ?? 0),
                'half_wholesale_price' => array_key_exists('half_wholesale_price', $u) ? $u['half_wholesale_price'] : null,
                'wholesale_price' => array_key_exists('wholesale_price', $u) ? $u['wholesale_price'] : null,
                'min_price' => array_key_exists('min_price', $u) ? $u['min_price'] : null,
                'image' => isset($u['image_url']) || isset($u['image'])
                    ? Str::limit((string) ($u['image_url'] ?? $u['image'] ?? ''), 500, '')
                    : ($unit?->image),
                'sort_order' => isset($u['sort_order']) ? (int) $u['sort_order'] : $sortIdx,
            ];

            if ($unit) {
                $unit->update($attributes);
            } else {
                $unit = ProductUnit::withoutGlobalScopes()->create($attributes);
            }

            if (array_key_exists('barcodes', $u) || array_key_exists('barcode', $u)) {
                $unit = $this->barcodeService->syncUnitBarcodes($tenantId, $unit, $barcodeEntries);
            }

            $keptUnitIds[] = (int) $unit->id;
            if ($isDefaultSale || $defaultSaleUnit === null) {
                $defaultSaleUnit = $unit;
            }
        }

        if ($keptUnitIds !== []) {
            ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->whereNotIn('id', $keptUnitIds)
                ->delete();
        }

        if ($defaultSaleUnit) {
            $defaultSaleUnit->refresh();
            $this->mirrorDefaultUnitToProduct($product, $defaultSaleUnit);
            $product->save();
        }
    }

    private function mirrorDefaultUnitToProduct(Product $product, ProductUnit $defaultSaleUnit): void
    {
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

    /**
     * Extract normalized barcode entries from a unit payload.
     * Supports both `barcode` string and `barcodes` array.
     *
     * @param array<string, mixed> $unitPayload
     * @return array<int, array{barcode: string, type: string, is_primary: bool}>
     */
    private function extractBarcodeEntriesFromUnit(array $unitPayload): array
    {
        $unitType = (string) ($unitPayload['unit_type'] ?? 'base');
        $defaultType = $unitType === 'large' ? 'carton' : 'manufacturer';
        $entries = [];
        $seen = [];

        if (!empty($unitPayload['barcodes']) && is_array($unitPayload['barcodes'])) {
            foreach ($unitPayload['barcodes'] as $raw) {
                if (is_string($raw)) {
                    $code = trim($raw);
                    $type = $defaultType;
                    $isPrimary = false;
                } elseif (is_array($raw)) {
                    $code = trim((string) ($raw['barcode'] ?? ''));
                    $type = in_array(($raw['type'] ?? ''), ['manufacturer', 'carton', 'internal', 'alias'], true)
                        ? (string) $raw['type']
                        : $defaultType;
                    $isPrimary = (bool) ($raw['is_primary'] ?? false);
                } else {
                    continue;
                }

                if ($code === '' || isset($seen[$code])) {
                    continue;
                }

                $seen[$code] = true;
                $entries[] = [
                    'barcode' => $code,
                    'type' => $type,
                    'is_primary' => $isPrimary,
                ];
            }
        }

        if (isset($unitPayload['barcode']) && is_string($unitPayload['barcode'])) {
            $single = trim($unitPayload['barcode']);
            if ($single !== '' && !isset($seen[$single])) {
                array_unshift($entries, [
                    'barcode' => $single,
                    'type' => $defaultType,
                    'is_primary' => true,
                ]);
            }
        }

        if ($entries !== [] && !collect($entries)->contains(fn (array $e) => $e['is_primary'])) {
            $entries[0]['is_primary'] = true;
        }

        return $entries;
    }

    /**
     * @param array<int, array{barcode: string, type: string, is_primary: bool}> $entries
     */
    private function pickPrimaryBarcode(array $entries): ?string
    {
        foreach ($entries as $entry) {
            if ($entry['is_primary']) {
                return $entry['barcode'];
            }
        }

        return $entries[0]['barcode'] ?? null;
    }

    /**
     * @param array<string, mixed> $skuData
     * @param array<int, int> $axisOrder
     */
    private function resolveSkuName(ProductFamily $family, array $skuData, array $axisOrder): string
    {
        if (isset($skuData['name']) && trim((string) $skuData['name']) !== '') {
            return trim((string) $skuData['name']);
        }

        /** @var array<int, ProductAttributeValue> $valueModels */
        $valueModels = $skuData['_value_models'] ?? [];
        $labels = [];
        foreach ($axisOrder as $aid) {
            if (isset($valueModels[$aid])) {
                $labels[] = trim((string) $valueModels[$aid]->value);
            }
        }
        foreach ($valueModels as $aid => $vm) {
            if (!in_array($aid, $axisOrder, true)) {
                $labels[] = trim((string) $vm->value);
            }
        }

        $labels = array_values(array_filter($labels, fn (string $v) => $v !== ''));

        return $labels === []
            ? (string) $family->name
            : "{$family->name} - " . implode(' - ', $labels);
    }

    private function removeOrDeactivateSku(int $tenantId, Product $product): void
    {
        $pid = (int) $product->id;
        $isReferenced = false;

        foreach ([
            'sales_invoice_items',
            'purchase_invoice_items',
            'sales_return_items',
            'purchase_return_items',
        ] as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'product_id')) {
                $exists = DB::table($table)
                    ->where('product_id', $pid)
                    ->exists();
                if ($exists) {
                    $isReferenced = true;
                    break;
                }
            }
        }

        if ($isReferenced) {
            $updates = [];
            if (Schema::hasColumn('products', 'is_active')) {
                $updates['is_active'] = false;
            }
            if (Schema::hasColumn('products', 'show_in_store')) {
                $updates['show_in_store'] = false;
            }
            if ($updates !== []) {
                $product->update($updates);
            }
            return;
        }

        Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('id', $pid)
            ->delete();
    }

    /**
     * @param array<string, mixed> $rule
     */
    private function unitMatchesRule(ProductUnit $unit, array $rule): bool
    {
        $target = trim((string) ($rule['unit_type_or_name'] ?? $rule['unit_type'] ?? $rule['name'] ?? ''));
        if ($target === '') {
            return false;
        }

        $lowerTarget = mb_strtolower($target, 'UTF-8');
        $unitType = mb_strtolower((string) ($unit->unit_type ?: 'base'), 'UTF-8');
        $unitName = mb_strtolower(trim((string) $unit->name), 'UTF-8');

        if ($lowerTarget === 'base' || $lowerTarget === 'large') {
            return $unitType === $lowerTarget;
        }

        if ($unitName === $lowerTarget) {
            return true;
        }

        return $unitType === $lowerTarget;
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
        $nextNumber = max($maxNumber + 1, $count + 1);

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

    /**
     * @return array<string, mixed>
     */
    private function formatImage(ProductImage $image): array
    {
        return [
            'id' => (int) $image->id,
            'product_id' => (int) $image->product_id,
            'product_unit_id' => $image->product_unit_id !== null ? (int) $image->product_unit_id : null,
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
     * @param mixed $rawImages
     * @return array<int, array<string, mixed>>
     */
    private function normalizeImagesInput(mixed $rawImages): array
    {
        if (!is_array($rawImages)) {
            return [];
        }

        $normalized = [];
        foreach (array_values($rawImages) as $idx => $img) {
            if (!is_array($img)) {
                continue;
            }
            $url = trim((string) ($img['url'] ?? ''));
            if ($url === '') {
                continue;
            }
            $normalized[] = [
                'url' => Str::limit($url, 1000, ''),
                'thumbnail_url' => !empty($img['thumbnail_url']) ? Str::limit(trim((string) $img['thumbnail_url']), 1000, '') : Str::limit($url, 1000, ''),
                'path' => isset($img['path']) && trim((string) $img['path']) !== '' ? Str::limit(trim((string) $img['path']), 500, '') : null,
                'thumbnail_path' => isset($img['thumbnail_path']) && trim((string) $img['thumbnail_path']) !== '' ? Str::limit(trim((string) $img['thumbnail_path']), 500, '') : null,
                'disk' => isset($img['disk']) && trim((string) $img['disk']) !== '' ? Str::limit(trim((string) $img['disk']), 32, '') : 'public',
                'alt_text' => isset($img['alt_text']) && trim((string) $img['alt_text']) !== '' ? Str::limit(trim((string) $img['alt_text']), 255, '') : null,
                'mime_type' => isset($img['mime_type']) && trim((string) $img['mime_type']) !== '' ? Str::limit(trim((string) $img['mime_type']), 100, '') : null,
                'size_bytes' => isset($img['size_bytes']) && is_numeric($img['size_bytes']) ? max(0, (int) $img['size_bytes']) : null,
                'is_primary' => (bool) ($img['is_primary'] ?? false),
                'sort_order' => isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
            ];
        }

        if ($normalized !== [] && !collect($normalized)->contains('is_primary', true)) {
            $normalized[0]['is_primary'] = true;
        }

        return $normalized;
    }

    /**
     * @param array<int, array<string, mixed>> $images
     */
    private function pickPrimaryImageUrl(array $images): ?string
    {
        if ($images === []) {
            return null;
        }
        $primary = collect($images)->firstWhere('is_primary', true) ?? $images[0];
        return isset($primary['url']) && is_string($primary['url']) ? $primary['url'] : null;
    }

    /**
     * Sync per-member SKU images (or inherit the family's multi-image gallery when custom images are not provided).
     *
     * @param array<string, mixed> $skuData
     */
    private function syncMemberImages(int $tenantId, Product $product, array $skuData, ProductFamily $family): void
    {
        if (!Schema::hasTable('product_images')) {
            return;
        }

        $skuImages = $this->normalizeImagesInput($skuData['images'] ?? null);
        $singleImageUrl = isset($skuData['image']) && is_string($skuData['image']) ? trim($skuData['image']) : '';

        if ($skuImages === [] && $singleImageUrl !== '') {
            $skuImages = [[
                'url' => Str::limit($singleImageUrl, 1000, ''),
                'thumbnail_url' => Str::limit($singleImageUrl, 1000, ''),
                'path' => null,
                'thumbnail_path' => null,
                'disk' => 'public',
                'alt_text' => $product->name,
                'mime_type' => null,
                'size_bytes' => null,
                'is_primary' => true,
                'sort_order' => 0,
            ]];
        }

        if ($skuImages === []) {
            $familyImages = $this->normalizeImagesInput($family->images_json ?? null);
            if ($familyImages === [] && !empty($family->primary_image_url)) {
                $familyImages = [[
                    'url' => Str::limit((string) $family->primary_image_url, 1000, ''),
                    'thumbnail_url' => Str::limit((string) $family->primary_image_url, 1000, ''),
                    'path' => null,
                    'thumbnail_path' => null,
                    'disk' => 'public',
                    'alt_text' => $product->name,
                    'mime_type' => null,
                    'size_bytes' => null,
                    'is_primary' => true,
                    'sort_order' => 0,
                ]];
            }
            $skuImages = $familyImages;
        }

        if ($skuImages === []) {
            return;
        }

        ProductImage::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('product_id', $product->id)
            ->whereNull('product_unit_id')
            ->delete();

        foreach ($skuImages as $idx => $img) {
            ProductImage::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'product_id' => $product->id,
                'product_unit_id' => null,
                'disk' => $img['disk'] ?? 'public',
                'path' => $img['path'] ?? null,
                'thumbnail_path' => $img['thumbnail_path'] ?? null,
                'url' => $img['url'],
                'thumbnail_url' => $img['thumbnail_url'] ?? $img['url'],
                'alt_text' => $img['alt_text'] ?? $product->name,
                'mime_type' => $img['mime_type'] ?? null,
                'size_bytes' => $img['size_bytes'] ?? null,
                'is_primary' => (bool) ($img['is_primary'] ?? ($idx === 0)),
                'sort_order' => isset($img['sort_order']) ? (int) $img['sort_order'] : $idx,
            ]);
        }

        $primaryUrl = $this->pickPrimaryImageUrl($skuImages);
        if ($primaryUrl && strlen($primaryUrl) <= 255 && $product->image !== $primaryUrl) {
            $product->image = $primaryUrl;
            $product->save();
        }
    }

    private function isUniqueViolation(QueryException $e): bool
    {
        $sqlState = $e->errorInfo[0] ?? '';
        $driverCode = $e->errorInfo[1] ?? 0;

        return in_array($sqlState, ['23000', '23505'], true) || in_array($driverCode, [19, 1062], true);
    }
}

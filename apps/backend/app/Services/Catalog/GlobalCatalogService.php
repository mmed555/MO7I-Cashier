<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Models\GlobalCatalogProduct;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use App\Models\StockTransaction;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\MediaSearch\ProductImageSearchService;
use App\Services\QuotaGuardService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class GlobalCatalogService
{
    public function __construct(
        private readonly CatalogMediaService $mediaService,
        private readonly ProductImageSearchService $imageSearchService,
        private readonly QuotaGuardService $quotaGuard,
    ) {}

    public function buildNormalizedSearchText(
        string $name,
        ?string $nameEn = null,
        ?string $brand = null,
        ?string $categoryName = null,
    ): string {
        $parts = array_filter([
            trim($name),
            $nameEn !== null ? trim($nameEn) : null,
            $brand !== null ? trim($brand) : null,
            $categoryName !== null ? trim($categoryName) : null,
        ], static fn (?string $v): bool => $v !== null && $v !== '');

        $normalized = ProductImageSearchService::normalizeSearchText(implode(' ', $parts));

        return mb_substr($normalized !== '' ? $normalized : trim($name), 0, 255);
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function prepareCatalogPayload(array $input, bool $snapshotMedia = true): array
    {
        $name = trim((string) ($input['name'] ?? ''));
        $nameEn = isset($input['name_en']) && trim((string) $input['name_en']) !== ''
            ? trim((string) $input['name_en'])
            : null;
        $brand = isset($input['brand']) && trim((string) $input['brand']) !== ''
            ? trim((string) $input['brand'])
            : null;
        $categoryName = isset($input['category_name']) && trim((string) $input['category_name']) !== ''
            ? trim((string) $input['category_name'])
            : (isset($input['category']) && trim((string) $input['category']) !== '' ? trim((string) $input['category']) : null);
        $description = isset($input['description']) && trim((string) $input['description']) !== ''
            ? trim((string) $input['description'])
            : null;
        $suggestedPrice = array_key_exists('suggested_retail_price', $input) && $input['suggested_retail_price'] !== null && $input['suggested_retail_price'] !== ''
            ? round(max(0.0, (float) $input['suggested_retail_price']), 2)
            : null;

        $rawImages = is_array($input['images_json'] ?? null)
            ? $input['images_json']
            : (is_array($input['images'] ?? null) ? $input['images'] : []);

        if ($rawImages === [] && !empty($input['primary_image_url'])) {
            $rawImages = [[
                'url' => (string) $input['primary_image_url'],
                'thumbnail_url' => (string) ($input['primary_thumbnail_url'] ?? $input['primary_image_url']),
                'is_primary' => true,
            ]];
        }

        $imagesJson = $snapshotMedia
            ? $this->mediaService->snapshotImagesToCatalog($rawImages, $name)
            : $this->mediaService->normalizePrimaryOrder(array_values(array_filter($rawImages, static fn ($img) => is_array($img) && !empty($img['url']))));

        $rawUnits = is_array($input['units_json'] ?? null)
            ? $input['units_json']
            : (is_array($input['units'] ?? null) ? $input['units'] : []);

        $fallbackUnit = isset($input['unit']) && trim((string) $input['unit']) !== ''
            ? trim((string) $input['unit'])
            : 'قطعة';
        $fallbackBarcode = isset($input['barcode']) && trim((string) $input['barcode']) !== ''
            ? trim((string) $input['barcode'])
            : null;

        $unitsJson = $this->normalizeUnitsPayload(
            unitsInput: $rawUnits,
            fallbackUnitName: $fallbackUnit,
            fallbackBarcode: $fallbackBarcode,
            fallbackSuggestedPrice: $suggestedPrice,
            snapshotMedia: $snapshotMedia,
            fallbackAlt: $name,
        );

        $defaultSaleUnit = collect($unitsJson)->firstWhere('is_default_sale', true) ?? $unitsJson[0] ?? null;
        $resolvedBarcode = $fallbackBarcode ?: ($defaultSaleUnit['barcode'] ?? null);
        $resolvedUnit = $defaultSaleUnit['name'] ?? $fallbackUnit;
        if ($suggestedPrice === null && isset($defaultSaleUnit['suggested_selling_price']) && $defaultSaleUnit['suggested_selling_price'] !== null) {
            $suggestedPrice = (float) $defaultSaleUnit['suggested_selling_price'];
        }

        $primaryImg = collect($imagesJson)->firstWhere('is_primary', true) ?? $imagesJson[0] ?? null;
        $fallbackUnitImg = collect($unitsJson)->pluck('images')->flatten(1)->first();
        $primaryImageUrl = $primaryImg['url'] ?? ($fallbackUnitImg['url'] ?? null);
        $primaryThumbUrl = $primaryImg['thumbnail_url'] ?? ($fallbackUnitImg['thumbnail_url'] ?? $primaryImageUrl);

        $checklist = $this->computeQualityChecklist([
            'name' => $name,
            'barcode' => $resolvedBarcode,
            'category_name' => $categoryName,
            'images_json' => $imagesJson,
            'units_json' => $unitsJson,
            'primary_image_url' => $primaryImageUrl,
        ]);

        return [
            'name' => $name,
            'name_en' => $nameEn,
            'normalized_name' => $this->buildNormalizedSearchText($name, $nameEn, $brand, $categoryName),
            'brand' => $brand,
            'category_name' => $categoryName,
            'description' => $description,
            'barcode' => $resolvedBarcode,
            'unit' => $resolvedUnit,
            'is_scale_item' => (bool) ($input['is_scale_item'] ?? false),
            'suggested_retail_price' => $suggestedPrice,
            'units_json' => $unitsJson,
            'images_json' => $imagesJson,
            'primary_image_url' => $primaryImageUrl,
            'primary_thumbnail_url' => $primaryThumbUrl,
            'quality_checklist' => $checklist,
        ];
    }

    /**
     * @param array<int, mixed> $unitsInput
     * @return array<int, array<string, mixed>>
     */
    public function normalizeUnitsPayload(
        array $unitsInput,
        ?string $fallbackUnitName = 'قطعة',
        ?string $fallbackBarcode = null,
        ?float $fallbackSuggestedPrice = null,
        bool $snapshotMedia = true,
        ?string $fallbackAlt = null,
    ): array {
        $rows = array_values(array_filter($unitsInput, static fn ($u): bool => is_array($u) && trim((string) ($u['name'] ?? '')) !== ''));

        if ($rows === []) {
            return [[
                'name' => $fallbackUnitName ?: 'قطعة',
                'unit_type' => 'base',
                'parent_unit_name' => null,
                'factor' => 1.0,
                'barcode' => $fallbackBarcode,
                'is_default_sale' => true,
                'is_default_purchase' => true,
                'show_in_store' => true,
                'suggested_selling_price' => $fallbackSuggestedPrice,
                'images' => [],
                'image_url' => null,
                'thumbnail_url' => null,
            ]];
        }

        $hasDefaultSale = collect($rows)->contains(static fn (array $u): bool => !empty($u['is_default_sale']));
        $hasDefaultPurchase = collect($rows)->contains(static fn (array $u): bool => !empty($u['is_default_purchase']));
        $baseName = trim((string) ($rows[0]['name'] ?? ($fallbackUnitName ?: 'قطعة')));

        $normalized = [];
        foreach ($rows as $idx => $u) {
            $unitType = ($u['unit_type'] ?? null) === 'large' || ($idx > 0 && ($u['unit_type'] ?? null) !== 'base')
                ? 'large'
                : 'base';
            $factor = $unitType === 'base' ? 1.0 : max(0.0001, (float) ($u['factor'] ?? 1));
            $unitName = trim((string) $u['name']);
            $unitBarcode = isset($u['barcode']) && trim((string) $u['barcode']) !== '' ? trim((string) $u['barcode']) : null;

            $rawUnitImages = is_array($u['images'] ?? null) ? $u['images'] : [];
            if ($rawUnitImages === [] && !empty($u['image_url'] ?? $u['image'] ?? null)) {
                $rawUnitImages = [[
                    'url' => (string) ($u['image_url'] ?? $u['image']),
                    'thumbnail_url' => (string) ($u['thumbnail_url'] ?? $u['image_url'] ?? $u['image']),
                    'is_primary' => true,
                ]];
            }

            $unitImages = $snapshotMedia
                ? $this->mediaService->snapshotImagesToCatalog($rawUnitImages, trim(($fallbackAlt ?? '') . ' ' . $unitName))
                : $this->mediaService->normalizePrimaryOrder($rawUnitImages);

            $primaryUnitImg = collect($unitImages)->firstWhere('is_primary', true) ?? $unitImages[0] ?? null;

            $rawPrice = $u['suggested_selling_price'] ?? $u['selling_price'] ?? null;
            $suggestedUnitPrice = $rawPrice !== null && $rawPrice !== ''
                ? round(max(0.0, (float) $rawPrice), 2)
                : ($idx === 0 ? $fallbackSuggestedPrice : null);

            $normalized[] = [
                'name' => $unitName,
                'unit_type' => $unitType,
                'parent_unit_name' => $unitType === 'base'
                    ? null
                    : (isset($u['parent_unit_name']) && trim((string) $u['parent_unit_name']) !== ''
                        ? trim((string) $u['parent_unit_name'])
                        : $baseName),
                'factor' => $factor,
                'barcode' => $unitBarcode,
                'is_default_sale' => $hasDefaultSale ? !empty($u['is_default_sale']) : ($idx === 0),
                'is_default_purchase' => $hasDefaultPurchase ? !empty($u['is_default_purchase']) : ($idx === 0),
                'show_in_store' => array_key_exists('show_in_store', $u) ? (bool) $u['show_in_store'] : true,
                'suggested_selling_price' => $suggestedUnitPrice,
                'images' => $unitImages,
                'image_url' => $primaryUnitImg['url'] ?? null,
                'thumbnail_url' => $primaryUnitImg['thumbnail_url'] ?? ($primaryUnitImg['url'] ?? null),
            ];
        }

        return $normalized;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, bool>
     */
    public function computeQualityChecklist(array $data): array
    {
        $hasName = trim((string) ($data['name'] ?? '')) !== '';
        $images = is_array($data['images_json'] ?? null) ? $data['images_json'] : [];
        $units = is_array($data['units_json'] ?? null) ? $data['units_json'] : [];
        $unitHasImg = collect($units)->contains(static fn ($u): bool => !empty($u['image_url']) || (!empty($u['images']) && is_array($u['images'])));
        $hasImage = $images !== [] || $unitHasImg || !empty($data['primary_image_url']);
        $hasUnits = $units !== [];
        $hasBarcode = trim((string) ($data['barcode'] ?? '')) !== ''
            || collect($units)->contains(static fn ($u): bool => trim((string) ($u['barcode'] ?? '')) !== '');
        $hasCategory = trim((string) ($data['category_name'] ?? '')) !== '';

        return [
            'has_valid_name' => $hasName,
            'has_valid_image' => $hasImage,
            'has_valid_units' => $hasUnits,
            'has_barcode' => $hasBarcode,
            'has_category' => $hasCategory,
        ];
    }

    /**
     * @param array<string, mixed> $data
     */
    public function assertReadyForApproval(array $data, ?int $ignoreCatalogId = null): void
    {
        $checklist = $this->computeQualityChecklist($data);
        $errors = [];

        if (!$checklist['has_valid_name']) {
            $errors['name'] = ['يجب إدخال اسم واضح وصحيح للمنتج قبل الاعتماد.'];
        }
        if (!$checklist['has_valid_image']) {
            $errors['images'] = ['يجب التحقق من وجود صورة واضحة للمنتج (أو لإحدى وحداته) قبل اعتماده في الكتالوج العام.'];
        }
        if (!$checklist['has_valid_units']) {
            $errors['units'] = ['يجب تعريف وحدة قياس واحدة على الأقل قبل الاعتماد.'];
        }

        $barcode = isset($data['barcode']) && trim((string) $data['barcode']) !== ''
            ? trim((string) $data['barcode'])
            : null;
        if ($barcode !== null) {
            $duplicateQuery = GlobalCatalogProduct::query()
                ->where('status', GlobalCatalogProduct::STATUS_APPROVED)
                ->where('barcode', $barcode);
            if ($ignoreCatalogId !== null) {
                $duplicateQuery->where('id', '!=', $ignoreCatalogId);
            }
            $duplicate = $duplicateQuery->first();
            if ($duplicate) {
                $errors['barcode'] = ["يوجد صنف معتمد بالفعل بنفس الباركود ({$duplicate->name} — #{$duplicate->id})."];
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    public function createAdminItem(User $admin, array $input): GlobalCatalogProduct
    {
        $status = (string) ($input['status'] ?? GlobalCatalogProduct::STATUS_APPROVED);
        if (!in_array($status, [
            GlobalCatalogProduct::STATUS_APPROVED,
            GlobalCatalogProduct::STATUS_PENDING_REVIEW,
        ], true)) {
            $status = GlobalCatalogProduct::STATUS_APPROVED;
        }

        $prepared = $this->prepareCatalogPayload($input, snapshotMedia: true);
        if ($status === GlobalCatalogProduct::STATUS_APPROVED) {
            $this->assertReadyForApproval($prepared);
        }

        return DB::transaction(function () use ($prepared, $admin, $status): GlobalCatalogProduct {
            $record = GlobalCatalogProduct::create(array_merge($prepared, [
                'source_type' => GlobalCatalogProduct::SOURCE_ADMIN,
                'submitted_by_user_id' => $admin->id,
                'status' => $status,
                'verified_at' => $status === GlobalCatalogProduct::STATUS_APPROVED ? now() : null,
                'verified_by_user_id' => $status === GlobalCatalogProduct::STATUS_APPROVED ? $admin->id : null,
            ]));

            if ($status === GlobalCatalogProduct::STATUS_APPROVED) {
                $this->syncSharedMediaForCatalogItem($record);
            }

            return $record;
        });
    }

    public function nominateFromTenantProduct(Product $product, int $tenantId, int $userId): GlobalCatalogProduct
    {
        $product->loadMissing(['images', 'units.images']);

        $existingPending = GlobalCatalogProduct::query()
            ->where('source_tenant_id', $tenantId)
            ->where('source_product_id', $product->id)
            ->whereIn('status', [
                GlobalCatalogProduct::STATUS_PENDING_REVIEW,
                GlobalCatalogProduct::STATUS_APPROVED,
            ])
            ->first();

        if ($existingPending) {
            $label = $existingPending->status === GlobalCatalogProduct::STATUS_APPROVED
                ? 'هذا المنتج معتمد ومتاح بالفعل في الكتالوج العام.'
                : 'تم إرسال هذا المنتج للمراجعة بالفعل وهو قيد الفحص من الإدارة.';

            throw ValidationException::withMessages(['product' => [$label]]);
        }

        $imagesInput = $product->images->map(fn (ProductImage $img) => [
            'url' => $img->url,
            'thumbnail_url' => $img->thumbnail_url ?: $img->url,
            'path' => $img->path,
            'thumbnail_path' => $img->thumbnail_path,
            'disk' => $img->disk,
            'alt_text' => $img->alt_text ?: $product->name,
            'is_primary' => (bool) $img->is_primary,
            'sort_order' => (int) $img->sort_order,
        ])->values()->all();

        if ($imagesInput === [] && !empty($product->image)) {
            $imagesInput = [[
                'url' => $product->image,
                'thumbnail_url' => $product->image,
                'is_primary' => true,
            ]];
        }

        $unitsInput = $product->units->map(fn (ProductUnit $unit) => [
            'name' => $unit->name,
            'unit_type' => $unit->unit_type ?: 'base',
            'parent_unit_name' => $unit->parent_unit_name,
            'factor' => (float) ($unit->factor ?? 1),
            'barcode' => $unit->barcode,
            'is_default_sale' => (bool) $unit->is_default_sale,
            'is_default_purchase' => (bool) $unit->is_default_purchase,
            'show_in_store' => (bool) $unit->show_in_store,
            // Never expose purchase/cost price; retail reference is optional
            'suggested_selling_price' => $unit->selling_price > 0 ? (float) $unit->selling_price : null,
            'images' => $unit->images->map(fn (ProductImage $img) => [
                'url' => $img->url,
                'thumbnail_url' => $img->thumbnail_url ?: $img->url,
                'path' => $img->path,
                'thumbnail_path' => $img->thumbnail_path,
                'disk' => $img->disk,
                'is_primary' => (bool) $img->is_primary,
                'sort_order' => (int) $img->sort_order,
            ])->values()->all(),
            'image_url' => $unit->image ?: null,
        ])->values()->all();

        $salePrice = (float) ($product->selling_price ?? $product->sale_price ?? $product->price ?? 0);

        $prepared = $this->prepareCatalogPayload([
            'name' => $product->name,
            'name_en' => $product->name_en ?? null,
            'brand' => $product->brand ?? null,
            'category_name' => $product->category ?? null,
            'description' => $product->description ?? null,
            'barcode' => $product->barcode ?? null,
            'unit' => $product->unit ?? 'قطعة',
            'is_scale_item' => (bool) ($product->is_scale_item ?? false),
            'suggested_retail_price' => $salePrice > 0 ? $salePrice : null,
            'images_json' => $imagesInput,
            'units_json' => $unitsInput,
        ], snapshotMedia: true);

        return GlobalCatalogProduct::create(array_merge($prepared, [
            'source_type' => GlobalCatalogProduct::SOURCE_MERCHANT,
            'source_tenant_id' => $tenantId,
            'source_product_id' => $product->id,
            'submitted_by_user_id' => $userId,
            'status' => GlobalCatalogProduct::STATUS_PENDING_REVIEW,
            'verified_at' => null,
            'verified_by_user_id' => null,
            'rejection_reason' => null,
        ]));
    }

    public function updateAndOptionallyApprove(
        GlobalCatalogProduct $item,
        User $reviewer,
        array $edits,
        bool $approve = false,
    ): GlobalCatalogProduct {
        $mergedInput = array_merge([
            'name' => $item->name,
            'name_en' => $item->name_en,
            'brand' => $item->brand,
            'category_name' => $item->category_name,
            'description' => $item->description,
            'barcode' => $item->barcode,
            'unit' => $item->unit,
            'is_scale_item' => $item->is_scale_item,
            'suggested_retail_price' => $item->suggested_retail_price,
            'units_json' => $item->units_json ?? [],
            'images_json' => $item->images_json ?? [],
        ], $edits);

        $prepared = $this->prepareCatalogPayload($mergedInput, snapshotMedia: true);

        if ($approve || $item->status === GlobalCatalogProduct::STATUS_APPROVED) {
            $this->assertReadyForApproval($prepared, $item->id);
        }

        return DB::transaction(function () use ($item, $prepared, $reviewer, $approve): GlobalCatalogProduct {
            $updates = $prepared;

            if ($approve) {
                $updates['status'] = GlobalCatalogProduct::STATUS_APPROVED;
                $updates['verified_at'] = now();
                $updates['verified_by_user_id'] = $reviewer->id;
                $updates['rejection_reason'] = null;
            }

            $item->update($updates);
            $fresh = $item->fresh(['sourceTenant', 'verifiedBy', 'submittedBy']);

            if ($fresh->status === GlobalCatalogProduct::STATUS_APPROVED) {
                $this->syncSharedMediaForCatalogItem($fresh);
            }

            return $fresh;
        });
    }

    public function rejectItem(GlobalCatalogProduct $item, User $reviewer, string $reason): GlobalCatalogProduct
    {
        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw ValidationException::withMessages([
                'rejection_reason' => ['يرجى توضيح سبب الرفض ليتمكن الفريق أو التاجر من تصحيحه.'],
            ]);
        }

        $item->update([
            'status' => GlobalCatalogProduct::STATUS_REJECTED,
            'rejection_reason' => $cleanReason,
            'verified_by_user_id' => $reviewer->id,
            'verified_at' => now(),
        ]);

        return $item->fresh(['sourceTenant', 'verifiedBy', 'submittedBy']);
    }

    public function searchApproved(
        int $tenantId,
        ?string $query = null,
        ?string $barcode = null,
        ?string $category = null,
        int $perPage = 24,
    ): LengthAwarePaginator {
        $builder = GlobalCatalogProduct::query()
            ->where('status', GlobalCatalogProduct::STATUS_APPROVED);

        if ($category !== null && trim($category) !== '' && trim($category) !== 'الكل') {
            $builder->where('category_name', trim($category));
        }

        if ($barcode !== null && trim($barcode) !== '') {
            $cleanBarcode = trim($barcode);
            $builder->where(function ($q) use ($cleanBarcode): void {
                $q->where('barcode', $cleanBarcode)
                    ->orWhere('barcode', 'like', "%{$cleanBarcode}%")
                    ->orWhere('units_json', 'like', "%{$cleanBarcode}%");
            });
        }

        if ($query !== null && trim($query) !== '') {
            $cleanQuery = trim($query);
            $normalized = ProductImageSearchService::normalizeSearchText($cleanQuery);
            $tokens = array_values(array_filter(
                explode(' ', $normalized),
                static fn (string $t): bool => mb_strlen($t) >= 2,
            ));

            $builder->where(function ($q) use ($cleanQuery, $tokens): void {
                $q->where('barcode', $cleanQuery)
                    ->orWhere('barcode', 'like', "%{$cleanQuery}%")
                    ->orWhere('units_json', 'like', "%{$cleanQuery}%");

                if ($tokens !== []) {
                    $q->orWhere(function ($tokenQ) use ($tokens): void {
                        foreach (array_slice($tokens, 0, 5) as $token) {
                            $tokenQ->where('normalized_name', 'like', "%{$token}%");
                        }
                    });
                } else {
                    $q->orWhere('name', 'like', "%{$cleanQuery}%")
                        ->orWhere('name_en', 'like', "%{$cleanQuery}%")
                        ->orWhere('brand', 'like', "%{$cleanQuery}%");
                }
            });
        }

        $paginator = $builder
            ->orderByDesc('imports_count')
            ->orderByDesc('verified_at')
            ->orderByDesc('id')
            ->paginate(max(1, min(60, $perPage)));

        $items = $paginator->getCollection();
        if ($items->isNotEmpty()) {
            $duplicateMap = $this->detectExistingTenantProducts($tenantId, $items->all());
            $paginator->setCollection(
                $items->map(function (GlobalCatalogProduct $item) use ($duplicateMap): array {
                    $match = $duplicateMap[$item->id] ?? null;

                    return array_merge($this->formatCatalogItem($item), [
                        'already_in_store' => $match !== null,
                        'existing_product' => $match,
                    ]);
                })
            );
        }

        return $paginator;
    }

    /**
     * @param array<string, mixed> $overrides
     */
    public function importToTenant(
        GlobalCatalogProduct $catalogItem,
        int $tenantId,
        ?int $userId,
        array $overrides = [],
    ): Product {
        if ($catalogItem->status !== GlobalCatalogProduct::STATUS_APPROVED) {
            throw ValidationException::withMessages([
                'catalog_product_id' => ['لا يمكن استيراد منتج غير مراجع أو غير معتمد من الإدارة.'],
            ]);
        }

        $this->quotaGuard->ensureWithinLimit($tenantId, 'products');

        $duplicate = $this->findDuplicateInTenant($tenantId, $catalogItem);
        if ($duplicate !== null) {
            throw ValidationException::withMessages([
                'barcode' => ["هذا المنتج أو باركوده موجود مسبقاً في متجرك ({$duplicate['name']})."],
            ]);
        }

        $retailPrice = array_key_exists('selling_price', $overrides) && $overrides['selling_price'] !== null && $overrides['selling_price'] !== ''
            ? round(max(0.0, (float) $overrides['selling_price']), 2)
            : round(max(0.0, (float) ($catalogItem->suggested_retail_price ?? 0)), 2);

        $costPrice = array_key_exists('purchase_price', $overrides) && $overrides['purchase_price'] !== null && $overrides['purchase_price'] !== ''
            ? round(max(0.0, (float) $overrides['purchase_price']), 2)
            : 0.0;

        $openingStock = array_key_exists('stock_quantity', $overrides) && $overrides['stock_quantity'] !== null && $overrides['stock_quantity'] !== ''
            ? round(max(0.0, (float) $overrides['stock_quantity']), 3)
            : 0.0;

        $categoryId = isset($overrides['category_id']) && is_numeric($overrides['category_id'])
            ? (int) $overrides['category_id']
            : null;
        $categoryName = isset($overrides['category']) && trim((string) $overrides['category']) !== ''
            ? trim((string) $overrides['category'])
            : ($catalogItem->category_name ?: null);

        return DB::transaction(function () use (
            $catalogItem,
            $tenantId,
            $userId,
            $retailPrice,
            $costPrice,
            $openingStock,
            $categoryId,
            $categoryName,
        ): Product {
            $resolvedCat = $this->resolveOrCreateTenantCategory($tenantId, $categoryId, $categoryName);

            $copiedImages = $this->mediaService->copyImagesToTenant(
                is_array($catalogItem->images_json) ? $catalogItem->images_json : [],
                $tenantId,
                $catalogItem->name,
            );
            $primaryImg = collect($copiedImages)->firstWhere('is_primary', true) ?? $copiedImages[0] ?? null;
            $primaryImageUrl = $primaryImg['url'] ?? null;

            $sku = $this->generateNextTenantSku($tenantId);

            $product = Product::create([
                'tenant_id' => $tenantId,
                'global_catalog_product_id' => $catalogItem->id,
                'name' => $catalogItem->name,
                'name_en' => $catalogItem->name_en,
                'sku' => $sku,
                'barcode' => $catalogItem->barcode,
                'brand' => $catalogItem->brand,
                'category_id' => $resolvedCat?->id,
                'category' => $resolvedCat?->name ?? ($categoryName ?: 'عام'),
                'description' => $catalogItem->description,
                'unit' => $catalogItem->unit ?: 'قطعة',
                'is_scale_item' => (bool) $catalogItem->is_scale_item,
                'price' => $retailPrice,
                'selling_price' => $retailPrice,
                'sale_price' => $retailPrice,
                'purchase_price' => $costPrice,
                'stock_quantity' => $openingStock,
                'min_stock_level' => 0,
                'is_taxable' => true,
                'show_in_store' => true,
                'is_active' => true,
                'image' => $primaryImageUrl && strlen($primaryImageUrl) <= 255 ? $primaryImageUrl : null,
            ]);

            foreach ($copiedImages as $img) {
                ProductImage::create(array_merge($img, [
                    'tenant_id' => $tenantId,
                    'product_id' => $product->id,
                    'product_unit_id' => null,
                ]));
            }

            $catalogUnits = is_array($catalogItem->units_json) && $catalogItem->units_json !== []
                ? $catalogItem->units_json
                : [[
                    'name' => $catalogItem->unit ?: 'قطعة',
                    'unit_type' => 'base',
                    'parent_unit_name' => null,
                    'factor' => 1.0,
                    'barcode' => $catalogItem->barcode,
                    'is_default_sale' => true,
                    'is_default_purchase' => true,
                    'show_in_store' => true,
                    'suggested_selling_price' => $retailPrice,
                    'images' => [],
                ]];

            $defaultSaleUnit = null;
            foreach (array_values($catalogUnits) as $idx => $u) {
                $unitType = ($u['unit_type'] ?? 'base') === 'large' ? 'large' : 'base';
                $factor = $unitType === 'base' ? 1.0 : max(0.0001, (float) ($u['factor'] ?? 1));
                $unitRetail = $idx === 0
                    ? $retailPrice
                    : (isset($u['suggested_selling_price']) && $u['suggested_selling_price'] !== null
                        ? (float) $u['suggested_selling_price']
                        : round($retailPrice * $factor, 2));
                $unitCost = round($costPrice * $factor, 2);

                $createdUnit = ProductUnit::create([
                    'tenant_id' => $tenantId,
                    'product_id' => $product->id,
                    'name' => trim((string) ($u['name'] ?? 'قطعة')),
                    'unit_type' => $unitType,
                    'parent_unit_name' => $u['parent_unit_name'] ?? null,
                    'factor' => $factor,
                    'barcode' => isset($u['barcode']) && trim((string) $u['barcode']) !== '' ? trim((string) $u['barcode']) : null,
                    'is_default_sale' => (bool) ($u['is_default_sale'] ?? $idx === 0),
                    'is_default_purchase' => (bool) ($u['is_default_purchase'] ?? $idx === 0),
                    'show_in_store' => array_key_exists('show_in_store', $u) ? (bool) $u['show_in_store'] : true,
                    'purchase_price' => $unitCost,
                    'selling_price' => $unitRetail,
                    'sort_order' => $idx,
                ]);

                $unitImages = $this->mediaService->copyImagesToTenant(
                    is_array($u['images'] ?? null) ? $u['images'] : [],
                    $tenantId,
                    trim($catalogItem->name . ' ' . $createdUnit->name),
                );

                $unitPrimaryUrl = null;
                foreach ($unitImages as $uImg) {
                    $createdUnitImg = ProductImage::create(array_merge($uImg, [
                        'tenant_id' => $tenantId,
                        'product_id' => $product->id,
                        'product_unit_id' => $createdUnit->id,
                    ]));
                    if ($createdUnitImg->is_primary || $unitPrimaryUrl === null) {
                        $unitPrimaryUrl = $createdUnitImg->url;
                    }
                }

                if ($unitPrimaryUrl !== null && strlen($unitPrimaryUrl) <= 500) {
                    $createdUnit->update(['image' => $unitPrimaryUrl]);
                }

                if ($createdUnit->is_default_sale || $defaultSaleUnit === null) {
                    $defaultSaleUnit = $createdUnit;
                }
            }

            if ($defaultSaleUnit && empty($product->image) && !empty($defaultSaleUnit->image) && strlen($defaultSaleUnit->image) <= 255) {
                $product->image = $defaultSaleUnit->image;
                $product->save();
            }

            if ($openingStock > 0) {
                $this->recordOpeningStock($tenantId, $product, $openingStock, $userId);
            }

            $catalogItem->increment('imports_count');

            return $product->fresh(['images', 'units.images']);
        });
    }

    /**
     * @param array<int, array<string, mixed>> $itemsInput
     * @return array<string, mixed>
     */
    public function bulkImportToTenant(int $tenantId, ?int $userId, array $itemsInput): array
    {
        $imported = [];
        $skippedDuplicates = [];
        $skippedErrors = [];

        foreach ($itemsInput as $entry) {
            $catalogId = isset($entry['catalog_product_id']) ? (int) $entry['catalog_product_id'] : 0;
            if ($catalogId <= 0) {
                continue;
            }

            $catalogItem = GlobalCatalogProduct::find($catalogId);
            if (!$catalogItem || $catalogItem->status !== GlobalCatalogProduct::STATUS_APPROVED) {
                $skippedErrors[] = [
                    'catalog_product_id' => $catalogId,
                    'reason' => 'المنتج غير موجود أو لم يتم اعتماده بعد.',
                ];
                continue;
            }

            $duplicate = $this->findDuplicateInTenant($tenantId, $catalogItem);
            if ($duplicate !== null) {
                $skippedDuplicates[] = [
                    'catalog_product_id' => $catalogId,
                    'name' => $catalogItem->name,
                    'existing_product' => $duplicate,
                ];
                continue;
            }

            $limitCheck = $this->quotaGuard->checkLimit($tenantId, 'products');
            if (!$limitCheck['allowed']) {
                $skippedErrors[] = [
                    'catalog_product_id' => $catalogId,
                    'name' => $catalogItem->name,
                    'reason' => 'تم الوصول إلى الحد الأقصى للمنتجات في باقة المتجر.',
                    'code' => 'PLAN_LIMIT_REACHED',
                ];
                break;
            }

            try {
                $created = $this->importToTenant($catalogItem, $tenantId, $userId, $entry);
                $imported[] = [
                    'id' => $created->id,
                    'name' => $created->name,
                    'sku' => $created->sku,
                    'barcode' => $created->barcode,
                    'global_catalog_product_id' => $created->global_catalog_product_id,
                ];
            } catch (\Throwable $e) {
                $skippedErrors[] = [
                    'catalog_product_id' => $catalogId,
                    'name' => $catalogItem->name,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        return [
            'imported_count' => count($imported),
            'skipped_duplicates_count' => count($skippedDuplicates),
            'errors_count' => count($skippedErrors),
            'imported' => $imported,
            'skipped_duplicates' => $skippedDuplicates,
            'errors' => $skippedErrors,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatCatalogItem(GlobalCatalogProduct $item): array
    {
        return [
            'id' => $item->id,
            'name' => $item->name,
            'name_en' => $item->name_en,
            'brand' => $item->brand,
            'category_name' => $item->category_name,
            'description' => $item->description,
            'barcode' => $item->barcode,
            'unit' => $item->unit ?: 'قطعة',
            'is_scale_item' => (bool) $item->is_scale_item,
            'suggested_retail_price' => $item->suggested_retail_price !== null ? (float) $item->suggested_retail_price : null,
            'units_json' => is_array($item->units_json) ? $item->units_json : [],
            'images_json' => is_array($item->images_json) ? $item->images_json : [],
            'primary_image_url' => $item->primary_image_url,
            'primary_thumbnail_url' => $item->primary_thumbnail_url ?: $item->primary_image_url,
            'source_type' => $item->source_type,
            'source_tenant_id' => $item->source_tenant_id,
            'source_tenant_name' => $item->relationLoaded('sourceTenant') ? $item->sourceTenant?->name : null,
            'source_product_id' => $item->source_product_id,
            'status' => $item->status,
            'verified_at' => $item->verified_at?->toIso8601String(),
            'verified_by_name' => $item->relationLoaded('verifiedBy') ? $item->verifiedBy?->name : null,
            'rejection_reason' => $item->rejection_reason,
            'quality_checklist' => $item->quality_checklist ?? $this->computeQualityChecklist($item->toArray()),
            'imports_count' => (int) ($item->imports_count ?? 0),
            'created_at' => $item->created_at?->toIso8601String(),
            'updated_at' => $item->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @param array<int, GlobalCatalogProduct> $catalogItems
     * @return array<int, array<string, mixed>>
     */
    private function detectExistingTenantProducts(int $tenantId, array $catalogItems): array
    {
        $catalogIds = [];
        $barcodes = [];

        foreach ($catalogItems as $item) {
            $catalogIds[] = $item->id;
            if (!empty($item->barcode)) {
                $barcodes[] = trim((string) $item->barcode);
            }
            foreach ((array) ($item->units_json ?? []) as $u) {
                if (!empty($u['barcode'])) {
                    $barcodes[] = trim((string) $u['barcode']);
                }
            }
        }

        $barcodes = array_values(array_unique(array_filter($barcodes)));

        $byCatalogId = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('global_catalog_product_id', $catalogIds)
            ->get(['id', 'name', 'barcode', 'global_catalog_product_id'])
            ->keyBy('global_catalog_product_id');

        $byBarcode = [];
        if ($barcodes !== []) {
            $prodBarcodes = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('barcode', $barcodes)
                ->get(['id', 'name', 'barcode']);
            foreach ($prodBarcodes as $p) {
                if (!empty($p->barcode)) {
                    $byBarcode[trim((string) $p->barcode)] = [
                        'id' => $p->id,
                        'name' => $p->name,
                        'barcode' => $p->barcode,
                    ];
                }
            }

            $unitBarcodes = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('barcode', $barcodes)
                ->with('product:id,name,barcode')
                ->get(['id', 'product_id', 'barcode']);
            foreach ($unitBarcodes as $u) {
                if (!empty($u->barcode) && !isset($byBarcode[trim((string) $u->barcode)]) && $u->product) {
                    $byBarcode[trim((string) $u->barcode)] = [
                        'id' => $u->product->id,
                        'name' => $u->product->name,
                        'barcode' => $u->barcode,
                    ];
                }
            }
        }

        $matches = [];
        foreach ($catalogItems as $item) {
            if ($byCatalogId->has($item->id)) {
                $p = $byCatalogId->get($item->id);
                $matches[$item->id] = [
                    'id' => $p->id,
                    'name' => $p->name,
                    'barcode' => $p->barcode,
                    'match_type' => 'catalog_link',
                ];
                continue;
            }

            $itemBarcodes = array_filter(array_merge(
                [$item->barcode],
                array_map(static fn ($u) => $u['barcode'] ?? null, (array) ($item->units_json ?? [])),
            ));
            foreach ($itemBarcodes as $code) {
                $cleanCode = trim((string) $code);
                if (isset($byBarcode[$cleanCode])) {
                    $matches[$item->id] = array_merge($byBarcode[$cleanCode], ['match_type' => 'barcode']);
                    break;
                }
            }
        }

        return $matches;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findDuplicateInTenant(int $tenantId, GlobalCatalogProduct $catalogItem): ?array
    {
        $map = $this->detectExistingTenantProducts($tenantId, [$catalogItem]);

        return $map[$catalogItem->id] ?? null;
    }

    private function resolveOrCreateTenantCategory(int $tenantId, ?int $categoryId, ?string $categoryName): ?ProductCategory
    {
        if ($categoryId) {
            $existingById = ProductCategory::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->find($categoryId);
            if ($existingById) {
                return $existingById;
            }
        }

        $cleanName = $categoryName !== null ? trim($categoryName) : '';
        if ($cleanName === '') {
            return null;
        }

        $existingByName = ProductCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($cleanName, 'UTF-8')])
            ->first();

        if ($existingByName) {
            return $existingByName;
        }

        return ProductCategory::create([
            'tenant_id' => $tenantId,
            'name' => mb_substr($cleanName, 0, 150),
            'slug' => Str::slug($cleanName) ?: 'cat-' . Str::random(6),
            'is_active' => true,
            'sort_order' => 0,
        ]);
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

        $count = Product::withoutGlobalScopes()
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

    private function recordOpeningStock(int $tenantId, Product $product, float $openingStock, ?int $userId): void
    {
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
                'keeper_id' => $userId,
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
            'notes' => 'رصيد افتتاحي عند استيراد الصنف من الكتالوج المعتمد',
            'created_by' => $userId,
        ]);
    }

    private function syncSharedMediaForCatalogItem(GlobalCatalogProduct $item): void
    {
        if (empty($item->primary_image_url)) {
            return;
        }

        $this->imageSearchService->recordSharedSelection(
            productName: $item->name,
            unitName: $item->unit,
            barcode: $item->barcode,
            imageUrl: $item->primary_image_url,
            thumbnailUrl: $item->primary_thumbnail_url ?: $item->primary_image_url,
            width: null,
            height: null,
            source: 'shared_catalog',
        );
    }
}

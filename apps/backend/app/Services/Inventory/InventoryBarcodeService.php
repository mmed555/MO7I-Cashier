<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductUnit;
use Illuminate\Support\Facades\Schema;

/**
 * Resolves barcodes across primary `products.barcode`, `product_units.barcode`,
 * and secondary `product_barcodes` scoped strictly to the tenant.
 */
final class InventoryBarcodeService
{
    /**
     * @return array{
     *     product: Product,
     *     unit: ?ProductUnit,
     *     factor: float,
     *     matched_barcode: string,
     *     is_secondary: bool,
     *     barcode_type: ?string
     * }|null
     */
    public function resolveByBarcode(int $tenantId, string $rawBarcode): ?array
    {
        $code = trim($rawBarcode);
        if ($code === '') {
            return null;
        }

        // 1. Secondary/multi-unit barcode registry (`product_barcodes`)
        if (Schema::hasTable('product_barcodes')) {
            $pb = ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('barcode', $code)
                ->with('unit')
                ->first();

            if ($pb && $pb->unit) {
                $product = Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereKey($pb->unit->product_id)
                    ->first();

                if ($product) {
                    $factor = max(InventoryLedgerService::MIN_CONVERSION_FACTOR, (float) ($pb->unit->factor ?? 1.0));
                    return [
                        'product' => $product,
                        'unit' => $pb->unit,
                        'factor' => round($factor, 4),
                        'matched_barcode' => $code,
                        'is_secondary' => !$pb->is_primary || $factor > 1.0,
                        'barcode_type' => $pb->type,
                    ];
                }
            }
        }

        // 2. Unit-level barcode (`product_units.barcode`)
        if (Schema::hasTable('product_units')) {
            $unit = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('barcode', $code)
                ->first();

            if ($unit) {
                $product = Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereKey($unit->product_id)
                    ->first();

                if ($product) {
                    $factor = max(InventoryLedgerService::MIN_CONVERSION_FACTOR, (float) ($unit->factor ?? 1.0));
                    return [
                        'product' => $product,
                        'unit' => $unit,
                        'factor' => round($factor, 4),
                        'matched_barcode' => $code,
                        'is_secondary' => $factor > 1.0,
                        'barcode_type' => $unit->unit_type,
                    ];
                }
            }
        }

        // 3. Legacy/primary product barcode (`products.barcode`)
        $product = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('barcode', $code)
            ->first();

        if ($product) {
            return [
                'product' => $product,
                'unit' => null,
                'factor' => 1.0,
                'matched_barcode' => $code,
                'is_secondary' => false,
                'barcode_type' => 'primary',
            ];
        }

        return null;
    }

    /**
     * Search products by name, English name, SKU, primary barcode, unit barcode,
     * or secondary barcode within a tenant. Includes products without barcodes.
     *
     * @return \Illuminate\Support\Collection<int, Product>
     */
    public function searchProducts(int $tenantId, string $query, int $limit = 50)
    {
        $term = trim($query);
        if ($term === '') {
            return collect();
        }

        $safeLimit = max(1, min(100, $limit));
        $lowerTerm = mb_strtolower($term, 'UTF-8');
        $normalizedTerm = \App\Services\MediaSearch\ProductImageSearchService::normalizeSearchText($term);
        $tokens = $normalizedTerm !== ''
            ? array_values(array_filter(explode(' ', $normalizedTerm), fn (string $token): bool => $token !== ''))
            : [];

        $secondaryProductIds = [];

        if (Schema::hasTable('product_units')) {
            $unitProductIds = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereRaw("LOWER(COALESCE(barcode, '')) LIKE ?", ["%{$lowerTerm}%"])
                ->limit($safeLimit)
                ->pluck('product_id')
                ->all();

            $secondaryProductIds = array_merge($secondaryProductIds, $unitProductIds);

            if (Schema::hasTable('product_barcodes')) {
                $unitIds = ProductBarcode::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereRaw("LOWER(COALESCE(barcode, '')) LIKE ?", ["%{$lowerTerm}%"])
                    ->limit($safeLimit)
                    ->pluck('product_unit_id');

                if ($unitIds->isNotEmpty()) {
                    $barcodeProductIds = ProductUnit::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->whereIn('id', $unitIds)
                        ->pluck('product_id')
                        ->all();

                    $secondaryProductIds = array_merge($secondaryProductIds, $barcodeProductIds);
                }
            }

            $secondaryProductIds = array_values(array_unique($secondaryProductIds));
        }

        $hasSku = Schema::hasColumn('products', 'sku');
        $hasNameEn = Schema::hasColumn('products', 'name_en');
        $normalizedNameExpr = $this->arabicNormalizedSql('name');
        $normalizedNameEnExpr = $hasNameEn ? $this->arabicNormalizedSql('name_en') : null;

        $productsQuery = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where(function ($q) use ($lowerTerm, $normalizedTerm, $tokens, $secondaryProductIds, $hasSku, $hasNameEn, $normalizedNameExpr, $normalizedNameEnExpr) {
                $q->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", ["%{$lowerTerm}%"])
                    ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ?", ["%{$lowerTerm}%"]);

                if ($hasSku) {
                    $q->orWhereRaw("LOWER(COALESCE(sku, '')) LIKE ?", ["%{$lowerTerm}%"]);
                }

                if ($hasNameEn) {
                    $q->orWhereRaw("LOWER(COALESCE(name_en, '')) LIKE ?", ["%{$lowerTerm}%"]);
                }

                if ($normalizedTerm !== '') {
                    $q->orWhereRaw("{$normalizedNameExpr} LIKE ?", ["%{$normalizedTerm}%"]);

                    if ($normalizedNameEnExpr !== null) {
                        $q->orWhereRaw("{$normalizedNameEnExpr} LIKE ?", ["%{$normalizedTerm}%"]);
                    }

                    if (count($tokens) > 1) {
                        $q->orWhere(function ($tokenQuery) use ($tokens, $normalizedNameExpr, $normalizedNameEnExpr) {
                            foreach ($tokens as $token) {
                                $tokenQuery->where(function ($singleTokenQuery) use ($token, $normalizedNameExpr, $normalizedNameEnExpr) {
                                    $singleTokenQuery->whereRaw("{$normalizedNameExpr} LIKE ?", ["%{$token}%"]);
                                    if ($normalizedNameEnExpr !== null) {
                                        $singleTokenQuery->orWhereRaw("{$normalizedNameEnExpr} LIKE ?", ["%{$token}%"]);
                                    }
                                });
                            }
                        });
                    }
                }

                if ($secondaryProductIds !== []) {
                    $q->orWhereIn('id', $secondaryProductIds);
                }
            });

        $orderSql = $hasSku
            ? "CASE WHEN barcode = ? THEN 0 WHEN LOWER(COALESCE(sku, '')) = ? THEN 1 WHEN LOWER(COALESCE(name, '')) LIKE ? THEN 2 ELSE 3 END"
            : "CASE WHEN barcode = ? THEN 0 WHEN LOWER(COALESCE(name, '')) LIKE ? THEN 1 ELSE 2 END";
        $orderBindings = $hasSku
            ? [$term, $lowerTerm, "{$lowerTerm}%"]
            : [$term, "{$lowerTerm}%"];

        return $productsQuery
            ->orderByRaw($orderSql, $orderBindings)
            ->orderBy('name')
            ->orderBy('id')
            ->limit($safeLimit)
            ->get();
    }

    /**
     * Build a SQLite/MySQL-compatible expression normalizing common Arabic variants.
     */
    private function arabicNormalizedSql(string $column): string
    {
        return "LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE({$column}, ''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ة', 'ه'), 'ى', 'ي'), 'ـ', ''))";
    }

    /**
     * Build deduplicated, sorted unit options (base unit + product_units) for counting/display.
     *
     * @param \Illuminate\Support\Collection<int, ProductUnit>|null $preloadedUnits
     * @return array<int, array{unit_id: ?int, name: string, factor: float, barcode: ?string, is_base: bool}>
     */
    public function getProductUnitOptions(Product $product, $preloadedUnits = null): array
    {
        $baseName = trim((string) ($product->unit ?? '')) ?: 'قطعة';
        $options = [];
        $hasBaseUnitRow = false;

        $units = $preloadedUnits;
        if ($units === null && Schema::hasTable('product_units')) {
            if ($product->relationLoaded('units')) {
                $units = $product->getRelation('units');
            } else {
                $units = ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $product->tenant_id)
                    ->where('product_id', $product->id)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get();
            }
        }

        if ($units !== null) {
            foreach ($units as $unit) {
                $name = trim((string) ($unit->name ?? ''));
                if ($name === '') {
                    continue;
                }
                $factor = round(max(InventoryLedgerService::MIN_CONVERSION_FACTOR, (float) ($unit->factor ?? 1.0)), 4);
                $isBase = abs($factor - 1.0) < 0.0001;
                if ($isBase) {
                    $hasBaseUnitRow = true;
                }
                $options[] = [
                    'unit_id' => (int) $unit->id,
                    'name' => $name,
                    'factor' => $factor,
                    'barcode' => $unit->barcode ?: null,
                    'is_base' => $isBase,
                ];
            }
        }

        if (!$hasBaseUnitRow) {
            array_unshift($options, [
                'unit_id' => null,
                'name' => $baseName,
                'factor' => 1.0,
                'barcode' => $product->barcode ?: null,
                'is_base' => true,
            ]);
        }

        // Sort base unit first, then ascending conversion factor
        usort($options, function (array $a, array $b): int {
            if ($a['is_base'] !== $b['is_base']) {
                return $a['is_base'] ? -1 : 1;
            }
            return $a['factor'] <=> $b['factor'];
        });

        return array_values($options);
    }
}

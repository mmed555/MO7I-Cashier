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
     * Search products by name, barcode, or secondary barcode within a tenant.
     *
     * @return \Illuminate\Support\Collection<int, Product>
     */
    public function searchProducts(int $tenantId, string $query, int $limit = 15)
    {
        $term = trim($query);
        if ($term === '') {
            return collect();
        }

        $safeLimit = max(1, min(50, $limit));
        $secondaryProductIds = [];

        if (Schema::hasTable('product_barcodes') && Schema::hasTable('product_units')) {
            $unitIds = ProductBarcode::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('barcode', 'like', "%{$term}%")
                ->limit($safeLimit)
                ->pluck('product_unit_id');

            if ($unitIds->isNotEmpty()) {
                $secondaryProductIds = ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('id', $unitIds)
                    ->pluck('product_id')
                    ->all();
            }
        }

        return Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where(function ($q) use ($term, $secondaryProductIds) {
                $q->where('name', 'like', "%{$term}%")
                    ->orWhere('barcode', 'like', "%{$term}%");

                if ($secondaryProductIds !== []) {
                    $q->orWhereIn('id', $secondaryProductIds);
                }
            })
            ->orderByRaw('CASE WHEN barcode = ? THEN 0 ELSE 1 END', [$term])
            ->limit($safeLimit)
            ->get();
    }
}

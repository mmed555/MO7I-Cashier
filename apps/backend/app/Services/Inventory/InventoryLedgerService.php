<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RuntimeException;

class InventoryLedgerService
{
    public const MIN_CONVERSION_FACTOR = 0.0001;

    /**
     * Convert a positive unit quantity into base inventory units rounded to 4 decimals.
     */
    public function calculateBaseQuantity(float $quantity, float $conversionFactor = 1.0): float
    {
        $normalizedFactor = max(self::MIN_CONVERSION_FACTOR, $conversionFactor);

        return round(max(0.0, $quantity) * $normalizedFactor, 4);
    }

    /**
     * Resolve the effective unit conversion factor from explicit input or matched ProductUnit.
     */
    public function resolveConversionFactor(?ProductUnit $unit, mixed $explicitFactor = null): float
    {
        if ($explicitFactor !== null && $explicitFactor !== '' && is_numeric($explicitFactor)) {
            $factor = (float) $explicitFactor;
            if ($factor > 0) {
                return round($factor, 4);
            }
        }

        if ($unit !== null && $unit->factor !== null && (float) $unit->factor > 0) {
            return round((float) $unit->factor, 4);
        }

        return 1.0;
    }

    /**
     * Atomically apply a stock movement to `products.stock_quantity`, `warehouse_inventory.quantity`,
     * and the `stock_transactions` ledger using row-level locks.
     *
     * @return array{
     *     product: Product,
     *     inventory: ?WarehouseInventory,
     *     base_quantity: float,
     *     balance_after: float
     * }
     */
    public function applyMovement(
        int $tenantId,
        int $productId,
        ?Warehouse $warehouse,
        float $quantity,
        float $conversionFactor,
        string $direction,
        string $referenceType,
        int $referenceId,
        ?string $notes = null,
        ?int $userId = null,
        bool $allowNegative = false,
    ): array {
        $normalizedDirection = strtolower(trim($direction));
        if (!in_array($normalizedDirection, ['in', 'out'], true)) {
            throw new InvalidArgumentException("Unsupported stock movement direction: {$direction}");
        }

        if ($warehouse !== null && $warehouse->tenant_id !== null && (int) $warehouse->tenant_id !== $tenantId) {
            throw new RuntimeException("Warehouse {$warehouse->id} does not belong to tenant {$tenantId}.");
        }

        $baseQty = $this->calculateBaseQuantity($quantity, $conversionFactor);

        $execute = function () use (
            $tenantId,
            $productId,
            $warehouse,
            $baseQty,
            $normalizedDirection,
            $referenceType,
            $referenceId,
            $notes,
            $userId,
            $allowNegative
        ): array {
            $product = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($productId)
                ->lockForUpdate()
                ->first();

            if (!$product) {
                throw new RuntimeException("Product {$productId} not found for tenant {$tenantId}.");
            }

            if ($baseQty <= 0) {
                return [
                    'product' => $product,
                    'inventory' => null,
                    'base_quantity' => 0.0,
                    'balance_after' => (float) ($product->stock_quantity ?? 0),
                ];
            }

            $preCatalogStock = (float) ($product->stock_quantity ?? 0);
            $inventory = null;

            if ($warehouse !== null) {
                $inventory = WarehouseInventory::withoutGlobalScopes()
                    ->where('warehouse_id', $warehouse->id)
                    ->where('product_id', $product->id)
                    ->lockForUpdate()
                    ->first();

                if (!$inventory) {
                    $hasOtherWarehouseRows = WarehouseInventory::withoutGlobalScopes()
                        ->where('product_id', $product->id)
                        ->exists();

                    $inventory = new WarehouseInventory([
                        'tenant_id' => $tenantId,
                        'warehouse_id' => $warehouse->id,
                        'product_id' => $product->id,
                        'quantity' => (!$hasOtherWarehouseRows && $preCatalogStock > 0)
                            ? $preCatalogStock
                            : 0.0,
                        'reserved_quantity' => 0.0,
                    ]);
                } elseif ($inventory->tenant_id === null) {
                    $inventory->tenant_id = $tenantId;
                }

                $preWarehouseStock = (float) ($inventory->quantity ?? 0);
                $newWarehouseStock = $normalizedDirection === 'in'
                    ? round($preWarehouseStock + $baseQty, 4)
                    : round($preWarehouseStock - $baseQty, 4);

                if ($normalizedDirection === 'out' && !$allowNegative && $newWarehouseStock < -0.0001) {
                    throw new RuntimeException(
                        "Insufficient warehouse stock for product {$product->id} in warehouse {$warehouse->id}: available {$preWarehouseStock}, required {$baseQty}."
                    );
                }

                $inventory->quantity = $newWarehouseStock;
                $inventory->save();
            }

            $rawNewCatalogBalance = $normalizedDirection === 'in'
                ? round($preCatalogStock + $baseQty, 4)
                : round($preCatalogStock - $baseQty, 4);

            if ($normalizedDirection === 'out' && !$allowNegative && $rawNewCatalogBalance < -0.0001) {
                if ($warehouse === null) {
                    throw new RuntimeException(
                        "Insufficient catalog stock for product {$product->id}: available {$preCatalogStock}, required {$baseQty}."
                    );
                }

                // Preserve backward compatibility when legacy warehouse stock exists while catalog stock started at 0.
                $newCatalogBalance = 0.0;
            } else {
                $newCatalogBalance = $rawNewCatalogBalance;
            }

            $product->stock_quantity = $newCatalogBalance;
            $product->save();

            if ($warehouse !== null && $inventory !== null) {
                StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'type' => $normalizedDirection,
                    'quantity' => $baseQty,
                    'balance_after' => (float) $inventory->quantity,
                    'reference_type' => $referenceType,
                    'reference_id' => $referenceId,
                    'notes' => $notes,
                    'created_by' => $userId,
                ]);
            }

            return [
                'product' => $product,
                'inventory' => $inventory,
                'base_quantity' => $baseQty,
                'balance_after' => $newCatalogBalance,
            ];
        };

        return DB::transactionLevel() > 0 ? $execute() : DB::transaction($execute);
    }
}

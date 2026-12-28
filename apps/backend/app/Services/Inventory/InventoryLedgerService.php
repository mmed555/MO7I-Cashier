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

    /**
     * Atomically adjust a warehouse product balance to a target quantity (or apply a signed delta)
     * while keeping `products.stock_quantity` and `stock_transactions` in sync under row locks.
     *
     * @return array{
     *     product: Product,
     *     inventory: WarehouseInventory,
     *     previous_quantity: float,
     *     new_quantity: float,
     *     delta: float,
     *     transaction: ?StockTransaction
     * }
     */
    public function applyAdjustment(
        int $tenantId,
        int $productId,
        Warehouse $warehouse,
        float $targetQuantity,
        string $referenceType,
        ?int $referenceId = null,
        ?string $notes = null,
        ?int $userId = null,
        string $transactionType = 'adjust',
        ?float $transactionQuantityOverride = null,
        bool $recordWhenUnchanged = false,
        ?string $locationBin = null,
        bool $isDelta = false,
    ): array {
        if ($warehouse->tenant_id !== null && (int) $warehouse->tenant_id !== $tenantId) {
            throw new RuntimeException("Warehouse {$warehouse->id} does not belong to tenant {$tenantId}.");
        }

        $execute = function () use (
            $tenantId,
            $productId,
            $warehouse,
            $targetQuantity,
            $referenceType,
            $referenceId,
            $notes,
            $userId,
            $transactionType,
            $transactionQuantityOverride,
            $recordWhenUnchanged,
            $locationBin,
            $isDelta
        ): array {
            $product = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($productId)
                ->lockForUpdate()
                ->first();

            if (!$product) {
                throw new RuntimeException("Product {$productId} not found for tenant {$tenantId}.");
            }

            $inventory = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->first();

            if (!$inventory) {
                $inventory = new WarehouseInventory([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'quantity' => 0.0,
                    'reserved_quantity' => 0.0,
                ]);
            } elseif ($inventory->tenant_id === null) {
                $inventory->tenant_id = $tenantId;
            }

            $previousQty = (float) ($inventory->quantity ?? 0);
            $newQty = $isDelta
                ? max(0.0, round($previousQty + $targetQuantity, 4))
                : max(0.0, round($targetQuantity, 4));
            $delta = round($newQty - $previousQty, 4);

            $inventory->quantity = $newQty;
            if ($locationBin !== null && $locationBin !== '') {
                $inventory->location_bin = $locationBin;
            }
            $inventory->save();

            // Sync catalog stock using the exact sum of all warehouses if multi-warehouse rows exist,
            // otherwise shift by delta so legacy drifted catalogs stay accurate.
            $warehouseSum = (float) WarehouseInventory::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->sum('quantity');

            $product->stock_quantity = max(0.0, round($warehouseSum, 4));
            $product->save();

            $transaction = null;
            if (abs($delta) > 0.0001 || $recordWhenUnchanged) {
                $txQty = $transactionQuantityOverride !== null
                    ? abs(round($transactionQuantityOverride, 4))
                    : abs($delta);

                $transaction = StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'type' => $transactionType,
                    'quantity' => $txQty,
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
                'previous_quantity' => $previousQty,
                'new_quantity' => $newQty,
                'delta' => $delta,
                'transaction' => $transaction,
            ];
        };

        return DB::transactionLevel() > 0 ? $execute() : DB::transaction($execute);
    }

    /**
     * Atomically transfer stock between two warehouses under row locks, releasing
     * the reserved quantity on the source warehouse and keeping `products.stock_quantity` synced.
     */
    public function applyTransfer(
        int $tenantId,
        int $productId,
        Warehouse $fromWarehouse,
        Warehouse $toWarehouse,
        float $receivedQuantity,
        float $reservedToRelease,
        int $transferId,
        ?int $userId = null,
        ?string $outNotes = null,
        ?string $inNotes = null,
    ): array {
        $execute = function () use (
            $tenantId,
            $productId,
            $fromWarehouse,
            $toWarehouse,
            $receivedQuantity,
            $reservedToRelease,
            $transferId,
            $userId,
            $outNotes,
            $inNotes
        ): array {
            $product = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($productId)
                ->lockForUpdate()
                ->first();

            if (!$product) {
                throw new RuntimeException("Product {$productId} not found for tenant {$tenantId}.");
            }

            $qty = round(max(0.0, $receivedQuantity), 4);
            $release = round(max(0.0, $reservedToRelease), 4);

            // Lock warehouses in deterministic ID order to avoid deadlocks.
            $fromInv = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $fromWarehouse->id)
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->first();

            if (!$fromInv) {
                throw new RuntimeException("Source inventory not found for product {$product->id} in warehouse {$fromWarehouse->id}.");
            }

            $fromCurrent = (float) ($fromInv->quantity ?? 0);
            if ($qty > $fromCurrent + 0.0001) {
                throw new RuntimeException(
                    "Insufficient stock in source warehouse {$fromWarehouse->id} for product {$product->id}: available {$fromCurrent}, required {$qty}."
                );
            }

            $newFromQty = max(0.0, round($fromCurrent - $qty, 4));
            $fromInv->quantity = $newFromQty;
            $fromInv->reserved_quantity = max(0.0, round((float) $fromInv->reserved_quantity - $release, 4));
            $fromInv->save();

            $toInv = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $toWarehouse->id)
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->first();

            if (!$toInv) {
                $toInv = new WarehouseInventory([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $toWarehouse->id,
                    'product_id' => $product->id,
                    'quantity' => 0.0,
                    'reserved_quantity' => 0.0,
                ]);
            } elseif ($toInv->tenant_id === null) {
                $toInv->tenant_id = $tenantId;
            }

            $newToQty = round((float) ($toInv->quantity ?? 0) + $qty, 4);
            $toInv->quantity = $newToQty;
            $toInv->save();

            // Reconcile catalog total to sum of warehouses
            $warehouseSum = (float) WarehouseInventory::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('product_id', $product->id)
                ->sum('quantity');
            $product->stock_quantity = max(0.0, round($warehouseSum, 4));
            $product->save();

            $outTx = null;
            $inTx = null;
            if ($qty > 0) {
                $outTx = StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $fromWarehouse->id,
                    'product_id' => $product->id,
                    'type' => 'out',
                    'quantity' => $qty,
                    'balance_after' => $newFromQty,
                    'reference_type' => 'warehouse_transfer',
                    'reference_id' => $transferId,
                    'notes' => $outNotes ?? ('تحويل منصرف إلى ' . $toWarehouse->name),
                    'created_by' => $userId,
                ]);

                $inTx = StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $toWarehouse->id,
                    'product_id' => $product->id,
                    'type' => 'in',
                    'quantity' => $qty,
                    'balance_after' => $newToQty,
                    'reference_type' => 'warehouse_transfer',
                    'reference_id' => $transferId,
                    'notes' => $inNotes ?? ('استلام وارد من ' . $fromWarehouse->name),
                    'created_by' => $userId,
                ]);
            }

            return [
                'from_inventory' => $fromInv,
                'to_inventory' => $toInv,
                'out_transaction' => $outTx,
                'in_transaction' => $inTx,
                'product' => $product,
            ];
        };

        return DB::transactionLevel() > 0 ? $execute() : DB::transaction($execute);
    }
}


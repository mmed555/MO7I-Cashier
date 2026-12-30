<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryAccessService;
use App\Services\Inventory\InventoryBarcodeService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\Inventory\WasteAccountingService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DamagedGoodsController extends Controller
{
    public function __construct(
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly DocumentSequenceService $documentSequence,
        private readonly InventoryBarcodeService $barcodeService,
        private readonly WasteAccountingService $wasteAccounting,
        private readonly InventoryAccessService $access,
    ) {
    }

    private function resolveTenantId(Request $request): int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        if ($request->user()?->tenant_id) {
            return (int) $request->user()->tenant_id;
        }

        return 0;
    }

    private function summaryRelations(): array
    {
        return [
            'warehouse:id,code,name',
            'product:id,name,barcode,sku,price,purchase_price,unit',
            'recorder:id,name',
            'reverser:id,name',
            'sourceAudit:id,audit_number',
        ];
    }

    private function escapeLike(string $value): string
    {
        return '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($value), 'UTF-8')) . '%';
    }

    private function hasActiveFilters(Request $request): bool
    {
        return $request->filled('warehouse_id')
            || ($request->filled('reason') && $request->query('reason') !== 'all')
            || ($request->filled('disposal_status') && $request->query('disposal_status') !== 'all')
            || $request->filled('source_audit_id')
            || $request->filled('date_from')
            || $request->filled('date_to')
            || trim((string) $request->query('search', '')) !== '';
    }

    /**
     * Apply shared filters (warehouse, reason, status, date range, search) for index & export.
     */
    private function applyFilters(Builder $query, Request $request): void
    {
        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', (int) $request->query('warehouse_id'));
        }

        if ($request->filled('reason') && $request->query('reason') !== 'all') {
            $query->where('reason', (string) $request->query('reason'));
        }

        if ($request->filled('disposal_status') && $request->query('disposal_status') !== 'all') {
            $status = (string) $request->query('disposal_status');
            if ($status === 'reversed') {
                $query->whereNotNull('reversed_at');
            } else {
                $query->where('disposal_status', $status)->whereNull('reversed_at');
            }
        }

        if ($request->filled('source_audit_id')) {
            $query->where('source_audit_id', (int) $request->query('source_audit_id'));
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', (string) $request->query('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', (string) $request->query('date_to'));
        }

        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $needle = $this->escapeLike($search);
            $query->where(function (Builder $q) use ($needle) {
                $q->whereRaw("LOWER(COALESCE(tracking_number, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(voucher_number, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(voucher_notes, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereHas('product', function (Builder $pq) use ($needle) {
                        $pq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(sku, '')) LIKE ? ESCAPE '!'", [$needle]);
                    })
                    ->orWhereHas('warehouse', function (Builder $wq) use ($needle) {
                        $wq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ? ESCAPE '!'", [$needle]);
                    });
            });
        }
    }

    /**
     * Build a consistent voucher/invoice payload from a collection of DamagedGoods line rows.
     *
     * @param \Illuminate\Support\Collection<int, DamagedGoods> $rows
     */
    private function formatVoucher(string $voucherNumber, $rows): array
    {
        $sorted = $rows->sortBy('id')->values();
        /** @var DamagedGoods $first */
        $first = $sorted->first();
        $activeRows = $sorted->filter(fn (DamagedGoods $r) => $r->reversed_at === null);
        $reversedCount = $sorted->count() - $activeRows->count();
        $pendingCount = $activeRows->where('disposal_status', 'pending')->count();
        $disposedCount = $activeRows->where('disposal_status', 'disposed')->count();
        $writtenOffCount = $activeRows->where('disposal_status', 'written_off')->count();
        $repairedCount = $activeRows->where('disposal_status', 'repaired')->count();
        $auditCount = $sorted->filter(fn (DamagedGoods $r) => $r->source_audit_id !== null)->count();

        if ($activeRows->isEmpty()) {
            $statusSummary = 'reversed';
        } elseif ($pendingCount === $activeRows->count()) {
            $statusSummary = 'pending';
        } elseif ($disposedCount === $activeRows->count()) {
            $statusSummary = 'disposed';
        } elseif ($writtenOffCount === $activeRows->count()) {
            $statusSummary = 'written_off';
        } elseif ($repairedCount === $activeRows->count()) {
            $statusSummary = 'repaired';
        } else {
            $statusSummary = 'mixed';
        }

        $reasons = $activeRows->pluck('reason')->unique()->values()->all();
        if ($reasons === []) {
            $reasons = $sorted->pluck('reason')->unique()->values()->all();
        }

        $costBasis = $activeRows->isNotEmpty() ? $activeRows : $sorted;

        $headerNoteRow = $sorted->first(fn (DamagedGoods $r) => $r->voucher_notes !== null && trim((string) $r->voucher_notes) !== '');
        $voucherNotes = $headerNoteRow?->voucher_notes;
        if ($voucherNotes === null && ($sorted->count() === 1 || $first->voucher_number === null)) {
            $voucherNotes = $first->notes;
        }

        return [
            'voucher_number' => $voucherNumber,
            'warehouse_id' => (int) $first->warehouse_id,
            'warehouse' => $first->warehouse,
            'recorder' => $first->recorder,
            'source_audit' => $first->sourceAudit,
            'created_at' => optional($first->created_at)->toISOString(),
            'disposed_at' => optional($sorted->pluck('disposed_at')->filter()->sort()->last())->toISOString(),
            'items_count' => $sorted->count(),
            'active_items_count' => $activeRows->count(),
            'pending_count' => $pendingCount,
            'disposed_count' => $disposedCount,
            'written_off_count' => $writtenOffCount,
            'repaired_count' => $repairedCount,
            'reversed_count' => $reversedCount,
            'has_audit_items' => $auditCount > 0,
            'status_summary' => $statusSummary,
            'all_reversed' => $activeRows->isEmpty(),
            'reasons' => $reasons,
            'total_quantity' => round((float) $costBasis->sum(fn (DamagedGoods $r) => (float) $r->quantity), 2),
            'total_base_quantity' => round((float) $costBasis->sum(fn (DamagedGoods $r) => (float) ($r->base_quantity ?? $r->quantity)), 2),
            'total_cost' => round((float) $costBasis->sum(fn (DamagedGoods $r) => (float) $r->total_cost), 2),
            'notes' => $voucherNotes,
            'items' => $sorted->all(),
        ];
    }

    /**
     * Find all DamagedGoods rows belonging to a voucher key (tenant-scoped via BelongsToTenant).
     */
    private function voucherRowsQuery(string $voucherNumber, bool $lock = false): Builder
    {
        $query = DamagedGoods::query()->where(function (Builder $q) use ($voucherNumber) {
            $q->where('voucher_number', $voucherNumber)
                ->orWhere(function (Builder $legacy) use ($voucherNumber) {
                    $legacy->whereNull('voucher_number')
                        ->where('tracking_number', $voucherNumber);
                });
        });

        if ($lock) {
            $query->lockForUpdate();
        }

        return $query;
    }

    /**
     * List damaged & expired goods records with server-side filtering, sorting, and pagination.
     * Keeps `data` as a flat array for backward compatibility with Flutter clients; pagination lives in `meta`.
     */
    public function index(Request $request): JsonResponse
    {
        $query = DamagedGoods::with($this->summaryRelations());
        $this->applyFilters($query, $request);

        $sort = (string) $request->query('sort', 'newest');
        match ($sort) {
            'oldest' => $query->orderBy('id', 'asc'),
            'highest_loss' => $query->orderBy('total_cost', 'desc')->orderBy('id', 'desc'),
            'lowest_loss' => $query->orderBy('total_cost', 'asc')->orderBy('id', 'desc'),
            'highest_qty' => $query->orderByRaw('COALESCE(base_quantity, quantity) DESC')->orderBy('id', 'desc'),
            default => $query->orderBy('id', 'desc'),
        };

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    /**
     * List damaged & expired goods grouped as multi-item invoices/vouchers.
     * When filters are active, matches vouchers containing any matching line item while sorting by the full voucher totals.
     * PostgreSQL, MySQL strict mode, and SQLite compatible.
     */
    public function vouchers(Request $request): JsonResponse
    {
        $voucherKeyExpr = 'COALESCE(damaged_goods.voucher_number, damaged_goods.tracking_number)';

        if ($this->hasActiveFilters($request)) {
            $matchingKeysSub = DamagedGoods::query();
            $this->applyFilters($matchingKeysSub, $request);
            $matchingKeysSub->selectRaw("DISTINCT {$voucherKeyExpr} AS voucher_key");

            $groupQuery = DamagedGoods::query()
                ->joinSub($matchingKeysSub, 'matched_vouchers', function ($join) use ($voucherKeyExpr) {
                    $join->whereRaw("{$voucherKeyExpr} = matched_vouchers.voucher_key");
                });
        } else {
            $groupQuery = DamagedGoods::query();
        }

        $groupQuery->selectRaw("{$voucherKeyExpr} AS voucher_key")
            ->selectRaw('MIN(damaged_goods.id) AS first_id')
            ->selectRaw('MAX(damaged_goods.id) AS last_id')
            ->selectRaw('COUNT(*) AS items_count')
            ->selectRaw('COALESCE(SUM(CASE WHEN damaged_goods.reversed_at IS NULL THEN damaged_goods.total_cost ELSE 0 END), 0) AS active_loss')
            ->selectRaw('COALESCE(SUM(CASE WHEN damaged_goods.reversed_at IS NULL THEN COALESCE(damaged_goods.base_quantity, damaged_goods.quantity) ELSE 0 END), 0) AS active_qty')
            ->groupByRaw($voucherKeyExpr);

        $sort = (string) $request->query('sort', 'newest');
        match ($sort) {
            'oldest' => $groupQuery->orderByRaw('MIN(damaged_goods.id) ASC'),
            'highest_loss' => $groupQuery->orderByRaw('active_loss DESC, MAX(damaged_goods.id) DESC'),
            'lowest_loss' => $groupQuery->orderByRaw('active_loss ASC, MAX(damaged_goods.id) DESC'),
            'highest_qty' => $groupQuery->orderByRaw('active_qty DESC, MAX(damaged_goods.id) DESC'),
            default => $groupQuery->orderByRaw('MAX(damaged_goods.id) DESC'),
        };

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $paginator = $groupQuery->paginate($perPage);
        $keys = collect($paginator->items())->pluck('voucher_key')->filter()->values()->all();

        $vouchers = [];
        if ($keys !== []) {
            $allRows = DamagedGoods::with($this->summaryRelations())
                ->where(function (Builder $q) use ($keys) {
                    $q->whereIn('voucher_number', $keys)
                        ->orWhere(function (Builder $legacy) use ($keys) {
                            $legacy->whereNull('voucher_number')
                                ->whereIn('tracking_number', $keys);
                        });
                })
                ->orderBy('id', 'asc')
                ->get()
                ->groupBy(fn (DamagedGoods $r) => (string) ($r->voucher_number ?: $r->tracking_number));

            foreach ($keys as $key) {
                $rows = $allRows->get((string) $key);
                if ($rows && $rows->isNotEmpty()) {
                    $vouchers[] = $this->formatVoucher((string) $key, $rows);
                }
            }
        }

        return response()->json([
            'status' => 'success',
            'data' => $vouchers,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    /**
     * Show a complete waste voucher/invoice with all line items.
     */
    public function showVoucher(string $voucherNumber): JsonResponse
    {
        $rows = $this->voucherRowsQuery($voucherNumber)
            ->with($this->summaryRelations())
            ->orderBy('id', 'asc')
            ->get();

        if ($rows->isEmpty()) {
            return response()->json([
                'status' => 'error',
                'message' => 'لم يتم العثور على فاتورة / محضر الهالك المطلوب.',
            ], 404);
        }

        $key = (string) ($rows->first()->voucher_number ?: $rows->first()->tracking_number);

        return response()->json([
            'status' => 'success',
            'data' => $this->formatVoucher($key, $rows),
        ]);
    }

    /**
     * Lightweight warehouse-aware product autocomplete & barcode lookup for the waste modal.
     * Avoids fetching the full tenant catalog with images/brands on page mount.
     */
    public function lookupProducts(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $warehouseId = $request->filled('warehouse_id') ? (int) $request->query('warehouse_id') : null;
        $barcode = trim((string) $request->query('barcode', ''));
        $search = trim((string) $request->query('q', ''));
        $limit = min(max((int) $request->query('limit', 25), 1), 50);

        $rawProductIds = $request->query('product_ids');
        $requestedIds = [];
        if (is_array($rawProductIds)) {
            $requestedIds = $rawProductIds;
        } elseif (is_string($rawProductIds) && trim($rawProductIds) !== '') {
            $requestedIds = explode(',', $rawProductIds);
        }
        $requestedIds = collect($requestedIds)
            ->map(fn ($v) => (int) trim((string) $v))
            ->filter(fn (int $id) => $id > 0)
            ->unique()
            ->take(200)
            ->values()
            ->all();

        $warehouse = null;
        if ($warehouseId) {
            $warehouse = Warehouse::findOrFail($warehouseId);
            if ($warehouse->tenant_id) {
                $tenantId = (int) $warehouse->tenant_id;
            }
        }

        if ($tenantId <= 0) {
            return response()->json([
                'status' => 'success',
                'data' => [],
            ]);
        }

        $matchedUnitId = null;
        if ($barcode !== '') {
            $resolved = $this->barcodeService->resolveByBarcode($tenantId, $barcode);
            if (!$resolved) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'PRODUCT_NOT_FOUND',
                    'message' => 'لم يتم العثور على صنف بهذا الباركود.',
                ], 404);
            }
            $products = collect([$resolved['product']]);
            $matchedUnitId = $resolved['unit']?->id;
        } elseif ($requestedIds !== []) {
            $products = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $requestedIds)
                ->select(['id', 'tenant_id', 'name', 'barcode', 'sku', 'unit', 'purchase_price', 'price', 'stock_quantity'])
                ->orderBy('id')
                ->get();
        } elseif ($search !== '') {
            $products = $this->barcodeService->searchProducts($tenantId, $search, $limit);
        } else {
            $products = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->select(['id', 'tenant_id', 'name', 'barcode', 'sku', 'unit', 'purchase_price', 'price', 'stock_quantity'])
                ->orderBy('name')
                ->orderBy('id')
                ->limit($limit)
                ->get();
        }

        $productIds = $products->pluck('id')->all();

        $stockByProduct = [];
        if ($warehouse && $productIds !== []) {
            $stockByProduct = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $warehouse->id)
                ->whereIn('product_id', $productIds)
                ->get(['product_id', 'quantity', 'reserved_quantity'])
                ->mapWithKeys(fn (WarehouseInventory $inv) => [
                    (int) $inv->product_id => max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity),
                ])
                ->all();
        }

        $unitsByProduct = collect();
        if ($productIds !== [] && Schema::hasTable('product_units')) {
            $unitsByProduct = ProductUnit::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('product_id', $productIds)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
                ->groupBy('product_id');
        }

        $rows = $products->map(function (Product $product) use ($warehouse, $stockByProduct, $unitsByProduct, $matchedUnitId) {
            $unitModels = $unitsByProduct->get($product->id, collect());
            $unitCostById = $unitModels->mapWithKeys(fn (ProductUnit $u) => [
                (int) $u->id => $u->purchase_price !== null ? (float) $u->purchase_price : null,
            ])->all();

            $unitOptions = array_map(function (array $opt) use ($unitCostById, $product) {
                $unitId = $opt['unit_id'];
                $factor = (float) ($opt['factor'] ?? 1.0);
                $basePurchase = $product->purchase_price !== null ? (float) $product->purchase_price : null;
                $unitPurchase = $unitId !== null && array_key_exists($unitId, $unitCostById) && $unitCostById[$unitId] !== null
                    ? $unitCostById[$unitId]
                    : ($basePurchase !== null ? round($basePurchase * $factor, 2) : null);

                return [
                    ...$opt,
                    'purchase_price' => $unitPurchase,
                ];
            }, $this->barcodeService->getProductUnitOptions($product, $unitModels));

            $availableStock = $warehouse
                ? (float) ($stockByProduct[$product->id] ?? 0.0)
                : (float) ($product->stock_quantity ?? 0.0);

            return [
                'id' => (int) $product->id,
                'name' => $product->name,
                'barcode' => $product->barcode,
                'sku' => $product->sku ?? null,
                'unit' => $product->unit ?: 'قطعة',
                'purchase_price' => $product->purchase_price !== null ? (float) $product->purchase_price : null,
                'available_stock' => round($availableStock, 4),
                'matched_unit_id' => $matchedUnitId,
                'units' => $unitOptions,
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'data' => $rows,
        ]);
    }

    /**
     * Record a damaged or expired goods entry (legacy single item OR multi-item voucher when `items` is provided).
     * Strict tenant validation, consistent lock ordering, multi-unit conversion, optional pending review mode,
     * and best-effort accounting entry.
     */
    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        if ($request->has('items')) {
            return $this->storeBatch($request);
        }

        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'warehouse_id' => [
                'required',
                'integer',
                Rule::exists('warehouses', 'id')->where(fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where(fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'product_unit_id' => [
                'nullable',
                'integer',
            ],
            'quantity' => 'required|numeric|min:0.01',
            'cost_value' => 'nullable|numeric|min:0',
            'reason' => 'required|in:damaged,expired,lost,other',
            'disposal_status' => 'nullable|in:pending,disposed,written_off',
            'notes' => 'nullable|string|max:2000',
            'image_url' => ['nullable', 'string', 'max:1000', 'regex:#^(https?://|/api/media/)#i'],
        ]);

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تسجيل هالك على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $resolvedTenantId = (int) ($warehouse->tenant_id ?: $tenantId);

            // Consistent lock ordering (Product first, then WarehouseInventory) matches InventoryLedgerService to avoid deadlocks.
            $product = Product::withoutGlobalScopes()
                ->where('tenant_id', $resolvedTenantId)
                ->whereKey($validated['product_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $unit = null;
            $unitName = trim((string) ($product->unit ?? '')) ?: 'قطعة';
            $conversionFactor = 1.0;

            if (!empty($validated['product_unit_id']) && Schema::hasTable('product_units')) {
                $unit = ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $resolvedTenantId)
                    ->where('product_id', $product->id)
                    ->whereKey((int) $validated['product_unit_id'])
                    ->first();

                if (!$unit) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'الوحدة المختارة غير تابعة لهذا الصنف.',
                    ], 422);
                }

                $unitName = trim((string) $unit->name) ?: $unitName;
                $conversionFactor = $this->inventoryLedger->resolveConversionFactor($unit);
            }

            $qty = round((float) $validated['quantity'], 2);
            $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $conversionFactor);
            $disposalStatus = $validated['disposal_status'] ?? 'disposed';
            $shouldDeduct = in_array($disposalStatus, ['disposed', 'written_off'], true);

            if ($shouldDeduct) {
                $inv = WarehouseInventory::withoutGlobalScopes()
                    ->where('warehouse_id', $warehouse->id)
                    ->where('product_id', $product->id)
                    ->lockForUpdate()
                    ->first();

                $availableQty = $inv ? max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;
                if ($availableQty + 0.0001 < $baseQty) {
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح بالمخزن (بعد خصم المحجوز) للصنف ({$product->name}) غير كافٍ. المتاح: {$availableQty}، المطلوب خصمه (بالوحدة الأساسية): {$baseQty}",
                    ], 422);
                }
            }

            // Respect explicit 0 cost_value; never silently inflate financial loss with selling price.
            if (array_key_exists('cost_value', $validated) && $validated['cost_value'] !== null) {
                $unitCost = round((float) $validated['cost_value'], 2);
            } elseif ($unit !== null && $unit->purchase_price !== null) {
                $unitCost = round((float) $unit->purchase_price, 2);
            } elseif ($product->purchase_price !== null) {
                $unitCost = round((float) $product->purchase_price * $conversionFactor, 2);
            } else {
                $unitCost = 0.0;
            }

            $totalCost = round($qty * $unitCost, 2);
            $trackingNumber = $this->documentSequence->nextNumber($resolvedTenantId ?: null, 'DMG');
            $cleanNotes = isset($validated['notes']) ? trim((string) $validated['notes']) ?: null : null;

            $damagedGood = DamagedGoods::create([
                'tracking_number' => $trackingNumber,
                'voucher_number' => $trackingNumber,
                'voucher_notes' => $cleanNotes,
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'product_unit_id' => $unit?->id,
                'unit_name' => $unitName,
                'conversion_factor' => $conversionFactor,
                'base_quantity' => $baseQty,
                'quantity' => $qty,
                'cost_value' => $unitCost,
                'total_cost' => $totalCost,
                'reason' => $validated['reason'],
                'disposal_status' => $disposalStatus,
                'stock_deducted' => $shouldDeduct,
                'notes' => $cleanNotes,
                'image_url' => $validated['image_url'] ?? null,
                'recorded_by' => $request->user()?->id,
                'disposed_at' => $disposalStatus === 'disposed' ? now() : null,
            ]);

            if ($shouldDeduct) {
                $this->inventoryLedger->applyAdjustment(
                    tenantId: $resolvedTenantId,
                    productId: (int) $product->id,
                    warehouse: $warehouse,
                    targetQuantity: -$baseQty,
                    referenceType: 'damaged_goods',
                    referenceId: (int) $damagedGood->id,
                    notes: "إثبات بضاعة تالفة/هالكة ({$validated['reason']}): {$trackingNumber}",
                    userId: $request->user()?->id,
                    transactionType: 'out',
                    transactionQuantityOverride: $baseQty,
                    isDelta: true,
                );

                $entry = $this->wasteAccounting->postWaste($damagedGood, $request->user()?->id);
                if ($entry) {
                    $damagedGood->update(['journal_entry_id' => $entry->id]);
                }
            }

            $message = $shouldDeduct
                ? 'تم تسجيل البضاعة التالفة وخصم الكمية من المخزون بنجاح'
                : 'تم حفظ محضر الهالك قيد المراجعة بدون خصم من المخزون حتى الاعتماد';

            DB::afterCommit(static function () use ($damagedGood, $tenantId): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('damaged_goods_recorded', [
                        'tenant_id' => $tenantId ? (int) $tenantId : null,
                        'vars' => [
                            'voucher_no' => (string) ($damagedGood->voucher_number ?: $damagedGood->tracking_number ?: $damagedGood->id),
                            'amount' => number_format((float) ($damagedGood->total_cost ?? $damagedGood->estimated_loss ?? 0), 2),
                            'reason' => (string) ($damagedGood->reason ?: 'هالك مخزني'),
                        ],
                        'href' => '/admin/inventory/damaged',
                        'dedupe_key' => "damaged:{$damagedGood->id}",
                    ]);
                } catch (\Throwable) {
                    // Never fail damaged goods logging due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => $message,
                'data' => $damagedGood->fresh($this->summaryRelations()),
            ], 201);
        });
    }

    /**
     * Record a multi-item waste invoice/voucher atomically under a single voucher number.
     */
    public function storeBatch(Request $request): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'warehouse_id' => [
                'required',
                'integer',
                Rule::exists('warehouses', 'id')->where(fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'reason' => 'nullable|in:damaged,expired,lost,other',
            'disposal_status' => 'nullable|in:pending,disposed,written_off',
            'notes' => 'nullable|string|max:2000',
            'image_url' => ['nullable', 'string', 'max:1000', 'regex:#^(https?://|/api/media/)#i'],
            'items' => 'required|array|min:1|max:200',
            'items.*.product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where(fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'items.*.product_unit_id' => 'nullable|integer',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.cost_value' => 'nullable|numeric|min:0',
            'items.*.reason' => 'nullable|in:damaged,expired,lost,other',
            'items.*.notes' => 'nullable|string|max:2000',
        ]);

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تسجيل فاتورة هالك على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $resolvedTenantId = (int) ($warehouse->tenant_id ?: $tenantId);
            $defaultReason = (string) ($validated['reason'] ?? 'damaged');
            $disposalStatus = (string) ($validated['disposal_status'] ?? 'disposed');
            $shouldDeduct = in_array($disposalStatus, ['disposed', 'written_off'], true);
            $voucherNotes = isset($validated['notes']) ? trim((string) $validated['notes']) ?: null : null;

            $rawItems = $validated['items'];
            $productIds = collect($rawItems)
                ->pluck('product_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->sort()
                ->values()
                ->all();

            // Lock products strictly in ascending ID order to avoid deadlocks.
            $products = Product::withoutGlobalScopes()
                ->where('tenant_id', $resolvedTenantId)
                ->whereIn('id', $productIds)
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $unitsById = collect();
            if (Schema::hasTable('product_units')) {
                $requestedUnitIds = collect($rawItems)
                    ->pluck('product_unit_id')
                    ->filter(fn ($id) => !empty($id))
                    ->map(fn ($id) => (int) $id)
                    ->unique()
                    ->values()
                    ->all();

                if ($requestedUnitIds !== []) {
                    $unitsById = ProductUnit::withoutGlobalScopes()
                        ->where('tenant_id', $resolvedTenantId)
                        ->whereIn('id', $requestedUnitIds)
                        ->get()
                        ->keyBy('id');
                }
            }

            $preparedLines = [];
            $requestedBaseByProduct = [];

            foreach ($rawItems as $index => $line) {
                $productId = (int) $line['product_id'];
                /** @var Product|null $product */
                $product = $products->get($productId);
                if (!$product) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'أحد الأصناف المحددة غير موجود أو غير تابع لهذا المتجر.',
                    ], 422);
                }

                $unit = null;
                $unitName = trim((string) ($product->unit ?? '')) ?: 'قطعة';
                $conversionFactor = 1.0;

                if (!empty($line['product_unit_id'])) {
                    /** @var ProductUnit|null $unit */
                    $unit = $unitsById->get((int) $line['product_unit_id']);
                    if (!$unit || (int) $unit->product_id !== $productId) {
                        return response()->json([
                            'status' => 'error',
                            'message' => "الوحدة المختارة للبند رقم " . ($index + 1) . " غير تابعة للصنف ({$product->name}).",
                        ], 422);
                    }
                    $unitName = trim((string) $unit->name) ?: $unitName;
                    $conversionFactor = $this->inventoryLedger->resolveConversionFactor($unit);
                }

                $qty = round((float) $line['quantity'], 2);
                $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $conversionFactor);

                if (array_key_exists('cost_value', $line) && $line['cost_value'] !== null) {
                    $unitCost = round((float) $line['cost_value'], 2);
                } elseif ($unit !== null && $unit->purchase_price !== null) {
                    $unitCost = round((float) $unit->purchase_price, 2);
                } elseif ($product->purchase_price !== null) {
                    $unitCost = round((float) $product->purchase_price * $conversionFactor, 2);
                } else {
                    $unitCost = 0.0;
                }

                $lineReason = (string) ($line['reason'] ?? $defaultReason);
                $lineNotes = isset($line['notes']) ? trim((string) $line['notes']) ?: null : null;

                $requestedBaseByProduct[$productId] = round(($requestedBaseByProduct[$productId] ?? 0.0) + $baseQty, 4);

                $preparedLines[] = [
                    'product' => $product,
                    'unit' => $unit,
                    'unit_name' => $unitName,
                    'conversion_factor' => $conversionFactor,
                    'quantity' => $qty,
                    'base_quantity' => $baseQty,
                    'cost_value' => $unitCost,
                    'total_cost' => round($qty * $unitCost, 2),
                    'reason' => $lineReason,
                    'notes' => $lineNotes ?? $voucherNotes,
                ];
            }

            // Aggregate stock check across all lines sharing the same product_id, respecting reserved stock.
            if ($shouldDeduct) {
                $inventories = WarehouseInventory::withoutGlobalScopes()
                    ->where('warehouse_id', $warehouse->id)
                    ->whereIn('product_id', $productIds)
                    ->orderBy('product_id', 'asc')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('product_id');

                foreach ($productIds as $productId) {
                    $needed = $requestedBaseByProduct[$productId] ?? 0.0;
                    $inv = $inventories->get($productId);
                    $available = $inv ? max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;
                    if ($available + 0.0001 < $needed) {
                        $productName = $products->get($productId)?->name ?? "#{$productId}";
                        return response()->json([
                            'status' => 'error',
                            'message' => "الرصيد المتاح بالمخزن (بعد خصم المحجوز) للصنف ({$productName}) غير كافٍ. المتاح: {$available}، إجمالي المطلوب خصمه في الفاتورة (بالوحدة الأساسية): {$needed}",
                        ], 422);
                    }
                }
            }

            $voucherNumber = $this->documentSequence->nextNumber($resolvedTenantId ?: null, 'DMG');
            $totalLines = count($preparedLines);
            $createdRows = collect();

            foreach ($preparedLines as $idx => $line) {
                $trackingNumber = $totalLines === 1
                    ? $voucherNumber
                    : $voucherNumber . '-' . str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT);

                /** @var Product $product */
                $product = $line['product'];
                /** @var ProductUnit|null $unit */
                $unit = $line['unit'];

                $damagedGood = DamagedGoods::create([
                    'tracking_number' => $trackingNumber,
                    'voucher_number' => $voucherNumber,
                    'voucher_notes' => $voucherNotes,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'product_unit_id' => $unit?->id,
                    'unit_name' => $line['unit_name'],
                    'conversion_factor' => $line['conversion_factor'],
                    'base_quantity' => $line['base_quantity'],
                    'quantity' => $line['quantity'],
                    'cost_value' => $line['cost_value'],
                    'total_cost' => $line['total_cost'],
                    'reason' => $line['reason'],
                    'disposal_status' => $disposalStatus,
                    'stock_deducted' => $shouldDeduct,
                    'notes' => $line['notes'],
                    'image_url' => $validated['image_url'] ?? null,
                    'recorded_by' => $request->user()?->id,
                    'disposed_at' => $disposalStatus === 'disposed' ? now() : null,
                ]);

                if ($shouldDeduct) {
                    $this->inventoryLedger->applyAdjustment(
                        tenantId: $resolvedTenantId,
                        productId: (int) $product->id,
                        warehouse: $warehouse,
                        targetQuantity: -$line['base_quantity'],
                        referenceType: 'damaged_goods',
                        referenceId: (int) $damagedGood->id,
                        notes: "فاتورة هالك {$voucherNumber} ({$line['reason']}): {$trackingNumber}",
                        userId: $request->user()?->id,
                        transactionType: 'out',
                        transactionQuantityOverride: $line['base_quantity'],
                        isDelta: true,
                    );

                    $entry = $this->wasteAccounting->postWaste($damagedGood, $request->user()?->id);
                    if ($entry) {
                        $damagedGood->update(['journal_entry_id' => $entry->id]);
                    }
                }

                $createdRows->push($damagedGood->fresh($this->summaryRelations()));
            }

            $message = $shouldDeduct
                ? "تم تسجيل فاتورة الهالك ({$voucherNumber}) بعدد {$totalLines} صنف وخصم الكميات من المخزون بنجاح"
                : "تم حفظ فاتورة الهالك ({$voucherNumber}) قيد المراجعة بعدد {$totalLines} صنف بدون خصم من المخزون";

            $voucherLoss = (float) $createdRows->sum(static fn ($r) => (float) ($r->total_cost ?? $r->estimated_loss ?? 0));
            DB::afterCommit(static function () use ($voucherNumber, $voucherLoss, $totalLines, $tenantId): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('damaged_goods_recorded', [
                        'tenant_id' => $tenantId ? (int) $tenantId : null,
                        'vars' => [
                            'voucher_no' => (string) $voucherNumber,
                            'amount' => number_format($voucherLoss, 2),
                            'reason' => "فاتورة هالك ({$totalLines} صنف)",
                        ],
                        'href' => '/admin/inventory/damaged',
                        'dedupe_key' => "damaged_voucher:{$voucherNumber}",
                    ]);
                } catch (\Throwable) {
                    // Never fail damaged goods voucher due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => $message,
                'data' => $this->formatVoucher($voucherNumber, $createdRows),
            ], 201);
        });
    }

    /**
     * Show a single damaged goods record with safe column projections.
     */
    public function show($id): JsonResponse
    {
        $damagedGood = DamagedGoods::with($this->summaryRelations())->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $damagedGood,
        ]);
    }

    /**
     * Update disposal status with enforced lifecycle transitions and atomic stock sync.
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $validated = $request->validate([
            'disposal_status' => 'required|in:pending,disposed,repaired,written_off',
            'notes' => 'nullable|string|max:2000',
        ]);

        return DB::transaction(function () use ($validated, $request, $id) {
            $damagedGood = DamagedGoods::lockForUpdate()->findOrFail($id);

            if ($damagedGood->reversed_at !== null) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تعديل حالة محضر تم إلغاؤه واسترجاعه بالفعل.',
                ], 422);
            }

            $currentStatus = (string) $damagedGood->disposal_status;
            $nextStatus = (string) $validated['disposal_status'];

            if ($nextStatus === 'pending' && in_array($currentStatus, ['disposed', 'written_off'], true)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن إعادة محضر مخصوم إلى قيد المراجعة. استخدم إجراء الإلغاء والاسترجاع بدلاً من ذلك.',
                ], 422);
            }

            if ($damagedGood->source_audit_id !== null && $nextStatus === 'repaired') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'هذا المحضر مولّد تلقائياً من جلسة جرد معتمدة ولا يمكن استرداده مباشرة من هنا.',
                ], 422);
            }

            $tenantId = (int) ($damagedGood->tenant_id ?: $this->resolveTenantId($request));
            $warehouse = Warehouse::findOrFail($damagedGood->warehouse_id);

            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تعديل حالة محضر هالك مرتبط بمخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $effectiveBaseQty = (float) ($damagedGood->base_quantity ?? $damagedGood->quantity);
            $updates = [
                'disposal_status' => $nextStatus,
            ];

            if (array_key_exists('notes', $validated)) {
                $updates['notes'] = $validated['notes'] !== null ? trim((string) $validated['notes']) ?: null : null;
            }

            $wasDeducted = (bool) $damagedGood->stock_deducted;
            $shouldDeductNow = in_array($nextStatus, ['disposed', 'written_off'], true);

            // Transition pending/repaired -> disposed/written_off: verify stock & deduct atomically
            if (!$wasDeducted && $shouldDeductNow) {
                Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereKey($damagedGood->product_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $inv = WarehouseInventory::withoutGlobalScopes()
                    ->where('warehouse_id', $warehouse->id)
                    ->where('product_id', $damagedGood->product_id)
                    ->lockForUpdate()
                    ->first();

                $availableQty = $inv ? max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;
                if ($availableQty + 0.0001 < $effectiveBaseQty) {
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح بالمخزن غير كافٍ لاعتماد الإتلاف. المتاح: {$availableQty}، المطلوب: {$effectiveBaseQty}",
                    ], 422);
                }

                $this->inventoryLedger->applyAdjustment(
                    tenantId: $tenantId,
                    productId: (int) $damagedGood->product_id,
                    warehouse: $warehouse,
                    targetQuantity: -$effectiveBaseQty,
                    referenceType: 'damaged_goods',
                    referenceId: (int) $damagedGood->id,
                    notes: "اعتماد محضر هالك ({$nextStatus}): {$damagedGood->tracking_number}",
                    userId: $request->user()?->id,
                    transactionType: 'out',
                    transactionQuantityOverride: $effectiveBaseQty,
                    isDelta: true,
                );

                $updates['stock_deducted'] = true;
                $entry = $this->wasteAccounting->postWaste($damagedGood, $request->user()?->id);
                if ($entry) {
                    $updates['journal_entry_id'] = $entry->id;
                }
            }

            // Transition deducted -> repaired: restore stock back to warehouse & post reversal entry
            if ($wasDeducted && $nextStatus === 'repaired') {
                $this->inventoryLedger->applyAdjustment(
                    tenantId: $tenantId,
                    productId: (int) $damagedGood->product_id,
                    warehouse: $warehouse,
                    targetQuantity: $effectiveBaseQty,
                    referenceType: 'damaged_goods_recovery',
                    referenceId: (int) $damagedGood->id,
                    notes: "استرداد/إصلاح بضاعة من محضر هالك: {$damagedGood->tracking_number}",
                    userId: $request->user()?->id,
                    transactionType: 'in',
                    transactionQuantityOverride: $effectiveBaseQty,
                    isDelta: true,
                );

                $updates['stock_deducted'] = false;
                $this->wasteAccounting->postWasteReversal($damagedGood, $request->user()?->id);
            }

            if ($nextStatus === 'disposed' && !$damagedGood->disposed_at) {
                $updates['disposed_at'] = now();
            }

            $damagedGood->update($updates);

            return response()->json([
                'status' => 'success',
                'message' => 'تم تحديث حالة المحضر بنجاح',
                'data' => $damagedGood->fresh($this->summaryRelations()),
            ]);
        });
    }

    /**
     * Reverse/void a waste record and atomically restore its deducted stock + post reversal journal entry.
     */
    public function reverse(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($validated, $request, $id) {
            $damagedGood = DamagedGoods::lockForUpdate()->findOrFail($id);

            if ($damagedGood->reversed_at !== null) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تم إلغاء هذا المحضر مسبقاً.',
                ], 422);
            }

            if ($damagedGood->source_audit_id !== null) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'هذا المحضر مولّد تلقائياً من جلسة جرد معتمدة ولا يمكن عكسه مباشرة من هنا.',
                ], 422);
            }

            $tenantId = (int) ($damagedGood->tenant_id ?: $this->resolveTenantId($request));
            $warehouse = Warehouse::findOrFail($damagedGood->warehouse_id);

            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن عكس محضر هالك مرتبط بمخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $effectiveBaseQty = (float) ($damagedGood->base_quantity ?? $damagedGood->quantity);
            $reversalReason = isset($validated['reason']) ? trim((string) $validated['reason']) ?: null : null;

            if ($damagedGood->stock_deducted) {
                $this->inventoryLedger->applyAdjustment(
                    tenantId: $tenantId,
                    productId: (int) $damagedGood->product_id,
                    warehouse: $warehouse,
                    targetQuantity: $effectiveBaseQty,
                    referenceType: 'damaged_goods_reversal',
                    referenceId: (int) $damagedGood->id,
                    notes: "إلغاء وعكس محضر هالك {$damagedGood->tracking_number}" . ($reversalReason ? ": {$reversalReason}" : ''),
                    userId: $request->user()?->id,
                    transactionType: 'in',
                    transactionQuantityOverride: $effectiveBaseQty,
                    isDelta: true,
                );

                $this->wasteAccounting->postWasteReversal($damagedGood, $request->user()?->id);
            }

            $damagedGood->update([
                'stock_deducted' => false,
                'reversed_at' => now(),
                'reversed_by' => $request->user()?->id,
                'reversal_reason' => $reversalReason,
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم إلغاء المحضر واسترجاع الكمية إلى المخزن بنجاح',
                'data' => $damagedGood->fresh($this->summaryRelations()),
            ]);
        });
    }

    /**
     * Approve (or close as repaired) all pending line items in a waste voucher atomically.
     */
    public function approveVoucher(Request $request, string $voucherNumber): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $validated = $request->validate([
            'disposal_status' => 'nullable|in:disposed,written_off,repaired',
        ]);

        $nextStatus = (string) ($validated['disposal_status'] ?? 'disposed');
        $shouldDeduct = in_array($nextStatus, ['disposed', 'written_off'], true);

        return DB::transaction(function () use ($request, $voucherNumber, $nextStatus, $shouldDeduct) {
            $rows = $this->voucherRowsQuery($voucherNumber, true)
                ->orderBy('id', 'asc')
                ->get();

            if ($rows->isEmpty()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لم يتم العثور على فاتورة / محضر الهالك المطلوب.',
                ], 404);
            }

            $pendingRows = $rows->filter(
                fn (DamagedGoods $r) => $r->reversed_at === null && $r->disposal_status === 'pending'
            )->values();

            if ($pendingRows->isEmpty()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا توجد بنود قيد المراجعة في هذه الفاتورة لاعتمادها.',
                ], 422);
            }

            if ($nextStatus === 'repaired' && $pendingRows->contains(fn (DamagedGoods $r) => $r->source_audit_id !== null)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تحتوي هذه الفاتورة على بنود مولّدة تلقائياً من جلسة جرد معتمدة ولا يمكن استردادها مباشرة من هنا.',
                ], 422);
            }

            $warehousesById = Warehouse::whereIn('id', $pendingRows->pluck('warehouse_id')->unique()->values()->all())
                ->get()
                ->keyBy('id');

            foreach ($warehousesById as $wh) {
                if ($wh->status !== 'active') {
                    return response()->json([
                        'status' => 'error',
                        'message' => "لا يمكن اعتماد فاتورة هالك مرتبطة بمخزن موقوف أو مؤرشف ({$wh->name}).",
                    ], 422);
                }
            }

            if ($shouldDeduct) {
                $toDeductRows = $pendingRows->filter(fn (DamagedGoods $r) => !$r->stock_deducted);
                if ($toDeductRows->isNotEmpty()) {
                    $voucherTenantId = (int) ($toDeductRows->first()->tenant_id ?: $this->resolveTenantId($request));
                    $productIds = $toDeductRows->pluck('product_id')
                        ->map(fn ($id) => (int) $id)
                        ->unique()
                        ->sort()
                        ->values()
                        ->all();

                    $productsById = Product::withoutGlobalScopes()
                        ->where('tenant_id', $voucherTenantId)
                        ->whereIn('id', $productIds)
                        ->orderBy('id', 'asc')
                        ->lockForUpdate()
                        ->get()
                        ->keyBy('id');

                    $warehouseIds = $toDeductRows->pluck('warehouse_id')
                        ->map(fn ($id) => (int) $id)
                        ->unique()
                        ->sort()
                        ->values()
                        ->all();

                    $inventories = WarehouseInventory::withoutGlobalScopes()
                        ->where('tenant_id', $voucherTenantId)
                        ->whereIn('warehouse_id', $warehouseIds)
                        ->whereIn('product_id', $productIds)
                        ->orderBy('warehouse_id', 'asc')
                        ->orderBy('product_id', 'asc')
                        ->lockForUpdate()
                        ->get()
                        ->keyBy(fn (WarehouseInventory $inv) => "{$inv->warehouse_id}:{$inv->product_id}");

                    $neededByKey = [];
                    foreach ($toDeductRows as $row) {
                        $key = "{$row->warehouse_id}:{$row->product_id}";
                        $effectiveBaseQty = (float) ($row->base_quantity ?? $row->quantity);
                        $neededByKey[$key] = round(($neededByKey[$key] ?? 0.0) + $effectiveBaseQty, 4);
                    }

                    foreach ($neededByKey as $key => $needed) {
                        [, $prodIdStr] = explode(':', $key);
                        $prodId = (int) $prodIdStr;
                        $inv = $inventories->get($key);
                        $available = $inv ? max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;
                        if ($available + 0.0001 < $needed) {
                            $productName = $productsById->get($prodId)?->name ?? "#{$prodId}";
                            return response()->json([
                                'status' => 'error',
                                'message' => "الرصيد المتاح بالمخزن للصنف ({$productName}) غير كافٍ لاعتماد الفاتورة. المتاح: {$available}، إجمالي المطلوب: {$needed}",
                            ], 422);
                        }
                    }
                }
            }

            foreach ($pendingRows as $row) {
                $tenantId = (int) ($row->tenant_id ?: $this->resolveTenantId($request));
                /** @var Warehouse $warehouse */
                $warehouse = $warehousesById->get($row->warehouse_id) ?? Warehouse::findOrFail($row->warehouse_id);
                $effectiveBaseQty = (float) ($row->base_quantity ?? $row->quantity);

                $updates = [
                    'disposal_status' => $nextStatus,
                ];

                if ($shouldDeduct && !$row->stock_deducted) {
                    $this->inventoryLedger->applyAdjustment(
                        tenantId: $tenantId,
                        productId: (int) $row->product_id,
                        warehouse: $warehouse,
                        targetQuantity: -$effectiveBaseQty,
                        referenceType: 'damaged_goods',
                        referenceId: (int) $row->id,
                        notes: "اعتماد فاتورة هالك {$voucherNumber} ({$nextStatus}): {$row->tracking_number}",
                        userId: $request->user()?->id,
                        transactionType: 'out',
                        transactionQuantityOverride: $effectiveBaseQty,
                        isDelta: true,
                    );

                    $updates['stock_deducted'] = true;
                    $entry = $this->wasteAccounting->postWaste($row, $request->user()?->id);
                    if ($entry) {
                        $updates['journal_entry_id'] = $entry->id;
                    }
                }

                if ($nextStatus === 'disposed' && !$row->disposed_at) {
                    $updates['disposed_at'] = now();
                }

                $row->update($updates);
            }

            $freshRows = $this->voucherRowsQuery($voucherNumber)
                ->with($this->summaryRelations())
                ->orderBy('id', 'asc')
                ->get();

            $key = (string) ($freshRows->first()->voucher_number ?: $freshRows->first()->tracking_number);
            $voucherTenantId = $freshRows->first()->tenant_id ? (int) $freshRows->first()->tenant_id : null;
            $voucherLoss = (float) $freshRows->sum(static fn ($r) => (float) ($r->total_cost ?? $r->estimated_loss ?? 0));
            $approvedCount = $pendingRows->count();
            DB::afterCommit(static function () use ($voucherTenantId, $key, $voucherLoss, $approvedCount, $shouldDeduct): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('damaged_goods_recorded', [
                        'tenant_id' => $voucherTenantId,
                        'vars' => [
                            'voucher_no' => $key,
                            'amount' => number_format($voucherLoss, 2),
                            'reason' => $shouldDeduct ? "اعتماد هالك ({$approvedCount} بند)" : "إغلاق هالك كمسترد ({$approvedCount} بند)",
                        ],
                        'href' => '/admin/inventory/damaged',
                        'dedupe_key' => "damaged_approved:{$key}",
                    ]);
                } catch (\Throwable) {
                    // Never fail voucher approval due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => $shouldDeduct
                    ? "تم اعتماد فاتورة الهالك ({$key}) وخصم {$pendingRows->count()} بند من المخزون بنجاح"
                    : "تم إغلاق {$pendingRows->count()} بند قيد المراجعة كمسترد في الفاتورة ({$key})",
                'data' => $this->formatVoucher($key, $freshRows),
            ]);
        });
    }

    /**
     * Reverse/void all active (non-reversed) line items in a waste voucher atomically.
     */
    public function reverseVoucher(Request $request, string $voucherNumber): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($validated, $request, $voucherNumber) {
            $rows = $this->voucherRowsQuery($voucherNumber, true)
                ->orderBy('id', 'asc')
                ->get();

            if ($rows->isEmpty()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لم يتم العثور على فاتورة / محضر الهالك المطلوب.',
                ], 404);
            }

            $activeRows = $rows->filter(fn (DamagedGoods $r) => $r->reversed_at === null)->values();
            if ($activeRows->isEmpty()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تم إلغاء هذه الفاتورة مسبقاً.',
                ], 422);
            }

            if ($activeRows->contains(fn (DamagedGoods $r) => $r->source_audit_id !== null)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تحتوي هذه الفاتورة على بنود مولّدة تلقائياً من جلسة جرد معتمدة ولا يمكن عكسها مباشرة من هنا.',
                ], 422);
            }

            $reversalReason = isset($validated['reason']) ? trim((string) $validated['reason']) ?: null : null;

            $deductedProductIds = $activeRows
                ->filter(fn (DamagedGoods $r) => (bool) $r->stock_deducted)
                ->pluck('product_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->sort()
                ->values()
                ->all();

            if ($deductedProductIds !== []) {
                $voucherTenantId = (int) ($activeRows->first()->tenant_id ?: $this->resolveTenantId($request));
                // Consistent ascending ID lock order to prevent deadlocks.
                Product::withoutGlobalScopes()
                    ->where('tenant_id', $voucherTenantId)
                    ->whereIn('id', $deductedProductIds)
                    ->orderBy('id', 'asc')
                    ->lockForUpdate()
                    ->get();
            }

            $warehousesById = Warehouse::whereIn('id', $activeRows->pluck('warehouse_id')->unique()->values()->all())
                ->get()
                ->keyBy('id');

            foreach ($warehousesById as $wh) {
                if ($wh->status !== 'active') {
                    return response()->json([
                        'status' => 'error',
                        'message' => "لا يمكن عكس فاتورة هالك مرتبطة بمخزن موقوف أو مؤرشف ({$wh->name}).",
                    ], 422);
                }
            }

            foreach ($activeRows as $row) {
                $tenantId = (int) ($row->tenant_id ?: $this->resolveTenantId($request));
                /** @var Warehouse $warehouse */
                $warehouse = $warehousesById->get($row->warehouse_id) ?? Warehouse::findOrFail($row->warehouse_id);
                $effectiveBaseQty = (float) ($row->base_quantity ?? $row->quantity);

                if ($row->stock_deducted) {
                    $this->inventoryLedger->applyAdjustment(
                        tenantId: $tenantId,
                        productId: (int) $row->product_id,
                        warehouse: $warehouse,
                        targetQuantity: $effectiveBaseQty,
                        referenceType: 'damaged_goods_reversal',
                        referenceId: (int) $row->id,
                        notes: "إلغاء وعكس فاتورة هالك {$voucherNumber} ({$row->tracking_number})" . ($reversalReason ? ": {$reversalReason}" : ''),
                        userId: $request->user()?->id,
                        transactionType: 'in',
                        transactionQuantityOverride: $effectiveBaseQty,
                        isDelta: true,
                    );

                    $this->wasteAccounting->postWasteReversal($row, $request->user()?->id);
                }

                $row->update([
                    'stock_deducted' => false,
                    'reversed_at' => now(),
                    'reversed_by' => $request->user()?->id,
                    'reversal_reason' => $reversalReason,
                ]);
            }

            $freshRows = $this->voucherRowsQuery($voucherNumber)
                ->with($this->summaryRelations())
                ->orderBy('id', 'asc')
                ->get();

            $key = (string) ($freshRows->first()->voucher_number ?: $freshRows->first()->tracking_number);

            return response()->json([
                'status' => 'success',
                'message' => "تم إلغاء فاتورة الهالك ({$key}) واسترجاع {$activeRows->count()} بند إلى المخزن بنجاح",
                'data' => $this->formatVoucher($key, $freshRows),
            ]);
        });
    }

    /**
     * Waste statistics and financial loss summary computed strictly in SQL (PostgreSQL & SQLite compatible).
     */
    public function stats(Request $request): JsonResponse
    {
        $baseQuery = DamagedGoods::query();

        if ($request->filled('warehouse_id')) {
            $baseQuery->where('warehouse_id', (int) $request->query('warehouse_id'));
        }
        if ($request->filled('date_from')) {
            $baseQuery->whereDate('created_at', '>=', (string) $request->query('date_from'));
        }
        if ($request->filled('date_to')) {
            $baseQuery->whereDate('created_at', '<=', (string) $request->query('date_to'));
        }

        $statusTotals = (clone $baseQuery)
            ->selectRaw("
                SUM(CASE WHEN reversed_at IS NOT NULL THEN 1 ELSE 0 END) AS reversed_count,
                SUM(CASE WHEN reversed_at IS NULL AND disposal_status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN reversed_at IS NULL AND disposal_status = 'disposed' THEN 1 ELSE 0 END) AS disposed_count,
                SUM(CASE WHEN reversed_at IS NULL AND disposal_status = 'written_off' THEN 1 ELSE 0 END) AS written_off_count,
                SUM(CASE WHEN reversed_at IS NULL AND disposal_status = 'repaired' THEN 1 ELSE 0 END) AS repaired_count
            ")
            ->first();

        $reasonRows = (clone $baseQuery)
            ->whereNull('reversed_at')
            ->selectRaw('reason, COUNT(*) AS cnt, COALESCE(SUM(total_cost), 0) AS total_loss, COALESCE(SUM(COALESCE(base_quantity, quantity)), 0) AS total_qty')
            ->groupBy('reason')
            ->get()
            ->keyBy('reason');

        $reasons = ['damaged', 'expired', 'lost', 'other'];
        $byReason = [];
        $totalCount = 0;
        $totalLoss = 0.0;
        $totalQuantity = 0.0;

        foreach ($reasons as $reason) {
            $row = $reasonRows->get($reason);
            $cnt = $row ? (int) $row->cnt : 0;
            $loss = $row ? round((float) $row->total_loss, 2) : 0.0;
            $qty = $row ? round((float) $row->total_qty, 2) : 0.0;

            $byReason[$reason] = [
                'count' => $cnt,
                'loss' => $loss,
                'units' => $qty,
            ];

            $totalCount += $cnt;
            $totalLoss += $loss;
            $totalQuantity += $qty;
        }

        $totalVouchers = (int) ((clone $baseQuery)
            ->whereNull('reversed_at')
            ->selectRaw('COUNT(DISTINCT COALESCE(voucher_number, tracking_number)) AS cnt')
            ->value('cnt') ?? 0);

        return response()->json([
            'status' => 'success',
            'data' => [
                'total_records' => $totalCount,
                'total_vouchers' => $totalVouchers,
                'total_financial_loss' => round($totalLoss, 2),
                'total_units_lost' => round($totalQuantity, 2),
                'pending_count' => (int) ($statusTotals->pending_count ?? 0),
                'disposed_count' => (int) ($statusTotals->disposed_count ?? 0),
                'written_off_count' => (int) ($statusTotals->written_off_count ?? 0),
                'repaired_count' => (int) ($statusTotals->repaired_count ?? 0),
                'reversed_count' => (int) ($statusTotals->reversed_count ?? 0),
                'by_reason' => $byReason,
            ],
        ]);
    }

    /**
     * Stream UTF-8 CSV export (Excel-safe BOM + formula neutralization) honoring active filters.
     */
    public function export(Request $request): StreamedResponse
    {
        $query = DamagedGoods::with($this->summaryRelations());
        $this->applyFilters($query, $request);

        $filename = 'waste-report-' . date('Ymd-His') . '.csv';

        $safeCell = static function (mixed $value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'" . $str;
            }
            return $str;
        };

        $reasonMap = [
            'damaged' => 'تالف / مكسور',
            'expired' => 'منتهي الصلاحية',
            'lost' => 'فقد أو عجز جرد',
            'other' => 'أسباب أخرى',
        ];
        $statusMap = [
            'pending' => 'قيد المراجعة',
            'disposed' => 'تم الإعدام',
            'written_off' => 'شطب دفتري',
            'repaired' => 'تم الاسترداد/الإصلاح',
        ];

        return response()->streamDownload(function () use ($query, $safeCell, $reasonMap, $statusMap) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'رقم الفاتورة / المحضر',
                'رقم البند',
                'التاريخ',
                'المستودع',
                'الصنف',
                'الباركود',
                'الوحدة',
                'الكمية',
                'الكمية الأساسية المخصومة',
                'تكلفة الوحدة',
                'إجمالي الخسارة',
                'السبب',
                'الحالة',
                'المسجل بواسطة',
                'جرد مصدر',
                'ملاحظات',
            ]);

            $query->chunkById(200, function ($rows) use ($out, $safeCell, $reasonMap, $statusMap) {
                foreach ($rows as $row) {
                    $statusLabel = $row->reversed_at
                        ? 'ملغى ومسترجع'
                        : ($statusMap[$row->disposal_status] ?? (string) $row->disposal_status);

                    fputcsv($out, [
                        $safeCell($row->voucher_number ?: $row->tracking_number),
                        $safeCell($row->tracking_number),
                        optional($row->created_at)->format('Y-m-d H:i') ?? '',
                        $safeCell($row->warehouse?->name),
                        $safeCell($row->product?->name),
                        $safeCell($row->product?->barcode),
                        $safeCell($row->unit_name ?: $row->product?->unit ?: 'وحدة'),
                        (float) $row->quantity,
                        (float) ($row->base_quantity ?? $row->quantity),
                        (float) $row->cost_value,
                        (float) $row->total_cost,
                        $safeCell($reasonMap[$row->reason] ?? $row->reason),
                        $safeCell($statusLabel),
                        $safeCell($row->recorder?->name),
                        $safeCell($row->sourceAudit?->audit_number),
                        $safeCell($row->notes),
                    ]);
                }
            });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}

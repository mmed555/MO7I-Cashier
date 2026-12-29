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
            $needle = '%' . mb_strtolower($search, 'UTF-8') . '%';
            $query->where(function (Builder $q) use ($needle) {
                $q->whereRaw("LOWER(COALESCE(tracking_number, '')) LIKE ?", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ?", [$needle])
                    ->orWhereHas('product', function (Builder $pq) use ($needle) {
                        $pq->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ?", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(sku, '')) LIKE ?", [$needle]);
                    })
                    ->orWhereHas('warehouse', function (Builder $wq) use ($needle) {
                        $wq->whereRaw("LOWER(COALESCE(name, '')) LIKE ?", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ?", [$needle]);
                    });
            });
        }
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
                ->pluck('quantity', 'product_id')
                ->map(fn ($qty) => (float) $qty)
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
     * Record a damaged or expired goods entry with strict tenant validation, consistent lock ordering,
     * multi-unit conversion, optional pending review mode, and best-effort accounting entry.
     */
    public function store(Request $request): JsonResponse
    {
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
            'image_url' => 'nullable|url|max:1000',
        ]);

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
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

                $currentQty = $inv ? (float) $inv->quantity : 0.0;
                if ($currentQty + 0.0001 < $baseQty) {
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح بالمخزن للصنف ({$product->name}) غير كافٍ. المتاح: {$currentQty}، المطلوب خصمه (بالوحدة الأساسية): {$baseQty}",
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

            $damagedGood = DamagedGoods::create([
                'tracking_number' => $trackingNumber,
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
                'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) ?: null : null,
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

            return response()->json([
                'status' => 'success',
                'message' => $message,
                'data' => $damagedGood->fresh($this->summaryRelations()),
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

                $currentQty = $inv ? (float) $inv->quantity : 0.0;
                if ($currentQty + 0.0001 < $effectiveBaseQty) {
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح بالمخزن غير كافٍ لاعتماد الإتلاف. المتاح: {$currentQty}، المطلوب: {$effectiveBaseQty}",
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

        return response()->json([
            'status' => 'success',
            'data' => [
                'total_records' => $totalCount,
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
                'رقم المحضر',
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

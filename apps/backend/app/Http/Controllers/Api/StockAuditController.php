<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\StockAuditMobileSession;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryAccessService;
use App\Services\Inventory\InventoryBarcodeService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\Inventory\StockAuditAccountingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StockAuditController extends Controller
{
    public function __construct(
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly DocumentSequenceService $documentSequence,
        private readonly InventoryBarcodeService $barcodeService,
        private readonly StockAuditAccountingService $auditAccounting,
        private readonly InventoryAccessService $access,
    ) {
    }

    /**
     * List all stock audits with summary metadata.
     */
    public function index(Request $request): JsonResponse
    {
        $baseQuery = StockAudit::query();

        if ($request->filled('warehouse_id') && $request->warehouse_id !== 'all') {
            $baseQuery->where('warehouse_id', (int) $request->warehouse_id);
        }

        if ($request->filled('type') && $request->type !== 'all') {
            $baseQuery->where('type', $request->type);
        }

        if ($request->filled('search')) {
            $raw = trim((string) $request->search);
            if ($raw !== '') {
                $pattern = $this->escapeLikePattern($raw);
                $baseQuery->where(function ($q) use ($pattern) {
                    $q->whereRaw("LOWER(COALESCE(audit_number, '')) LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("LOWER(COALESCE(scope_value, '')) LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereHas('warehouse', function ($wq) use ($pattern) {
                            $wq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$pattern])
                                ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ? ESCAPE '!'", [$pattern]);
                        })
                        ->orWhereHas('auditor', function ($uq) use ($pattern) {
                            $uq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$pattern]);
                        });
                });
            }
        }

        $revealBlind = $request->boolean('reveal_blind');

        $summaryRow = (clone $baseQuery)
            ->selectRaw(
                "COUNT(*) as total_audits, "
                . "SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_count, "
                . "SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count, "
                . "SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_count, "
                . "COALESCE(SUM(CASE WHEN status = 'completed' THEN net_variance_value ELSE 0 END), 0) as completed_net_variance_value"
            )
            ->first();

        $query = (clone $baseQuery)->with([
            'warehouse:id,code,name',
            'auditor:id,name',
            'approver:id,name',
        ])->withCount([
            'items as total_items_count',
            'items as counted_items_count' => fn ($q) => $q->whereNotNull('counted_quantity'),
            'items as variance_items_count' => fn ($q) => $q->whereNotNull('variance')->where('variance', '!=', 0),
            'mobileSessions as active_mobile_sessions_count' => fn ($q) => $q
                ->whereIn('status', ['active', 'claimed'])
                ->whereNull('revoked_at')
                ->whereNull('submitted_at'),
        ]);

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        $audits = $query->latest('id')->get()->map(function (StockAudit $audit) use ($revealBlind) {
            $liveTotal = (int) ($audit->total_items_count ?? 0);
            $audit->total_items = $liveTotal > 0 ? $liveTotal : (int) $audit->total_items;
            $audit->counted_items = (int) ($audit->counted_items_count ?? $audit->counted_items);

            if ($audit->type === 'blind' && $audit->status === 'in_progress' && !$revealBlind) {
                $audit->total_variance = null;
                $audit->total_shortage_value = null;
                $audit->total_surplus_value = null;
                $audit->net_variance_value = null;
                $audit->variance_items_count = null;
            }

            return $audit;
        });

        return response()->json([
            'status' => 'success',
            'data' => $audits,
            'summary' => [
                'total_audits' => (int) ($summaryRow->total_audits ?? 0),
                'in_progress_count' => (int) ($summaryRow->in_progress_count ?? 0),
                'completed_count' => (int) ($summaryRow->completed_count ?? 0),
                'cancelled_count' => (int) ($summaryRow->cancelled_count ?? 0),
                'net_variance_value' => round((float) ($summaryRow->completed_net_variance_value ?? 0), 2),
            ],
        ]);
    }

    /**
     * Start a new physical stock audit with optional scope filter.
     * Both guided and blind audits initialize items with `counted_quantity = null`
     * so uncounted items can never accidentally zero out warehouse stock.
     */
    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_create_audit')) {
            return $denied;
        }

        $tenantId = $this->resolveTenantId($request);
        $tenantScope = fn ($q) => $tenantId !== null
            ? $q->where('tenant_id', $tenantId)
            : $q->whereNull('tenant_id');

        $validated = $request->validate([
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where($tenantScope)],
            'type' => 'nullable|in:blind,guided',
            'scope' => 'nullable|in:all,category,location_bin,manual,custom',
            'scope_value' => 'nullable|string|max:160',
            'notes' => 'nullable|string',
            'auto_create_waste' => 'nullable|boolean',
            'product_ids' => 'nullable|array',
            'product_ids.*' => ['integer', Rule::exists('products', 'id')->where($tenantScope)],
        ]);

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);

            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن بدء جلسة جرد على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $tenantId = (int) ($warehouse->tenant_id ?? $tenantId ?? 0);
            $type = $validated['type'] ?? 'guided';
            $scope = $validated['scope'] ?? (!empty($validated['product_ids']) ? 'custom' : 'all');
            $scopeValue = isset($validated['scope_value']) ? trim((string) $validated['scope_value']) : null;

            $auditNumber = $this->documentSequence->nextNumber($tenantId ?: null, 'AUD');

            $audit = StockAudit::create([
                'audit_number' => $auditNumber,
                'warehouse_id' => $warehouse->id,
                'type' => $type,
                'scope' => $scope,
                'scope_value' => $scopeValue ?: null,
                'status' => 'in_progress',
                'total_items' => 0,
                'counted_items' => 0,
                'total_variance' => 0.00,
                'total_shortage_value' => 0.00,
                'total_surplus_value' => 0.00,
                'net_variance_value' => 0.00,
                'auto_create_waste' => (bool) ($validated['auto_create_waste'] ?? false),
                'notes' => $validated['notes'] ?? null,
                'auditor_id' => $request->user()?->id,
            ]);

            $inventories = collect();

            if ($scope !== 'manual') {
                $invQuery = WarehouseInventory::with('product:id,purchase_price,price,category')
                    ->where('warehouse_id', $warehouse->id);

                if (!empty($validated['product_ids'])) {
                    $invQuery->whereIn('product_id', $validated['product_ids']);
                } elseif ($scope === 'category' && $scopeValue) {
                    $invQuery->whereHas('product', function ($q) use ($scopeValue) {
                        $q->where('category', $scopeValue);
                    });
                } elseif ($scope === 'location_bin' && $scopeValue) {
                    $invQuery->whereRaw("LOWER(COALESCE(location_bin, '')) LIKE ? ESCAPE '!'", [$this->escapeLikePattern($scopeValue)]);
                }

                $inventories = $invQuery->get();

                // If explicit product_ids were supplied and lack a warehouse_inventory row, create zero-balance row
                if (!empty($validated['product_ids'])) {
                    $existingProductIds = $inventories->pluck('product_id')->all();
                    $missingProductIds = array_diff($validated['product_ids'], $existingProductIds);
                    foreach ($missingProductIds as $missingId) {
                        $product = Product::find($missingId);
                        if (!$product) {
                            continue;
                        }
                        $inv = WarehouseInventory::create([
                            'warehouse_id' => $warehouse->id,
                            'product_id' => $product->id,
                            'quantity' => 0.00,
                        ]);
                        $inv->setRelation('product', $product);
                        $inventories->push($inv);
                    }
                }
            }

            foreach ($inventories as $inv) {
                $unitCost = (float) ($inv->product?->purchase_price ?? 0.0);

                StockAuditItem::create([
                    'stock_audit_id' => $audit->id,
                    'product_id' => $inv->product_id,
                    'system_quantity' => (float) $inv->quantity,
                    'counted_quantity' => null,
                    'variance' => null,
                    'unit_cost' => round($unitCost, 2),
                    'variance_value' => null,
                    'location_bin' => $inv->location_bin,
                    'snapshot_updated_at' => $inv->updated_at,
                ]);
            }

            $audit->update([
                'total_items' => $inventories->count(),
                'counted_items' => 0,
            ]);

            $audit->load([
                'warehouse:id,code,name',
                'items.product:id,name,barcode,price,purchase_price,unit,category,min_stock_level',
                'items.counter:id,name',
                'auditor:id,name',
                'approver:id,name',
            ]);

            $maskBlind = $type === 'blind' && !$request->boolean('reveal_blind');

            return response()->json([
                'status' => 'success',
                'message' => 'تم بدء جلسة الجرد المخزني بنجاح',
                'data' => $this->formatAuditPayload($audit, $maskBlind),
            ], 201);
        });
    }

    /**
     * Show audit details with movement warnings and server-side blind secrecy.
     */
    public function show(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::with([
            'warehouse:id,code,name',
            'auditor:id,name',
            'approver:id,name',
            'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
            'items.counter:id,name',
        ])->findOrFail($id);

        $isBlindInProgress = $audit->type === 'blind' && $audit->status !== 'completed' && $audit->status !== 'cancelled';
        $maskBlind = $isBlindInProgress && !$request->boolean('reveal_blind');

        return response()->json([
            'status' => 'success',
            'data' => $this->formatAuditPayload($audit, $maskBlind),
        ]);
    }

    /**
     * Record or update counted items (supports nullable values, set/add modes, and audit trail).
     */
    public function updateItems(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);

        if (in_array($audit->status, ['completed', 'cancelled'], true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل بنود جلسة جرد مكتملة أو ملغاة.',
            ], 422);
        }

        $tenantId = (int) ($audit->tenant_id ?? $this->resolveTenantId($request));
        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where(
                    fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'items.*.counted_quantity' => 'nullable|numeric|min:0',
            'items.*.mode' => 'nullable|in:set,add',
            'items.*.notes' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($audit, $validated, $request) {
            $user = $request->user();
            $orderedInputs = collect($validated['items'])->sortBy('product_id')->values();

            foreach ($orderedInputs as $inputItem) {
                $product = Product::findOrFail($inputItem['product_id']);
                $currInv = WarehouseInventory::where('warehouse_id', $audit->warehouse_id)
                    ->where('product_id', $product->id)
                    ->first();

                $auditItem = StockAuditItem::firstOrNew([
                    'stock_audit_id' => $audit->id,
                    'product_id' => $product->id,
                ]);

                if (!$auditItem->exists) {
                    $auditItem->system_quantity = (float) ($currInv->quantity ?? 0);
                    $auditItem->unit_cost = round((float) ($product->purchase_price ?? 0), 2);
                    $auditItem->location_bin = $currInv?->location_bin;
                    $auditItem->snapshot_updated_at = $currInv?->updated_at;
                }

                $mode = $inputItem['mode'] ?? 'set';
                $rawCounted = $inputItem['counted_quantity'] ?? null;

                if ($rawCounted === null) {
                    $auditItem->counted_quantity = null;
                    $auditItem->variance = null;
                    $auditItem->variance_value = null;
                    $auditItem->counted_at = null;
                } else {
                    $incoming = (float) $rawCounted;
                    $newCounted = ($mode === 'add' && $auditItem->counted_quantity !== null)
                        ? round((float) $auditItem->counted_quantity + $incoming, 2)
                        : round($incoming, 2);

                    $liveSystemQty = (float) ($currInv->quantity ?? 0);
                    $variance = round($newCounted - (float) $auditItem->system_quantity, 2);
                    $unitCost = (float) ($auditItem->unit_cost > 0 ? $auditItem->unit_cost : ($product->purchase_price ?? 0));

                    $auditItem->counted_quantity = $newCounted;
                    $auditItem->variance = $variance;
                    $auditItem->unit_cost = round($unitCost, 2);
                    $auditItem->variance_value = round($variance * $unitCost, 2);
                    $auditItem->system_quantity_at_count = $liveSystemQty;
                    $auditItem->movement_since_snapshot = abs($liveSystemQty - (float) $auditItem->system_quantity) > 0.0001;
                    $auditItem->counted_at = now();
                    $auditItem->counted_by = $user?->id;
                    $auditItem->counted_by_name = $user?->name;
                    $auditItem->counted_via = 'web';
                }

                if (array_key_exists('notes', $inputItem)) {
                    $auditItem->notes = $inputItem['notes'];
                }

                $auditItem->save();
            }

            $this->recalculateAuditTotals($audit);

            $audit->refresh()->load([
                'warehouse:id,code,name',
                'auditor:id,name',
                'approver:id,name',
                'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'items.counter:id,name',
            ]);

            $isBlindInProgress = $audit->type === 'blind' && !in_array($audit->status, ['completed', 'cancelled'], true);
            $maskBlind = $isBlindInProgress && !$request->boolean('reveal_blind');

            return response()->json([
                'status' => 'success',
                'message' => 'تم تحديث أرقام الجرد والمطابقة بنجاح',
                'data' => $this->formatAuditPayload($audit, $maskBlind),
            ]);
        });
    }

    /**
     * Full-catalog product lookup/search for authenticated stock audit sessions
     * (includes products without barcodes and products not yet in `stock_audit_items`).
     */
    public function lookup(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);
        $tenantId = (int) ($audit->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));
        $isBlindInProgress = $audit->type === 'blind' && !in_array($audit->status, ['completed', 'cancelled'], true);
        $maskBlind = $isBlindInProgress && !$request->boolean('reveal_blind');

        $code = trim((string) $request->query('code', ''));
        $search = trim((string) $request->query('q', ''));

        if ($code !== '') {
            $match = $this->barcodeService->resolveByBarcode($tenantId, $code);
            if (!$match) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'PRODUCT_NOT_FOUND',
                    'message' => 'لم يتم العثور على منتج بهذا الباركود.',
                ], 404);
            }

            $product = $match['product'];
            $auditItem = StockAuditItem::withoutGlobalScopes()
                ->where('stock_audit_id', $audit->id)
                ->where('product_id', $product->id)
                ->first();

            $inv = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $audit->warehouse_id)
                ->where('product_id', $product->id)
                ->first();

            return response()->json([
                'status' => 'success',
                'data' => [
                    'product' => [
                        'id' => $product->id,
                        'name' => $product->name,
                        'barcode' => $product->barcode,
                        'sku' => $product->sku ?? null,
                        'unit' => $product->unit ?? 'قطعة',
                        'category' => $product->category,
                    ],
                    'matched_barcode' => $match['matched_barcode'],
                    'matched_unit_id' => $match['unit']?->id,
                    'is_secondary' => $match['is_secondary'],
                    'unit_name' => $match['unit']?->name ?? ($product->unit ?? 'قطعة'),
                    'conversion_factor' => $match['factor'],
                    'units' => $this->barcodeService->getProductUnitOptions($product),
                    'location_bin' => $auditItem?->location_bin ?? $inv?->location_bin,
                    'in_audit' => $auditItem !== null,
                    'counted_quantity' => $auditItem?->counted_quantity === null ? null : (float) $auditItem->counted_quantity,
                    'notes' => $auditItem?->notes,
                    'system_quantity' => $maskBlind ? null : (float) ($auditItem?->system_quantity ?? $inv?->quantity ?? 0),
                ],
            ]);
        }

        if ($search !== '') {
            $products = $this->barcodeService->searchProducts($tenantId, $search, 50);
            $productIds = $products->pluck('id');
            $auditItemsByProduct = StockAuditItem::withoutGlobalScopes()
                ->where('stock_audit_id', $audit->id)
                ->whereIn('product_id', $productIds)
                ->get()
                ->keyBy('product_id');

            $unitsByProduct = collect();
            if ($productIds->isNotEmpty() && Schema::hasTable('product_units')) {
                $unitsByProduct = \App\Models\ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('product_id', $productIds)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get()
                    ->groupBy('product_id');
            }

            return response()->json([
                'status' => 'success',
                'data' => $products->map(function ($product) use ($auditItemsByProduct, $unitsByProduct, $maskBlind) {
                    $item = $auditItemsByProduct->get($product->id);
                    $unitRows = $unitsByProduct->get($product->id, collect());
                    return [
                        'id' => $product->id,
                        'name' => $product->name,
                        'barcode' => $product->barcode,
                        'sku' => $product->sku ?? null,
                        'unit' => $product->unit ?? 'قطعة',
                        'category' => $product->category,
                        'units' => $this->barcodeService->getProductUnitOptions($product, $unitRows),
                        'counted_quantity' => $item?->counted_quantity === null ? null : (float) $item->counted_quantity,
                        'system_quantity' => $maskBlind ? null : ($item ? (float) $item->system_quantity : null),
                    ];
                })->values(),
            ]);
        }

        return response()->json([
            'status' => 'error',
            'message' => 'يرجى تمرير الباركود أو كلمة البحث.',
        ], 422);
    }

    /**
     * Smart barcode scan inside desktop audit session (primary + secondary barcodes).
     */
    public function scanBarcode(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);

        if (in_array($audit->status, ['completed', 'cancelled'], true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن مسح أصناف لجلسة جرد مكتملة أو ملغاة.',
            ], 422);
        }

        $validated = $request->validate([
            'barcode' => 'required|string|max:120',
            'mode' => 'nullable|in:lookup,increment,add,set',
            'quantity' => 'nullable|numeric|min:0',
            'use_unit_factor' => 'nullable|boolean',
            'notes' => 'nullable|string|max:500',
        ]);

        $tenantId = (int) ($audit->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));
        $resolved = $this->barcodeService->resolveByBarcode($tenantId, $validated['barcode']);

        if (!$resolved) {
            return response()->json([
                'status' => 'error',
                'code' => 'PRODUCT_NOT_FOUND',
                'message' => 'لم يتم العثور على صنف بهذا الباركود.',
            ], 404);
        }

        $product = $resolved['product'];
        $factor = ($validated['use_unit_factor'] ?? true) ? (float) $resolved['factor'] : 1.0;
        $mode = $validated['mode'] ?? 'increment';

        return DB::transaction(function () use ($audit, $product, $resolved, $factor, $mode, $validated, $request) {
            $currInv = WarehouseInventory::where('warehouse_id', $audit->warehouse_id)
                ->where('product_id', $product->id)
                ->first();

            $auditItem = StockAuditItem::firstOrNew([
                'stock_audit_id' => $audit->id,
                'product_id' => $product->id,
            ]);

            $wasAdded = !$auditItem->exists;
            if ($wasAdded) {
                $auditItem->system_quantity = (float) ($currInv->quantity ?? 0);
                $auditItem->unit_cost = round((float) ($product->purchase_price ?? 0), 2);
                $auditItem->location_bin = $currInv?->location_bin;
                $auditItem->snapshot_updated_at = $currInv?->updated_at;
                $auditItem->save();
            }

            if ($mode !== 'lookup') {
                $baseQty = round(((float) ($validated['quantity'] ?? 1)) * $factor, 2);
                $prev = $auditItem->counted_quantity !== null ? (float) $auditItem->counted_quantity : 0.0;
                $newCounted = match ($mode) {
                    'set' => $baseQty,
                    'add', 'increment' => round($prev + $baseQty, 2),
                };

                $liveSystemQty = (float) ($currInv->quantity ?? 0);
                $variance = round($newCounted - (float) $auditItem->system_quantity, 2);
                $unitCost = (float) ($auditItem->unit_cost > 0 ? $auditItem->unit_cost : ($product->purchase_price ?? 0));

                $auditItem->counted_quantity = $newCounted;
                $auditItem->variance = $variance;
                $auditItem->unit_cost = round($unitCost, 2);
                $auditItem->variance_value = round($variance * $unitCost, 2);
                $auditItem->system_quantity_at_count = $liveSystemQty;
                $auditItem->movement_since_snapshot = abs($liveSystemQty - (float) $auditItem->system_quantity) > 0.0001;
                $auditItem->counted_at = now();
                $auditItem->counted_by = $request->user()?->id;
                $auditItem->counted_by_name = $request->user()?->name;
                $auditItem->counted_via = 'web';
                if (isset($validated['notes'])) {
                    $auditItem->notes = $validated['notes'];
                }
                $auditItem->save();
            }

            $this->recalculateAuditTotals($audit);

            $auditItem->load([
                'product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'counter:id,name',
            ]);
            $audit->refresh()->load([
                'warehouse:id,code,name',
                'auditor:id,name',
                'approver:id,name',
                'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'items.counter:id,name',
            ]);

            $maskBlind = $audit->type === 'blind' && !$request->boolean('reveal_blind');

            return response()->json([
                'status' => 'success',
                'message' => $mode === 'lookup'
                    ? 'تم العثور على الصنف'
                    : ($wasAdded ? 'تمت إضافة الصنف وعدّه بنجاح' : 'تم تحديث عدّ الصنف بنجاح'),
                'data' => [
                    'was_added' => $wasAdded,
                    'matched_barcode' => $resolved['matched_barcode'],
                    'matched_unit_id' => $resolved['unit']?->id,
                    'is_secondary' => $resolved['is_secondary'],
                    'unit_name' => $resolved['unit']?->name ?? $product->unit,
                    'conversion_factor' => $factor,
                    'units' => $this->barcodeService->getProductUnitOptions($product),
                    'item' => $this->formatAuditItem($auditItem, $maskBlind, false),
                    'audit' => $this->formatAuditPayload($audit, $maskBlind),
                ],
            ]);
        });
    }

    /**
     * Match all uncounted items to their system quantity (guided audits only).
     */
    public function matchRemaining(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);

        if (in_array($audit->status, ['completed', 'cancelled'], true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل جلسة جرد مكتملة أو ملغاة.',
            ], 422);
        }

        if ($audit->type === 'blind') {
            return response()->json([
                'status' => 'error',
                'code' => 'BLIND_AUDIT_NO_AUTO_MATCH',
                'message' => 'لا يُسمح بمطابقة الباقي بالدفتري في الجرد الأعمى حفاظاً على نزاهة الجرد.',
            ], 422);
        }

        return DB::transaction(function () use ($audit, $request) {
            $user = $request->user();
            $uncounted = StockAuditItem::where('stock_audit_id', $audit->id)
                ->whereNull('counted_quantity')
                ->get();

            foreach ($uncounted as $item) {
                $item->counted_quantity = $item->system_quantity;
                $item->variance = 0.00;
                $item->variance_value = 0.00;
                $item->system_quantity_at_count = $item->system_quantity;
                $item->counted_at = now();
                $item->counted_by = $user?->id;
                $item->counted_by_name = $user?->name;
                $item->counted_via = 'web';
                $item->save();
            }

            $this->recalculateAuditTotals($audit);

            $audit->refresh()->load([
                'warehouse:id,code,name',
                'auditor:id,name',
                'approver:id,name',
                'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'items.counter:id,name',
            ]);

            return response()->json([
                'status' => 'success',
                'message' => "تمت مطابقة {$uncounted->count()} صنف غير مجرود بالرصيد الدفتري بنجاح",
                'data' => $this->formatAuditPayload($audit, false),
            ]);
        });
    }

    /**
     * Quick-edit a product's catalog card straight from the audit grid
     * without resetting entered stock counts.
     */
    public function quickUpdateProduct(Request $request, $id, $itemId): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);

        if (in_array($audit->status, ['completed', 'cancelled'], true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل كارت الصنف أو إعادة تقييم الفروقات من جلسة جرد مكتملة أو ملغاة.',
            ], 422);
        }

        $auditItem = StockAuditItem::where('stock_audit_id', $audit->id)->findOrFail($itemId);
        $product = Product::findOrFail($auditItem->product_id);
        $tenantId = (int) ($audit->tenant_id ?? $this->resolveTenantId($request));

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'barcode' => [
                'sometimes',
                'nullable',
                'string',
                'max:120',
                Rule::unique('products', 'barcode')
                    ->ignore($product->id)
                    ->where(fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')),
            ],
            'category' => 'sometimes|nullable|string|max:120',
            'purchase_price' => 'sometimes|nullable|numeric|min:0',
            'selling_price' => 'sometimes|nullable|numeric|min:0',
            'price' => 'sometimes|nullable|numeric|min:0',
            'wholesale_price' => 'sometimes|nullable|numeric|min:0',
            'min_stock_level' => 'sometimes|nullable|numeric|min:0',
            'unit' => 'sometimes|nullable|string|max:50',
        ]);

        return DB::transaction(function () use ($audit, $auditItem, $product, $validated, $request) {
            $updates = [];
            foreach (['name', 'barcode', 'category', 'purchase_price', 'min_stock_level', 'unit'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $updates[$field] = $validated[$field];
                }
            }

            if (array_key_exists('selling_price', $validated) || array_key_exists('price', $validated)) {
                $sellPrice = $validated['selling_price'] ?? $validated['price'];
                if (Schema::hasColumn('products', 'selling_price')) {
                    $updates['selling_price'] = $sellPrice;
                }
                $updates['price'] = $sellPrice;
            }

            if (array_key_exists('wholesale_price', $validated) && Schema::hasColumn('products', 'wholesale_price')) {
                $updates['wholesale_price'] = $validated['wholesale_price'];
            }

            if ($updates !== []) {
                $product->update($updates);
            }

            if (array_key_exists('purchase_price', $validated)) {
                $newCost = round((float) ($validated['purchase_price'] ?? 0), 2);
                $auditItem->unit_cost = $newCost;
                if ($auditItem->counted_quantity !== null && $auditItem->variance !== null) {
                    $auditItem->variance_value = round(((float) $auditItem->variance) * $newCost, 2);
                }
                $auditItem->save();
                $this->recalculateAuditTotals($audit);
            }

            $audit->refresh()->load([
                'warehouse:id,code,name',
                'auditor:id,name',
                'approver:id,name',
                'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'items.counter:id,name',
            ]);

            $maskBlind = $audit->type === 'blind' && $audit->status !== 'completed' && !$request->boolean('reveal_blind');

            return response()->json([
                'status' => 'success',
                'message' => 'تم تحديث بيانات كارت الصنف بنجاح وتحديث التقييم المالي فوراً',
                'data' => $this->formatAuditPayload($audit, $maskBlind),
            ]);
        });
    }

    /**
     * Cancel an open stock audit and revoke all active mobile QR sessions.
     */
    public function cancel(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($request, $validated, $id) {
            $audit = StockAudit::lockForUpdate()->findOrFail($id);

            if ($audit->status === 'completed') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن إلغاء جلسة جرد معتمدة ومكتملة.',
                ], 422);
            }

            if ($audit->status === 'cancelled') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'جلسة الجرد ملغاة بالفعل.',
                ], 422);
            }

            $audit->update([
                'status' => 'cancelled',
                'cancelled_by' => $request->user()?->id,
                'cancelled_at' => now(),
                'cancel_reason' => $validated['reason'] ?? null,
            ]);

            $this->revokeOpenMobileSessions($audit, $request->user()?->id);

            return response()->json([
                'status' => 'success',
                'message' => 'تم إلغاء جلسة الجرد وإبطال جميع رموز الـ QR المرتبطة بها.',
                'data' => $this->formatAuditPayload($audit->fresh(['warehouse', 'auditor', 'approver', 'items.product']), false),
            ]);
        });
    }

    /**
     * Complete the stock audit, reconcile inventory atomically via InventoryLedgerService,
     * optionally auto-create waste records for shortages and post a double-entry journal entry.
     */
    public function complete(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_approve_audit')) {
            return $denied;
        }

        $validated = $request->validate([
            'uncounted_policy' => 'nullable|in:skip,match_system,zero',
            'reconcile_mode' => 'nullable|in:snapshot,delta',
            'auto_create_waste' => 'nullable|boolean',
            'post_accounting' => 'nullable|boolean',
            'confirm_zero_uncounted' => 'nullable|boolean',
            'manager_password' => 'nullable|string',
        ]);

        if (($validated['uncounted_policy'] ?? 'skip') === 'zero') {
            if ($denied = $this->access->authorize($request, 'inventory_zero_audit')) {
                return $denied;
            }
        }

        $user = $request->user();
        if (!empty($validated['manager_password']) && $user && !Hash::check($validated['manager_password'], $user->password)) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_MANAGER_PASSWORD',
                'message' => 'كلمة مرور المدير غير صحيحة.',
            ], 422);
        }

        return DB::transaction(function () use ($validated, $user, $id) {
            $audit = StockAudit::with(['items.product', 'warehouse'])
                ->lockForUpdate()
                ->findOrFail($id);

            if ($audit->status === 'completed') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'جلسة الجرد هذه مكتملة بالفعل.',
                ], 422);
            }

            if ($audit->status === 'cancelled') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن اعتماد جلسة جرد ملغاة.',
                ], 422);
            }

            $uncountedPolicy = $validated['uncounted_policy'] ?? 'skip';
            $reconcileMode = $validated['reconcile_mode'] ?? 'snapshot';
            $autoCreateWaste = array_key_exists('auto_create_waste', $validated)
                ? (bool) $validated['auto_create_waste']
                : (bool) $audit->auto_create_waste;
            $postAccounting = (bool) ($validated['post_accounting'] ?? true);

            $uncountedItems = $audit->items->filter(fn ($it) => $it->counted_quantity === null);
            if ($uncountedPolicy === 'zero' && $uncountedItems->isNotEmpty() && !($validated['confirm_zero_uncounted'] ?? false)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'CONFIRM_ZERO_REQUIRED',
                    'message' => "يوجد {$uncountedItems->count()} صنف غير مجرود. يرجى تأكيد تصفيرها أو اختيار تخطي الأصناف غير المجرودة.",
                ], 422);
            }

            $tenantId = (int) ($audit->tenant_id ?? $user?->tenant_id ?? app('current_tenant_id'));
            $shortageValue = 0.0;
            $surplusValue = 0.0;
            $wasteCreatedCount = 0;
            $auditVoucherNumber = null;
            $auditVoucherNotes = "عجز جرد تلقائي من جلسة رقم {$audit->audit_number}";
            $createdWasteRows = [];

            $orderedItems = $audit->items->sortBy('product_id')->values();
            foreach ($orderedItems as $item) {
                $isUncounted = $item->counted_quantity === null;

                if ($isUncounted) {
                    if ($uncountedPolicy === 'skip') {
                        continue;
                    }
                    if ($uncountedPolicy === 'match_system') {
                        $item->counted_quantity = $item->system_quantity;
                        $item->variance = 0.00;
                        $item->variance_value = 0.00;
                        $item->counted_at = now();
                        $item->counted_by = $user?->id;
                        $item->counted_by_name = $user?->name;
                        $item->counted_via = 'web';
                        $item->save();
                        continue;
                    }
                    if ($uncountedPolicy === 'zero') {
                        $item->counted_quantity = 0.00;
                        $item->variance = round(0.00 - (float) $item->system_quantity, 2);
                        $unitCost = (float) ($item->unit_cost > 0 ? $item->unit_cost : ($item->product?->purchase_price ?? 0));
                        $item->unit_cost = round($unitCost, 2);
                        $item->variance_value = round(((float) $item->variance) * $unitCost, 2);
                        $item->counted_at = now();
                        $item->counted_by = $user?->id;
                        $item->counted_by_name = $user?->name;
                        $item->counted_via = 'web';
                        $item->save();
                    }
                }

                $counted = (float) $item->counted_quantity;
                $unitCost = (float) ($item->unit_cost > 0 ? $item->unit_cost : ($item->product?->purchase_price ?? 0));

                if ($reconcileMode === 'delta') {
                    $baseline = $item->system_quantity_at_count !== null
                        ? (float) $item->system_quantity_at_count
                        : (float) $item->system_quantity;
                    $variance = round($counted - $baseline, 2);

                    $this->inventoryLedger->applyAdjustment(
                        tenantId: $tenantId,
                        productId: (int) $item->product_id,
                        warehouse: $audit->warehouse,
                        targetQuantity: $variance,
                        referenceType: 'stock_audit',
                        referenceId: (int) $audit->id,
                        notes: "تسوية جرد فعلي (فرق delta) رقم {$audit->audit_number}: الفارق " . ($variance > 0 ? "+{$variance}" : "{$variance}"),
                        userId: $user?->id,
                        transactionType: 'adjust',
                        transactionQuantityOverride: abs($variance),
                        recordWhenUnchanged: false,
                        isDelta: true,
                    );
                } else {
                    $snapshotVariance = round($counted - (float) $item->system_quantity, 2);

                    $adjustment = $this->inventoryLedger->applyAdjustment(
                        tenantId: $tenantId,
                        productId: (int) $item->product_id,
                        warehouse: $audit->warehouse,
                        targetQuantity: $counted,
                        referenceType: 'stock_audit',
                        referenceId: (int) $audit->id,
                        notes: "تسوية جرد فعلي رقم {$audit->audit_number}: الفارق " . ($snapshotVariance > 0 ? "+{$snapshotVariance}" : "{$snapshotVariance}"),
                        userId: $user?->id,
                        transactionType: 'adjust',
                        transactionQuantityOverride: abs($snapshotVariance),
                        recordWhenUnchanged: false,
                        isDelta: false,
                    );

                    // Derive variance from the live locked stock delta so overlapping snapshot audits
                    // never double-create waste rows or duplicate accounting variances.
                    $variance = round((float) $adjustment['delta'], 2);
                    if ($adjustment['transaction'] !== null && abs($variance - $snapshotVariance) > 0.0001) {
                        $adjustment['transaction']->update([
                            'quantity' => abs($variance),
                            'notes' => "تسوية جرد فعلي رقم {$audit->audit_number}: الفارق " . ($variance > 0 ? "+{$variance}" : "{$variance}"),
                        ]);
                    }
                }

                $item->variance = $variance;
                $item->unit_cost = round($unitCost, 2);
                $item->variance_value = round($variance * $unitCost, 2);
                $item->save();

                if ($variance < 0) {
                    $itemShortageVal = round(abs($variance) * $unitCost, 2);
                    $shortageValue += $itemShortageVal;

                    if ($autoCreateWaste) {
                        if ($auditVoucherNumber === null) {
                            $auditVoucherNumber = $this->documentSequence->nextNumber($tenantId ?: null, 'DMG');
                        }
                        $lineIndex = count($createdWasteRows) + 1;
                        $trackingNumber = sprintf('%s-%02d', $auditVoucherNumber, $lineIndex);
                        $shortageQty = abs($variance);

                        $createdWasteRows[] = DamagedGoods::create([
                            'voucher_number' => $auditVoucherNumber,
                            'voucher_notes' => $auditVoucherNotes,
                            'tracking_number' => $trackingNumber,
                            'warehouse_id' => $audit->warehouse_id,
                            'product_id' => $item->product_id,
                            'unit_name' => $item->product?->unit ?: 'وحدة',
                            'conversion_factor' => 1.0,
                            'quantity' => $shortageQty,
                            'base_quantity' => $shortageQty,
                            'cost_value' => round($unitCost, 2),
                            'total_cost' => $itemShortageVal,
                            'reason' => 'lost',
                            'disposal_status' => 'written_off',
                            'stock_deducted' => true,
                            'notes' => $auditVoucherNotes,
                            'recorded_by' => $user?->id,
                            'source_audit_id' => $audit->id,
                            'disposed_at' => now(),
                        ]);
                        $wasteCreatedCount++;
                    }
                } elseif ($variance > 0) {
                    $surplusValue += round($variance * $unitCost, 2);
                }
            }

            if (count($createdWasteRows) === 1 && $auditVoucherNumber !== null) {
                $createdWasteRows[0]->update(['tracking_number' => $auditVoucherNumber]);
            }

            $this->recalculateAuditTotals($audit);

            $journalEntryId = null;
            if ($postAccounting && ($shortageValue > 0 || $surplusValue > 0)) {
                $entry = $this->auditAccounting->postAuditVariance($audit, $shortageValue, $surplusValue, $user?->id);
                $journalEntryId = $entry?->id;
            }

            $audit->update([
                'status' => 'completed',
                'uncounted_policy' => $uncountedPolicy,
                'auto_create_waste' => $autoCreateWaste,
                'approved_by' => $user?->id,
                'completed_at' => now(),
                'journal_entry_id' => $journalEntryId,
            ]);

            $this->revokeOpenMobileSessions($audit, $user?->id);

            $audit->refresh()->load([
                'warehouse:id,code,name',
                'auditor:id,name',
                'approver:id,name',
                'items.product:id,name,barcode,price,purchase_price,wholesale_price,unit,category,min_stock_level',
                'items.counter:id,name',
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم اعتماد نتيجة الجرد الفعلي ومطابقة وتسوية أرصدة المخزن آلياً بنجاح',
                'meta' => [
                    'waste_records_created' => $wasteCreatedCount,
                    'journal_entry_id' => $journalEntryId,
                    'uncounted_policy' => $uncountedPolicy,
                    'reconcile_mode' => $reconcileMode,
                ],
                'data' => $this->formatAuditPayload($audit, false),
            ]);
        });
    }

    /**
     * Export stock audit sheet to UTF-8 BOM CSV (Excel-friendly for Arabic).
     */
    public function export(Request $request, $id): StreamedResponse
    {
        $audit = StockAudit::with([
            'warehouse:id,code,name',
            'auditor:id,name',
            'approver:id,name',
            'items.product:id,name,barcode,unit,category,purchase_price',
            'items.counter:id,name',
        ])->findOrFail($id);

        $maskBlind = $audit->type === 'blind'
            && !in_array($audit->status, ['completed', 'cancelled'], true)
            && !$request->boolean('reveal_blind');

        $filename = "stock-audit-{$audit->audit_number}.csv";

        return response()->streamDownload(function () use ($audit, $maskBlind) {
            $out = fopen('php://output', 'w');
            // UTF-8 BOM so Microsoft Excel renders Arabic cleanly
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'رقم الجلسة',
                'المخزن',
                'النوع',
                'الحالة',
                'تاريخ البدء',
                'تاريخ الاعتماد',
            ]);
            fputcsv($out, [
                $this->csvCell($audit->audit_number),
                $this->csvCell($audit->warehouse?->name ?? ''),
                $audit->type === 'blind' ? 'جرد أعمى' : 'جرد موجه',
                $this->csvCell($audit->status),
                optional($audit->created_at)->format('Y-m-d H:i'),
                optional($audit->completed_at)->format('Y-m-d H:i') ?? '',
            ]);
            fputcsv($out, []);
            fputcsv($out, [
                'الصنف',
                'الباركود',
                'القسم',
                'الوحدة',
                'الرف',
                'الكمية الدفترية',
                'الكمية الفعلية',
                'الفارق',
                'سعر الشراء',
                'القيمة المالية للفارق',
                'تم العد بواسطة',
                'المصدر',
                'وقت العد',
                'ملاحظات',
            ]);

            foreach ($audit->items as $item) {
                $via = match ($item->counted_via) {
                    'mobile_qr' => 'QR الهاتف',
                    'mobile_app' => 'تطبيق الجوال',
                    default => 'لوحة التحكم',
                };
                fputcsv($out, [
                    $this->csvCell($item->product?->name ?? ''),
                    $this->csvCell($item->product?->barcode ?? ''),
                    $this->csvCell($item->product?->category ?? ''),
                    $this->csvCell($item->product?->unit ?? 'قطعة'),
                    $this->csvCell($item->location_bin ?? ''),
                    $maskBlind ? 'مخفي' : (string) $item->system_quantity,
                    $item->counted_quantity === null ? 'غير مجرود' : (string) $item->counted_quantity,
                    $maskBlind ? 'مخفي' : ($item->variance === null ? '' : (string) $item->variance),
                    $maskBlind ? 'مخفي' : (string) $item->unit_cost,
                    $maskBlind ? 'مخفي' : ($item->variance_value === null ? '' : (string) $item->variance_value),
                    $this->csvCell($item->counted_by_name ?: ($item->counter?->name ?? '')),
                    $item->counted_quantity === null ? '' : $via,
                    optional($item->counted_at)->format('Y-m-d H:i') ?? '',
                    $this->csvCell($item->notes ?? ''),
                ]);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Recalculate summary metrics on the StockAudit header row.
     */
    private function recalculateAuditTotals(StockAudit $audit): void
    {
        $items = StockAuditItem::where('stock_audit_id', $audit->id)->get();
        $counted = $items->filter(fn ($it) => $it->counted_quantity !== null);

        $totalVariance = round((float) $counted->sum(fn ($it) => (float) ($it->variance ?? 0)), 2);
        $shortageValue = round((float) $counted
            ->filter(fn ($it) => (float) ($it->variance ?? 0) < 0)
            ->sum(fn ($it) => abs((float) ($it->variance_value ?? 0))), 2);
        $surplusValue = round((float) $counted
            ->filter(fn ($it) => (float) ($it->variance ?? 0) > 0)
            ->sum(fn ($it) => (float) ($it->variance_value ?? 0)), 2);

        $audit->update([
            'total_items' => $items->count(),
            'counted_items' => $counted->count(),
            'total_variance' => $totalVariance,
            'total_shortage_value' => $shortageValue,
            'total_surplus_value' => $surplusValue,
            'net_variance_value' => round($surplusValue - $shortageValue, 2),
        ]);
    }

    private function revokeOpenMobileSessions(StockAudit $audit, ?int $userId = null): void
    {
        if (!Schema::hasTable('stock_audit_mobile_sessions')) {
            return;
        }

        StockAuditMobileSession::where('stock_audit_id', $audit->id)
            ->whereIn('status', ['active', 'claimed'])
            ->whereNull('revoked_at')
            ->update([
                'status' => 'revoked',
                'revoked_at' => now(),
                'revoked_by' => $userId,
                'updated_at' => now(),
            ]);
    }

    /**
     * Serialize an audit and detect live warehouse movements since snapshot.
     */
    private function formatAuditPayload(StockAudit $audit, bool $maskBlind): array
    {
        $liveBalances = WarehouseInventory::where('warehouse_id', $audit->warehouse_id)
            ->pluck('quantity', 'product_id');

        $movementProductIds = [];
        if ($audit->status !== 'completed' && $audit->status !== 'cancelled' && $audit->created_at) {
            $movementProductIds = StockTransaction::where('warehouse_id', $audit->warehouse_id)
                ->where('created_at', '>', $audit->created_at)
                ->pluck('product_id')
                ->unique()
                ->flip()
                ->all();
        }

        $items = $audit->items ?? collect();
        $unitsByProduct = collect();
        if ($items->isNotEmpty() && Schema::hasTable('product_units')) {
            $productIds = $items->pluck('product_id')->filter()->unique()->values();
            if ($productIds->isNotEmpty()) {
                $unitsByProduct = \App\Models\ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $audit->tenant_id)
                    ->whereIn('product_id', $productIds)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get()
                    ->groupBy('product_id');
            }
        }

        $formattedItems = [];
        $movementWarnings = 0;

        foreach ($items as $item) {
            $liveQty = (float) ($liveBalances[$item->product_id] ?? 0);
            $hasMovement = isset($movementProductIds[$item->product_id])
                || (bool) $item->movement_since_snapshot
                || (
                    $audit->status !== 'completed'
                    && $audit->status !== 'cancelled'
                    && abs($liveQty - (float) $item->system_quantity) > 0.0001
                );
            if ($hasMovement) {
                $movementWarnings++;
            }
            $formattedItems[] = $this->formatAuditItem(
                $item,
                $maskBlind,
                $hasMovement,
                $liveQty,
                $unitsByProduct->get($item->product_id, collect()),
            );
        }

        $totalItems = count($formattedItems);
        $countedItems = collect($formattedItems)->filter(fn ($i) => $i['counted_quantity'] !== null)->count();

        return [
            'id' => $audit->id,
            'tenant_id' => $audit->tenant_id,
            'audit_number' => $audit->audit_number,
            'warehouse_id' => $audit->warehouse_id,
            'type' => $audit->type,
            'scope' => $audit->scope ?? 'all',
            'scope_value' => $audit->scope_value,
            'status' => $audit->status,
            'blind_masked' => $maskBlind,
            'total_items' => $totalItems,
            'counted_items' => $countedItems,
            'uncounted_items' => max(0, $totalItems - $countedItems),
            'movement_warning_count' => $movementWarnings,
            'total_variance' => $maskBlind ? null : (float) $audit->total_variance,
            'total_shortage_value' => $maskBlind ? null : (float) ($audit->total_shortage_value ?? 0),
            'total_surplus_value' => $maskBlind ? null : (float) ($audit->total_surplus_value ?? 0),
            'net_variance_value' => $maskBlind ? null : (float) ($audit->net_variance_value ?? 0),
            'uncounted_policy' => $audit->uncounted_policy ?? 'skip',
            'auto_create_waste' => (bool) $audit->auto_create_waste,
            'journal_entry_id' => $audit->journal_entry_id,
            'notes' => $audit->notes,
            'auditor_id' => $audit->auditor_id,
            'approved_by' => $audit->approved_by,
            'cancelled_by' => $audit->cancelled_by,
            'cancel_reason' => $audit->cancel_reason,
            'completed_at' => optional($audit->completed_at)->toISOString(),
            'cancelled_at' => optional($audit->cancelled_at)->toISOString(),
            'warehouse' => $audit->warehouse,
            'auditor' => $audit->auditor,
            'approver' => $audit->approver,
            'items' => $formattedItems,
            'created_at' => optional($audit->created_at)->toISOString(),
            'updated_at' => optional($audit->updated_at)->toISOString(),
        ];
    }

    private function formatAuditItem(
        StockAuditItem $item,
        bool $maskBlind,
        bool $hasMovement = false,
        ?float $liveSystemQty = null,
        $preloadedUnits = null,
    ): array {
        $productPayload = null;
        if ($item->product) {
            $productPayload = $item->product->toArray();
            $productPayload['units'] = $this->barcodeService->getProductUnitOptions($item->product, $preloadedUnits);
        }

        return [
            'id' => $item->id,
            'stock_audit_id' => $item->stock_audit_id,
            'product_id' => $item->product_id,
            'system_quantity' => $maskBlind ? null : (float) $item->system_quantity,
            'live_system_quantity' => $maskBlind ? null : $liveSystemQty,
            'system_quantity_at_count' => $maskBlind ? null : ($item->system_quantity_at_count === null ? null : (float) $item->system_quantity_at_count),
            'counted_quantity' => $item->counted_quantity === null ? null : (float) $item->counted_quantity,
            'variance' => $maskBlind ? null : ($item->variance === null ? null : (float) $item->variance),
            'unit_cost' => $maskBlind ? null : (float) ($item->unit_cost ?? 0),
            'variance_value' => $maskBlind ? null : ($item->variance_value === null ? null : (float) $item->variance_value),
            'location_bin' => $item->location_bin,
            'has_movement_since_start' => $hasMovement,
            'counted_at' => optional($item->counted_at)->toISOString(),
            'counted_by' => $item->counted_by,
            'counted_by_name' => $item->counted_by_name ?: $item->counter?->name,
            'counted_via' => $item->counted_via ?? 'web',
            'mobile_session_id' => $item->mobile_session_id,
            'notes' => $item->notes,
            'product' => $productPayload,
            'created_at' => optional($item->created_at)->toISOString(),
            'updated_at' => optional($item->updated_at)->toISOString(),
        ];
    }

    private function resolveTenantId(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id') !== null) {
            return (int) app('current_tenant_id');
        }

        return $request->user()?->tenant_id !== null ? (int) $request->user()->tenant_id : null;
    }

    private function escapeLikePattern(string $raw): string
    {
        $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($raw)));

        return "%{$escaped}%";
    }

    private function csvCell(mixed $value): string
    {
        $str = (string) ($value ?? '');
        if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $str;
        }

        return $str;
    }
}

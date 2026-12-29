<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockTransaction;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarehouseTransfer;
use App\Services\Inventory\InventoryAccessService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\QuotaGuardService;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class WarehouseController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly InventoryAccessService $access,
    ) {
    }

    private function resolveTenantId(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id') !== null) {
            return (int) app('current_tenant_id');
        }

        return $request->user()?->tenant_id ? (int) $request->user()->tenant_id : null;
    }

    private function escapeLike(string $value): string
    {
        return '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($value))) . '%';
    }

    private function applyTenantFilter($query, ?int $tenantId, string $column = 'tenant_id'): void
    {
        if ($tenantId !== null) {
            $query->where($column, $tenantId);
        } else {
            $query->whereNull($column);
        }
    }

    private function generateNextCode(?int $tenantId): string
    {
        $query = Warehouse::withoutGlobalScopes();
        $this->applyTenantFilter($query, $tenantId);
        $codes = $query->pluck('code');

        $maxNumber = 0;
        foreach ($codes as $code) {
            if (preg_match('/^WH-(\d+)$/i', (string) $code, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNumber) {
                    $maxNumber = $num;
                }
            }
        }

        $candidate = $maxNumber + 1;
        do {
            $generated = 'WH-' . str_pad((string) $candidate, 3, '0', STR_PAD_LEFT);
            $exists = Warehouse::withoutGlobalScopes()
                ->when(
                    $tenantId !== null,
                    fn ($q) => $q->where('tenant_id', $tenantId),
                    fn ($q) => $q->whereNull('tenant_id'),
                )
                ->where('code', $generated)
                ->exists();
            $candidate++;
        } while ($exists);

        return $generated;
    }

    private function availableExpr(string $prefix = 'warehouse_inventory'): string
    {
        return "CASE WHEN ({$prefix}.quantity - {$prefix}.reserved_quantity) > 0 THEN ({$prefix}.quantity - {$prefix}.reserved_quantity) ELSE 0 END";
    }

    /**
     * Build unfiltered warehouse KPI summary for the tenant.
     */
    private function buildSummary(?int $tenantId): array
    {
        $allWarehouses = Warehouse::query()
            ->select(['id', 'code', 'name', 'status', 'warehouse_type', 'is_default_display'])
            ->get();

        $totals = DB::table('warehouse_inventory as wi')
            ->join('warehouses as w', 'w.id', '=', 'wi.warehouse_id')
            ->leftJoin('products as p', 'p.id', '=', 'wi.product_id')
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('w.tenant_id', $tenantId),
                fn ($q) => $q->whereNull('w.tenant_id'),
            )
            ->selectRaw(
                'COALESCE(SUM(wi.quantity), 0) as total_stock, '
                . 'COALESCE(SUM(wi.reserved_quantity), 0) as total_reserved, '
                . 'COALESCE(SUM(wi.quantity * COALESCE(p.purchase_price, p.price, 0)), 0) as total_value'
            )
            ->first();

        $defaultDisplay = $allWarehouses->first(
            fn (Warehouse $w) => $w->status === 'active'
                && $w->warehouse_type === Warehouse::TYPE_DISPLAY
                && $w->is_default_display
        ) ?? $allWarehouses->first(
            fn (Warehouse $w) => $w->status === 'active'
                && $w->warehouse_type === Warehouse::TYPE_DISPLAY
        );

        $displayGapCount = 0;
        if ($defaultDisplay) {
            $gapQuery = $this->buildDisplayGapSubquery($tenantId, (int) $defaultDisplay->id);
            if ($gapQuery) {
                $displayGapCount = (int) DB::query()
                    ->fromSub($gapQuery, 'gaps')
                    ->where(function ($q) {
                        $q->where('display_available', '<=', 0)
                            ->orWhere(function ($q2) {
                                $q2->where('effective_min', '>', 0)
                                    ->whereColumn('display_available', '<=', 'effective_min');
                            });
                    })
                    ->count();
            }
        }

        $totalStock = (float) ($totals->total_stock ?? 0);
        $totalReserved = (float) ($totals->total_reserved ?? 0);

        return [
            'total_warehouses' => $allWarehouses->count(),
            'active_warehouses' => $allWarehouses->where('status', 'active')->count(),
            'suspended_warehouses' => $allWarehouses->where('status', 'suspended')->count(),
            'archived_warehouses' => $allWarehouses->where('status', 'archived')->count(),
            'regular_warehouses' => $allWarehouses->where('warehouse_type', Warehouse::TYPE_REGULAR)->count(),
            'display_warehouses' => $allWarehouses->where('warehouse_type', Warehouse::TYPE_DISPLAY)->count(),
            'branch_warehouses' => $allWarehouses->where('warehouse_type', Warehouse::TYPE_BRANCH)->count(),
            'default_display_warehouse' => $defaultDisplay ? [
                'id' => $defaultDisplay->id,
                'code' => $defaultDisplay->code,
                'name' => $defaultDisplay->name,
            ] : null,
            'total_stock' => round($totalStock, 2),
            'total_reserved' => round($totalReserved, 2),
            'total_available' => round(max(0, $totalStock - $totalReserved), 2),
            'total_value' => round((float) ($totals->total_value ?? 0), 2),
            'display_gap_count' => $displayGapCount,
        ];
    }

    /**
     * Build portable SQL subquery comparing source regular/branch warehouses against one display warehouse.
     */
    private function buildDisplayGapSubquery(?int $tenantId, int $displayWarehouseId): ?QueryBuilder
    {
        $sourceIds = Warehouse::query()
            ->active()
            ->whereIn('warehouse_type', [Warehouse::TYPE_REGULAR, Warehouse::TYPE_BRANCH])
            ->where('id', '!=', $displayWarehouseId)
            ->pluck('id')
            ->all();

        if (empty($sourceIds)) {
            return null;
        }

        $srcAvail = $this->availableExpr('src');
        $dispAvail = 'CASE WHEN (COALESCE(disp.quantity, 0) - COALESCE(disp.reserved_quantity, 0)) > 0 THEN (COALESCE(disp.quantity, 0) - COALESCE(disp.reserved_quantity, 0)) ELSE 0 END';

        $sourceTotals = DB::table('warehouse_inventory as src')
            ->whereIn('src.warehouse_id', $sourceIds)
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('src.tenant_id', $tenantId),
                fn ($q) => $q->whereNull('src.tenant_id'),
            )
            ->groupBy('src.product_id')
            ->selectRaw("src.product_id, SUM({$srcAvail}) as source_available, SUM(src.quantity) as source_total");

        return DB::table('products as p')
            ->joinSub($sourceTotals, 'src_agg', 'src_agg.product_id', '=', 'p.id')
            ->leftJoin('warehouse_inventory as disp', function ($join) use ($displayWarehouseId) {
                $join->on('disp.product_id', '=', 'p.id')
                    ->where('disp.warehouse_id', '=', $displayWarehouseId);
            })
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('p.tenant_id', $tenantId),
                fn ($q) => $q->whereNull('p.tenant_id'),
            )
            ->where('src_agg.source_available', '>', 0)
            ->selectRaw(
                'p.id as product_id, '
                . 'p.name as product_name, '
                . 'p.barcode as product_barcode, '
                . 'p.unit as product_unit, '
                . 'p.price as product_price, '
                . 'p.purchase_price as product_purchase_price, '
                . 'COALESCE(disp.quantity, 0) as display_quantity, '
                . 'COALESCE(disp.reserved_quantity, 0) as display_reserved, '
                . "{$dispAvail} as display_available, "
                . 'src_agg.source_available as source_available, '
                . 'src_agg.source_total as source_total, '
                . 'disp.min_stock_level as custom_min_stock_level, '
                . 'disp.reorder_point as custom_reorder_point, '
                . 'COALESCE(disp.min_stock_level, p.min_stock_level, 0) as effective_min, '
                . 'COALESCE(disp.reorder_point, p.reorder_point, 0) as effective_reorder, '
                . 'disp.location_bin as location_bin'
            );
    }

    /**
     * Global KPI summary endpoint (unaffected by filters).
     */
    public function summary(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        return response()->json([
            'status' => 'success',
            'data' => $this->buildSummary($tenantId),
        ]);
    }

    /**
     * Lightweight keeper list scoped strictly to the active tenant (no email exposed).
     */
    public function keepers(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $keepers = User::query()
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('tenant_id', $tenantId),
                fn ($q) => $q->whereNull('tenant_id'),
            )
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        return response()->json([
            'status' => 'success',
            'data' => $keepers,
        ]);
    }

    /**
     * List all warehouses for the tenant with SQL-aggregated stats.
     */
    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $query = Warehouse::with(['keeper:id,name'])
            ->withCount([
                'inventory',
                'stockTransactions',
                'outgoingTransfers',
                'incomingTransfers',
                'stockAudits',
                'damagedGoods',
            ])
            ->withSum('inventory as total_stock', 'quantity')
            ->withSum('inventory as reserved_stock', 'reserved_quantity');

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('warehouse_type') && $request->warehouse_type !== 'all') {
            $query->where('warehouse_type', $request->warehouse_type);
        }

        if ($request->filled('search')) {
            $term = $this->escapeLike((string) $request->search);
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(address, '')) LIKE ? ESCAPE '!'", [$term]);
            });
        }

        $warehouses = $query
            ->orderByDesc('is_default_display')
            ->latest('id')
            ->get();

        // Batch-load value, low-stock count, open transfer count, and open audit count without N+1 queries.
        $whIds = $warehouses->pluck('id')->all();
        $valuesByWh = [];
        $lowStockByWh = [];
        $openTransfersByWh = [];
        $openAuditsByWh = [];

        if (!empty($whIds)) {
            $availSql = $this->availableExpr('wi');
            $aggregates = DB::table('warehouse_inventory as wi')
                ->leftJoin('products as p', 'p.id', '=', 'wi.product_id')
                ->whereIn('wi.warehouse_id', $whIds)
                ->groupBy('wi.warehouse_id')
                ->selectRaw(
                    'wi.warehouse_id, '
                    . 'COALESCE(SUM(wi.quantity * COALESCE(p.purchase_price, p.price, 0)), 0) as total_value, '
                    . 'SUM(CASE WHEN COALESCE(wi.min_stock_level, p.min_stock_level, 0) > 0 '
                    . "AND ({$availSql}) <= COALESCE(wi.min_stock_level, p.min_stock_level, 0) THEN 1 ELSE 0 END) as low_stock_count"
                )
                ->get();

            foreach ($aggregates as $row) {
                $valuesByWh[(int) $row->warehouse_id] = round((float) $row->total_value, 2);
                $lowStockByWh[(int) $row->warehouse_id] = (int) $row->low_stock_count;
            }

            $openTransfers = DB::table('warehouse_transfers')
                ->whereIn('status', ['pending', 'approved'])
                ->where(function ($q) use ($whIds) {
                    $q->whereIn('from_warehouse_id', $whIds)
                        ->orWhereIn('to_warehouse_id', $whIds);
                })
                ->get(['from_warehouse_id', 'to_warehouse_id']);

            foreach ($openTransfers as $tr) {
                $fromId = (int) $tr->from_warehouse_id;
                $toId = (int) $tr->to_warehouse_id;
                if (in_array($fromId, $whIds, true)) {
                    $openTransfersByWh[$fromId] = ($openTransfersByWh[$fromId] ?? 0) + 1;
                }
                if ($toId !== $fromId && in_array($toId, $whIds, true)) {
                    $openTransfersByWh[$toId] = ($openTransfersByWh[$toId] ?? 0) + 1;
                }
            }

            $openAudits = DB::table('stock_audits')
                ->whereIn('warehouse_id', $whIds)
                ->whereIn('status', ['draft', 'in_progress'])
                ->groupBy('warehouse_id')
                ->selectRaw('warehouse_id, COUNT(*) as cnt')
                ->get();

            foreach ($openAudits as $auditRow) {
                $openAuditsByWh[(int) $auditRow->warehouse_id] = (int) $auditRow->cnt;
            }
        }

        $warehouses->transform(function (Warehouse $wh) use ($valuesByWh, $lowStockByWh, $openTransfersByWh, $openAuditsByWh) {
            $totalStock = (float) ($wh->total_stock ?? 0);
            $reservedStock = (float) ($wh->reserved_stock ?? 0);
            $transfersCount = (int) ($wh->outgoing_transfers_count ?? 0) + (int) ($wh->incoming_transfers_count ?? 0);

            $wh->setAttribute('total_stock', $totalStock);
            $wh->setAttribute('reserved_stock', $reservedStock);
            $wh->setAttribute('available_stock', max(0, $totalStock - $reservedStock));
            $wh->setAttribute('total_value', $valuesByWh[$wh->id] ?? 0.0);
            $wh->setAttribute('low_stock_count', $lowStockByWh[$wh->id] ?? 0);
            $wh->setAttribute('transfers_count', $transfersCount);
            $wh->setAttribute('open_transfers_count', $openTransfersByWh[$wh->id] ?? 0);
            $wh->setAttribute('open_audits_count', $openAuditsByWh[$wh->id] ?? 0);
            $wh->setAttribute(
                'has_history',
                ((int) ($wh->stock_transactions_count ?? 0)
                    + $transfersCount
                    + (int) ($wh->stock_audits_count ?? 0)
                    + (int) ($wh->damaged_goods_count ?? 0)) > 0
            );

            return $wh;
        });

        return response()->json([
            'status' => 'success',
            'data' => $warehouses,
            'summary' => $this->buildSummary($tenantId),
        ]);
    }

    /**
     * Create a new warehouse.
     */
    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('warehouses', 'code')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:50',
            'keeper_id' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'branch_id' => 'nullable|integer',
            'status' => 'nullable|in:active,suspended,archived',
            'warehouse_type' => ['nullable', Rule::in(Warehouse::TYPES)],
            'is_default_display' => 'nullable|boolean',
            'notes' => 'nullable|string|max:2000',
        ]);

        $this->quotaGuard->ensureWithinLimit($tenantId, 'warehouses');

        $status = $validated['status'] ?? 'active';
        $isDefaultDisplay = (bool) ($validated['is_default_display'] ?? false);
        $warehouseType = $validated['warehouse_type'] ?? ($isDefaultDisplay ? Warehouse::TYPE_DISPLAY : Warehouse::TYPE_REGULAR);

        if ($isDefaultDisplay) {
            if ($status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تعيين مخزن غير نشط كمحل عرض افتراضي.',
                ], 422);
            }
            $warehouseType = Warehouse::TYPE_DISPLAY;
        }

        $warehouse = DB::transaction(function () use ($validated, $tenantId, $status, $warehouseType, $isDefaultDisplay) {
            $code = trim((string) ($validated['code'] ?? ''));
            if ($code === '') {
                $code = $this->generateNextCode($tenantId);
            }

            if ($isDefaultDisplay) {
                Warehouse::withoutGlobalScopes()
                    ->when(
                        $tenantId !== null,
                        fn ($q) => $q->where('tenant_id', $tenantId),
                        fn ($q) => $q->whereNull('tenant_id'),
                    )
                    ->where('is_default_display', true)
                    ->update(['is_default_display' => false]);
            }

            return Warehouse::create([
                'name' => trim($validated['name']),
                'code' => $code,
                'address' => isset($validated['address']) ? trim($validated['address']) : null,
                'phone' => isset($validated['phone']) ? trim($validated['phone']) : null,
                'keeper_id' => $validated['keeper_id'] ?? null,
                'branch_id' => $validated['branch_id'] ?? null,
                'status' => $status,
                'warehouse_type' => $warehouseType,
                'is_default_display' => $isDefaultDisplay,
                'notes' => isset($validated['notes']) ? trim($validated['notes']) : null,
            ]);
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء المخزن بنجاح',
            'data' => $warehouse->load('keeper:id,name'),
        ], 201);
    }

    /**
     * Show a warehouse.
     */
    public function show($id): JsonResponse
    {
        $warehouse = Warehouse::with(['keeper:id,name'])
            ->withCount(['inventory'])
            ->withSum('inventory as total_stock', 'quantity')
            ->withSum('inventory as reserved_stock', 'reserved_quantity')
            ->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $warehouse,
        ]);
    }

    /**
     * Update a warehouse with full safety checks inside a transaction.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $warehouse = Warehouse::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                Rule::unique('warehouses', 'code')
                    ->ignore($warehouse->id)
                    ->where(fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')),
            ],
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:50',
            'keeper_id' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'branch_id' => 'nullable|integer',
            'status' => 'nullable|in:active,suspended,archived',
            'warehouse_type' => ['nullable', Rule::in(Warehouse::TYPES)],
            'is_default_display' => 'nullable|boolean',
            'notes' => 'nullable|string|max:2000',
        ]);

        try {
            $updated = DB::transaction(function () use ($warehouse, $validated, $tenantId) {
                /** @var Warehouse $locked */
                $locked = Warehouse::lockForUpdate()->findOrFail($warehouse->id);

                $nextStatus = $validated['status'] ?? $locked->status;
                $nextType = $validated['warehouse_type'] ?? $locked->warehouse_type;
                $wantsDefaultDisplay = array_key_exists('is_default_display', $validated)
                    ? (bool) $validated['is_default_display']
                    : (bool) $locked->is_default_display;

                if (in_array($nextStatus, ['suspended', 'archived'], true)) {
                    $deactivationError = $this->getDeactivationBlocker($locked->id);
                    if ($deactivationError !== null) {
                        throw new InvalidArgumentException($deactivationError['message'], $deactivationError['code_num']);
                    }
                    $wantsDefaultDisplay = false;
                }

                if ($wantsDefaultDisplay) {
                    if ($nextStatus !== 'active') {
                        throw new InvalidArgumentException('لا يمكن تعيين مخزن غير نشط كمحل عرض افتراضي.');
                    }
                    $nextType = Warehouse::TYPE_DISPLAY;
                    Warehouse::withoutGlobalScopes()
                        ->when(
                            $tenantId !== null,
                            fn ($q) => $q->where('tenant_id', $tenantId),
                            fn ($q) => $q->whereNull('tenant_id'),
                        )
                        ->where('id', '!=', $locked->id)
                        ->where('is_default_display', true)
                        ->update(['is_default_display' => false]);
                } elseif ($nextType !== Warehouse::TYPE_DISPLAY) {
                    $wantsDefaultDisplay = false;
                }

                $payload = $validated;
                if (array_key_exists('name', $payload)) {
                    $payload['name'] = trim($payload['name']);
                }
                if (array_key_exists('code', $payload)) {
                    $payload['code'] = trim($payload['code']);
                }
                $payload['warehouse_type'] = $nextType;
                $payload['is_default_display'] = $wantsDefaultDisplay;

                $locked->update($payload);

                return $locked;
            });
        } catch (InvalidArgumentException $e) {
            $errorCode = match ($e->getCode()) {
                1 => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                2 => 'WAREHOUSE_HAS_OPEN_TRANSFERS',
                3 => 'WAREHOUSE_HAS_OPEN_AUDITS',
                default => 'WAREHOUSE_UPDATE_BLOCKED',
            };

            return response()->json([
                'status' => 'error',
                'code' => $errorCode,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات المخزن بنجاح',
            'data' => $updated->load('keeper:id,name'),
        ]);
    }

    /**
     * Promote an active warehouse to be the tenant's default display warehouse (محل العرض الرئيسي).
     */
    public function setDefaultDisplay(Request $request, $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $warehouse = DB::transaction(function () use ($id, $tenantId) {
            /** @var Warehouse $locked */
            $locked = Warehouse::lockForUpdate()->findOrFail($id);

            if ($locked->status !== 'active') {
                return null;
            }

            Warehouse::withoutGlobalScopes()
                ->when(
                    $tenantId !== null,
                    fn ($q) => $q->where('tenant_id', $tenantId),
                    fn ($q) => $q->whereNull('tenant_id'),
                )
                ->where('id', '!=', $locked->id)
                ->where('is_default_display', true)
                ->update(['is_default_display' => false]);

            $locked->update([
                'warehouse_type' => Warehouse::TYPE_DISPLAY,
                'is_default_display' => true,
            ]);

            return $locked;
        });

        if (!$warehouse) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعيين مخزن موقوف أو مؤرشف كمحل عرض افتراضي.',
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => "تم تعيين «{$warehouse->name}» كمحل العرض الافتراضي بنجاح",
            'data' => $warehouse->load('keeper:id,name'),
        ]);
    }

    /**
     * Check if a warehouse can be suspended or archived.
     */
    private function getDeactivationBlocker(int $warehouseId): ?array
    {
        $hasStockOrReserved = WarehouseInventory::where('warehouse_id', $warehouseId)
            ->where(function ($q) {
                $q->where('quantity', '>', 0)
                    ->orWhere('reserved_quantity', '>', 0);
            })
            ->exists();

        if ($hasStockOrReserved) {
            return [
                'code_num' => 1,
                'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                'message' => 'لا يمكن إيقاف أو أرشفة المخزن طالما يحتوي على أرصدة بضاعة موجبة أو كميات محجوزة. يرجى نقل أو تسوية المخزون أولاً.',
            ];
        }

        $hasOpenTransfers = WarehouseTransfer::where(function ($q) use ($warehouseId) {
            $q->where('from_warehouse_id', $warehouseId)
                ->orWhere('to_warehouse_id', $warehouseId);
        })
            ->whereIn('status', ['pending', 'approved'])
            ->exists();

        if ($hasOpenTransfers) {
            return [
                'code_num' => 2,
                'code' => 'WAREHOUSE_HAS_OPEN_TRANSFERS',
                'message' => 'لا يمكن إيقاف أو أرشفة المخزن لوجود تحويلات مخزنية معلقة أو معتمدة قيد التنفيذ.',
            ];
        }

        $hasOpenAudits = StockAudit::where('warehouse_id', $warehouseId)
            ->whereIn('status', ['draft', 'in_progress'])
            ->exists();

        if ($hasOpenAudits) {
            return [
                'code_num' => 3,
                'code' => 'WAREHOUSE_HAS_OPEN_AUDITS',
                'message' => 'لا يمكن إيقاف أو أرشفة المخزن لوجود جلسات جرد مفتوحة قيد التنفيذ.',
            ];
        }

        return null;
    }

    /**
     * Delete a warehouse only when it has no stock, reserved quantities, or historical records.
     */
    public function destroy($id): JsonResponse
    {
        $error = DB::transaction(function () use ($id) {
            /** @var Warehouse $warehouse */
            $warehouse = Warehouse::lockForUpdate()->findOrFail($id);

            $hasStockOrReserved = WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where(function ($q) {
                    $q->where('quantity', '>', 0)
                        ->orWhere('reserved_quantity', '>', 0);
                })
                ->exists();

            if ($hasStockOrReserved) {
                return [
                    'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                    'message' => 'لا يمكن حذف المخزن لوجود أرصدة بضاعة أو كميات محجوزة مسجلة فيه.',
                ];
            }

            $hasTransfers = WarehouseTransfer::where(function ($q) use ($warehouse) {
                $q->where('from_warehouse_id', $warehouse->id)
                    ->orWhere('to_warehouse_id', $warehouse->id);
            })->exists();

            $hasTransactions = StockTransaction::where('warehouse_id', $warehouse->id)->exists();
            $hasAudits = StockAudit::where('warehouse_id', $warehouse->id)->exists();
            $hasDamaged = DB::table('damaged_goods')->where('warehouse_id', $warehouse->id)->exists();

            if ($hasTransfers || $hasTransactions || $hasAudits || $hasDamaged) {
                return [
                    'code' => 'WAREHOUSE_HAS_HISTORY',
                    'message' => 'لا يمكن حذف المخزن حفاظاً على السجل المحاسبي والتاريخي (توجد حركات أو تحويلات أو جرد أو هالك مرتبطة به). يرجى استخدام «أرشفة» بدلاً من الحذف.',
                ];
            }

            $warehouse->delete();

            return null;
        });

        if ($error !== null) {
            return response()->json([
                'status' => 'error',
                'code' => $error['code'],
                'message' => $error['message'],
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف المخزن بنجاح',
        ]);
    }

    private function buildWarehouseStockQuery(Warehouse $warehouse, Request $request)
    {
        $availExpr = $this->availableExpr('warehouse_inventory');

        $query = WarehouseInventory::query()
            ->with(['product:id,name,barcode,unit,price,purchase_price,min_stock_level,reorder_point'])
            ->join('products', 'warehouse_inventory.product_id', '=', 'products.id')
            ->where('warehouse_inventory.warehouse_id', $warehouse->id)
            ->select('warehouse_inventory.*');

        if ($request->filled('search')) {
            $term = $this->escapeLike((string) $request->search);
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(products.name, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(products.barcode, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(warehouse_inventory.location_bin, '')) LIKE ? ESCAPE '!'", [$term]);
            });
        }

        $filter = (string) $request->input('stock_filter', 'all');
        $effectiveMin = 'COALESCE(warehouse_inventory.min_stock_level, products.min_stock_level, 0)';
        $effectiveReorder = 'COALESCE(warehouse_inventory.reorder_point, products.reorder_point, 0)';

        if ($filter === 'out_of_stock') {
            $query->whereRaw("({$availExpr}) <= 0");
        } elseif ($filter === 'low') {
            $query->whereRaw("{$effectiveMin} > 0 AND ({$availExpr}) <= {$effectiveMin}");
        } elseif ($filter === 'reorder') {
            $query->whereRaw("{$effectiveReorder} > 0 AND ({$availExpr}) <= {$effectiveReorder}");
        } elseif ($filter === 'reserved') {
            $query->where('warehouse_inventory.reserved_quantity', '>', 0);
        } elseif ($filter === 'in_stock') {
            $query->whereRaw("({$availExpr}) > 0");
        }

        $sort = (string) $request->input('sort', 'latest');
        match ($sort) {
            'name' => $query->orderBy('products.name')->orderBy('warehouse_inventory.id'),
            'qty_asc' => $query->orderBy('warehouse_inventory.quantity', 'asc')->orderBy('warehouse_inventory.id'),
            'qty_desc' => $query->orderBy('warehouse_inventory.quantity', 'desc')->orderBy('warehouse_inventory.id'),
            'value_desc' => $query->orderByRaw('warehouse_inventory.quantity * COALESCE(products.purchase_price, products.price, 0) DESC')->orderBy('warehouse_inventory.id'),
            default => $query->latest('warehouse_inventory.id'),
        };

        return $query;
    }

    /**
     * Paginated, searchable, filterable stock items for a specific warehouse.
     */
    public function stock(Request $request, $id): JsonResponse
    {
        $warehouse = Warehouse::findOrFail($id);
        $perPage = min(100, max(1, (int) $request->input('per_page', 25)));

        $paginated = $this->buildWarehouseStockQuery($warehouse, $request)->paginate($perPage);

        $items = collect($paginated->items())->map(function (WarehouseInventory $inv) {
            $product = $inv->product;
            $qty = (float) $inv->quantity;
            $reserved = (float) $inv->reserved_quantity;
            $available = max(0, $qty - $reserved);
            $unitCost = (float) ($product?->purchase_price ?? $product?->price ?? 0);
            $effMin = (float) ($inv->min_stock_level ?? $product?->min_stock_level ?? 0);
            $effReorder = (float) ($inv->reorder_point ?? $product?->reorder_point ?? 0);

            $status = 'ok';
            if ($available <= 0) {
                $status = 'out';
            } elseif ($effMin > 0 && $available <= $effMin) {
                $status = 'low';
            } elseif ($effReorder > 0 && $available <= $effReorder) {
                $status = 'reorder';
            }

            return [
                'id' => $inv->id,
                'warehouse_id' => $inv->warehouse_id,
                'product_id' => $inv->product_id,
                'quantity' => $qty,
                'reserved_quantity' => $reserved,
                'available_quantity' => $available,
                'location_bin' => $inv->location_bin,
                'min_stock_level' => $inv->min_stock_level !== null ? (float) $inv->min_stock_level : null,
                'reorder_point' => $inv->reorder_point !== null ? (float) $inv->reorder_point : null,
                'effective_min_stock_level' => $effMin,
                'effective_reorder_point' => $effReorder,
                'stock_status' => $status,
                'stock_value' => round($qty * $unitCost, 2),
                'product' => $product ? [
                    'id' => $product->id,
                    'name' => $product->name,
                    'barcode' => $product->barcode,
                    'unit' => $product->unit,
                    'price' => (float) ($product->price ?? 0),
                    'purchase_price' => (float) ($product->purchase_price ?? 0),
                    'min_stock_level' => (float) ($product->min_stock_level ?? 0),
                    'reorder_point' => $product->reorder_point !== null ? (float) $product->reorder_point : null,
                ] : null,
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    /**
     * Stream full filtered stock balances for a warehouse as UTF-8 CSV (formula-injection safe).
     */
    public function exportStock(Request $request, $id)
    {
        $warehouse = Warehouse::findOrFail($id);
        $query = $this->buildWarehouseStockQuery($warehouse, $request);

        $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '-', (string) $warehouse->code) ?: (string) $warehouse->id;
        $filename = "stock-{$safeCode}-" . date('Ymd-His') . '.csv';

        $safeCell = static function (mixed $value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'" . $str;
            }
            return $str;
        };

        return response()->streamDownload(function () use ($query, $safeCell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'الصنف',
                'الباركود',
                'الوحدة',
                'الرف',
                'الرصيد الكلي',
                'المحجوز',
                'المتاح',
                'حد التنبيه',
                'حد إعادة الطلب',
                'الحالة',
                'القيمة',
            ]);

            $statusLabels = [
                'out' => 'نفد',
                'low' => 'تحت التنبيه',
                'reorder' => 'إعادة طلب',
                'ok' => 'كافٍ',
            ];

            $query->chunk(500, function ($rows) use ($out, $safeCell, $statusLabels) {
                foreach ($rows as $inv) {
                    /** @var WarehouseInventory $inv */
                    $product = $inv->product;
                    $qty = (float) $inv->quantity;
                    $reserved = (float) $inv->reserved_quantity;
                    $available = max(0.0, $qty - $reserved);
                    $unitCost = (float) ($product?->purchase_price ?? $product?->price ?? 0);
                    $effMin = (float) ($inv->min_stock_level ?? $product?->min_stock_level ?? 0);
                    $effReorder = (float) ($inv->reorder_point ?? $product?->reorder_point ?? 0);

                    $statusKey = 'ok';
                    if ($available <= 0) {
                        $statusKey = 'out';
                    } elseif ($effMin > 0 && $available <= $effMin) {
                        $statusKey = 'low';
                    } elseif ($effReorder > 0 && $available <= $effReorder) {
                        $statusKey = 'reorder';
                    }

                    fputcsv($out, [
                        $safeCell($product?->name),
                        $safeCell($product?->barcode),
                        $safeCell($product?->unit),
                        $safeCell($inv->location_bin),
                        $qty,
                        $reserved,
                        $available,
                        $effMin,
                        $effReorder,
                        $statusLabels[$statusKey],
                        round($qty * $unitCost, 2),
                    ]);
                }
            });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Update per-warehouse alert thresholds (min_stock_level / reorder_point) and location_bin.
     */
    public function updateThresholds(Request $request, $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $warehouse = Warehouse::findOrFail($id);

        if ($warehouse->status !== 'active') {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل حدود التنبيه أو موقع الرف لمخزن موقوف أو مؤرشف.',
            ], 422);
        }

        $validated = $request->validate([
            'product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'min_stock_level' => 'nullable|numeric|min:0',
            'reorder_point' => 'nullable|numeric|min:0',
            'location_bin' => 'nullable|string|max:50',
        ]);

        $minStock = array_key_exists('min_stock_level', $validated) && $validated['min_stock_level'] !== null
            ? (float) $validated['min_stock_level']
            : null;
        $reorderPoint = array_key_exists('reorder_point', $validated) && $validated['reorder_point'] !== null
            ? (float) $validated['reorder_point']
            : null;

        if ($minStock !== null && $reorderPoint !== null && $reorderPoint > 0 && $reorderPoint < $minStock) {
            return response()->json([
                'status' => 'error',
                'message' => 'حد إعادة الطلب يجب أن يكون أكبر من أو يساوي حد التنبيه.',
            ], 422);
        }

        $inventory = WarehouseInventory::firstOrNew([
            'warehouse_id' => $warehouse->id,
            'product_id' => (int) $validated['product_id'],
        ]);

        if (!$inventory->exists) {
            $inventory->tenant_id = $tenantId;
            $inventory->quantity = 0;
            $inventory->reserved_quantity = 0;
        }

        if (array_key_exists('min_stock_level', $validated)) {
            $inventory->min_stock_level = $minStock;
        }
        if (array_key_exists('reorder_point', $validated)) {
            $inventory->reorder_point = $reorderPoint;
        }
        if (array_key_exists('location_bin', $validated)) {
            $inventory->location_bin = $validated['location_bin'] !== null ? trim($validated['location_bin']) : null;
        }
        $inventory->save();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حفظ حدود التنبيه وموقع الرف للمنتج داخل هذا المخزن بنجاح',
            'data' => $inventory->load('product:id,name,barcode,unit,min_stock_level,reorder_point'),
        ]);
    }

    /**
     * List warehouse inventory items across all warehouses (paginated, safe).
     */
    public function allStock(Request $request): JsonResponse
    {
        $perPage = min(200, max(1, (int) $request->input('per_page', 100)));

        $query = WarehouseInventory::with([
            'warehouse:id,code,name,warehouse_type,is_default_display,status',
            'product:id,name,barcode,price,purchase_price,min_stock_level,reorder_point,unit',
        ]);

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', (int) $request->warehouse_id);
        }

        if ($request->filled('search')) {
            $term = $this->escapeLike((string) $request->search);
            $query->whereHas('product', function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$term]);
            });
        }

        $paginated = $query->latest('id')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    /**
     * Stock transactions history for a specific warehouse.
     */
    public function transactions(Request $request, $id): JsonResponse
    {
        $warehouse = Warehouse::findOrFail($id);

        $query = StockTransaction::with(['product:id,name,barcode', 'creator:id,name'])
            ->where('warehouse_id', $warehouse->id);

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        if ($request->filled('product_id')) {
            $query->where('product_id', (int) $request->product_id);
        }

        $transactions = $query->latest('id')->limit(100)->get();

        return response()->json([
            'status' => 'success',
            'data' => $transactions,
        ]);
    }

    /**
     * Build a filtered StockTransaction query for ledger listing and CSV export.
     */
    private function buildTransactionQuery(Request $request)
    {
        $query = StockTransaction::with([
            'warehouse:id,code,name',
            'product:id,name,barcode,unit',
            'creator:id,name',
        ]);

        if ($request->filled('warehouse_id') && $request->warehouse_id !== 'all') {
            $query->where('warehouse_id', (int) $request->warehouse_id);
        }

        if ($request->filled('product_id')) {
            $query->where('product_id', (int) $request->product_id);
        }

        if ($request->filled('type') && $request->type !== 'all') {
            $query->where('type', (string) $request->type);
        }

        if ($request->filled('reference_type') && $request->reference_type !== 'all') {
            $query->where('reference_type', (string) $request->reference_type);
        }

        if ($request->filled('created_by') && $request->created_by !== 'all') {
            $query->where('created_by', (int) $request->created_by);
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', (string) $request->date_from);
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', (string) $request->date_to);
        }

        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $term = $this->escapeLike($search);
            $numericId = ctype_digit($search) ? (int) $search : null;
            $query->where(function ($q) use ($term, $numericId) {
                $q->whereRaw("LOWER(COALESCE(notes, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(reference_type, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereHas('product', function ($pq) use ($term) {
                        $pq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$term])
                            ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$term]);
                    });

                if ($numericId !== null) {
                    $q->orWhere('reference_id', $numericId);
                }
            });
        }

        return $query;
    }

    /**
     * All stock transactions across warehouses with pagination, full filters, and summary stats.
     */
    public function allTransactions(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $baseQuery = $this->buildTransactionQuery($request);

        $summaryRow = (clone $baseQuery)
            ->selectRaw(
                "COUNT(*) as total_count, "
                . "SUM(CASE WHEN type = 'in' THEN 1 ELSE 0 END) as in_count, "
                . "SUM(CASE WHEN type = 'out' THEN 1 ELSE 0 END) as out_count, "
                . "SUM(CASE WHEN type = 'adjust' THEN 1 ELSE 0 END) as adjust_count, "
                . "COALESCE(SUM(CASE WHEN type = 'in' THEN quantity ELSE 0 END), 0) as total_in_qty, "
                . "COALESCE(SUM(CASE WHEN type = 'out' THEN quantity ELSE 0 END), 0) as total_out_qty, "
                . "COALESCE(SUM(CASE WHEN type = 'adjust' THEN quantity ELSE 0 END), 0) as total_adjust_qty"
            )
            ->first();

        $perPage = min(200, max(1, (int) $request->input('per_page', 50)));
        $paginated = (clone $baseQuery)->latest('id')->paginate($perPage);

        $creators = User::query()
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('tenant_id', $tenantId),
                fn ($q) => $q->whereNull('tenant_id')
            )
            ->orderBy('name')
            ->get(['id', 'name']);

        return response()->json([
            'status' => 'success',
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'summary' => [
                'total_count' => (int) ($summaryRow->total_count ?? 0),
                'in_count' => (int) ($summaryRow->in_count ?? 0),
                'out_count' => (int) ($summaryRow->out_count ?? 0),
                'adjust_count' => (int) ($summaryRow->adjust_count ?? 0),
                'total_in_qty' => round((float) ($summaryRow->total_in_qty ?? 0), 2),
                'total_out_qty' => round((float) ($summaryRow->total_out_qty ?? 0), 2),
                'total_adjust_qty' => round((float) ($summaryRow->total_adjust_qty ?? 0), 2),
            ],
            'creators' => $creators,
        ]);
    }

    /**
     * Export filtered stock ledger transactions as formula-injection-safe UTF-8 CSV.
     */
    public function exportTransactions(Request $request)
    {
        $query = $this->buildTransactionQuery($request)->latest('id');
        $filename = 'stock_ledger_' . date('Ymd_His') . '.csv';

        $safeCell = static function ($value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'" . $str;
            }
            return $str;
        };

        $typeLabels = [
            'in' => 'وارد',
            'out' => 'منصرف',
            'adjust' => 'تسوية',
        ];

        return response()->streamDownload(function () use ($query, $safeCell, $typeLabels) {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'رقم الحركة',
                'التاريخ والوقت',
                'المستودع',
                'الصنف',
                'الباركود',
                'النوع',
                'الكمية',
                'الرصيد بعد الحركة',
                'نوع المرجع',
                'رقم المرجع',
                'المستخدم',
                'ملاحظات',
            ]);

            $query->chunk(500, function ($rows) use ($out, $safeCell, $typeLabels) {
                foreach ($rows as $tx) {
                    fputcsv($out, [
                        $tx->id,
                        $tx->created_at?->format('Y-m-d H:i:s'),
                        $safeCell($tx->warehouse?->name),
                        $safeCell($tx->product?->name),
                        $safeCell($tx->product?->barcode),
                        $typeLabels[$tx->type] ?? $tx->type,
                        (float) $tx->quantity,
                        (float) $tx->balance_after,
                        $safeCell($tx->reference_type),
                        $tx->reference_id ?? '',
                        $safeCell($tx->creator?->name),
                        $safeCell($tx->notes),
                    ]);
                }
            });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Cross-warehouse Stock Matrix: side-by-side stock per product across all active warehouses
     * with surplus/shortage flags and one-click transfer suggestions.
     */
    public function stockMatrix(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $warehouses = Warehouse::query()
            ->when(!$request->boolean('include_inactive'), fn ($q) => $q->active())
            ->orderByDesc('is_default_display')
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'warehouse_type', 'is_default_display', 'status']);

        $warehouseIds = $warehouses->pluck('id')->all();

        $categories = Product::query()
            ->whereNotNull('category')
            ->where('category', '!=', '')
            ->distinct()
            ->orderBy('category')
            ->pluck('category')
            ->values();

        $productsQuery = Product::query();
        if ($request->filled('category') && $request->category !== 'all') {
            $productsQuery->where('category', (string) $request->category);
        }
        if ($request->filled('search')) {
            $term = $this->escapeLike((string) $request->search);
            $productsQuery->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$term]);
            });
        }

        $allProducts = (clone $productsQuery)
            ->orderBy('name')
            ->limit(2500)
            ->get(['id', 'name', 'barcode', 'unit', 'category', 'price', 'purchase_price', 'min_stock_level', 'reorder_point']);

        $productIds = $allProducts->pluck('id')->all();

        $inventoryMap = [];
        if (!empty($productIds) && !empty($warehouseIds)) {
            $invRows = WarehouseInventory::query()
                ->whereIn('product_id', $productIds)
                ->whereIn('warehouse_id', $warehouseIds)
                ->get(['product_id', 'warehouse_id', 'quantity', 'reserved_quantity', 'location_bin', 'min_stock_level', 'reorder_point']);

            foreach ($invRows as $inv) {
                $inventoryMap[(int) $inv->product_id][(int) $inv->warehouse_id] = $inv;
            }
        }

        $rows = [];
        $imbalancedCount = 0;
        $outEverywhereCount = 0;
        $totalUnits = 0.0;

        foreach ($allProducts as $product) {
            $pid = (int) $product->id;
            $cells = [];
            $totalQty = 0.0;
            $totalReserved = 0.0;
            $totalAvailable = 0.0;
            $bestSurplus = null;
            $worstShortage = null;

            foreach ($warehouses as $wh) {
                $wid = (int) $wh->id;
                $inv = $inventoryMap[$pid][$wid] ?? null;
                $qty = $inv ? (float) $inv->quantity : 0.0;
                $reserved = $inv ? (float) $inv->reserved_quantity : 0.0;
                $available = max(0.0, $qty - $reserved);
                $effMin = (float) ($inv?->min_stock_level ?? $product->min_stock_level ?? 0);
                $effReorder = (float) ($inv?->reorder_point ?? $product->reorder_point ?? 0);

                $status = 'ok';
                if ($available <= 0.0001) {
                    $status = 'out';
                } elseif ($effMin > 0 && $available <= $effMin) {
                    $status = 'low';
                } elseif ($effReorder > 0 && $available <= $effReorder) {
                    $status = 'reorder';
                }

                $cells[$wid] = [
                    'quantity' => round($qty, 2),
                    'reserved' => round($reserved, 2),
                    'available' => round($available, 2),
                    'min_stock' => $effMin,
                    'reorder_point' => $effReorder,
                    'location_bin' => $inv?->location_bin,
                    'status' => $status,
                ];

                $totalQty += $qty;
                $totalReserved += $reserved;
                $totalAvailable += $available;

                if ($wh->status === 'active') {
                    $surplusQty = $effMin > 0 ? max(0.0, $available - $effMin) : ($available > 1 ? $available : 0.0);
                    if ($surplusQty > 0 && ($bestSurplus === null || $surplusQty > $bestSurplus['surplus'])) {
                        $bestSurplus = [
                            'warehouse_id' => $wid,
                            'warehouse_name' => $wh->name,
                            'available' => $available,
                            'surplus' => $surplusQty,
                        ];
                    }

                    if ($status === 'out' || $status === 'low' || $status === 'reorder') {
                        $target = $effReorder > 0 ? $effReorder : ($effMin > 0 ? $effMin : 1.0);
                        $deficit = max(1.0, $target - $available);
                        $priority = $status === 'out' ? 3 : ($status === 'low' ? 2 : 1);
                        if (
                            $worstShortage === null
                            || $priority > $worstShortage['priority']
                            || ($priority === $worstShortage['priority'] && $deficit > $worstShortage['deficit'])
                        ) {
                            $worstShortage = [
                                'warehouse_id' => $wid,
                                'warehouse_name' => $wh->name,
                                'deficit' => $deficit,
                                'priority' => $priority,
                            ];
                        }
                    }
                }
            }

            $suggestedTransfer = null;
            $hasImbalance = false;
            if ($bestSurplus && $worstShortage && $bestSurplus['warehouse_id'] !== $worstShortage['warehouse_id']) {
                $moveQty = round(min($bestSurplus['surplus'], $worstShortage['deficit']), 2);
                if ($moveQty >= 1) {
                    $hasImbalance = true;
                    $suggestedTransfer = [
                        'from_warehouse_id' => $bestSurplus['warehouse_id'],
                        'from_warehouse_name' => $bestSurplus['warehouse_name'],
                        'to_warehouse_id' => $worstShortage['warehouse_id'],
                        'to_warehouse_name' => $worstShortage['warehouse_name'],
                        'quantity' => $moveQty,
                    ];
                }
            }

            if ($hasImbalance) {
                $imbalancedCount++;
            }
            if ($totalAvailable <= 0.0001) {
                $outEverywhereCount++;
            }
            $totalUnits += $totalQty;

            $rows[] = [
                'product' => [
                    'id' => $pid,
                    'name' => $product->name,
                    'barcode' => $product->barcode,
                    'unit' => $product->unit ?: 'وحدة',
                    'category' => $product->category,
                    'price' => (float) ($product->price ?? 0),
                    'purchase_price' => (float) ($product->purchase_price ?? 0),
                    'min_stock_level' => (float) ($product->min_stock_level ?? 0),
                    'reorder_point' => (float) ($product->reorder_point ?? 0),
                ],
                'cells' => $cells,
                'total_quantity' => round($totalQty, 2),
                'total_reserved' => round($totalReserved, 2),
                'total_available' => round($totalAvailable, 2),
                'has_imbalance' => $hasImbalance,
                'suggested_transfer' => $suggestedTransfer,
            ];
        }

        $filterMode = (string) $request->query('filter', 'all');
        $filteredRows = $rows;
        if ($filterMode === 'imbalanced' || $request->boolean('only_imbalanced')) {
            $filteredRows = array_values(array_filter($rows, fn ($r) => $r['has_imbalance']));
        } elseif ($filterMode === 'out') {
            $filteredRows = array_values(array_filter($rows, fn ($r) => $r['total_available'] <= 0.0001));
        }

        // Prioritize imbalanced rows first
        usort($filteredRows, function ($a, $b) {
            if ($a['has_imbalance'] !== $b['has_imbalance']) {
                return $b['has_imbalance'] <=> $a['has_imbalance'];
            }
            return strcmp((string) $a['product']['name'], (string) $b['product']['name']);
        });

        $perPage = min(100, max(1, (int) $request->input('per_page', 35)));
        $page = max(1, (int) $request->input('page', 1));
        $total = count($filteredRows);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $pageItems = array_slice($filteredRows, ($page - 1) * $perPage, $perPage);

        return response()->json([
            'status' => 'success',
            'warehouses' => $warehouses,
            'categories' => $categories,
            'data' => $pageItems,
            'meta' => [
                'current_page' => min($page, $lastPage),
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'total' => $total,
            ],
            'summary' => [
                'total_products' => count($rows),
                'total_warehouses' => $warehouses->count(),
                'imbalanced_count' => $imbalancedCount,
                'out_everywhere_count' => $outEverywhereCount,
                'total_units' => round($totalUnits, 2),
            ],
        ]);
    }

    /**
     * Return granular inventory permissions map for the authenticated user.
     */
    public function myPermissions(Request $request): JsonResponse
    {
        return response()->json([
            'status' => 'success',
            'data' => $this->access->permissionsMap($request),
            'labels' => InventoryAccessService::ACTIONS,
        ]);
    }

    /**
     * Manual stock adjustment voucher (In/Out/Adjust) routed through InventoryLedgerService.
     * Lock ordering matches InventoryLedgerService: Product first, then WarehouseInventory.
     */
    public function adjustStock(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'warehouse_id' => [
                'required',
                'integer',
                Rule::exists('warehouses', 'id')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where(
                    fn ($q) => $tenantId !== null ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id')
                ),
            ],
            'type' => 'required|in:in,out,adjust',
            'quantity' => 'required|numeric|min:0',
            'notes' => 'nullable|string|max:500',
            'location_bin' => 'nullable|string|max:50',
        ]);

        if (in_array($validated['type'], ['in', 'out'], true) && (float) $validated['quantity'] <= 0) {
            return response()->json([
                'status' => 'error',
                'message' => 'الكمية يجب أن تكون أكبر من صفر لحركات الإضافة والصرف.',
            ], 422);
        }

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);

            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تنفيذ تسوية مخزنية على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $effectiveTenantId = (int) ($warehouse->tenant_id ?? $tenantId ?? 0);
            $qty = (float) $validated['quantity'];

            // Lock Product BEFORE WarehouseInventory to match InventoryLedgerService lock order and prevent deadlocks.
            Product::withoutGlobalScopes()
                ->where('tenant_id', $effectiveTenantId)
                ->whereKey((int) $validated['product_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $inventory = WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', (int) $validated['product_id'])
                ->lockForUpdate()
                ->first();

            $currentQty = (float) ($inventory->quantity ?? 0);
            $reservedQty = (float) ($inventory->reserved_quantity ?? 0);
            $availableQty = max(0, $currentQty - $reservedQty);

            if ($validated['type'] === 'out' && $availableQty + 0.0001 < $qty) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'الرصيد المتاح في المخزن (بعد خصم المحجوز) غير كافٍ لإتمام عملية الصرف.',
                ], 422);
            }

            $isDelta = in_array($validated['type'], ['in', 'out'], true);
            $targetOrDelta = $validated['type'] === 'in'
                ? $qty
                : ($validated['type'] === 'out' ? -$qty : $qty);

            $result = $this->inventoryLedger->applyAdjustment(
                tenantId: $effectiveTenantId,
                productId: (int) $validated['product_id'],
                warehouse: $warehouse,
                targetQuantity: $targetOrDelta,
                referenceType: 'manual_adjustment',
                referenceId: null,
                notes: $validated['notes'] ?? 'تسوية مخزنية يدوية',
                userId: $request->user()?->id,
                transactionType: $validated['type'],
                transactionQuantityOverride: $qty,
                recordWhenUnchanged: true,
                locationBin: $validated['location_bin'] ?? null,
                isDelta: $isDelta,
            );

            return response()->json([
                'status' => 'success',
                'message' => 'تمت تسوية الرصيد المخزني بنجاح',
                'data' => [
                    'inventory' => $result['inventory']->load('product:id,name,barcode,unit,price,min_stock_level,reorder_point'),
                    'transaction' => $result['transaction'],
                ],
            ]);
        });
    }

    /**
     * Alerts for products available in active regular/branch warehouses but missing or below threshold in a display warehouse.
     */
    public function displayGapAlerts(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $displayWarehouses = Warehouse::query()
            ->active()
            ->display()
            ->orderByDesc('is_default_display')
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'is_default_display']);

        if ($displayWarehouses->isEmpty()) {
            return response()->json([
                'status' => 'success',
                'has_display_warehouse' => false,
                'display_warehouses' => [],
                'selected_display_warehouse' => null,
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => 20,
                    'total' => 0,
                ],
                'summary' => [
                    'total_gaps' => 0,
                    'missing_count' => 0,
                    'low_count' => 0,
                    'reorder_count' => 0,
                    'total_suggested_units' => 0,
                ],
            ]);
        }

        $selectedDisplay = null;
        if ($request->filled('display_warehouse_id')) {
            $selectedDisplay = $displayWarehouses->firstWhere('id', (int) $request->display_warehouse_id);
        }
        $selectedDisplay = $selectedDisplay
            ?? $displayWarehouses->firstWhere('is_default_display', true)
            ?? $displayWarehouses->first();

        $gapSubquery = $this->buildDisplayGapSubquery($tenantId, (int) $selectedDisplay->id);

        if (!$gapSubquery) {
            return response()->json([
                'status' => 'success',
                'has_display_warehouse' => true,
                'display_warehouses' => $displayWarehouses,
                'selected_display_warehouse' => $selectedDisplay,
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => 20,
                    'total' => 0,
                ],
                'summary' => [
                    'total_gaps' => 0,
                    'missing_count' => 0,
                    'low_count' => 0,
                    'reorder_count' => 0,
                    'total_suggested_units' => 0,
                ],
            ]);
        }

        $allGapsQuery = DB::query()
            ->fromSub($gapSubquery, 'gaps')
            ->where(function ($q) {
                $q->where('display_available', '<=', 0)
                    ->orWhere(function ($q2) {
                        $q2->where('effective_min', '>', 0)
                            ->whereColumn('display_available', '<=', 'effective_min');
                    })
                    ->orWhere(function ($q3) {
                        $q3->where('effective_reorder', '>', 0)
                            ->whereColumn('display_available', '<=', 'effective_reorder');
                    });
            });

        if ($request->filled('search')) {
            $term = $this->escapeLike((string) $request->search);
            $allGapsQuery->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(product_name, '')) LIKE ? ESCAPE '!'", [$term])
                    ->orWhereRaw("LOWER(COALESCE(product_barcode, '')) LIKE ? ESCAPE '!'", [$term]);
            });
        }

        $targetExpr = 'CASE WHEN effective_reorder > 0 THEN effective_reorder WHEN effective_min > 0 THEN effective_min ELSE 1.0 END';
        $deficitExpr = "CASE WHEN (({$targetExpr}) - display_available) > 1.0 THEN (({$targetExpr}) - display_available) ELSE 1.0 END";
        $suggestedExpr = "CASE WHEN source_available < ({$deficitExpr}) THEN source_available ELSE ({$deficitExpr}) END";

        $summaryRow = (clone $allGapsQuery)
            ->selectRaw(
                'COUNT(*) as total_gaps, '
                . 'SUM(CASE WHEN display_available <= 0 THEN 1 ELSE 0 END) as missing_count, '
                . 'SUM(CASE WHEN display_available > 0 AND effective_min > 0 AND display_available <= effective_min THEN 1 ELSE 0 END) as low_count, '
                . 'SUM(CASE WHEN display_available > 0 AND NOT (effective_min > 0 AND display_available <= effective_min) AND effective_reorder > 0 AND display_available <= effective_reorder THEN 1 ELSE 0 END) as reorder_count, '
                . "COALESCE(SUM({$suggestedExpr}), 0) as total_suggested_units"
            )
            ->first();

        $severity = (string) $request->input('severity', 'all');
        $filteredQuery = clone $allGapsQuery;
        if ($severity === 'missing') {
            $filteredQuery->where('display_available', '<=', 0);
        } elseif ($severity === 'low') {
            $filteredQuery->where('display_available', '>', 0)
                ->where('effective_min', '>', 0)
                ->whereColumn('display_available', '<=', 'effective_min');
        } elseif ($severity === 'reorder') {
            $filteredQuery->where('display_available', '>', 0)
                ->whereRaw('NOT (effective_min > 0 AND display_available <= effective_min)')
                ->where('effective_reorder', '>', 0)
                ->whereColumn('display_available', '<=', 'effective_reorder');
        }

        $perPage = min(100, max(1, (int) $request->input('per_page', 20)));
        $paginated = $filteredQuery
            ->orderByRaw('CASE WHEN display_available <= 0 THEN 0 WHEN effective_min > 0 AND display_available <= effective_min THEN 1 ELSE 2 END ASC')
            ->orderByDesc('source_available')
            ->orderBy('product_name')
            ->paginate($perPage);

        $rows = collect($paginated->items());
        $productIds = $rows->pluck('product_id')->map(fn ($v) => (int) $v)->all();

        $sourceWarehousesByProduct = [];
        if (!empty($productIds)) {
            $srcAvailExpr = $this->availableExpr('wi');
            $breakdowns = DB::table('warehouse_inventory as wi')
                ->join('warehouses as w', 'w.id', '=', 'wi.warehouse_id')
                ->whereIn('wi.product_id', $productIds)
                ->where('w.status', 'active')
                ->whereIn('w.warehouse_type', [Warehouse::TYPE_REGULAR, Warehouse::TYPE_BRANCH])
                ->where('w.id', '!=', $selectedDisplay->id)
                ->when(
                    $tenantId !== null,
                    fn ($q) => $q->where('w.tenant_id', $tenantId),
                    fn ($q) => $q->whereNull('w.tenant_id'),
                )
                ->selectRaw("wi.product_id, w.id as warehouse_id, w.code, w.name, w.warehouse_type, ({$srcAvailExpr}) as available_stock")
                ->get()
                ->filter(fn ($r) => (float) $r->available_stock > 0);

            foreach ($breakdowns as $b) {
                $pid = (int) $b->product_id;
                $sourceWarehousesByProduct[$pid][] = [
                    'warehouse_id' => (int) $b->warehouse_id,
                    'code' => $b->code,
                    'name' => $b->name,
                    'warehouse_type' => $b->warehouse_type,
                    'available_stock' => (float) $b->available_stock,
                ];
            }

            foreach ($sourceWarehousesByProduct as $pid => &$list) {
                usort($list, fn ($a, $b) => $b['available_stock'] <=> $a['available_stock']);
            }
            unset($list);
        }

        $items = $rows->map(function ($row) use ($sourceWarehousesByProduct) {
            $pid = (int) $row->product_id;
            $dispAvailable = (float) $row->display_available;
            $srcAvailable = (float) $row->source_available;
            $effMin = (float) $row->effective_min;
            $effReorder = (float) $row->effective_reorder;

            $gapType = 'reorder';
            if ($dispAvailable <= 0) {
                $gapType = 'missing';
            } elseif ($effMin > 0 && $dispAvailable <= $effMin) {
                $gapType = 'low';
            }

            $targetQty = $effReorder > 0 ? $effReorder : ($effMin > 0 ? $effMin : 1.0);
            $suggested = min($srcAvailable, max(1.0, $targetQty - $dispAvailable));
            $suggested = round($suggested, 2);

            $sources = $sourceWarehousesByProduct[$pid] ?? [];

            return [
                'product' => [
                    'id' => $pid,
                    'name' => $row->product_name,
                    'barcode' => $row->product_barcode,
                    'unit' => $row->product_unit ?: 'وحدة',
                    'price' => (float) ($row->product_price ?? 0),
                    'purchase_price' => (float) ($row->product_purchase_price ?? 0),
                ],
                'display_quantity' => (float) $row->display_quantity,
                'display_reserved' => (float) $row->display_reserved,
                'display_available' => $dispAvailable,
                'source_available' => $srcAvailable,
                'source_total' => (float) $row->source_total,
                'effective_min_stock_level' => $effMin,
                'effective_reorder_point' => $effReorder,
                'custom_min_stock_level' => $row->custom_min_stock_level !== null ? (float) $row->custom_min_stock_level : null,
                'custom_reorder_point' => $row->custom_reorder_point !== null ? (float) $row->custom_reorder_point : null,
                'location_bin' => $row->location_bin,
                'gap_type' => $gapType,
                'suggested_transfer_qty' => $suggested,
                'source_warehouses' => $sources,
                'primary_source_warehouse' => $sources[0] ?? null,
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'has_display_warehouse' => true,
            'display_warehouses' => $displayWarehouses,
            'selected_display_warehouse' => $selectedDisplay,
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'summary' => [
                'total_gaps' => (int) ($summaryRow->total_gaps ?? 0),
                'missing_count' => (int) ($summaryRow->missing_count ?? 0),
                'low_count' => (int) ($summaryRow->low_count ?? 0),
                'reorder_count' => (int) ($summaryRow->reorder_count ?? 0),
                'total_suggested_units' => round((float) ($summaryRow->total_suggested_units ?? 0), 2),
            ],
        ]);
    }

    /**
     * Low stock & reorder alerts across active warehouses.
     * Detects BOTH low existing rows and products with thresholds > 0 that have no inventory row yet.
     */
    public function shortageAlerts(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $warehouseQuery = Warehouse::query()->active();
        if ($request->filled('warehouse_id')) {
            $warehouseQuery->where('id', (int) $request->warehouse_id);
        }
        $warehouses = $warehouseQuery->get(['id', 'code', 'name', 'warehouse_type', 'is_default_display']);

        if ($warehouses->isEmpty()) {
            return response()->json([
                'status' => 'success',
                'data' => [],
                'summary' => [
                    'total_alerts' => 0,
                    'critical_count' => 0,
                    'high_count' => 0,
                    'reorder_count' => 0,
                ],
            ]);
        }

        $warehouseIds = $warehouses->pluck('id')->all();
        $warehouseMap = $warehouses->keyBy('id');

        // 1. Cross active warehouses with products carrying a global threshold, left-joining warehouse_inventory.
        // 2. Union with warehouse_inventory rows carrying custom per-warehouse thresholds when product has no global threshold.
        $availExpr = 'CASE WHEN (COALESCE(wi.quantity, 0) - COALESCE(wi.reserved_quantity, 0)) > 0 THEN (COALESCE(wi.quantity, 0) - COALESCE(wi.reserved_quantity, 0)) ELSE 0 END';
        $selectColumns = 'wi.id as inv_id, '
            . 'w.id as warehouse_id, '
            . 'p.id as product_id, '
            . 'p.name as product_name, '
            . 'p.barcode as product_barcode, '
            . 'p.unit as product_unit, '
            . 'p.price as product_price, '
            . 'COALESCE(wi.quantity, 0) as current_stock, '
            . 'COALESCE(wi.reserved_quantity, 0) as reserved_stock, '
            . "{$availExpr} as available_stock, "
            . 'COALESCE(wi.min_stock_level, p.min_stock_level, 0) as effective_min, '
            . 'COALESCE(wi.reorder_point, p.reorder_point, 0) as effective_reorder';

        $globalBase = DB::table('warehouses as w')
            ->crossJoin('products as p')
            ->leftJoin('warehouse_inventory as wi', function ($join) {
                $join->on('wi.warehouse_id', '=', 'w.id')
                    ->on('wi.product_id', '=', 'p.id');
            })
            ->whereIn('w.id', $warehouseIds)
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('w.tenant_id', $tenantId)->where('p.tenant_id', $tenantId),
                fn ($q) => $q->whereNull('w.tenant_id')->whereNull('p.tenant_id'),
            )
            ->where(function ($q) {
                $q->where('p.min_stock_level', '>', 0)
                    ->orWhere('p.reorder_point', '>', 0);
            })
            ->selectRaw($selectColumns);

        $overrideBase = DB::table('warehouse_inventory as wi')
            ->join('warehouses as w', 'w.id', '=', 'wi.warehouse_id')
            ->join('products as p', 'p.id', '=', 'wi.product_id')
            ->whereIn('w.id', $warehouseIds)
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('w.tenant_id', $tenantId)->where('p.tenant_id', $tenantId),
                fn ($q) => $q->whereNull('w.tenant_id')->whereNull('p.tenant_id'),
            )
            ->whereRaw('COALESCE(p.min_stock_level, 0) <= 0 AND COALESCE(p.reorder_point, 0) <= 0')
            ->where(function ($q) {
                $q->where('wi.min_stock_level', '>', 0)
                    ->orWhere('wi.reorder_point', '>', 0);
            })
            ->selectRaw($selectColumns);

        $combinedAlerts = $globalBase->unionAll($overrideBase);

        $filteredAlerts = DB::query()
            ->fromSub($combinedAlerts, 'alerts')
            ->where(function ($q) {
                $q->where(function ($q1) {
                    $q1->where('effective_min', '>', 0)
                        ->whereColumn('available_stock', '<=', 'effective_min');
                })->orWhere(function ($q2) {
                    $q2->where('effective_reorder', '>', 0)
                        ->whereColumn('available_stock', '<=', 'effective_reorder');
                });
            });

        $totalUntruncated = (int) (clone $filteredAlerts)->count();

        $rows = (clone $filteredAlerts)
            ->orderByRaw('CASE WHEN available_stock <= 0 THEN 0 WHEN effective_min > 0 AND available_stock <= effective_min THEN 1 ELSE 2 END ASC')
            ->orderBy('product_name')
            ->limit(300)
            ->get();

        $items = $rows->map(function ($row) use ($warehouseMap) {
            $wh = $warehouseMap->get((int) $row->warehouse_id);
            $currentQty = (float) $row->current_stock;
            $reservedQty = (float) $row->reserved_stock;
            $availableQty = (float) $row->available_stock;
            $minLevel = (float) $row->effective_min;
            $reorderPoint = (float) $row->effective_reorder;

            $shortageTarget = $minLevel > 0 ? $minLevel : $reorderPoint;
            $shortage = max(0, $shortageTarget - $availableQty);

            if ($availableQty <= 0) {
                $urgency = 'critical';
            } elseif ($minLevel > 0 && $availableQty <= ($minLevel / 2)) {
                $urgency = 'high';
            } elseif ($minLevel > 0 && $availableQty <= $minLevel) {
                $urgency = 'medium';
            } else {
                $urgency = 'reorder';
            }

            return [
                'id' => $row->inv_id ? (int) $row->inv_id : -((int) $row->warehouse_id * 1000000 + (int) $row->product_id),
                'warehouse' => $wh ? [
                    'id' => $wh->id,
                    'code' => $wh->code,
                    'name' => $wh->name,
                    'warehouse_type' => $wh->warehouse_type,
                    'is_default_display' => (bool) $wh->is_default_display,
                ] : null,
                'product' => [
                    'id' => (int) $row->product_id,
                    'name' => $row->product_name,
                    'barcode' => $row->product_barcode,
                    'unit' => $row->product_unit,
                    'price' => (float) ($row->product_price ?? 0),
                    'min_stock_level' => $minLevel,
                    'reorder_point' => $reorderPoint > 0 ? $reorderPoint : null,
                ],
                'current_stock' => $currentQty,
                'reserved_stock' => $reservedQty,
                'available_stock' => $availableQty,
                'min_stock_level' => $minLevel,
                'reorder_point' => $reorderPoint > 0 ? $reorderPoint : null,
                'shortage_quantity' => round($shortage, 2),
                'reorder_urgency' => $urgency,
                'missing_row' => $row->inv_id === null,
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'summary' => [
                'total_alerts' => $items->count(),
                'total_alerts_untruncated' => $totalUntruncated,
                'truncated' => $totalUntruncated > $items->count(),
                'critical_count' => $items->where('reorder_urgency', 'critical')->count(),
                'high_count' => $items->where('reorder_urgency', 'high')->count(),
                'reorder_count' => $items->where('reorder_urgency', 'reorder')->count(),
            ],
        ]);
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CycleCountSchedule;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryAccessService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CycleCountController extends Controller
{
    public function __construct(
        private readonly DocumentSequenceService $documentSequence,
        private readonly InventoryAccessService $access,
    ) {
    }

    private function resolveTenantId(Request $request): int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return (int) ($request->user()?->tenant_id ?? 0);
    }

    /**
     * Compute ABC classification (PostgreSQL & SQLite safe) using stock value (60%)
     * and 90-day outbound movement velocity (40%). Falls back to stock value when no transactions exist.
     *
     * @return array{items: array<int, array<string, mixed>>, summary: array<string, mixed>, class_map: array<int, string>}
     */
    private function computeAbc(int $tenantId, ?int $warehouseId = null): array
    {
        $products = Product::withoutGlobalScopes()
            ->when($tenantId > 0, fn ($q) => $q->where('tenant_id', $tenantId))
            ->get(['id', 'name', 'barcode', 'category', 'unit', 'purchase_price', 'price', 'stock_quantity']);

        if ($products->isEmpty()) {
            return [
                'items' => [],
                'class_map' => [],
                'summary' => [
                    'A' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
                    'B' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
                    'C' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
                    'total_products' => 0,
                    'total_value' => 0.0,
                    'total_outbound_90d' => 0.0,
                ],
            ];
        }

        $stockByProduct = WarehouseInventory::withoutGlobalScopes()
            ->when($tenantId > 0, fn ($q) => $q->where('tenant_id', $tenantId))
            ->when($warehouseId !== null, fn ($q) => $q->where('warehouse_id', $warehouseId))
            ->get(['product_id', 'quantity'])
            ->groupBy('product_id')
            ->map(fn ($rows) => (float) $rows->sum('quantity'));

        $since = Carbon::now()->subDays(90);
        $outboundByProduct = StockTransaction::withoutGlobalScopes()
            ->when($tenantId > 0, fn ($q) => $q->where('tenant_id', $tenantId))
            ->when($warehouseId !== null, fn ($q) => $q->where('warehouse_id', $warehouseId))
            ->where('type', 'out')
            ->where('created_at', '>=', $since)
            ->get(['product_id', 'quantity'])
            ->groupBy('product_id')
            ->map(fn ($rows) => (float) $rows->sum('quantity'));

        $rows = [];
        $totalValue = 0.0;
        $totalOutbound = 0.0;

        foreach ($products as $product) {
            $pid = (int) $product->id;
            $qty = $stockByProduct->has($pid)
                ? (float) $stockByProduct->get($pid)
                : ($warehouseId === null ? (float) ($product->stock_quantity ?? 0) : 0.0);
            $cost = (float) ($product->purchase_price > 0 ? $product->purchase_price : ($product->price ?? 0));
            $value = max(0.0, $qty) * max(0.0, $cost);
            $outbound = max(0.0, (float) ($outboundByProduct->get($pid) ?? 0.0));

            $totalValue += $value;
            $totalOutbound += $outbound;

            $rows[] = [
                'product_id' => $pid,
                'name' => $product->name,
                'barcode' => $product->barcode,
                'category' => $product->category,
                'unit' => $product->unit ?: 'وحدة',
                'stock_quantity' => round($qty, 2),
                'unit_cost' => round($cost, 2),
                'stock_value' => round($value, 2),
                'outbound_90d' => round($outbound, 2),
                'score' => 0.0,
            ];
        }

        $hasVelocity = $totalOutbound > 0.0001;
        $hasValue = $totalValue > 0.0001;

        foreach ($rows as &$r) {
            $valueShare = $hasValue ? ($r['stock_value'] / $totalValue) : 0.0;
            $velocityShare = $hasVelocity ? ($r['outbound_90d'] / $totalOutbound) : 0.0;

            if ($hasValue && $hasVelocity) {
                $r['score'] = ($valueShare * 0.6) + ($velocityShare * 0.4);
            } elseif ($hasValue) {
                $r['score'] = $valueShare;
            } elseif ($hasVelocity) {
                $r['score'] = $velocityShare;
            } else {
                $r['score'] = 1.0 / max(1, count($rows));
            }
        }
        unset($r);

        usort($rows, fn ($a, $b) => $b['score'] <=> $a['score']);

        $cumulative = 0.0;
        $classMap = [];
        $summary = [
            'A' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
            'B' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
            'C' => ['count' => 0, 'value' => 0.0, 'value_share' => 0.0],
            'total_products' => count($rows),
            'total_value' => round($totalValue, 2),
            'total_outbound_90d' => round($totalOutbound, 2),
        ];

        foreach ($rows as $idx => &$r) {
            $sharePct = $r['score'] * 100.0;
            if ($idx === 0 || $cumulative < 80.0) {
                $class = 'A';
            } elseif ($cumulative < 95.0) {
                $class = 'B';
            } else {
                $class = 'C';
            }
            $cumulative += $sharePct;

            $r['abc_class'] = $class;
            $r['score_share_pct'] = round($sharePct, 2);
            $r['cumulative_share_pct'] = round(min(100.0, $cumulative), 2);
            $r['recommended_frequency_days'] = match ($class) {
                'A' => 7,
                'B' => 30,
                default => 90,
            };

            $classMap[$r['product_id']] = $class;
            $summary[$class]['count']++;
            $summary[$class]['value'] += $r['stock_value'];
        }
        unset($r);

        foreach (['A', 'B', 'C'] as $cls) {
            $summary[$cls]['value'] = round($summary[$cls]['value'], 2);
            $summary[$cls]['value_share'] = $totalValue > 0.0001
                ? round(($summary[$cls]['value'] / $totalValue) * 100.0, 1)
                : 0.0;
        }

        return [
            'items' => $rows,
            'class_map' => $classMap,
            'summary' => $summary,
        ];
    }

    /**
     * Return ABC classification analysis across tenant or specific warehouse.
     */
    public function abcAnalysis(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $warehouseId = $request->filled('warehouse_id') && $request->warehouse_id !== 'all'
            ? (int) $request->warehouse_id
            : null;

        $analysis = $this->computeAbc($tenantId, $warehouseId);
        $filterClass = strtoupper(trim((string) $request->query('abc_class', 'ALL')));

        $items = $analysis['items'];
        if (in_array($filterClass, ['A', 'B', 'C'], true)) {
            $items = array_values(array_filter($items, fn ($r) => $r['abc_class'] === $filterClass));
        }

        return response()->json([
            'status' => 'success',
            'data' => array_slice($items, 0, 120),
            'total_filtered' => count($items),
            'summary' => $analysis['summary'],
        ]);
    }

    /**
     * List cycle count schedules with due/overdue flags.
     */
    public function index(Request $request): JsonResponse
    {
        $query = CycleCountSchedule::with([
            'warehouse:id,code,name,status',
            'lastAudit:id,audit_number,status,completed_at',
            'creator:id,name',
        ]);

        if ($request->filled('warehouse_id') && $request->warehouse_id !== 'all') {
            $query->where('warehouse_id', (int) $request->warehouse_id);
        }

        $now = Carbon::now();
        $schedules = $query->orderByDesc('is_active')
            ->orderByRaw('CASE WHEN next_due_at IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('next_due_at', 'asc')
            ->orderByDesc('id')
            ->get()
            ->map(function (CycleCountSchedule $schedule) use ($now) {
                $dueAt = $schedule->next_due_at ? Carbon::parse($schedule->next_due_at) : null;
                $daysUntil = $dueAt ? (int) $now->copy()->startOfDay()->diffInDays($dueAt->copy()->startOfDay(), false) : null;
                $isOverdue = $schedule->is_active && $dueAt !== null && $dueAt->isPast();
                $isDueSoon = $schedule->is_active && !$isOverdue && $daysUntil !== null && $daysUntil <= 7;

                return [
                    'id' => $schedule->id,
                    'schedule_code' => $schedule->schedule_code,
                    'warehouse_id' => $schedule->warehouse_id,
                    'name' => $schedule->name,
                    'abc_class' => $schedule->abc_class,
                    'scope' => $schedule->scope,
                    'scope_value' => $schedule->scope_value,
                    'frequency_days' => (int) $schedule->frequency_days,
                    'last_run_at' => $schedule->last_run_at?->toISOString(),
                    'next_due_at' => $schedule->next_due_at?->toISOString(),
                    'days_until_due' => $daysUntil,
                    'is_overdue' => $isOverdue,
                    'is_due_soon' => $isDueSoon,
                    'is_active' => (bool) $schedule->is_active,
                    'auto_blind' => (bool) $schedule->auto_blind,
                    'notes' => $schedule->notes,
                    'warehouse' => $schedule->warehouse,
                    'last_audit' => $schedule->lastAudit,
                    'creator' => $schedule->creator,
                    'created_at' => $schedule->created_at?->toISOString(),
                ];
            })
            ->values();

        return response()->json([
            'status' => 'success',
            'data' => $schedules,
            'summary' => [
                'total_schedules' => $schedules->count(),
                'active_count' => $schedules->where('is_active', true)->count(),
                'overdue_count' => $schedules->where('is_overdue', true)->count(),
                'due_soon_count' => $schedules->where('is_due_soon', true)->count(),
            ],
        ]);
    }

    /**
     * Create a new cycle count schedule.
     */
    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_manage_batches')) {
            return $denied;
        }

        $tenantId = $this->resolveTenantId($request);
        $tenantScope = fn ($q) => $tenantId > 0 ? $q->where('tenant_id', $tenantId) : $q->whereNull('tenant_id');

        $validated = $request->validate([
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where($tenantScope)],
            'name' => 'required|string|max:180',
            'abc_class' => 'nullable|in:A,B,C,ALL',
            'scope' => 'nullable|in:abc,category,location_bin,all',
            'scope_value' => 'nullable|string|max:160',
            'frequency_days' => 'required|integer|min:1|max:365',
            'next_due_at' => 'nullable|date',
            'auto_blind' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string|max:2000',
        ]);

        $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
        $resolvedTenantId = (int) ($warehouse->tenant_id ?: $tenantId);
        $code = $this->documentSequence->nextNumber($resolvedTenantId ?: null, 'CYC');

        $schedule = CycleCountSchedule::create([
            'tenant_id' => $resolvedTenantId ?: null,
            'schedule_code' => $code,
            'warehouse_id' => $warehouse->id,
            'name' => trim($validated['name']),
            'abc_class' => $validated['abc_class'] ?? 'A',
            'scope' => $validated['scope'] ?? 'abc',
            'scope_value' => isset($validated['scope_value']) ? trim((string) $validated['scope_value']) ?: null : null,
            'frequency_days' => (int) $validated['frequency_days'],
            'next_due_at' => isset($validated['next_due_at'])
                ? Carbon::parse($validated['next_due_at'])
                : Carbon::now()->addDays((int) $validated['frequency_days']),
            'auto_blind' => (bool) ($validated['auto_blind'] ?? false),
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) ?: null : null,
            'created_by' => $request->user()?->id,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء جدول الجرد الدوري بنجاح',
            'data' => $schedule->load('warehouse:id,code,name,status'),
        ], 201);
    }

    /**
     * Update a cycle count schedule.
     */
    public function update(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_manage_batches')) {
            return $denied;
        }

        $schedule = CycleCountSchedule::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:180',
            'abc_class' => 'nullable|in:A,B,C,ALL',
            'scope' => 'nullable|in:abc,category,location_bin,all',
            'scope_value' => 'nullable|string|max:160',
            'frequency_days' => 'nullable|integer|min:1|max:365',
            'next_due_at' => 'nullable|date',
            'auto_blind' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string|max:2000',
        ]);

        $schedule->update($validated);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث جدول الجرد الدوري بنجاح',
            'data' => $schedule->fresh(['warehouse:id,code,name,status', 'lastAudit:id,audit_number,status,completed_at']),
        ]);
    }

    /**
     * Delete a cycle count schedule.
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_manage_batches')) {
            return $denied;
        }

        $schedule = CycleCountSchedule::findOrFail($id);
        $schedule->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف جدول الجرد الدوري بنجاح',
        ]);
    }

    /**
     * Start a real StockAudit session directly from a cycle count schedule.
     */
    public function runSchedule(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_create_audit')) {
            return $denied;
        }

        return DB::transaction(function () use ($request, $id) {
            /** @var CycleCountSchedule $schedule */
            $schedule = CycleCountSchedule::lockForUpdate()->findOrFail($id);
            $warehouse = Warehouse::findOrFail($schedule->warehouse_id);

            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن بدء جرد دوري على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $tenantId = (int) ($warehouse->tenant_id ?: $this->resolveTenantId($request));
            $auditNumber = $this->documentSequence->nextNumber($tenantId ?: null, 'AUD');

            $auditScope = $schedule->scope === 'abc' ? 'custom' : $schedule->scope;
            $scopeLabel = $schedule->scope === 'abc'
                ? "تصنيف ABC: {$schedule->abc_class}"
                : $schedule->scope_value;

            $audit = StockAudit::create([
                'audit_number' => $auditNumber,
                'warehouse_id' => $warehouse->id,
                'type' => $schedule->auto_blind ? 'blind' : 'guided',
                'scope' => $auditScope,
                'scope_value' => $scopeLabel,
                'status' => 'in_progress',
                'total_items' => 0,
                'counted_items' => 0,
                'total_variance' => 0.00,
                'total_shortage_value' => 0.00,
                'total_surplus_value' => 0.00,
                'net_variance_value' => 0.00,
                'auto_create_waste' => false,
                'notes' => "جرد دوري تلقائي من جدول {$schedule->schedule_code} ({$schedule->name})",
                'auditor_id' => $request->user()?->id,
            ]);

            $invQuery = WarehouseInventory::with('product:id,purchase_price,price,category')
                ->where('warehouse_id', $warehouse->id);

            if ($schedule->scope === 'abc' && in_array($schedule->abc_class, ['A', 'B', 'C'], true)) {
                $analysis = $this->computeAbc($tenantId, (int) $warehouse->id);
                $targetIds = array_keys(array_filter(
                    $analysis['class_map'],
                    fn ($cls) => $cls === $schedule->abc_class
                ));

                if (empty($targetIds)) {
                    $invQuery->whereRaw('1 = 0');
                } else {
                    $invQuery->whereIn('product_id', $targetIds);
                }
            } elseif ($schedule->scope === 'category' && $schedule->scope_value) {
                $cat = $schedule->scope_value;
                $invQuery->whereHas('product', fn ($q) => $q->where('category', $cat));
            } elseif ($schedule->scope === 'location_bin' && $schedule->scope_value) {
                $pattern = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($schedule->scope_value), 'UTF-8')) . '%';
                $invQuery->whereRaw("LOWER(COALESCE(location_bin, '')) LIKE ? ESCAPE '!'", [$pattern]);
            }

            $inventories = $invQuery->get();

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

            $schedule->update([
                'last_run_at' => now(),
                'last_audit_id' => $audit->id,
                'next_due_at' => Carbon::now()->addDays(max(1, (int) $schedule->frequency_days)),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => "تم إطلاق جلسة الجرد الدوري ({$auditNumber}) بعدد {$inventories->count()} صنف",
                'data' => [
                    'audit' => $audit->load('warehouse:id,code,name'),
                    'schedule' => $schedule->fresh(['warehouse:id,code,name,status', 'lastAudit:id,audit_number,status,completed_at']),
                ],
            ], 201);
        });
    }
}

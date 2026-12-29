<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryAccessService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\Inventory\WasteAccountingService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ProductBatchController extends Controller
{
    public function __construct(
        private readonly DocumentSequenceService $documentSequence,
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly WasteAccountingService $wasteAccounting,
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

    private function escapeLike(string $value): string
    {
        return '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($value), 'UTF-8')) . '%';
    }

    /**
     * Compute expiry state and remaining days for a batch row.
     *
     * @return array<string, mixed>
     */
    private function formatBatch(ProductBatch $batch, Carbon $today): array
    {
        $remaining = (float) $batch->remaining_quantity;
        $unitCost = (float) ($batch->unit_cost > 0 ? $batch->unit_cost : ($batch->product?->purchase_price ?? 0));
        $expiryDate = $batch->expiry_date ? Carbon::parse($batch->expiry_date)->startOfDay() : null;
        $daysUntil = $expiryDate ? (int) $today->diffInDays($expiryDate, false) : null;

        $status = (string) $batch->status;
        if ($status === 'disposed') {
            $expiryState = 'disposed';
        } elseif ($remaining <= 0.0001) {
            $expiryState = 'exhausted';
        } elseif ($status === 'quarantined') {
            $expiryState = 'quarantined';
        } elseif ($daysUntil === null) {
            $expiryState = 'none';
        } elseif ($daysUntil < 0) {
            $expiryState = 'expired';
        } elseif ($daysUntil <= 10) {
            $expiryState = 'urgent';
        } elseif ($daysUntil <= 30) {
            $expiryState = 'critical';
        } elseif ($daysUntil <= 90) {
            $expiryState = 'warning';
        } else {
            $expiryState = 'good';
        }

        return [
            'id' => $batch->id,
            'warehouse_id' => $batch->warehouse_id,
            'product_id' => $batch->product_id,
            'batch_number' => $batch->batch_number,
            'manufacture_date' => $batch->manufacture_date?->format('Y-m-d'),
            'expiry_date' => $batch->expiry_date?->format('Y-m-d'),
            'days_until_expiry' => $daysUntil,
            'expiry_state' => $expiryState,
            'quantity' => (float) $batch->quantity,
            'remaining_quantity' => $remaining,
            'unit_cost' => round($unitCost, 2),
            'remaining_value' => round($remaining * $unitCost, 2),
            'supplier_name' => $batch->supplier_name,
            'status' => $status,
            'notes' => $batch->notes,
            'warehouse' => $batch->warehouse ? [
                'id' => $batch->warehouse->id,
                'code' => $batch->warehouse->code,
                'name' => $batch->warehouse->name,
                'status' => $batch->warehouse->status,
            ] : null,
            'product' => $batch->product ? [
                'id' => $batch->product->id,
                'name' => $batch->product->name,
                'barcode' => $batch->product->barcode,
                'unit' => $batch->product->unit ?: 'وحدة',
                'price' => (float) ($batch->product->price ?? 0),
                'purchase_price' => (float) ($batch->product->purchase_price ?? 0),
            ] : null,
            'creator' => $batch->creator ? [
                'id' => $batch->creator->id,
                'name' => $batch->creator->name,
            ] : null,
            'created_at' => $batch->created_at?->toISOString(),
            'updated_at' => $batch->updated_at?->toISOString(),
        ];
    }

    /**
     * List product batches with expiry window filtering and KPI summary.
     */
    public function index(Request $request): JsonResponse
    {
        $today = Carbon::today();
        $todayStr = $today->toDateString();

        $baseQuery = ProductBatch::with([
            'warehouse:id,code,name,status',
            'product:id,name,barcode,unit,price,purchase_price',
            'creator:id,name',
        ]);

        if ($request->filled('warehouse_id') && $request->warehouse_id !== 'all') {
            $baseQuery->where('warehouse_id', (int) $request->warehouse_id);
        }

        if ($request->filled('product_id')) {
            $baseQuery->where('product_id', (int) $request->product_id);
        }

        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $needle = $this->escapeLike($search);
            $baseQuery->where(function (Builder $q) use ($needle) {
                $q->whereRaw("LOWER(COALESCE(batch_number, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(supplier_name, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ? ESCAPE '!'", [$needle])
                    ->orWhereHas('product', function (Builder $pq) use ($needle) {
                        $pq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$needle])
                            ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$needle]);
                    });
            });
        }

        // Compute KPI summary across active non-disposed batches matching warehouse/product/search
        $summaryRows = (clone $baseQuery)
            ->where('remaining_quantity', '>', 0)
            ->where('status', '!=', 'disposed')
            ->get();

        $expiredCount = 0;
        $urgent10Count = 0;
        $critical30Count = 0;
        $warning90Count = 0;
        $totalRemainingQty = 0.0;
        $atRiskValue = 0.0;

        foreach ($summaryRows as $row) {
            $qty = (float) $row->remaining_quantity;
            $unitCost = (float) ($row->unit_cost > 0 ? $row->unit_cost : ($row->product?->purchase_price ?? 0));
            $totalRemainingQty += $qty;

            if ($row->expiry_date) {
                $days = (int) $today->diffInDays(Carbon::parse($row->expiry_date)->startOfDay(), false);
                if ($days < 0) {
                    $expiredCount++;
                    $atRiskValue += $qty * $unitCost;
                } elseif ($days <= 10) {
                    $urgent10Count++;
                    $atRiskValue += $qty * $unitCost;
                } elseif ($days <= 30) {
                    $critical30Count++;
                    $atRiskValue += $qty * $unitCost;
                } elseif ($days <= 90) {
                    $warning90Count++;
                }
            }
        }

        // Apply status / expiry_window filters for the table listing
        $listQuery = clone $baseQuery;
        $status = (string) $request->query('status', 'all');
        if ($status !== '' && $status !== 'all') {
            $listQuery->where('status', $status);
        }

        $window = (string) $request->query('expiry_window', 'all');
        if ($window === 'expired') {
            $listQuery->whereNotNull('expiry_date')
                ->whereDate('expiry_date', '<', $todayStr)
                ->where('remaining_quantity', '>', 0)
                ->where('status', '!=', 'disposed');
        } elseif (in_array($window, ['10', '30', '90'], true)) {
            $daysAhead = (int) $window;
            $endStr = $today->copy()->addDays($daysAhead)->toDateString();
            $listQuery->whereNotNull('expiry_date')
                ->whereDate('expiry_date', '>=', $todayStr)
                ->whereDate('expiry_date', '<=', $endStr)
                ->where('remaining_quantity', '>', 0)
                ->where('status', '!=', 'disposed');
        } elseif ($window === 'no_expiry') {
            $listQuery->whereNull('expiry_date');
        }

        $perPage = min(150, max(1, (int) $request->query('per_page', 40)));
        $paginated = $listQuery
            ->orderByRaw('CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('expiry_date', 'asc')
            ->orderByDesc('id')
            ->paginate($perPage);

        $items = collect($paginated->items())
            ->map(fn (ProductBatch $b) => $this->formatBatch($b, $today))
            ->values();

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'summary' => [
                'total_active_batches' => $summaryRows->count(),
                'expired_count' => $expiredCount,
                'urgent_10_count' => $urgent10Count,
                'critical_30_count' => $critical30Count,
                'warning_90_count' => $warning90Count,
                'total_remaining_qty' => round($totalRemainingQty, 2),
                'at_risk_value' => round($atRiskValue, 2),
            ],
        ]);
    }

    /**
     * Create a new product batch / lot record.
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
            'product_id' => ['required', 'integer', Rule::exists('products', 'id')->where($tenantScope)],
            'batch_number' => 'nullable|string|max:80',
            'manufacture_date' => 'nullable|date',
            'expiry_date' => 'nullable|date|after_or_equal:manufacture_date',
            'quantity' => 'required|numeric|min:0.01',
            'unit_cost' => 'nullable|numeric|min:0',
            'supplier_name' => 'nullable|string|max:160',
            'notes' => 'nullable|string|max:2000',
            'sync_stock' => 'nullable|boolean',
        ]);

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن إضافة دفعة جديدة على مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $product = Product::findOrFail($validated['product_id']);
            $resolvedTenantId = (int) ($warehouse->tenant_id ?: $tenantId);

            $batchNumber = trim((string) ($validated['batch_number'] ?? ''));
            if ($batchNumber === '') {
                $batchNumber = $this->documentSequence->nextNumber($resolvedTenantId ?: null, 'LOT');
            }

            $duplicate = ProductBatch::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->where('batch_number', $batchNumber)
                ->exists();

            if ($duplicate) {
                return response()->json([
                    'status' => 'error',
                    'message' => "رقم التشغيلة ({$batchNumber}) مسجل مسبقاً لهذا الصنف في نفس المستودع.",
                ], 422);
            }

            $qty = round((float) $validated['quantity'], 2);
            $unitCost = array_key_exists('unit_cost', $validated) && $validated['unit_cost'] !== null
                ? round((float) $validated['unit_cost'], 2)
                : round((float) ($product->purchase_price ?? 0), 2);

            $initialStatus = 'active';
            if (!empty($validated['expiry_date'])) {
                $days = (int) Carbon::today()->diffInDays(Carbon::parse($validated['expiry_date'])->startOfDay(), false);
                if ($days < 0) {
                    $initialStatus = 'expired';
                } elseif ($days <= 30) {
                    $initialStatus = 'near_expiry';
                }
            }

            $batch = ProductBatch::create([
                'tenant_id' => $resolvedTenantId ?: null,
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'batch_number' => $batchNumber,
                'manufacture_date' => $validated['manufacture_date'] ?? null,
                'expiry_date' => $validated['expiry_date'] ?? null,
                'quantity' => $qty,
                'remaining_quantity' => $qty,
                'unit_cost' => $unitCost,
                'supplier_name' => isset($validated['supplier_name']) ? trim((string) $validated['supplier_name']) ?: null : null,
                'status' => $initialStatus,
                'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) ?: null : null,
                'created_by' => $request->user()?->id,
            ]);

            if (filter_var($validated['sync_stock'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                $this->inventoryLedger->applyAdjustment(
                    tenantId: $resolvedTenantId,
                    productId: (int) $product->id,
                    warehouse: $warehouse,
                    targetQuantity: $qty,
                    referenceType: 'batch_receipt',
                    referenceId: (int) $batch->id,
                    notes: "توريد دفعة رقم {$batchNumber}" . ($batch->expiry_date ? " (انتهاء: {$batch->expiry_date->format('Y-m-d')})" : ''),
                    userId: $request->user()?->id,
                    transactionType: 'in',
                    transactionQuantityOverride: $qty,
                    isDelta: true,
                );
            }

            $batch->load([
                'warehouse:id,code,name,status',
                'product:id,name,barcode,unit,price,purchase_price',
                'creator:id,name',
            ]);

            return response()->json([
                'status' => 'success',
                'message' => "تم تسجيل الدُفعة ({$batchNumber}) بنجاح",
                'data' => $this->formatBatch($batch, Carbon::today()),
            ], 201);
        });
    }

    /**
     * Update batch details, expiry date, quarantine status, or remaining count.
     */
    public function update(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_manage_batches')) {
            return $denied;
        }

        $batch = ProductBatch::findOrFail($id);

        if ($batch->status === 'disposed') {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل دفعة تم إعدامها بالكامل كـ هالك.',
            ], 422);
        }

        $validated = $request->validate([
            'manufacture_date' => 'nullable|date',
            'expiry_date' => 'nullable|date',
            'remaining_quantity' => 'nullable|numeric|min:0',
            'unit_cost' => 'nullable|numeric|min:0',
            'supplier_name' => 'nullable|string|max:160',
            'status' => 'nullable|in:active,near_expiry,expired,quarantined,exhausted',
            'notes' => 'nullable|string|max:2000',
        ]);

        $updates = [];
        foreach (['manufacture_date', 'expiry_date', 'unit_cost', 'notes'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updates[$field] = $validated[$field];
            }
        }
        if (array_key_exists('supplier_name', $validated)) {
            $updates['supplier_name'] = $validated['supplier_name'] !== null ? trim((string) $validated['supplier_name']) ?: null : null;
        }
        if (array_key_exists('remaining_quantity', $validated) && $validated['remaining_quantity'] !== null) {
            $updates['remaining_quantity'] = round((float) $validated['remaining_quantity'], 2);
            if ((float) $updates['remaining_quantity'] <= 0.0001) {
                $updates['status'] = 'exhausted';
            }
        }
        if (array_key_exists('status', $validated) && $validated['status'] !== null) {
            $updates['status'] = $validated['status'];
        }

        $batch->update($updates);
        $batch->load([
            'warehouse:id,code,name,status',
            'product:id,name,barcode,unit,price,purchase_price',
            'creator:id,name',
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات الدُفعة بنجاح',
            'data' => $this->formatBatch($batch, Carbon::today()),
        ]);
    }

    /**
     * Delete a batch record (disposed batches are kept for audit trail).
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_manage_batches')) {
            return $denied;
        }

        $batch = ProductBatch::findOrFail($id);

        if ($batch->status === 'disposed') {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف دفعة مرتبطة بسند هالك معتمد للحفاظ على سجل التدقيق.',
            ], 422);
        }

        $batch->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف سجل الدُفعة بنجاح',
        ]);
    }

    /**
     * Atomically dispose (full or partial) a batch into an official DamagedGoods waste voucher,
     * deducting warehouse stock via InventoryLedgerService and posting waste accounting entry.
     */
    public function disposeToWaste(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_record_waste')) {
            return $denied;
        }

        $validated = $request->validate([
            'quantity' => 'nullable|numeric|min:0.01',
            'reason' => 'nullable|in:expired,damaged,lost,other',
            'disposal_status' => 'nullable|in:disposed,written_off',
            'notes' => 'nullable|string|max:1500',
        ]);

        return DB::transaction(function () use ($validated, $request, $id) {
            /** @var ProductBatch $batch */
            $batch = ProductBatch::lockForUpdate()->findOrFail($id);

            if ($batch->status === 'disposed' || (float) $batch->remaining_quantity <= 0.0001) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'هذه الدُفعة منتهية الرصيد أو تم إعدامها مسبقاً.',
                ], 422);
            }

            $warehouse = Warehouse::findOrFail($batch->warehouse_id);
            if ($warehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن تحويل دفعة إلى هالك من مخزن موقوف أو مؤرشف.',
                ], 422);
            }

            $remaining = (float) $batch->remaining_quantity;
            $qty = isset($validated['quantity']) ? round((float) $validated['quantity'], 2) : $remaining;

            if ($qty > $remaining + 0.0001) {
                return response()->json([
                    'status' => 'error',
                    'message' => "الكمية المطلوبة ({$qty}) تتجاوز المتبقي في الدُفعة ({$remaining}).",
                ], 422);
            }

            $tenantId = (int) ($batch->tenant_id ?: $this->resolveTenantId($request));

            // Match InventoryLedgerService lock order: Product first, then WarehouseInventory
            $product = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($batch->product_id)
                ->lockForUpdate()
                ->firstOrFail();

            $inv = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->first();

            $available = $inv ? max(0.0, (float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;
            if ($available + 0.0001 < $qty) {
                return response()->json([
                    'status' => 'error',
                    'message' => "الرصيد المتاح بالمستودع ({$available}) غير كافٍ لخصم ({$qty}) من الدُفعة. يمكنك تسجيل الدُفعة كمعدومة أو تسوية الرصيد أولاً.",
                ], 422);
            }

            $unitCost = (float) ($batch->unit_cost > 0 ? $batch->unit_cost : ($product->purchase_price ?? 0));
            $totalCost = round($qty * $unitCost, 2);
            $reason = (string) ($validated['reason'] ?? 'expired');
            $disposalStatus = (string) ($validated['disposal_status'] ?? 'disposed');
            $voucherNumber = $this->documentSequence->nextNumber($tenantId ?: null, 'DMG');

            $expiryInfo = $batch->expiry_date ? " — تاريخ الانتهاء: {$batch->expiry_date->format('Y-m-d')}" : '';
            $customNotes = isset($validated['notes']) ? trim((string) $validated['notes']) : '';
            $voucherNotes = "إتلاف تلقائي من الدُفعة {$batch->batch_number}{$expiryInfo}"
                . ($customNotes !== '' ? " | {$customNotes}" : '');

            $damagedGood = DamagedGoods::create([
                'tracking_number' => $voucherNumber,
                'voucher_number' => $voucherNumber,
                'voucher_notes' => $voucherNotes,
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'unit_name' => trim((string) ($product->unit ?? '')) ?: 'قطعة',
                'conversion_factor' => 1.0,
                'base_quantity' => $qty,
                'quantity' => $qty,
                'cost_value' => round($unitCost, 2),
                'total_cost' => $totalCost,
                'reason' => $reason,
                'disposal_status' => $disposalStatus,
                'stock_deducted' => true,
                'notes' => $voucherNotes,
                'recorded_by' => $request->user()?->id,
                'disposed_at' => now(),
            ]);

            $this->inventoryLedger->applyAdjustment(
                tenantId: $tenantId,
                productId: (int) $product->id,
                warehouse: $warehouse,
                targetQuantity: -$qty,
                referenceType: 'damaged_goods',
                referenceId: (int) $damagedGood->id,
                notes: "سند هالك تلقائي {$voucherNumber} من دفعة {$batch->batch_number}",
                userId: $request->user()?->id,
                transactionType: 'out',
                transactionQuantityOverride: $qty,
                isDelta: true,
            );

            $entry = $this->wasteAccounting->postWaste($damagedGood, $request->user()?->id);
            if ($entry) {
                $damagedGood->update(['journal_entry_id' => $entry->id]);
            }

            $newRemaining = max(0.0, round($remaining - $qty, 2));
            $batch->remaining_quantity = $newRemaining;
            if ($newRemaining <= 0.0001) {
                $batch->status = 'disposed';
            }
            $batch->notes = trim(($batch->notes ? $batch->notes . "\n" : '') . "سند هالك: {$voucherNumber} (-{$qty})");
            $batch->save();

            $batch->load([
                'warehouse:id,code,name,status',
                'product:id,name,barcode,unit,price,purchase_price',
                'creator:id,name',
            ]);

            return response()->json([
                'status' => 'success',
                'message' => "تم إنشاء سند الهالك ({$voucherNumber}) وخصم {$qty} وحدة من المخزن والدُفعة بنجاح",
                'data' => [
                    'batch' => $this->formatBatch($batch, Carbon::today()),
                    'voucher_number' => $voucherNumber,
                    'damaged_good_id' => $damagedGood->id,
                ],
            ], 201);
        });
    }
}

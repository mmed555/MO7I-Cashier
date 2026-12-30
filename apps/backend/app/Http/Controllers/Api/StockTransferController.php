<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarehouseTransfer;
use App\Models\WarehouseTransferItem;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryAccessService;
use App\Services\Inventory\InventoryLedgerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class StockTransferController extends Controller
{
    public function __construct(
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly DocumentSequenceService $documentSequence,
        private readonly InventoryAccessService $access,
    ) {
    }

    /**
     * List all inter-warehouse transfers.
     */
    public function index(Request $request): JsonResponse
    {
        $baseQuery = WarehouseTransfer::query();

        if ($request->filled('warehouse_id')) {
            $whId = (int) $request->warehouse_id;
            $baseQuery->where(function ($q) use ($whId) {
                $q->where('from_warehouse_id', $whId)
                    ->orWhere('to_warehouse_id', $whId);
            });
        }

        if ($request->filled('from_warehouse_id')) {
            $baseQuery->where('from_warehouse_id', (int) $request->from_warehouse_id);
        }

        if ($request->filled('to_warehouse_id')) {
            $baseQuery->where('to_warehouse_id', (int) $request->to_warehouse_id);
        }

        if ($request->filled('search')) {
            $raw = trim((string) $request->search);
            if ($raw !== '') {
                $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($raw));
                $pattern = "%{$escaped}%";
                $baseQuery->where(function ($q) use ($pattern) {
                    $q->whereRaw("LOWER(COALESCE(transfer_number, '')) LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereHas('fromWarehouse', function ($wq) use ($pattern) {
                            $wq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$pattern])
                                ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ? ESCAPE '!'", [$pattern]);
                        })
                        ->orWhereHas('toWarehouse', function ($wq) use ($pattern) {
                            $wq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$pattern])
                                ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ? ESCAPE '!'", [$pattern]);
                        })
                        ->orWhereHas('items.product', function ($pq) use ($pattern) {
                            $pq->whereRaw("LOWER(COALESCE(name, '')) LIKE ? ESCAPE '!'", [$pattern])
                                ->orWhereRaw("LOWER(COALESCE(barcode, '')) LIKE ? ESCAPE '!'", [$pattern]);
                        });
                });
            }
        }

        $summaryCounts = (clone $baseQuery)
            ->selectRaw(
                "COUNT(*) as total_transfers, "
                . "SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count, "
                . "SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_count, "
                . "SUM(CASE WHEN status = 'received' THEN 1 ELSE 0 END) as received_count, "
                . "SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_count"
            )
            ->first();

        $receivedIdsQuery = (clone $baseQuery)->where('status', 'received')->select('id');
        $totalReceivedUnits = (float) WarehouseTransferItem::whereIn('warehouse_transfer_id', $receivedIdsQuery)
            ->selectRaw('COALESCE(SUM(COALESCE(received_quantity, quantity)), 0) as total')
            ->value('total');

        $listQuery = (clone $baseQuery)->with($this->transferRelations());

        if ($request->filled('status') && $request->status !== 'all') {
            $listQuery->where('status', $request->status);
        }

        $transfers = $listQuery->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $transfers,
            'summary' => [
                'total_transfers' => (int) ($summaryCounts->total_transfers ?? 0),
                'pending_count' => (int) ($summaryCounts->pending_count ?? 0),
                'approved_count' => (int) ($summaryCounts->approved_count ?? 0),
                'received_count' => (int) ($summaryCounts->received_count ?? 0),
                'rejected_count' => (int) ($summaryCounts->rejected_count ?? 0),
                'total_received_units' => round($totalReceivedUnits, 2),
            ],
        ]);
    }

    /**
     * Consistent eager-loading relations for transfer responses.
     */
    private function transferRelations(): array
    {
        return [
            'fromWarehouse:id,code,name,status',
            'toWarehouse:id,code,name,status',
            'items.product:id,name,barcode,unit',
            'creator:id,name',
            'approver:id,name',
            'receiver:id,name',
        ];
    }

    /**
     * Create an inter-warehouse transfer request.
     */
    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_create_transfer')) {
            return $denied;
        }

        $tenantId = (app()->bound('current_tenant_id') && app('current_tenant_id') !== null)
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);

        $tenantScope = fn ($q) => $tenantId !== null
            ? $q->where('tenant_id', $tenantId)
            : $q->whereNull('tenant_id');

        $validated = $request->validate([
            'from_warehouse_id' => [
                'required',
                'integer',
                'different:to_warehouse_id',
                Rule::exists('warehouses', 'id')->where($tenantScope),
            ],
            'to_warehouse_id' => [
                'required',
                'integer',
                Rule::exists('warehouses', 'id')->where($tenantScope),
            ],
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where($tenantScope),
            ],
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.notes' => 'nullable|string',
            'auto_complete' => 'nullable|boolean',
        ]);

        if (filter_var($validated['auto_complete'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            if ($denied = $this->access->authorize($request, 'inventory_approve_transfer')) {
                return $denied;
            }
        }

        return DB::transaction(function () use ($validated, $request, $tenantId) {
            $fromWarehouse = Warehouse::findOrFail($validated['from_warehouse_id']);
            $toWarehouse = Warehouse::findOrFail($validated['to_warehouse_id']);

            if ($fromWarehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'مخزن المصدر غير نشط أو موقوف.',
                ], 422);
            }

            if ($toWarehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'مخزن الوجهة غير نشط أو موقوف.',
                ], 422);
            }

            $tenantId = (int) ($fromWarehouse->tenant_id ?? $tenantId ?? 0);

            // Aggregate quantities per product to avoid double-reserving bypasses
            $requestedByProduct = [];
            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $requestedByProduct[$pid] = ($requestedByProduct[$pid] ?? 0.0) + (float) $item['quantity'];
            }
            ksort($requestedByProduct);

            // Verify stock availability under row locks in ascending product_id order
            $lockedInventories = [];
            foreach ($requestedByProduct as $pid => $totalRequested) {
                $product = Product::lockForUpdate()->findOrFail($pid);
                $inv = WarehouseInventory::where('warehouse_id', $fromWarehouse->id)
                    ->where('product_id', $pid)
                    ->lockForUpdate()
                    ->first();

                $available = $inv ? ((float) $inv->quantity - (float) $inv->reserved_quantity) : 0.0;

                if ($available + 0.0001 < $totalRequested) {
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح للصنف ({$product->name}) في مخزن المصدر غير كافٍ. المتاح: {$available}، المطلوب: {$totalRequested}",
                    ], 422);
                }

                $lockedInventories[$pid] = $inv;
            }

            $transferNumber = $this->documentSequence->nextNumber($tenantId ?: null, 'TRF');

            $transfer = WarehouseTransfer::create([
                'transfer_number' => $transferNumber,
                'from_warehouse_id' => $fromWarehouse->id,
                'to_warehouse_id' => $toWarehouse->id,
                'status' => 'pending',
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()?->id,
            ]);

            $autoComplete = filter_var($validated['auto_complete'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $userId = $request->user()?->id;

            // Save items and reserve quantity
            $createdItems = [];
            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $requested = (float) $item['quantity'];

                $createdItems[] = WarehouseTransferItem::create([
                    'warehouse_transfer_id' => $transfer->id,
                    'product_id' => $pid,
                    'quantity' => $requested,
                    'notes' => $item['notes'] ?? null,
                ]);
            }

            foreach ($requestedByProduct as $pid => $totalRequested) {
                $inv = $lockedInventories[$pid] ?? null;
                if ($inv) {
                    $inv->reserved_quantity = round((float) $inv->reserved_quantity + $totalRequested, 4);
                    $inv->save();
                }
            }

            if ($autoComplete) {
                $now = now();
                foreach ($createdItems as $transferItem) {
                    $qty = (float) $transferItem->quantity;
                    $transferItem->received_quantity = $qty;
                    $transferItem->save();

                    $this->inventoryLedger->applyTransfer(
                        tenantId: $tenantId,
                        productId: (int) $transferItem->product_id,
                        fromWarehouse: $fromWarehouse,
                        toWarehouse: $toWarehouse,
                        receivedQuantity: $qty,
                        reservedToRelease: $qty,
                        transferId: (int) $transfer->id,
                        userId: $userId,
                        outNotes: 'تحويل فوري منصرف إلى ' . $toWarehouse->name,
                        inNotes: 'استلام فوري وارد من ' . $fromWarehouse->name,
                    );
                }

                $transfer->update([
                    'status' => 'received',
                    'approved_by' => $userId,
                    'approved_at' => $now,
                    'received_by' => $userId,
                    'received_at' => $now,
                ]);

                return response()->json([
                    'status' => 'success',
                    'message' => 'تم إنشاء التحويل واعتماده واستلامه فوراً ونقل الأرصدة بين المخزنين بنجاح',
                    'data' => $transfer->fresh([
                        'fromWarehouse:id,code,name',
                        'toWarehouse:id,code,name',
                        'items.product:id,name,barcode,unit',
                        'approver:id,name',
                        'receiver:id,name',
                    ]),
                ], 201);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم إنشاء طلب التحويل بنجاح، وهو قيد انتظار الموافقة',
                'data' => $transfer->load([
                    'fromWarehouse:id,code,name',
                    'toWarehouse:id,code,name',
                    'items.product:id,name,barcode,unit',
                ]),
            ], 201);
        });
    }

    /**
     * Show a transfer request.
     */
    public function show($id): JsonResponse
    {
        $transfer = WarehouseTransfer::with([
            'fromWarehouse:id,code,name',
            'toWarehouse:id,code,name',
            'items.product:id,name,barcode,unit',
            'creator:id,name',
            'approver:id,name',
            'receiver:id,name',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $transfer,
        ]);
    }

    /**
     * Approve a pending transfer request.
     */
    public function approve(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_approve_transfer')) {
            return $denied;
        }

        return DB::transaction(function () use ($request, $id) {
            $transfer = WarehouseTransfer::lockForUpdate()->findOrFail($id);

            if ($transfer->status !== 'pending') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن اعتماد هذا التحويل لأنه ليس في حالة الانتظار.',
                ], 422);
            }

            $transfer->update([
                'status' => 'approved',
                'approved_by' => $request->user()?->id,
                'approved_at' => now(),
            ]);

            DB::afterCommit(static function () use ($transfer): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('stock_transfer_updated', [
                        'tenant_id' => $transfer->tenant_id ? (int) $transfer->tenant_id : null,
                        'vars' => [
                            'transfer_no' => (string) ($transfer->transfer_number ?: $transfer->id),
                            'status' => 'تم الاعتماد',
                        ],
                        'href' => '/admin/inventory/transfers',
                        'dedupe_key' => "stock_transfer:{$transfer->id}:approved",
                    ]);
                } catch (\Throwable) {
                    // Never fail transfer approval due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => 'تمت الموافقة على طلب التحويل، والطلب جاهز للاستلام بالمخزن الوجهة.',
                'data' => $transfer->fresh($this->transferRelations()),
            ]);
        });
    }

    /**
     * Receive an approved transfer and move stock balances atomically.
     * Strictly requires `approved` status and validates partial receipt bounds.
     */
    public function receive(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_approve_transfer')) {
            return $denied;
        }

        $transferId = (int) $id;
        $validated = $request->validate([
            'items' => 'nullable|array',
            'items.*.item_id' => [
                'required_with:items',
                'integer',
                Rule::exists('warehouse_transfer_items', 'id')->where(
                    fn ($q) => $q->where('warehouse_transfer_id', $transferId)
                ),
            ],
            'items.*.received_quantity' => 'required_with:items|numeric|min:0',
        ]);

        return DB::transaction(function () use ($validated, $request, $transferId) {
            $transfer = WarehouseTransfer::with(['items', 'fromWarehouse', 'toWarehouse'])
                ->lockForUpdate()
                ->findOrFail($transferId);

            if ($transfer->status !== 'approved') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TRANSFER_NOT_APPROVED',
                    'message' => 'لا يمكن استلام هذا التحويل إلا بعد اعتماده من الإدارة.',
                ], 422);
            }

            if (!$transfer->fromWarehouse || $transfer->fromWarehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن إتمام الاستلام لأن مخزن المصدر غير نشط أو موقوف.',
                ], 422);
            }

            if (!$transfer->toWarehouse || $transfer->toWarehouse->status !== 'active') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن إتمام الاستلام لأن مخزن الوجهة غير نشط أو موقوف.',
                ], 422);
            }

            $receivedItemsInput = collect($validated['items'] ?? [])->keyBy('item_id');

            // Validate partial/full received quantities never exceed requested quantity
            foreach ($transfer->items as $item) {
                if (isset($receivedItemsInput[$item->id])) {
                    $receivedQty = (float) $receivedItemsInput[$item->id]['received_quantity'];
                    if ($receivedQty > (float) $item->quantity + 0.0001) {
                        return response()->json([
                            'status' => 'error',
                            'code' => 'RECEIVED_EXCEEDS_REQUESTED',
                            'message' => "الكمية المستلمة ({$receivedQty}) تتجاوز الكمية المطلوبة ({$item->quantity}) في إذن التحويل.",
                        ], 422);
                    }
                }
            }

            $tenantId = (int) ($transfer->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));

            // Process in ascending product_id order to prevent deadlocks with concurrent movements
            $orderedItems = $transfer->items->sortBy('product_id')->values();
            foreach ($orderedItems as $item) {
                $requestedQty = (float) $item->quantity;
                $receivedQty = isset($receivedItemsInput[$item->id])
                    ? (float) $receivedItemsInput[$item->id]['received_quantity']
                    : $requestedQty;

                $item->received_quantity = $receivedQty;
                $item->save();

                $partialNote = $receivedQty + 0.0001 < $requestedQty
                    ? " (استلام جزئي: {$receivedQty} من {$requestedQty})"
                    : '';

                $this->inventoryLedger->applyTransfer(
                    tenantId: $tenantId,
                    productId: (int) $item->product_id,
                    fromWarehouse: $transfer->fromWarehouse,
                    toWarehouse: $transfer->toWarehouse,
                    receivedQuantity: $receivedQty,
                    reservedToRelease: $requestedQty,
                    transferId: (int) $transfer->id,
                    userId: $request->user()?->id,
                    outNotes: 'تحويل منصرف إلى ' . $transfer->toWarehouse->name . $partialNote,
                    inNotes: 'استلام وارد من ' . $transfer->fromWarehouse->name . $partialNote,
                );
            }

            $transfer->update([
                'status' => 'received',
                'received_by' => $request->user()?->id,
                'received_at' => now(),
            ]);

            DB::afterCommit(static function () use ($transfer): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('stock_transfer_updated', [
                        'tenant_id' => $transfer->tenant_id ? (int) $transfer->tenant_id : null,
                        'vars' => [
                            'transfer_no' => (string) ($transfer->transfer_number ?: $transfer->id),
                            'status' => 'تم الاستلام',
                        ],
                        'href' => '/admin/inventory/transfers',
                        'dedupe_key' => "stock_transfer:{$transfer->id}:received",
                    ]);
                } catch (\Throwable) {
                    // Never fail transfer receive due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => 'تم استلام التحويل وترحيل حركة المخزون بين المخزنين بنجاح',
                'data' => $transfer->fresh($this->transferRelations()),
            ]);
        });
    }

    /**
     * Reject a transfer request and release reserved stock under row locks.
     */
    public function reject(Request $request, $id): JsonResponse
    {
        if ($denied = $this->access->authorize($request, 'inventory_approve_transfer')) {
            return $denied;
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($validated, $id) {
            $transfer = WarehouseTransfer::with('items')->lockForUpdate()->findOrFail($id);

            if (!in_array($transfer->status, ['pending', 'approved'], true)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'لا يمكن رفض هذا التحويل لأنه مكتمل أو مرفوض مسبقاً.',
                ], 422);
            }

            // Lock in ascending product_id order to prevent deadlocks
            $orderedItems = $transfer->items->sortBy('product_id')->values();
            foreach ($orderedItems as $item) {
                $fromInv = WarehouseInventory::where('warehouse_id', $transfer->from_warehouse_id)
                    ->where('product_id', $item->product_id)
                    ->lockForUpdate()
                    ->first();

                if ($fromInv) {
                    $fromInv->reserved_quantity = max(0.0, round((float) $fromInv->reserved_quantity - (float) $item->quantity, 4));
                    $fromInv->save();
                }
            }

            $reason = !empty($validated['reason']) ? " (سبب الرفض: {$validated['reason']})" : '';

            $transfer->update([
                'status' => 'rejected',
                'notes' => ($transfer->notes ? $transfer->notes . ' | ' : '') . 'تم رفض التحويل' . $reason,
            ]);

            DB::afterCommit(static function () use ($transfer): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('stock_transfer_updated', [
                        'tenant_id' => $transfer->tenant_id ? (int) $transfer->tenant_id : null,
                        'vars' => [
                            'transfer_no' => (string) ($transfer->transfer_number ?: $transfer->id),
                            'status' => 'مرفوض',
                        ],
                        'href' => '/admin/inventory/transfers',
                        'dedupe_key' => "stock_transfer:{$transfer->id}:rejected",
                    ]);
                } catch (\Throwable) {
                    // Never fail transfer reject due to notification errors.
                }
            });

            return response()->json([
                'status' => 'success',
                'message' => 'تم رفض طلب التحويل وإلغاء حجز الكميات من المخزن المصدر بنجاح',
                'data' => $transfer->fresh($this->transferRelations()),
            ]);
        });
    }
}

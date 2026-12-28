<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarehouseTransfer;
use App\Models\WarehouseTransferItem;
use App\Services\Inventory\DocumentSequenceService;
use App\Services\Inventory\InventoryLedgerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockTransferController extends Controller
{
    public function __construct(
        private readonly InventoryLedgerService $inventoryLedger,
        private readonly DocumentSequenceService $documentSequence,
    ) {
    }

    /**
     * List all inter-warehouse transfers.
     */
    public function index(Request $request): JsonResponse
    {
        $query = WarehouseTransfer::with([
            'fromWarehouse:id,code,name',
            'toWarehouse:id,code,name',
            'items.product:id,name,barcode,unit',
            'creator:id,name',
            'approver:id,name',
            'receiver:id,name',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('from_warehouse_id')) {
            $query->where('from_warehouse_id', $request->from_warehouse_id);
        }

        if ($request->filled('to_warehouse_id')) {
            $query->where('to_warehouse_id', $request->to_warehouse_id);
        }

        $transfers = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $transfers,
        ]);
    }

    /**
     * Create an inter-warehouse transfer request.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_warehouse_id' => 'required|integer|exists:warehouses,id|different:to_warehouse_id',
            'to_warehouse_id' => 'required|integer|exists:warehouses,id',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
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

            $tenantId = (int) ($fromWarehouse->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));

            // Aggregate quantities per product to avoid double-reserving bypasses
            $requestedByProduct = [];
            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $requestedByProduct[$pid] = ($requestedByProduct[$pid] ?? 0.0) + (float) $item['quantity'];
            }

            // Verify stock availability under row locks
            $lockedInventories = [];
            foreach ($requestedByProduct as $pid => $totalRequested) {
                $product = Product::findOrFail($pid);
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

            // Save items and reserve quantity
            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $requested = (float) $item['quantity'];

                WarehouseTransferItem::create([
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

            return response()->json([
                'status' => 'success',
                'message' => 'تمت الموافقة على طلب التحويل، والطلب جاهز للاستلام بالمخزن الوجهة.',
                'data' => $transfer->fresh(['fromWarehouse', 'toWarehouse', 'items.product', 'approver']),
            ]);
        });
    }

    /**
     * Receive an approved transfer and move stock balances atomically.
     * Strictly requires `approved` status and validates partial receipt bounds.
     */
    public function receive(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'items' => 'nullable|array',
            'items.*.item_id' => 'required_with:items|integer|exists:warehouse_transfer_items,id',
            'items.*.received_quantity' => 'required_with:items|numeric|min:0',
        ]);

        return DB::transaction(function () use ($validated, $request, $id) {
            $transfer = WarehouseTransfer::with(['items', 'fromWarehouse', 'toWarehouse'])
                ->lockForUpdate()
                ->findOrFail($id);

            if ($transfer->status !== 'approved') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TRANSFER_NOT_APPROVED',
                    'message' => 'لا يمكن استلام هذا التحويل إلا بعد اعتماده من الإدارة.',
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

            foreach ($transfer->items as $item) {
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

            return response()->json([
                'status' => 'success',
                'message' => 'تم استلام التحويل وترحيل حركة المخزون بين المخزنين بنجاح',
                'data' => $transfer->fresh(['fromWarehouse', 'toWarehouse', 'items.product', 'receiver']),
            ]);
        });
    }

    /**
     * Reject a transfer request and release reserved stock under row locks.
     */
    public function reject(Request $request, $id): JsonResponse
    {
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

            foreach ($transfer->items as $item) {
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

            return response()->json([
                'status' => 'success',
                'message' => 'تم رفض طلب التحويل وإلغاء حجز الكميات من المخزن المصدر بنجاح',
                'data' => $transfer->fresh(['fromWarehouse', 'toWarehouse', 'items.product']),
            ]);
        });
    }
}

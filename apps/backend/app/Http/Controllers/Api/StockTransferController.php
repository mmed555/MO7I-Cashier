<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarehouseTransfer;
use App\Models\WarehouseTransferItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockTransferController extends Controller
{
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

            // Verify stock availability and reserve
            foreach ($validated['items'] as $item) {
                $inv = WarehouseInventory::where('warehouse_id', $fromWarehouse->id)
                    ->where('product_id', $item['product_id'])
                    ->first();

                $available = $inv ? ((float) $inv->quantity - (float) $inv->reserved_quantity) : 0;
                $requested = (float) $item['quantity'];

                if ($available < $requested) {
                    $product = Product::find($item['product_id']);
                    return response()->json([
                        'status' => 'error',
                        'message' => "الرصيد المتاح للصنف ({$product->name}) في مخزن المصدر غير كافٍ. المتاح: {$available}، المطلوب: {$requested}",
                    ], 422);
                }
            }

            // Generate unique transfer number
            $today = date('Ymd');
            $count = WarehouseTransfer::whereDate('created_at', today())->count() + 1;
            $transferNumber = 'TRF-' . $today . '-' . str_pad((string) $count, 4, '0', STR_PAD_LEFT);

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
                $requested = (float) $item['quantity'];

                WarehouseTransferItem::create([
                    'warehouse_transfer_id' => $transfer->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $requested,
                    'notes' => $item['notes'] ?? null,
                ]);

                // Reserve in source warehouse
                $inv = WarehouseInventory::where('warehouse_id', $fromWarehouse->id)
                    ->where('product_id', $item['product_id'])
                    ->first();

                if ($inv) {
                    $inv->reserved_quantity = (float) $inv->reserved_quantity + $requested;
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
        $transfer = WarehouseTransfer::findOrFail($id);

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
    }

    /**
     * Receive an approved transfer and move stock balances.
     */
    public function receive(Request $request, $id): JsonResponse
    {
        $transfer = WarehouseTransfer::with('items')->findOrFail($id);

        if (!in_array($transfer->status, ['approved', 'pending'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن استلام هذا التحويل لأنه ليس معتمداً أو قيد التنفيذ.',
            ], 422);
        }

        $validated = $request->validate([
            'items' => 'nullable|array',
            'items.*.item_id' => 'required_with:items|integer|exists:warehouse_transfer_items,id',
            'items.*.received_quantity' => 'required_with:items|numeric|min:0',
        ]);

        return DB::transaction(function () use ($transfer, $validated, $request) {
            $receivedItemsInput = collect($validated['items'] ?? [])->keyBy('item_id');

            foreach ($transfer->items as $item) {
                $receivedQty = isset($receivedItemsInput[$item->id])
                    ? (float) $receivedItemsInput[$item->id]['received_quantity']
                    : (float) $item->quantity;

                $item->received_quantity = $receivedQty;
                $item->save();

                // 1. Deduct from source warehouse inventory & release reserved
                $fromInv = WarehouseInventory::where('warehouse_id', $transfer->from_warehouse_id)
                    ->where('product_id', $item->product_id)
                    ->first();

                if ($fromInv) {
                    $newFromQty = max(0, (float) $fromInv->quantity - $receivedQty);
                    $newFromReserved = max(0, (float) $fromInv->reserved_quantity - (float) $item->quantity);
                    $fromInv->quantity = $newFromQty;
                    $fromInv->reserved_quantity = $newFromReserved;
                    $fromInv->save();

                    StockTransaction::create([
                        'warehouse_id' => $transfer->from_warehouse_id,
                        'product_id' => $item->product_id,
                        'type' => 'out',
                        'quantity' => $receivedQty,
                        'balance_after' => $newFromQty,
                        'reference_type' => 'warehouse_transfer',
                        'reference_id' => $transfer->id,
                        'notes' => 'تحويل منصرف إلى ' . $transfer->toWarehouse->name,
                        'created_by' => $request->user()?->id,
                    ]);
                }

                // 2. Add to destination warehouse inventory
                $toInv = WarehouseInventory::firstOrNew([
                    'warehouse_id' => $transfer->to_warehouse_id,
                    'product_id' => $item->product_id,
                ]);

                $newToQty = (float) ($toInv->quantity ?? 0) + $receivedQty;
                $toInv->quantity = $newToQty;
                $toInv->save();

                StockTransaction::create([
                    'warehouse_id' => $transfer->to_warehouse_id,
                    'product_id' => $item->product_id,
                    'type' => 'in',
                    'quantity' => $receivedQty,
                    'balance_after' => $newToQty,
                    'reference_type' => 'warehouse_transfer',
                    'reference_id' => $transfer->id,
                    'notes' => 'استلام وارد من ' . $transfer->fromWarehouse->name,
                    'created_by' => $request->user()?->id,
                ]);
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
     * Reject a transfer request and release reserved stock.
     */
    public function reject(Request $request, $id): JsonResponse
    {
        $transfer = WarehouseTransfer::with('items')->findOrFail($id);

        if (!in_array($transfer->status, ['pending', 'approved'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن رفض هذا التحويل لأنه مكتمل أو مرفوض مسبقاً.',
            ], 422);
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($transfer, $validated) {
            // Release reserved stock in source warehouse
            foreach ($transfer->items as $item) {
                $fromInv = WarehouseInventory::where('warehouse_id', $transfer->from_warehouse_id)
                    ->where('product_id', $item->product_id)
                    ->first();

                if ($fromInv) {
                    $fromInv->reserved_quantity = max(0, (float) $fromInv->reserved_quantity - (float) $item->quantity);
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

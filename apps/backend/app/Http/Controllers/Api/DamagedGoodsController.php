<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DamagedGoodsController extends Controller
{
    /**
     * List all damaged & expired goods records.
     */
    public function index(Request $request): JsonResponse
    {
        $query = DamagedGoods::with([
            'warehouse:id,code,name',
            'product:id,name,barcode,price,purchase_price,unit',
            'recorder:id,name',
        ]);

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('reason')) {
            $query->where('reason', $request->reason);
        }

        if ($request->filled('disposal_status')) {
            $query->where('disposal_status', $request->disposal_status);
        }

        $items = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $items,
        ]);
    }

    /**
     * Record a damaged or expired goods entry with automatic stock decrement.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'warehouse_id' => 'required|integer|exists:warehouses,id',
            'product_id' => 'required|integer|exists:products,id',
            'quantity' => 'required|numeric|min:0.01',
            'cost_value' => 'nullable|numeric|min:0',
            'reason' => 'required|in:damaged,expired,lost,other',
            'disposal_status' => 'nullable|in:pending,disposed,repaired,written_off',
            'notes' => 'nullable|string',
            'image_url' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            $product = Product::findOrFail($validated['product_id']);

            $qty = (float) $validated['quantity'];

            // Find current warehouse inventory
            $inv = WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->first();

            $currentQty = $inv ? (float) $inv->quantity : 0.00;
            if ($currentQty < $qty) {
                return response()->json([
                    'status' => 'error',
                    'message' => "الرصيد المتاح بالمخزن للصنف ({$product->name}) غير كافٍ. المتاح: {$currentQty}، المطلوب إتلافه: {$qty}",
                ], 422);
            }

            // Determine unit cost
            $unitCost = isset($validated['cost_value']) && $validated['cost_value'] > 0
                ? (float) $validated['cost_value']
                : (float) ($product->purchase_price ?? $product->price ?? 0);

            $totalCost = round($qty * $unitCost, 2);

            // Generate tracking number
            $today = date('Ymd');
            $count = DamagedGoods::whereDate('created_at', today())->count() + 1;
            $trackingNumber = 'DMG-' . $today . '-' . str_pad((string) $count, 4, '0', STR_PAD_LEFT);

            $disposalStatus = $validated['disposal_status'] ?? 'disposed';

            $damagedGood = DamagedGoods::create([
                'tracking_number' => $trackingNumber,
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'quantity' => $qty,
                'cost_value' => $unitCost,
                'total_cost' => $totalCost,
                'reason' => $validated['reason'],
                'disposal_status' => $disposalStatus,
                'notes' => $validated['notes'] ?? null,
                'image_url' => $validated['image_url'] ?? null,
                'recorded_by' => $request->user()?->id,
                'disposed_at' => $disposalStatus === 'disposed' ? now() : null,
            ]);

            // Deduct stock from warehouse inventory
            $newQty = max(0, $currentQty - $qty);
            $inv->quantity = $newQty;
            $inv->save();

            // Record stock transaction
            StockTransaction::create([
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'type' => 'out',
                'quantity' => $qty,
                'balance_after' => $newQty,
                'reference_type' => 'damaged_goods',
                'reference_id' => $damagedGood->id,
                'notes' => "إثبات بضاعة تالفة/هالكة ({$validated['reason']}): {$trackingNumber}",
                'created_by' => $request->user()?->id,
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم تسجيل البضاعة التالفة وخصم الكمية من المخزون بنجاح',
                'data' => $damagedGood->load([
                    'warehouse:id,code,name',
                    'product:id,name,barcode,price,unit',
                    'recorder:id,name',
                ]),
            ], 201);
        });
    }

    /**
     * Show damaged goods record.
     */
    public function show($id): JsonResponse
    {
        $damagedGood = DamagedGoods::with([
            'warehouse:id,code,name',
            'product:id,name,barcode,price,unit',
            'recorder:id,name',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $damagedGood,
        ]);
    }

    /**
     * Update disposal status.
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $damagedGood = DamagedGoods::findOrFail($id);

        $validated = $request->validate([
            'disposal_status' => 'required|in:pending,disposed,repaired,written_off',
            'notes' => 'nullable|string',
        ]);

        $updates = [
            'disposal_status' => $validated['disposal_status'],
        ];

        if (isset($validated['notes'])) {
            $updates['notes'] = $validated['notes'];
        }

        if ($validated['disposal_status'] === 'disposed' && !$damagedGood->disposed_at) {
            $updates['disposed_at'] = now();
        }

        $damagedGood->update($updates);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث حالة التخلص بنجاح',
            'data' => $damagedGood->fresh(['warehouse', 'product', 'recorder']),
        ]);
    }

    /**
     * Waste statistics and financial loss summary.
     */
    public function stats(Request $request): JsonResponse
    {
        $query = DamagedGoods::query();

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        $items = $query->get();

        $totalCount = $items->count();
        $totalLoss = $items->sum('total_cost');
        $totalQuantity = $items->sum('quantity');

        $byReason = [
            'damaged' => [
                'count' => $items->where('reason', 'damaged')->count(),
                'loss' => $items->where('reason', 'damaged')->sum('total_cost'),
            ],
            'expired' => [
                'count' => $items->where('reason', 'expired')->count(),
                'loss' => $items->where('reason', 'expired')->sum('total_cost'),
            ],
            'lost' => [
                'count' => $items->where('reason', 'lost')->count(),
                'loss' => $items->where('reason', 'lost')->sum('total_cost'),
            ],
            'other' => [
                'count' => $items->where('reason', 'other')->count(),
                'loss' => $items->where('reason', 'other')->sum('total_cost'),
            ],
        ];

        return response()->json([
            'status' => 'success',
            'data' => [
                'total_records' => $totalCount,
                'total_financial_loss' => round($totalLoss, 2),
                'total_units_lost' => round($totalQuantity, 2),
                'by_reason' => $byReason,
            ],
        ]);
    }
}

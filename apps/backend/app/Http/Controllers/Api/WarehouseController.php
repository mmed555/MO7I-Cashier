<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\QuotaGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class WarehouseController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
        private readonly InventoryLedgerService $inventoryLedger,
    ) {
    }

    /**
     * List all warehouses for the tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Warehouse::with(['keeper:id,name,email'])
            ->withCount(['inventory'])
            ->withSum('inventory as total_stock', 'quantity');

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('address', 'like', "%{$search}%");
            });
        }

        $warehouses = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $warehouses,
        ]);
    }

    /**
     * Create a new warehouse.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:50',
            'keeper_id' => 'nullable|integer|exists:users,id',
            'branch_id' => 'nullable|integer',
            'status' => 'nullable|in:active,suspended,archived',
            'notes' => 'nullable|string',
        ]);

        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);
        $this->quotaGuard->ensureWithinLimit($tenantId, 'warehouses');

        if (empty($validated['code'])) {
            $count = Warehouse::count() + 1;
            $validated['code'] = 'WH-' . str_pad((string) $count, 3, '0', STR_PAD_LEFT);
        }

        $warehouse = Warehouse::create($validated);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء المخزن بنجاح',
            'data' => $warehouse->load('keeper:id,name,email'),
        ], 201);
    }

    /**
     * Show a warehouse.
     */
    public function show($id): JsonResponse
    {
        $warehouse = Warehouse::with(['keeper:id,name,email', 'inventory.product'])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $warehouse,
        ]);
    }

    /**
     * Update a warehouse.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $warehouse = Warehouse::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'sometimes|required|string|max:50',
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:50',
            'keeper_id' => 'nullable|integer|exists:users,id',
            'branch_id' => 'nullable|integer',
            'status' => 'nullable|in:active,suspended,archived',
            'notes' => 'nullable|string',
        ]);

        // Safety rule: cannot suspend/archive warehouse with positive stock
        if (isset($validated['status']) && in_array($validated['status'], ['suspended', 'archived'])) {
            $positiveStock = WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('quantity', '>', 0)
                ->exists();

            if ($positiveStock) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                    'message' => 'لا يمكن إيقاف أو أرشفة المخزن طالما يحتوي على أرصدة بضاعة موجبة. يرجى نقل أو تسوية المخزون أولاً.',
                ], 422);
            }
        }

        try {
            $warehouse->update($validated);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'status' => 'error',
                'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات المخزن بنجاح',
            'data' => $warehouse->load('keeper:id,name,email'),
        ]);
    }

    /**
     * Delete a warehouse.
     */
    public function destroy($id): JsonResponse
    {
        $warehouse = Warehouse::findOrFail($id);

        $positiveStock = WarehouseInventory::where('warehouse_id', $warehouse->id)
            ->where('quantity', '>', 0)
            ->exists();

        if ($positiveStock) {
            return response()->json([
                'status' => 'error',
                'code' => 'WAREHOUSE_HAS_POSITIVE_STOCK',
                'message' => 'لا يمكن حذف المخزن لوجود أرصدة بضاعة مسجلة فيه.',
            ], 422);
        }

        $warehouse->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف المخزن بنجاح',
        ]);
    }

    /**
     * List stock items in a specific warehouse.
     */
    public function stock(Request $request, $id): JsonResponse
    {
        $warehouse = Warehouse::findOrFail($id);

        $query = WarehouseInventory::with('product')
            ->where('warehouse_id', $warehouse->id);

        if ($request->filled('search')) {
            $search = $request->search;
            $query->whereHas('product', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('barcode', 'like', "%{$search}%");
            });
        }

        $items = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $items,
        ]);
    }

    /**
     * List all warehouse inventory items across all warehouses.
     */
    public function allStock(Request $request): JsonResponse
    {
        $query = WarehouseInventory::with(['warehouse:id,code,name', 'product:id,name,barcode,price,min_stock_level,unit']);

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->whereHas('product', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('barcode', 'like', "%{$search}%");
            });
        }

        $stock = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $stock,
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
            $query->where('product_id', $request->product_id);
        }

        $transactions = $query->latest('id')->limit(100)->get();

        return response()->json([
            'status' => 'success',
            'data' => $transactions,
        ]);
    }

    /**
     * All stock transactions across warehouses.
     */
    public function allTransactions(Request $request): JsonResponse
    {
        $query = StockTransaction::with(['warehouse:id,code,name', 'product:id,name,barcode', 'creator:id,name']);

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        $transactions = $query->latest('id')->limit(150)->get();

        return response()->json([
            'status' => 'success',
            'data' => $transactions,
        ]);
    }

    /**
     * Manual stock adjustment voucher (In/Out/Adjust) routed through InventoryLedgerService.
     */
    public function adjustStock(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'warehouse_id' => 'required|integer|exists:warehouses,id',
            'product_id' => 'required|integer|exists:products,id',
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

        return DB::transaction(function () use ($validated, $request) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            $tenantId = (int) ($warehouse->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));
            $qty = (float) $validated['quantity'];

            $inventory = WarehouseInventory::where('warehouse_id', $warehouse->id)
                ->where('product_id', $validated['product_id'])
                ->lockForUpdate()
                ->first();

            $currentQty = (float) ($inventory->quantity ?? 0);

            if ($validated['type'] === 'out' && $currentQty + 0.0001 < $qty) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'الرصيد المتاح في المخزن غير كافٍ لإتمام عملية الصرف.',
                ], 422);
            }

            $isDelta = in_array($validated['type'], ['in', 'out'], true);
            $targetOrDelta = $validated['type'] === 'in'
                ? $qty
                : ($validated['type'] === 'out' ? -$qty : $qty);

            $result = $this->inventoryLedger->applyAdjustment(
                tenantId: $tenantId,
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
                    'inventory' => $result['inventory']->load('product'),
                    'transaction' => $result['transaction'],
                ],
            ]);
        });
    }

    /**
     * Low stock shortage alerts across warehouses.
     */
    public function shortageAlerts(Request $request): JsonResponse
    {
        // Find inventory where quantity <= products.min_stock_level
        $query = WarehouseInventory::with(['warehouse:id,code,name', 'product:id,name,barcode,min_stock_level,unit,price'])
            ->join('products', 'warehouse_inventory.product_id', '=', 'products.id')
            ->whereNotNull('products.min_stock_level')
            ->where('products.min_stock_level', '>', 0)
            ->whereColumn('warehouse_inventory.quantity', '<=', 'products.min_stock_level')
            ->select('warehouse_inventory.*');

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_inventory.warehouse_id', $request->warehouse_id);
        }

        $items = $query->get()->map(function ($inv) {
            $minLevel = (float) ($inv->product->min_stock_level ?? 0);
            $currentQty = (float) $inv->quantity;
            $shortage = max(0, $minLevel - $currentQty);

            return [
                'id' => $inv->id,
                'warehouse' => $inv->warehouse,
                'product' => $inv->product,
                'current_stock' => $currentQty,
                'reserved_stock' => (float) $inv->reserved_quantity,
                'available_stock' => max(0, $currentQty - (float) $inv->reserved_quantity),
                'min_stock_level' => $minLevel,
                'shortage_quantity' => $shortage,
                'reorder_urgency' => $currentQty <= 0 ? 'critical' : ($currentQty <= ($minLevel / 2) ? 'high' : 'medium'),
            ];
        });

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'summary' => [
                'total_alerts' => $items->count(),
                'critical_count' => $items->where('reorder_urgency', 'critical')->count(),
                'high_count' => $items->where('reorder_urgency', 'high')->count(),
            ],
        ]);
    }
}

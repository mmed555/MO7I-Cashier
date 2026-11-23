<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockAuditController extends Controller
{
    /**
     * List all stock audits.
     */
    public function index(Request $request): JsonResponse
    {
        $query = StockAudit::with(['warehouse:id,code,name', 'auditor:id,name']);

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        $audits = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $audits,
        ]);
    }

    /**
     * Start a new physical stock audit.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'warehouse_id' => 'required|integer|exists:warehouses,id',
            'type' => 'nullable|in:blind,guided',
            'notes' => 'nullable|string',
            'product_ids' => 'nullable|array',
            'product_ids.*' => 'integer|exists:products,id',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);
            $type = $validated['type'] ?? 'guided';

            $today = date('Ymd');
            $count = StockAudit::whereDate('created_at', today())->count() + 1;
            $auditNumber = 'AUD-' . $today . '-' . str_pad((string) $count, 4, '0', STR_PAD_LEFT);

            $audit = StockAudit::create([
                'audit_number' => $auditNumber,
                'warehouse_id' => $warehouse->id,
                'type' => $type,
                'status' => 'in_progress',
                'notes' => $validated['notes'] ?? null,
                'auditor_id' => $request->user()?->id,
            ]);

            // Query items to populate
            $invQuery = WarehouseInventory::where('warehouse_id', $warehouse->id);
            if (!empty($validated['product_ids'])) {
                $invQuery->whereIn('product_id', $validated['product_ids']);
            }
            $inventories = $invQuery->get();

            // If no inventory exists yet but product_ids given, create entries
            if (!empty($validated['product_ids'])) {
                $existingProductIds = $inventories->pluck('product_id')->toArray();
                $missingProductIds = array_diff($validated['product_ids'], $existingProductIds);
                foreach ($missingProductIds as $missingId) {
                    $inv = WarehouseInventory::create([
                        'warehouse_id' => $warehouse->id,
                        'product_id' => $missingId,
                        'quantity' => 0.00,
                    ]);
                    $inventories->push($inv);
                }
            }

            foreach ($inventories as $inv) {
                $systemQty = (float) $inv->quantity;
                // For blind count, default counted is 0. For guided, default counted is system quantity.
                $countedQty = ($type === 'guided') ? $systemQty : 0.00;
                $variance = $countedQty - $systemQty;

                StockAuditItem::create([
                    'stock_audit_id' => $audit->id,
                    'product_id' => $inv->product_id,
                    'system_quantity' => $systemQty,
                    'counted_quantity' => $countedQty,
                    'variance' => $variance,
                ]);
            }

            $audit->update([
                'counted_items' => $inventories->count(),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم بدء جلسة الجرد المخزني بنجاح',
                'data' => $audit->load(['warehouse:id,code,name', 'items.product:id,name,barcode,unit', 'auditor:id,name']),
            ], 201);
        });
    }

    /**
     * Show audit details.
     */
    public function show($id): JsonResponse
    {
        $audit = StockAudit::with([
            'warehouse:id,code,name',
            'auditor:id,name',
            'items.product:id,name,barcode,price,unit',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $audit,
        ]);
    }

    /**
     * Record or update counted items.
     */
    public function updateItems(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::with('items')->findOrFail($id);

        if ($audit->status === 'completed') {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل بنود جلسة جرد مكتملة ومعتمدة.',
            ], 422);
        }

        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.counted_quantity' => 'required|numeric|min:0',
            'items.*.notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($audit, $validated) {
            $totalVariance = 0.00;

            foreach ($validated['items'] as $inputItem) {
                $auditItem = StockAuditItem::firstOrNew([
                    'stock_audit_id' => $audit->id,
                    'product_id' => $inputItem['product_id'],
                ]);

                // If new item not in warehouse inventory initially, fetch current system qty
                if (!$auditItem->exists) {
                    $currInv = WarehouseInventory::where('warehouse_id', $audit->warehouse_id)
                        ->where('product_id', $inputItem['product_id'])
                        ->first();
                    $auditItem->system_quantity = (float) ($currInv->quantity ?? 0);
                }

                $counted = (float) $inputItem['counted_quantity'];
                $variance = $counted - (float) $auditItem->system_quantity;

                $auditItem->counted_quantity = $counted;
                $auditItem->variance = $variance;
                if (isset($inputItem['notes'])) {
                    $auditItem->notes = $inputItem['notes'];
                }
                $auditItem->save();

                $totalVariance += $variance;
            }

            // Recalculate summary totals
            $allItems = StockAuditItem::where('stock_audit_id', $audit->id)->get();
            $audit->update([
                'status' => 'in_progress',
                'counted_items' => $allItems->count(),
                'total_variance' => $allItems->sum('variance'),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم تحديث أرقام الجرد والمطابقة بنجاح',
                'data' => $audit->fresh(['warehouse', 'auditor', 'items.product']),
            ]);
        });
    }

    /**
     * Complete the stock audit and auto-balance warehouse inventory.
     */
    public function complete(Request $request, $id): JsonResponse
    {
        $audit = StockAudit::with('items')->findOrFail($id);

        if ($audit->status === 'completed') {
            return response()->json([
                'status' => 'error',
                'message' => 'جلسة الجرد هذه مكتملة بالفعل.',
            ], 422);
        }

        return DB::transaction(function () use ($audit, $request) {
            foreach ($audit->items as $item) {
                $variance = (float) $item->variance;

                // Auto-balance inventory: set quantity = counted_quantity
                $inv = WarehouseInventory::firstOrNew([
                    'warehouse_id' => $audit->warehouse_id,
                    'product_id' => $item->product_id,
                ]);

                $inv->quantity = (float) $item->counted_quantity;
                $inv->save();

                // If there was a discrepancy, record adjustment transaction
                if ($variance != 0) {
                    StockTransaction::create([
                        'warehouse_id' => $audit->warehouse_id,
                        'product_id' => $item->product_id,
                        'type' => 'adjust',
                        'quantity' => abs($variance),
                        'balance_after' => (float) $item->counted_quantity,
                        'reference_type' => 'stock_audit',
                        'reference_id' => $audit->id,
                        'notes' => "تسوية جرد فعلي رقم {$audit->audit_number}: الفارق " . ($variance > 0 ? "+{$variance}" : "{$variance}"),
                        'created_by' => $request->user()?->id,
                    ]);
                }
            }

            $audit->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم اعتماد نتيجة الجرد الفعلي ومطابقة وتسوية أرصدة المخزن آلياً بنجاح',
                'data' => $audit->fresh(['warehouse', 'auditor', 'items.product']),
            ]);
        });
    }
}

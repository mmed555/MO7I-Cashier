<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\PurchaseReturn;
use App\Models\PurchaseReturnItem;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\Supplier;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Rules\TenantExists;
use App\Services\Inventory\InventoryLedgerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseReturnController extends Controller
{
    public function __construct(
        protected InventoryLedgerService $inventoryLedger,
    ) {
    }

    /**
     * List purchase returns for the active tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $query = PurchaseReturn::with([
            'supplier:id,code,name,phone',
            'warehouse:id,code,name',
            'invoice:id,invoice_number',
            'safe:id,name_ar',
            'creator:id,name',
        ])->withCount('items');

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('refund_method')) {
            $query->where('refund_method', $request->refund_method);
        }

        if ($request->filled('from_date')) {
            $query->whereDate('return_date', '>=', $request->from_date);
        }

        if ($request->filled('to_date')) {
            $query->whereDate('return_date', '<=', $request->to_date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('return_number', 'like', "%{$search}%")
                  ->orWhereHas('supplier', function ($sq) use ($search) {
                      $sq->where('name', 'like', "%{$search}%")
                         ->orWhere('code', 'like', "%{$search}%");
                  });
            });
        }

        $returns = $query->latest('return_date')->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $returns,
        ]);
    }

    /**
     * Show detailed purchase return.
     */
    public function show($id): JsonResponse
    {
        $return = PurchaseReturn::with([
            'supplier',
            'warehouse',
            'invoice',
            'safe',
            'creator:id,name,email',
            'items.product',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $return,
        ]);
    }

    /**
     * Store a new purchase return.
     * Decrements stock from warehouse, creates stock ledger transaction, and updates supplier balance or safe.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'supplier_id' => ['required', 'integer', new TenantExists('suppliers')],
            'warehouse_id' => ['required', 'integer', new TenantExists('warehouses')],
            'purchase_invoice_id' => ['nullable', 'integer', new TenantExists('purchase_invoices')],
            'safe_id' => ['nullable', 'integer', new TenantExists('safes')],
            'return_date' => 'required|date',
            'return_number' => 'nullable|string|max:50',
            'refund_method' => 'required|in:credit_balance,safe_refund',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => ['required', 'integer', new TenantExists('products')],
            'items.*.product_unit_id' => ['nullable', 'integer', new TenantExists('product_units')],
            'items.*.unit_name' => 'nullable|string|max:50',
            'items.*.unit_factor' => 'nullable|numeric|min:0.0001',
            'items.*.conversion_factor' => 'nullable|numeric|min:0.0001',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit_price' => 'required|numeric|min:0',
            'items.*.batch_number' => 'nullable|string|max:100',
        ]);

        if ($validated['refund_method'] === 'safe_refund' && empty($validated['safe_id'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى تحديد الخزينة المراد إيداع الاسترداد النقدي بها',
            ], 422);
        }

        return DB::transaction(function () use ($validated, $request) {
            $supplier = Supplier::lockForUpdate()->findOrFail($validated['supplier_id']);
            $warehouse = Warehouse::lockForUpdate()->findOrFail($validated['warehouse_id']);

            // Resolve items and verify warehouse stock availability (aggregating duplicate product lines)
            $requiredQuantities = [];
            $totalAmount = 0.00;
            $itemsData = [];

            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $qty = (float) $item['quantity'];
                $price = (float) $item['unit_price'];
                $subtotal = round($qty * $price, 2);
                $totalAmount += $subtotal;

                $matchedUnit = null;
                if (!empty($item['product_unit_id'])) {
                    $matchedUnit = ProductUnit::where('product_id', $pid)
                        ->find((int) $item['product_unit_id']);
                } elseif (!empty($item['unit_name'])) {
                    $matchedUnit = ProductUnit::where('product_id', $pid)
                        ->where('name', (string) $item['unit_name'])
                        ->first();
                }

                $factor = $this->inventoryLedger->resolveConversionFactor(
                    $matchedUnit,
                    $item['conversion_factor'] ?? $item['unit_factor'] ?? null
                );
                $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $factor);

                $requiredQuantities[$pid] = round(($requiredQuantities[$pid] ?? 0.0) + $baseQty, 4);

                $itemsData[] = [
                    'product_id' => $pid,
                    'product_unit_id' => $matchedUnit?->id,
                    'unit_name' => $item['unit_name'] ?? $matchedUnit?->name ?? 'قطعة',
                    'unit_factor' => $factor,
                    'conversion_factor' => $factor,
                    'base_quantity' => $baseQty,
                    'quantity' => $qty,
                    'unit_price' => $price,
                    'subtotal' => $subtotal,
                    'batch_number' => $item['batch_number'] ?? null,
                ];
            }

            ksort($requiredQuantities);
            foreach ($requiredQuantities as $productId => $totalRequiredQty) {
                $stock = WarehouseInventory::where('warehouse_id', $warehouse->id)
                    ->where('product_id', $productId)
                    ->lockForUpdate()
                    ->first();

                $availableStock = (float) ($stock?->quantity ?? 0);
                if ($availableStock < $totalRequiredQty) {
                    $prod = Product::find($productId);
                    $prodName = $prod ? $prod->name : "ID: {$productId}";
                    return response()->json([
                        'status' => 'error',
                        'code' => 'INSUFFICIENT_WAREHOUSE_STOCK',
                        'message' => "الرصيد المتوفر في المخزن للصنف [{$prodName}] هو {$availableStock}، وهو غير كافٍ لإرجاع إجمالي كمية {$totalRequiredQty}.",
                    ], 422);
                }
            }

            // Generate return number if empty
            $returnNumber = $validated['return_number'] ?? null;
            if (empty($returnNumber)) {
                $todayPrefix = 'PRET-' . date('Ymd');
                $countToday = PurchaseReturn::where('return_number', 'like', "{$todayPrefix}%")->count() + 1;
                $returnNumber = $todayPrefix . '-' . str_pad((string) $countToday, 4, '0', STR_PAD_LEFT);
            }

            $purchaseReturn = PurchaseReturn::create([
                'return_number' => $returnNumber,
                'purchase_invoice_id' => $validated['purchase_invoice_id'] ?? null,
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'safe_id' => $validated['refund_method'] === 'safe_refund' ? ($validated['safe_id'] ?? null) : null,
                'return_date' => $validated['return_date'],
                'total_amount' => round($totalAmount, 2),
                'refund_method' => $validated['refund_method'],
                'refund_status' => 'completed',
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()?->id,
            ]);

            $tenantId = (int) ($purchaseReturn->tenant_id ?? $warehouse->tenant_id ?? (app()->bound('current_tenant_id') ? app('current_tenant_id') : 0));

            // Save items and decrement stock via InventoryLedgerService
            foreach ($itemsData as $data) {
                PurchaseReturnItem::create([
                    'purchase_return_id' => $purchaseReturn->id,
                    'product_id' => $data['product_id'],
                    'product_unit_id' => $data['product_unit_id'],
                    'unit_name' => $data['unit_name'],
                    'unit_factor' => $data['unit_factor'],
                    'conversion_factor' => $data['conversion_factor'],
                    'base_quantity' => $data['base_quantity'],
                    'quantity' => $data['quantity'],
                    'unit_price' => $data['unit_price'],
                    'subtotal' => $data['subtotal'],
                    'batch_number' => $data['batch_number'],
                ]);

                $this->inventoryLedger->applyMovement(
                    tenantId: $tenantId,
                    productId: (int) $data['product_id'],
                    warehouse: $warehouse,
                    quantity: (float) $data['quantity'],
                    conversionFactor: (float) $data['conversion_factor'],
                    direction: 'out',
                    referenceType: 'purchase_return',
                    referenceId: (int) $purchaseReturn->id,
                    notes: "مرتجع شراء بضاعة رقم {$purchaseReturn->return_number}",
                    userId: $request->user()?->id,
                    allowNegative: false,
                );
            }

            // Financial settlement
            if ($validated['refund_method'] === 'credit_balance') {
                // Atomic decrement on supplier debt (payable balance)
                Supplier::where('id', $supplier->id)->decrement('current_balance', $totalAmount);
                $supplier->refresh();
            } elseif ($validated['refund_method'] === 'safe_refund' && !empty($validated['safe_id'])) {
                // Add money back into safe under pessimistic lock
                $safe = Safe::lockForUpdate()->findOrFail($validated['safe_id']);
                $balanceBefore = (float) $safe->current_balance;
                Safe::where('id', $safe->id)->increment('current_balance', $totalAmount);
                $safe->refresh();

                SafeTransaction::create([
                    'transaction_number' => 'STX-' . strtoupper(Str::random(10)),
                    'safe_id' => $safe->id,
                    'type' => 'debit', // وارد
                    'transaction_type' => 'purchase_return_refund',
                    'amount' => $totalAmount,
                    'balance_before' => $balanceBefore,
                    'balance_after' => $safe->current_balance,
                    'source_document_type' => 'PurchaseReturn',
                    'source_document_id' => $purchaseReturn->id,
                    'source_document_number' => $purchaseReturn->return_number,
                    'entity_type' => 'supplier',
                    'entity_id' => $supplier->id,
                    'entity_name' => $supplier->name,
                    'description' => "استرداد نقدي لمرتجع شراء رقم {$purchaseReturn->return_number}",
                    'created_by' => $request->user()?->id,
                ]);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم تسجيل مرتجع الشراء وخصم المخزون بنجاح',
                'data' => $purchaseReturn->load(['supplier', 'warehouse', 'safe', 'items.product']),
            ], 201);
        });
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\PurchaseInvoice;
use App\Models\PurchaseInvoiceItem;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\Supplier;
use App\Models\Warehouse;
use App\Services\Inventory\InventoryLedgerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseInvoiceController extends Controller
{
    public function __construct(
        protected InventoryLedgerService $inventoryLedger,
    ) {
    }

    /**
     * List purchase invoices for the active tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $query = PurchaseInvoice::with([
            'supplier:id,code,name,phone',
            'warehouse:id,code,name',
            'safe:id,name_ar',
            'creator:id,name',
        ])->withCount('items');

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }

        if ($request->filled('warehouse_id')) {
            $query->where('warehouse_id', $request->warehouse_id);
        }

        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }

        if ($request->filled('from_date')) {
            $query->whereDate('invoice_date', '>=', $request->from_date);
        }

        if ($request->filled('to_date')) {
            $query->whereDate('invoice_date', '<=', $request->to_date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('invoice_number', 'like', "%{$search}%")
                  ->orWhereHas('supplier', function ($sq) use ($search) {
                      $sq->where('name', 'like', "%{$search}%")
                         ->orWhere('code', 'like', "%{$search}%");
                  });
            });
        }

        $invoices = $query->latest('invoice_date')->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $invoices,
        ]);
    }

    /**
     * Show detailed purchase invoice.
     */
    public function show($id): JsonResponse
    {
        $invoice = PurchaseInvoice::with([
            'supplier',
            'warehouse',
            'safe',
            'creator:id,name,email',
            'items.product',
            'returns',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $invoice,
        ]);
    }

    /**
     * Pre-check Margin Protection Alerts before final invoice submission.
     */
    public function checkMarginAlerts(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'shipping_cost' => 'nullable|numeric|min:0',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.unit_price' => 'required|numeric|min:0',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit_factor' => 'nullable|numeric|min:0.0001',
        ]);

        $shippingCost = (float) ($validated['shipping_cost'] ?? 0);
        $totalItemsSubtotal = 0;
        foreach ($validated['items'] as $item) {
            $totalItemsSubtotal += ((float) $item['unit_price']) * ((float) $item['quantity']);
        }

        $alerts = [];

        foreach ($validated['items'] as $item) {
            $product = Product::find($item['product_id']);
            if (!$product) continue;

            $qty = (float) $item['quantity'];
            $unitPrice = (float) $item['unit_price'];
            $lineSubtotal = $unitPrice * $qty;

            // Landed cost calculation
            $lineFreight = ($totalItemsSubtotal > 0 && $shippingCost > 0)
                ? ($shippingCost * ($lineSubtotal / $totalItemsSubtotal))
                : 0.0;
            $landedCost = ($qty > 0) ? (($lineSubtotal + $lineFreight) / $qty) : $unitPrice;

            $unitFactor = max(0.0001, (float) ($item['unit_factor'] ?? 1));
            $baseLandedCost = $landedCost / $unitFactor;

            $lastCost = (float) ($product->purchase_price ?? 0);
            $currentSellingPrice = (float) ($product->selling_price ?? $product->price ?? $product->sale_price ?? 0);
            $currentWholesalePrice = (float) ($product->wholesale_price ?? 0);

            // Margin protection trigger: if new base-unit landed cost > last cost
            if ($lastCost > 0 && $baseLandedCost > $lastCost) {
                $costIncreaseRatio = ($baseLandedCost - $lastCost) / $lastCost;
                $suggestedSellingPrice = round($currentSellingPrice * (1 + $costIncreaseRatio), 2);
                $suggestedWholesalePrice = $currentWholesalePrice > 0
                    ? round($currentWholesalePrice * (1 + $costIncreaseRatio), 2)
                    : round($baseLandedCost * 1.15, 2);

                $alerts[] = [
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'barcode' => $product->barcode,
                    'last_cost' => round($lastCost, 2),
                    'new_cost' => round($baseLandedCost, 2),
                    'increase_percentage' => round($costIncreaseRatio * 100, 1),
                    'current_selling_price' => round($currentSellingPrice, 2),
                    'current_wholesale_price' => round($currentWholesalePrice, 2),
                    'suggested_selling_price' => $suggestedSellingPrice,
                    'suggested_wholesale_price' => $suggestedWholesalePrice,
                ];
            }
        }

        return response()->json([
            'status' => 'success',
            'has_margin_alerts' => count($alerts) > 0,
            'alerts' => $alerts,
        ]);
    }

    /**
     * Store a new purchase invoice.
     * Atomically increments inventory in destination warehouse, distributes landed costs,
     * updates safe transactions, and updates supplier balance.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'supplier_id' => 'required|integer|exists:suppliers,id',
            'warehouse_id' => 'required|integer|exists:warehouses,id',
            'safe_id' => 'nullable|integer|exists:safes,id',
            'invoice_date' => 'required|date',
            'invoice_number' => 'nullable|string|max:50',
            'discount_amount' => 'nullable|numeric|min:0',
            'tax_amount' => 'nullable|numeric|min:0',
            'shipping_cost' => 'nullable|numeric|min:0',
            'paid_amount' => 'nullable|numeric|min:0',
            'payment_method' => 'nullable|string|in:cash,bank_transfer,check,card',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.product_unit_id' => 'nullable|integer|exists:product_units,id',
            'items.*.unit_name' => 'nullable|string|max:50',
            'items.*.unit_factor' => 'nullable|numeric|min:0.0001',
            'items.*.conversion_factor' => 'nullable|numeric|min:0.0001',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit_price' => 'required|numeric|min:0',
            'items.*.batch_number' => 'nullable|string|max:100',
            'items.*.expiry_date' => 'nullable|date',
            'price_updates' => 'nullable|array',
            'price_updates.*.product_id' => 'required|integer|exists:products,id',
            'price_updates.*.selling_price' => 'nullable|numeric|min:0',
            'price_updates.*.wholesale_price' => 'nullable|numeric|min:0',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $supplier = Supplier::findOrFail($validated['supplier_id']);
            $warehouse = Warehouse::findOrFail($validated['warehouse_id']);

            // Calculate item subtotals and sum
            $itemsData = [];
            $totalItemsSubtotal = 0.00;

            foreach ($validated['items'] as $item) {
                $qty = (float) $item['quantity'];
                $price = (float) $item['unit_price'];
                $lineSubtotal = round($qty * $price, 2);
                $totalItemsSubtotal += $lineSubtotal;

                $matchedUnit = null;
                if (!empty($item['product_unit_id'])) {
                    $matchedUnit = ProductUnit::where('product_id', (int) $item['product_id'])
                        ->find((int) $item['product_unit_id']);
                } elseif (!empty($item['unit_name'])) {
                    $matchedUnit = ProductUnit::where('product_id', (int) $item['product_id'])
                        ->where('name', (string) $item['unit_name'])
                        ->first();
                }

                $factor = $this->inventoryLedger->resolveConversionFactor(
                    $matchedUnit,
                    $item['conversion_factor'] ?? $item['unit_factor'] ?? null
                );
                $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $factor);

                $itemsData[] = [
                    'product_id' => (int) $item['product_id'],
                    'product_unit_id' => $matchedUnit?->id,
                    'unit_name' => $item['unit_name'] ?? $matchedUnit?->name ?? 'قطعة',
                    'unit_factor' => $factor,
                    'conversion_factor' => $factor,
                    'base_quantity' => $baseQty,
                    'quantity' => $qty,
                    'unit_price' => $price,
                    'subtotal' => $lineSubtotal,
                    'batch_number' => $item['batch_number'] ?? null,
                    'expiry_date' => $item['expiry_date'] ?? null,
                ];
            }

            $discount = (float) ($validated['discount_amount'] ?? 0.00);
            $tax = (float) ($validated['tax_amount'] ?? 0.00);
            $shippingCost = (float) ($validated['shipping_cost'] ?? 0.00);
            $totalAmount = max(0, round($totalItemsSubtotal - $discount + $tax + $shippingCost, 2));
            $paidAmount = round((float) ($validated['paid_amount'] ?? 0.00), 2);

            if ($paidAmount > $totalAmount + 0.009) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'PAID_AMOUNT_EXCEEDS_TOTAL',
                    'message' => 'يجب ألا يتجاوز المبلغ المسدد صافي إجمالي الفاتورة.',
                ], 422);
            }

            $remainingAmount = round(max(0, $totalAmount - $paidAmount), 2);

            // Determine payment status
            if ($paidAmount >= $totalAmount && $totalAmount > 0) {
                $paymentStatus = 'paid';
            } elseif ($paidAmount > 0) {
                $paymentStatus = 'partial';
            } else {
                $paymentStatus = 'credit';
            }

            // Validate safe and check balance if payment was made
            $safe = null;
            if ($paidAmount > 0) {
                if (empty($validated['safe_id'])) {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'SAFE_REQUIRED_FOR_PAYMENT',
                        'message' => 'يجب تحديد الخزينة التي تم السداد منها عند تسجيل دفعة مسددة.',
                    ], 422);
                }

                $safe = Safe::findOrFail($validated['safe_id']);
                if (!$safe->allow_overdraft && (float) $safe->current_balance < $paidAmount) {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'INSUFFICIENT_SAFE_BALANCE',
                        'message' => "رصيد الخزينة [{$safe->name}] غير كافٍ لسداد الدفعة (الرصيد: {$safe->current_balance}، المطلوب: {$paidAmount}).",
                    ], 422);
                }
            }

            // Generate invoice number if not provided
            $invoiceNumber = $validated['invoice_number'] ?? null;
            if (empty($invoiceNumber)) {
                $todayPrefix = 'PINV-' . date('Ymd');
                $countToday = PurchaseInvoice::where('invoice_number', 'like', "{$todayPrefix}%")->count() + 1;
                $invoiceNumber = $todayPrefix . '-' . str_pad((string) $countToday, 4, '0', STR_PAD_LEFT);
            }

            // Create invoice
            $invoice = PurchaseInvoice::create([
                'invoice_number' => $invoiceNumber,
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'safe_id' => $paidAmount > 0 ? ($validated['safe_id'] ?? null) : null,
                'invoice_date' => $validated['invoice_date'],
                'subtotal' => $totalItemsSubtotal,
                'discount_amount' => $discount,
                'tax_amount' => $tax,
                'shipping_cost' => $shippingCost,
                'total_amount' => $totalAmount,
                'paid_amount' => $paidAmount,
                'remaining_amount' => $remainingAmount,
                'payment_status' => $paymentStatus,
                'payment_method' => $validated['payment_method'] ?? 'cash',
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()?->id,
            ]);

            $tenantId = (int) ($invoice->tenant_id ?? $warehouse->tenant_id ?? (app()->bound('current_tenant_id') ? app('current_tenant_id') : 0));

            // Save items & update inventory atomically via InventoryLedgerService
            foreach ($itemsData as $data) {
                // Landed cost proportional distribution
                $lineShippingShare = ($totalItemsSubtotal > 0 && $shippingCost > 0)
                    ? ($shippingCost * ($data['subtotal'] / $totalItemsSubtotal))
                    : 0.00;
                $landedCost = ($data['quantity'] > 0)
                    ? round(($data['subtotal'] + $lineShippingShare) / $data['quantity'], 2)
                    : $data['unit_price'];

                PurchaseInvoiceItem::create([
                    'purchase_invoice_id' => $invoice->id,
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
                    'expiry_date' => $data['expiry_date'],
                    'landed_cost' => $landedCost,
                ]);

                $movement = $this->inventoryLedger->applyMovement(
                    tenantId: $tenantId,
                    productId: (int) $data['product_id'],
                    warehouse: $warehouse,
                    quantity: (float) $data['quantity'],
                    conversionFactor: (float) $data['conversion_factor'],
                    direction: 'in',
                    referenceType: 'purchase_invoice',
                    referenceId: (int) $invoice->id,
                    notes: "فاتورة شراء بضاعة رقم {$invoice->invoice_number}",
                    userId: $request->user()?->id,
                    allowNegative: false,
                );

                // Update product last purchase price (normalized to base unit)
                $product = $movement['product'];
                $factor = max(0.0001, (float) ($data['conversion_factor'] ?? $data['unit_factor'] ?? 1));
                $product->purchase_price = round($landedCost / $factor, 4);
                $product->save();
            }

            // Margin protection price adjustments if submitted
            if (!empty($validated['price_updates'])) {
                foreach ($validated['price_updates'] as $update) {
                    $product = Product::find($update['product_id']);
                    if ($product) {
                        if (isset($update['selling_price']) && $update['selling_price'] > 0) {
                            $product->selling_price = $update['selling_price'];
                            $product->price = $update['selling_price'];
                            $product->sale_price = $update['selling_price'];
                        }
                        if (isset($update['wholesale_price']) && $update['wholesale_price'] > 0) {
                            $product->wholesale_price = $update['wholesale_price'];
                        }
                        $product->save();
                    }
                }
            }

            // Safe deduction if paid_amount > 0
            if ($paidAmount > 0 && !empty($validated['safe_id'])) {
                $safe = Safe::findOrFail($validated['safe_id']);
                $balanceBefore = (float) $safe->current_balance;
                $safe->current_balance -= $paidAmount;
                $safe->save();

                // Safe transaction ledger
                SafeTransaction::create([
                    'transaction_number' => 'STX-' . strtoupper(Str::random(10)),
                    'safe_id' => $safe->id,
                    'type' => 'credit', // منصرف
                    'transaction_type' => 'purchase_payment',
                    'amount' => $paidAmount,
                    'balance_before' => $balanceBefore,
                    'balance_after' => $safe->current_balance,
                    'source_document_type' => 'PurchaseInvoice',
                    'source_document_id' => $invoice->id,
                    'source_document_number' => $invoice->invoice_number,
                    'entity_type' => 'supplier',
                    'entity_id' => $supplier->id,
                    'entity_name' => $supplier->name,
                    'description' => "سداد فاتورة شراء رقم {$invoice->invoice_number}",
                    'created_by' => $request->user()?->id,
                ]);
            }

            // Update supplier balance: unpaid portion increases credit (payable debt)
            if ($remainingAmount > 0) {
                $supplier->current_balance += $remainingAmount;
                $supplier->save();
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم تسجيل فاتورة الشراء وتحديث المخزون بنجاح',
                'data' => $invoice->load(['supplier', 'warehouse', 'safe', 'items.product']),
            ], 201);
        });
    }
}

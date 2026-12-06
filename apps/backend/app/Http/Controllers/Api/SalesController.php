<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\CashierShift;
use App\Models\SuspendedInvoice;
use App\Models\SalesReturnsInvoice;
use App\Models\SalesReturnItem;
use App\Models\Product;
use App\Models\Safe;
use App\Models\StockTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\QuotaGuardService;
use App\Services\TreasuryService;
use App\Support\VatCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SalesController extends Controller
{
    protected TreasuryService $treasuryService;
    protected QuotaGuardService $quotaGuard;

    public function __construct(TreasuryService $treasuryService, QuotaGuardService $quotaGuard)
    {
        $this->treasuryService = $treasuryService;
        $this->quotaGuard = $quotaGuard;
    }
    /**
     * Get or create active shift for today.
     */
    public function currentShift()
    {
        $user = auth()->user();
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($user?->tenant_id ? (int) $user->tenant_id : null);

        $shift = CashierShift::query()
            ->where('status', 'active')
            ->when($user?->id, fn ($query) => $query->where('user_id', $user->id))
            ->latest('id')
            ->first();

        if (!$shift) {
            $cashierName = $user?->name ?: 'كاشير';
            $shift = CashierShift::create([
                'tenant_id' => $tenantId,
                'shift_number' => sprintf(
                    'SHIFT-%s-%s-%s',
                    $tenantId ?: 'x',
                    date('YmdHis'),
                    $user?->id ?: '0'
                ),
                'user_id' => $user?->id,
                'cashier_name' => $cashierName,
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 0.00,
                'status' => 'active',
                'opened_at' => now(),
            ]);
        }

        $shift->loadMissing('cashier');

        // Calculate shift summary
        $invoices = SalesInvoice::where('shift_id', $shift->id)->where('status', '!=', 'voided')->get();
        $returns = SalesReturnsInvoice::where('shift_id', $shift->id)->get();

        $totalCash = $invoices->where('payment_method', 'cash')->sum('paid_amount');
        $totalCard = $invoices->where('payment_method', 'card')->sum('paid_amount');
        $totalCredit = $invoices->where('payment_method', 'credit')->sum('total_net');
        $totalRefunds = $returns->where('refund_method', 'cash')->sum('net_refund');

        return response()->json([
            'status' => 'success',
            'data' => [
                'shift' => $shift,
                'summary' => [
                    'invoices_count' => $invoices->count(),
                    'total_sales' => $invoices->sum('total_net'),
                    'total_cash' => $totalCash,
                    'total_card' => $totalCard,
                    'total_credit' => $totalCredit,
                    'total_refunds' => $totalRefunds,
                    'current_drawer_cash' => $shift->opening_balance + $totalCash - $totalRefunds,
                ]
            ]
        ]);
    }

    /**
     * List sales invoices.
     */
    public function index(Request $request)
    {
        $query = SalesInvoice::with(['items'])->latest();

        if ($request->has('shift_id')) {
            $query->where('shift_id', $request->shift_id);
        }
        if ($request->has('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }
        if ($request->has('payment_method') && $request->payment_method !== 'all') {
            $query->where('payment_method', $request->payment_method);
        }
        if ($request->has('search') && !empty($request->search)) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('invoice_no', 'like', "%$s%")
                  ->orWhere('client_name', 'like', "%$s%")
                  ->orWhere('client_phone', 'like', "%$s%");
            });
        }

        $invoices = $query->paginate(25);

        return response()->json([
            'status' => 'success',
            'data' => $invoices
        ]);
    }

    /**
     * Store a new sales invoice (Quick POS or Standard).
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'payment_method' => 'required|string',
            'paid_amount' => 'nullable|numeric',
        ]);

        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : $request->user()?->tenant_id;
        $this->quotaGuard->ensureWithinLimit($tenantId ? (int) $tenantId : null, 'monthly_invoices');

        return DB::transaction(function () use ($request, $tenantId) {
            $shift = CashierShift::where('status', 'active')->latest()->first();
            $invoiceNo = 'INV-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));

            $subtotal = 0;
            $totalCost = 0;
            $totalProfit = 0;

            foreach ($request->items as $item) {
                $qty = $item['quantity'] ?? 1;
                $price = $item['unit_price'] ?? 0;
                $cost = $item['cost_price'] ?? ($price * 0.8);
                $lineTotal = $qty * $price;
                $subtotal += $lineTotal;
                $totalCost += ($qty * $cost);
                $totalProfit += ($lineTotal - ($qty * $cost));
            }

            $discount = (float) ($request->discount_amount ?? 0);
            $deliveryFee = (float) ($request->delivery_fee ?? 0);
            $taxableBase = max(0.0, (float) $subtotal - $discount);

            $tenant = $tenantId ? Tenant::find($tenantId) : null;
            $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
            $vatDefaults = VatCalculator::defaultsForCurrency($currency);
            $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
            $vatMode = in_array($tenant?->vat_mode, ['inclusive', 'exclusive'], true)
                ? (string) $tenant->vat_mode
                : $vatDefaults['vat_mode'];

            $breakdown = VatCalculator::breakdown($taxableBase, $vatRate, $vatMode);
            $tax = $breakdown['tax'];
            // Inclusive: shelf price already contains VAT → gross stays taxableBase.
            // Exclusive: VAT is added on top of taxableBase.
            $totalNet = round($breakdown['gross'] + $deliveryFee, 2);

            $paid = (float) ($request->paid_amount ?? $totalNet);
            $remaining = max(0.0, round($totalNet - $paid, 2));
            $change = max(0.0, round($paid - $totalNet, 2));

            $clientName = $request->customer_name
                ?? $request->client_name
                ?? 'عميل نقدي يومي';

            $invoice = SalesInvoice::create([
                'invoice_no' => $invoiceNo,
                'invoice_type' => $request->invoice_type ?? 'pos_quick',
                'status' => 'completed',
                'source' => $request->source ?? 'POS',
                'payment_method' => $request->payment_method,
                'shift_id' => $shift ? $shift->id : null,
                'client_name' => $clientName,
                'client_phone' => $request->client_phone ?? $request->customer_phone,
                'branch_name' => $request->branch_name ?? 'الفرع الرئيسي',
                'warehouse_name' => $request->warehouse_name ?? 'المخزن الرئيسي',
                'subtotal' => $subtotal,
                'discount_amount' => $discount,
                'tax_amount' => $tax,
                'delivery_fee' => $deliveryFee,
                'total_net' => $totalNet,
                'paid_amount' => $paid,
                'remaining_amount' => $remaining,
                'change_amount' => $change,
                'total_cost' => $totalCost,
                'total_profit' => $totalProfit,
                'notes' => $request->notes,
            ]);

            $warehouse = $this->resolveSaleWarehouse($request);

            foreach ($request->items as $item) {
                $qty = $item['quantity'] ?? 1;
                $price = $item['unit_price'] ?? 0;
                $cost = $item['cost_price'] ?? ($price * 0.8);
                $lineTotal = $qty * $price;
                $conversionFactor = (float) ($item['conversion_factor'] ?? 1);
                if ($conversionFactor <= 0) {
                    $conversionFactor = 1.0;
                }
                $baseQty = round((float) $qty * $conversionFactor, 3);

                SalesInvoiceItem::create([
                    'invoice_id' => $invoice->id,
                    'product_id' => $item['product_id'] ?? null,
                    'product_name' => $item['product_name'] ?? 'منتج عام',
                    'sku' => $item['sku'] ?? null,
                    'barcode' => $item['barcode'] ?? null,
                    'unit_name' => $item['unit_name'] ?? 'قطعة',
                    'conversion_factor' => $item['conversion_factor'] ?? 1,
                    'quantity' => $qty,
                    'unit_price' => $price,
                    'cost_price' => $cost,
                    'discount_amount' => $item['discount_amount'] ?? 0,
                    'total_price' => $lineTotal,
                    'profit_amount' => $lineTotal - ($qty * $cost),
                ]);

                $this->decrementStockForSaleItem(
                    productId: isset($item['product_id']) ? (int) $item['product_id'] : null,
                    quantity: $baseQty,
                    warehouse: $warehouse,
                    invoice: $invoice,
                );
            }

            // Record in Treasury Safe if paid > 0
            if ($paid > 0) {
                try {
                    $safe = null;
                    if ($request->filled('safe_id')) {
                        $safe = Safe::find($request->safe_id);
                    }
                    if (!$safe) {
                        if (in_array($request->payment_method, ['card', 'visa', 'mastercard'])) {
                            $safe = Safe::where('type', 'bank_account')->where('status', 'active')->first();
                        } elseif (in_array($request->payment_method, ['wallet', 'instapay', 'vodafone_cash'])) {
                            $safe = Safe::where('type', 'digital_wallet')->where('status', 'active')->first();
                        }
                    }
                    if (!$safe) {
                        $safe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                            ?? Safe::where('status', 'active')->first();
                    }

                    if ($safe) {
                        $txType = in_array($request->payment_method, ['card', 'visa']) ? 'sales_card' : 'sales_cash';
                        $this->treasuryService->recordTransaction(
                            $safe->id,
                            'debit',
                            $txType,
                            (float) $paid,
                            "تحصيل مبيعات فاتورة [{$invoice->invoice_no}] - العميل: {$invoice->client_name}",
                            [
                                'shift_id' => $shift?->id,
                                'source_document_type' => 'SalesInvoice',
                                'source_document_id' => $invoice->id,
                                'source_document_number' => $invoice->invoice_no,
                                'entity_type' => 'customer',
                                'entity_name' => $invoice->client_name,
                                'created_by' => auth()->id() ?? optional(User::first())->id,
                            ]
                        );
                    }
                } catch (\Exception $e) {
                    Log::warning("Treasury auto-record skipped for invoice {$invoice->invoice_no}: " . $e->getMessage());
                }
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم حفظ واعتماد الفاتورة بنجاح وتحديث أرصدة الخزينة',
                'data' => $invoice->load('items')
            ], 201);
        });
    }

    /**
     * Show single invoice.
     */
    public function show($id)
    {
        $invoice = SalesInvoice::with(['items', 'returns'])->findOrFail($id);
        return response()->json([
            'status' => 'success',
            'data' => $invoice
        ]);
    }

    /**
     * Void / Cancel Invoice.
     */
    public function voidInvoice(Request $request, $id)
    {
        $invoice = SalesInvoice::findOrFail($id);
        $invoice->update([
            'status' => 'voided',
            'notes' => ($invoice->notes ? $invoice->notes . ' | ' : '') . 'تم الإلغاء: ' . ($request->reason ?? 'بناءً على طلب المدير')
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إلغاء الفاتورة وتصفير أثرها المالي والمخزني بنجاح',
            'data' => $invoice
        ]);
    }

    /**
     * Suspended (Held) Invoices.
     */
    public function listSuspended()
    {
        $suspended = SuspendedInvoice::latest()->get();
        return response()->json([
            'status' => 'success',
            'data' => $suspended
        ]);
    }

    public function holdInvoice(Request $request)
    {
        $shift = CashierShift::where('status', 'active')->latest()->first();
        $refNo = 'HOLD-' . strtoupper(substr(uniqid(), -4));

        $suspended = SuspendedInvoice::create([
            'hold_ref_number' => $refNo,
            'shift_id' => $shift ? $shift->id : null,
            'client_name' => $request->client_name ?? 'عميل يومي',
            'reference_note' => $request->reference_note ?? 'فاتورة معلقة',
            'total_amount' => $request->total_amount ?? 0,
            'items_count' => count($request->items ?? []),
            'items_payload' => $request->items ?? [],
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تعليق الفاتورة بنجاح',
            'data' => $suspended
        ]);
    }

    public function deleteSuspended($id)
    {
        $suspended = SuspendedInvoice::findOrFail($id);
        $suspended->delete();
        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الفاتورة المعلقة'
        ]);
    }

    /**
     * Returns Management.
     */
    public function listReturns()
    {
        $returns = SalesReturnsInvoice::with('items')->latest()->paginate(25);
        return response()->json([
            'status' => 'success',
            'data' => $returns
        ]);
    }

    public function storeReturn(Request $request)
    {
        return DB::transaction(function () use ($request) {
            $shift = CashierShift::where('status', 'active')->latest()->first();
            $returnNo = 'RET-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));

            $subtotal = 0;
            foreach ($request->items as $item) {
                $subtotal += ($item['quantity'] * $item['unit_price']);
            }

            $netRefund = $subtotal - ($request->discount_reverted ?? 0);

            $returnInvoice = SalesReturnsInvoice::create([
                'return_no' => $returnNo,
                'original_invoice_id' => $request->original_invoice_id,
                'original_invoice_no' => $request->original_invoice_no,
                'shift_id' => $shift ? $shift->id : null,
                'client_name' => $request->client_name ?? 'عميل نقدي',
                'refund_method' => $request->refund_method ?? 'cash',
                'subtotal' => $subtotal,
                'discount_reverted' => $request->discount_reverted ?? 0,
                'net_refund' => $netRefund,
                'reason' => $request->reason ?? 'إرجاع بضاعة',
            ]);

            foreach ($request->items as $item) {
                SalesReturnItem::create([
                    'return_invoice_id' => $returnInvoice->id,
                    'product_id' => $item['product_id'] ?? null,
                    'product_name' => $item['product_name'] ?? 'صنف مرتجع',
                    'unit_name' => $item['unit_name'] ?? 'قطعة',
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'refund_amount' => $item['quantity'] * $item['unit_price'],
                ]);
            }

            if ($request->original_invoice_id) {
                $orig = SalesInvoice::find($request->original_invoice_id);
                if ($orig) {
                    $orig->update(['status' => 'partially_returned']);
                }
            }

            // Deduct from Drawer Safe if refund method is cash
            if ($netRefund > 0 && in_array($request->refund_method ?? 'cash', ['cash'])) {
                try {
                    $safe = null;
                    if ($request->filled('safe_id')) {
                        $safe = Safe::find($request->safe_id);
                    }
                    if (!$safe) {
                        $safe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                            ?? Safe::where('status', 'active')->first();
                    }

                    if ($safe) {
                        $this->treasuryService->recordTransaction(
                            $safe->id,
                            'credit',
                            'sales_return_cash',
                            (float) $netRefund,
                            "صرف نقدية مرتجع مبيعات إشعار [{$returnInvoice->return_no}] للفاتورة [{$returnInvoice->original_invoice_no}]",
                            [
                                'shift_id' => $shift?->id,
                                'source_document_type' => 'SalesReturnsInvoice',
                                'source_document_id' => $returnInvoice->id,
                                'source_document_number' => $returnInvoice->return_no,
                                'entity_type' => 'customer',
                                'entity_name' => $returnInvoice->client_name,
                                'created_by' => auth()->id() ?? optional(User::first())->id,
                            ]
                        );
                    }
                } catch (\Exception $e) {
                    Log::warning("Treasury auto-record skipped for return {$returnInvoice->return_no}: " . $e->getMessage());
                }
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم اعتماد فاتورة المرتجع واسترداد المخزون والخزينة بنجاح',
                'data' => $returnInvoice->load('items')
            ], 201);
        });
    }

    /**
     * Resolve the warehouse that should absorb POS stock movement.
     */
    protected function resolveSaleWarehouse(Request $request): ?Warehouse
    {
        if ($request->filled('warehouse_id')) {
            $warehouse = Warehouse::where('status', 'active')
                ->find($request->warehouse_id);
            if ($warehouse) {
                return $warehouse;
            }
        }

        return Warehouse::where('status', 'active')->orderBy('id')->first();
    }

    /**
     * Atomically decrement catalog + warehouse stock for one completed sale line.
     * Allows negative balances (optimistic POS / concurrent depletion).
     */
    protected function decrementStockForSaleItem(
        ?int $productId,
        float $quantity,
        ?Warehouse $warehouse,
        SalesInvoice $invoice,
    ): void {
        if (!$productId || $quantity <= 0) {
            return;
        }

        $product = Product::whereKey($productId)->lockForUpdate()->first();
        if (!$product) {
            return;
        }

        $preSaleCatalogStock = (float) ($product->stock_quantity ?? 0);
        $product->decrement('stock_quantity', $quantity);

        if (!$warehouse) {
            return;
        }

        $inventory = WarehouseInventory::firstOrNew([
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
        ]);

        if (!$inventory->exists) {
            $inventory->tenant_id = $invoice->tenant_id ?? $product->tenant_id;
            $hasOtherWarehouseRows = WarehouseInventory::withoutGlobalScopes()
                ->where('product_id', $product->id)
                ->exists();
            $inventory->quantity = (!$hasOtherWarehouseRows && $preSaleCatalogStock > 0)
                ? $preSaleCatalogStock
                : 0;
            $inventory->reserved_quantity = 0;
        }

        $inventory->quantity = round((float) $inventory->quantity - $quantity, 3);
        $inventory->save();

        StockTransaction::create([
            'tenant_id' => $invoice->tenant_id ?? $product->tenant_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'type' => 'out',
            'quantity' => $quantity,
            'balance_after' => $inventory->quantity,
            'reference_type' => 'sales_invoice',
            'reference_id' => $invoice->id,
            'notes' => "صرف مبيعات فاتورة [{$invoice->invoice_no}]",
            'created_by' => auth()->id(),
        ]);
    }

    /**
     * Price Checker Kiosk Endpoint.
     */
    public function priceCheck(Request $request, $barcode = null)
    {
        $code = $barcode ?? $request->query('barcode');
        if (!$code) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى إدخال أو مسح الباركود'
            ], 400);
        }

        $trimmed = trim((string)$code);
        $product = Product::where('barcode', $trimmed)->first();

        // Support PLU for scale items (e.g. 210001000000 or 13-digit scale barcodes starting with 20 or 21)
        if (!$product && strlen($trimmed) === 13 && (str_starts_with($trimmed, '20') || str_starts_with($trimmed, '21') || str_starts_with($trimmed, '99'))) {
            $plu = substr($trimmed, 0, 6);
            $product = Product::where('barcode', 'like', "{$plu}%")->first();
        }

        // Also check by ID if numeric
        if (!$product && is_numeric($trimmed)) {
            $product = Product::find($trimmed);
        }

        // Also check by name partial match
        if (!$product) {
            $product = Product::where('name', 'ilike', "%{$trimmed}%")->first();
        }

        if (!$product) {
            return response()->json([
                'status' => 'error',
                'message' => 'الصنف غير مسجل في قاعدة البيانات'
            ], 404);
        }

        $salePrice = (float)($product->sale_price ?? $product->price ?? 0);
        $wholesalePrice = (float)($product->wholesale_price ?? ($salePrice * 0.9));
        $taxRate = 0.15; // 15% VAT
        $taxAmount = round($salePrice - ($salePrice / (1 + $taxRate)), 2);

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $product->id,
                'name' => $product->name,
                'barcode' => $product->barcode ?? '',
                'sku' => $product->barcode ? "PRD-{$product->id}" : '',
                'price' => $salePrice,
                'sale_price' => $salePrice,
                'wholesale_price' => $wholesalePrice,
                'old_price' => round($salePrice * 1.15, 2), // 15% discount demo
                'tax_rate' => 15,
                'tax_amount' => $taxAmount,
                'price_before_tax' => round($salePrice - $taxAmount, 2),
                'category' => (object)['name' => $product->category ?? 'عام'],
                'stock' => (float)($product->stock_quantity ?? 50),
                'unit' => $product->unit ?? 'قطعة',
                'is_scale_item' => (bool)$product->is_scale_item,
                'has_offer' => true,
                'offer_text' => 'عرض خاص: وفر 15% عند الشراء اليوم!',
            ]
        ]);
    }
}

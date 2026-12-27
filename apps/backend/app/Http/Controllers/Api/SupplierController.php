<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SupplierController extends Controller
{
    /**
     * List all suppliers for the active tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Supplier::withCount(['purchaseInvoices', 'purchaseReturns', 'payments', 'digitalWalletTopups']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('tax_number', 'like', "%{$search}%");
            });
        }

        if ($request->filled('balance_status')) {
            if ($request->balance_status === 'credit' || $request->balance_status === 'payables') {
                $query->where('current_balance', '>', 0);
            } elseif ($request->balance_status === 'debit' || $request->balance_status === 'receivables') {
                $query->where('current_balance', '<', 0);
            } elseif ($request->balance_status === 'zero') {
                $query->where('current_balance', '=', 0);
            }
        }

        $suppliers = $query->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $suppliers,
        ]);
    }

    /**
     * Supplier Balances Summary KPIs.
     * Total payables (عليا كام - credit), Total receivables/prepayments (ليا كام - debit), Net supplier balance.
     */
    public function summaryKPIs(): JsonResponse
    {
        $totalPayables = (float) Supplier::where('current_balance', '>', 0)->sum('current_balance');
        $totalReceivables = (float) Supplier::where('current_balance', '<', 0)->sum(DB::raw('ABS(current_balance)'));
        $netBalance = $totalPayables - $totalReceivables;
        $activeSuppliers = Supplier::where('status', 'active')->count();
        $suppliersWithBalance = Supplier::where('current_balance', '!=', 0)->count();

        return response()->json([
            'status' => 'success',
            'data' => [
                'total_payables' => round($totalPayables, 2),
                'total_receivables' => round($totalReceivables, 2),
                'net_balance' => round($netBalance, 2),
                'active_suppliers_count' => $activeSuppliers,
                'suppliers_with_balance_count' => $suppliersWithBalance,
            ],
        ]);
    }

    /**
     * Create a new supplier.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:500',
            'tax_number' => 'nullable|string|max:50',
            'opening_balance' => 'nullable|numeric|min:0',
            'balance_type' => 'nullable|in:credit,debit',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:active,inactive',
        ]);

        if (empty($validated['code'])) {
            $count = Supplier::count() + 1;
            $validated['code'] = 'SUP-' . str_pad((string) $count, 3, '0', STR_PAD_LEFT);
        }

        $opening = (float) ($validated['opening_balance'] ?? 0);
        $type = $validated['balance_type'] ?? 'credit';
        $currentBalance = ($type === 'debit') ? -$opening : $opening;

        $supplier = Supplier::create(array_merge($validated, [
            'current_balance' => $currentBalance,
        ]));

        return response()->json([
            'status' => 'success',
            'message' => 'تم إضافة المورد بنجاح',
            'data' => $supplier,
        ], 201);
    }

    /**
     * Show single supplier with latest operations.
     */
    public function show($id): JsonResponse
    {
        $supplier = Supplier::with([
            'purchaseInvoices' => fn($q) => $q->latest('id')->limit(10),
            'payments' => fn($q) => $q->with('safe:id,name_ar')->latest('id')->limit(10),
            'purchaseReturns' => fn($q) => $q->latest('id')->limit(10),
            'digitalWallets',
            'digitalWalletTopups' => fn($q) => $q->with(['wallet:id,name', 'safe:id,name_ar'])->latest('id')->limit(10),
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $supplier,
        ]);
    }

    /**
     * Update supplier details.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $supplier = Supplier::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'sometimes|required|string|max:50',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:500',
            'tax_number' => 'nullable|string|max:50',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:active,inactive',
        ]);

        $supplier->update($validated);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات المورد بنجاح',
            'data' => $supplier,
        ]);
    }

    /**
     * Delete supplier.
     */
    public function destroy($id): JsonResponse
    {
        $supplier = Supplier::findOrFail($id);

        if (abs((float)$supplier->current_balance) > 0.01) {
            return response()->json([
                'status' => 'error',
                'code' => 'SUPPLIER_HAS_NON_ZERO_BALANCE',
                'message' => 'لا يمكن حذف مورد طالما يحتوي حسابه على رصيد قائم (مدين أو دائن). يرجى تسوية الحساب أولاً.',
            ], 422);
        }

        $supplier->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف المورد بنجاح',
        ]);
    }

    /**
     * Comprehensive Supplier Account Statement (كشف حساب المورد التراكمي).
     */
    public function statement($id): JsonResponse
    {
        $supplier = Supplier::findOrFail($id);

        $rawEntries = collect();

        // Opening balance
        $opening = (float) $supplier->opening_balance;
        $isCredit = ($supplier->balance_type === 'credit');

        $rawEntries->push([
            'date' => $supplier->created_at ? $supplier->created_at->format('Y-m-d') : date('Y-m-d'),
            'type' => 'opening_balance',
            'document_number' => 'OB-' . $supplier->code,
            'description' => 'رصيد افتتاحي ' . ($isCredit ? '(دائن - مستحق للمورد)' : '(مدين - دفعة مقدمة)'),
            'credit' => $isCredit ? $opening : 0.00,
            'debit' => !$isCredit ? $opening : 0.00,
            'reference_id' => $supplier->id,
        ]);

        // Purchase Invoices (Increases payable / credit balance by total amount, and records immediate payments)
        $invoices = $supplier->purchaseInvoices()->oldest('invoice_date')->get();
        foreach ($invoices as $inv) {
            $total = (float) $inv->total_amount;
            $rawEntries->push([
                'date' => $inv->invoice_date->format('Y-m-d'),
                'type' => 'purchase_invoice',
                'document_number' => $inv->invoice_number,
                'description' => "فاتورة شراء بضاعة رقم {$inv->invoice_number}",
                'credit' => $total, // دائن (زيادة المديونية)
                'debit' => 0.00,
                'reference_id' => $inv->id,
            ]);

            // If invoice had paid amount
            $paid = (float) $inv->paid_amount;
            if ($paid > 0) {
                $rawEntries->push([
                    'date' => $inv->invoice_date->format('Y-m-d'),
                    'type' => 'invoice_payment',
                    'document_number' => 'PAY-' . $inv->invoice_number,
                    'description' => "دفعة مسددة فورية مع فاتورة شراء {$inv->invoice_number}",
                    'credit' => 0.00,
                    'debit' => $paid, // مدين (سداد ونقص المديونية)
                    'reference_id' => $inv->id,
                ]);
            }
        }

        // Supplier Payments Disbursed
        $payments = $supplier->payments()->with('safe:id,name_ar')->oldest('payment_date')->get();
        foreach ($payments as $pay) {
            $amount = (float) $pay->amount;
            $safeName = $pay->safe?->name ?? 'الخزينة';
            $rawEntries->push([
                'date' => $pay->payment_date->format('Y-m-d'),
                'type' => 'supplier_payment',
                'document_number' => $pay->payment_number,
                'description' => "سند صرف دفعة للمورد من [{$safeName}] - سند رقم {$pay->payment_number}",
                'credit' => 0.00,
                'debit' => $amount, // مدين (إنقاص المديونية)
                'reference_id' => $pay->id,
            ]);
        }

        // Purchase Returns
        $returns = $supplier->purchaseReturns()->oldest('return_date')->get();
        foreach ($returns as $ret) {
            if ($ret->refund_method === 'credit_balance') {
                $amount = (float) $ret->total_amount;
                $rawEntries->push([
                    'date' => $ret->return_date->format('Y-m-d'),
                    'type' => 'purchase_return',
                    'document_number' => $ret->return_number,
                    'description' => "مرتجع بضاعة لمورد رقم {$ret->return_number} (إضافة لرصيد الحساب)",
                    'credit' => 0.00,
                    'debit' => $amount, // مدين (إنقاص المديونية)
                    'reference_id' => $ret->id,
                ]);
            }
        }

        // Digital Wallet Top-Up Invoices (purchases of digital wallet / machine credit)
        $walletTopups = $supplier->digitalWalletTopups()->with('wallet:id,name')->oldest('invoice_date')->get();
        foreach ($walletTopups as $topup) {
            $netCost = (float) $topup->net_cost;
            $walletName = $topup->wallet?->name ?? 'محفظة رقمية';
            $dateStr = $topup->invoice_date ? $topup->invoice_date->format('Y-m-d') : ($topup->created_at?->format('Y-m-d') ?? date('Y-m-d'));

            if ($netCost > 0) {
                $rawEntries->push([
                    'date' => $dateStr,
                    'type' => 'digital_wallet_topup',
                    'document_number' => $topup->invoice_number,
                    'description' => "فاتورة شحن محفظة [{$walletName}] رقم {$topup->invoice_number}" . ($topup->commission_discount > 0 ? " (بعد خصم {$topup->commission_discount})" : ''),
                    'credit' => $netCost, // دائن (زيادة المديونية بصافي التكلفة)
                    'debit' => 0.00,
                    'reference_id' => $topup->id,
                ]);
            }

            $paid = (float) $topup->paid_amount;
            if ($paid > 0) {
                $rawEntries->push([
                    'date' => $dateStr,
                    'type' => 'wallet_topup_payment',
                    'document_number' => 'PAY-' . $topup->invoice_number,
                    'description' => "دفعة مسددة مع فاتورة شحن محفظة [{$walletName}] {$topup->invoice_number}",
                    'credit' => 0.00,
                    'debit' => $paid, // مدين (سداد ونقص المديونية)
                    'reference_id' => $topup->id,
                ]);
            }
        }

        // Sort chronologically ascending and compute sequential running balance
        $sortedEntries = $rawEntries->sortBy('date')->values();
        $runningBalance = 0.0;
        $finalEntries = $sortedEntries->map(function ($entry) use (&$runningBalance) {
            $runningBalance += ((float) $entry['credit'] - (float) $entry['debit']);
            $entry['balance'] = round($runningBalance, 2);
            return $entry;
        });

        return response()->json([
            'status' => 'success',
            'data' => [
                'supplier' => $supplier,
                'entries' => $finalEntries,
                'closing_balance' => round($runningBalance, 2),
            ],
        ]);
    }
}

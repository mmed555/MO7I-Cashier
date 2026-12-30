<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SafeTransfer;
use App\Models\SafeVoucherCategory;
use App\Models\CashVoucher;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\DrawerOpenLog;
use App\Models\ChangeRequest;
use App\Models\CashierShift;
use App\Models\ShiftSettlementDenomination;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use App\Services\TreasuryService;
use App\Support\CurrencyHelper;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Exception;

class TreasuryController extends Controller
{
    protected TreasuryService $treasuryService;

    public function __construct(TreasuryService $treasuryService)
    {
        $this->treasuryService = $treasuryService;
    }

    protected function currentUserId(): ?int
    {
        return auth()->id();
    }

    protected function currentTenantId(): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null;
    }

    /**
     * Get Central Treasury & Liquidity Dashboard Data
     */
    public function dashboard()
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $safes = Safe::with('custodian')->where('status', '!=', 'closed')->get();

        $cashInDrawers = $safes->where('type', 'pos_drawer')->sum('current_balance');
        $cashInVaults = $safes->where('type', 'main_safe')->sum('current_balance');
        $bankBalances = $safes->where('type', 'bank_account')->sum('current_balance');
        $walletBalances = $safes->where('type', 'digital_wallet')->sum('current_balance');
        $pettyCash = $safes->where('type', 'petty_cash')->sum('current_balance');
        $totalLiquidity = $safes->sum('current_balance');

        $recentTransactions = SafeTransaction::with('safe')
            ->latest('id')
            ->take(15)
            ->get();

        $todayExpenses = Expense::whereDate('created_at', today())->sum('total_amount');
        $pendingTransfers = SafeTransfer::where('status', 'pending')->count();

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'cash_in_drawers' => (float) $cashInDrawers,
                    'cash_in_vaults' => (float) $cashInVaults,
                    'bank_balances' => (float) $bankBalances,
                    'wallet_balances' => (float) $walletBalances,
                    'petty_cash' => (float) $pettyCash,
                    'total_liquidity' => (float) $totalLiquidity,
                    'today_expenses' => (float) $todayExpenses,
                    'pending_transfers_count' => $pendingTransfers,
                ],
                'safes' => $safes,
                'recent_transactions' => $recentTransactions,
            ]
        ]);
    }

    /**
     * List all safes
     */
    public function listSafes()
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $safes = Safe::with('custodian')
            ->withCount('transactions')
            ->orderBy('id', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $safes
        ]);
    }

    /**
     * Store new safe
     */
    public function storeSafe(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                Rule::unique('safes', 'code')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'name_ar' => 'required|string|max:150',
            'name_en' => 'nullable|string|max:150',
            'type' => 'required|in:pos_drawer,main_safe,bank_account,digital_wallet,petty_cash,transit',
            'opening_balance' => 'numeric|min:0',
            'min_balance_limit' => 'numeric|min:0',
            'max_balance_limit' => 'numeric|min:0',
            'allow_overdraft' => 'boolean',
            'bank_account_number' => 'nullable|string',
            'bank_iban' => 'nullable|string',
            'wallet_phone_number' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $openingBal = (float) ($validated['opening_balance'] ?? 0.00);
        $validated['current_balance'] = $openingBal;
        $validated['tenant_id'] = $tenantId;
        $validated['currency_code'] = CurrencyHelper::resolveCode($tenantId);

        $safe = Safe::create($validated);

        if ($openingBal > 0) {
            $this->treasuryService->recordTransaction(
                $safe->id,
                'debit',
                'opening_balance',
                $openingBal,
                'رصيد افتتاحي للخزينة عند بدء التشغيل'
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء الخزينة بنجاح',
            'data' => $safe
        ], 201);
    }

    /**
     * Update safe
     */
    public function updateSafe(Request $request, $id)
    {
        $safe = Safe::findOrFail($id);

        $validated = $request->validate([
            'name_ar' => 'sometimes|required|string|max:150',
            'name_en' => 'nullable|string|max:150',
            'min_balance_limit' => 'numeric|min:0',
            'max_balance_limit' => 'numeric|min:0',
            'status' => 'sometimes|in:active,suspended,under_audit,closed',
            'bank_account_number' => 'nullable|string',
            'bank_iban' => 'nullable|string',
            'wallet_phone_number' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        // Guard: cannot close or suspend if balance > 0 (Spec rule)
        if (isset($validated['status']) && in_array($validated['status'], ['closed', 'suspended']) && $safe->current_balance > 0) {
            $sym = CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن إيقاف أو إغلاق الخزينة لأن رصيدها الحالي لا يساوي صفراً (' . number_format($safe->current_balance, 2) . " {$sym}). يجب تصفير أو تحويل الرصيد بالكامل إلى خزينة أخرى أولاً لتجنب فقدان تتبع التدفقات المالية."
            ], 422);
        }

        $safe->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الخزينة بنجاح',
            'data' => $safe
        ]);
    }

    /**
     * Detailed ledger of safe transactions
     */
    public function listTransactions(Request $request)
    {
        $query = SafeTransaction::with(['safe', 'shift']);

        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('transaction_type')) {
            $query->where('transaction_type', $request->transaction_type);
        }
        if ($request->filled('from_date')) {
            $query->whereDate('created_at', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->whereDate('created_at', '<=', $request->to_date);
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(transaction_number, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(description, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(entity_name, '')) LIKE ?", ["%{$term}%"]);
            });
        }

        $transactions = $query->latest('id')->paginate($request->input('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $transactions
        ]);
    }

    /**
     * List Vouchers
     */
    public function listVouchers(Request $request)
    {
        $query = CashVoucher::with(['safe', 'category', 'customer']);

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }
        if ($request->filled('from_date')) {
            $query->whereDate('created_at', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->whereDate('created_at', '<=', $request->to_date);
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(voucher_number, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(person_name, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ?", ["%{$term}%"]);
            });
        }

        $vouchers = $query->latest('id')->paginate($request->input('per_page', 50));

        return response()->json([
            'success' => true,
            'data' => $vouchers
        ]);
    }

    /**
     * Create Voucher (Receipt or Payment)
     */
    public function storeVoucher(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'type' => 'required|in:receipt,payment',
            'safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'amount' => 'required|numeric|min:0.01',
            'person_name' => 'required|string|max:150',
            'payment_method' => 'required|in:cash,cheque,bank_transfer,electronic_wallet',
            'category_id' => [
                'nullable',
                Rule::exists('safe_voucher_categories', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'customer_id' => [
                'nullable',
                Rule::exists('customers', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'notes' => 'nullable|string',
            'shift_id' => [
                'nullable',
                Rule::exists('cashier_shifts', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
        ]);

        try {
            $voucher = $this->treasuryService->createVoucher($validated, $this->currentUserId());

            return response()->json([
                'success' => true,
                'message' => 'تم إنشاء واعتماد السند بنجاح',
                'data' => $voucher
            ], 201);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * List Transfers
     */
    public function listTransfers(Request $request)
    {
        $query = SafeTransfer::with(['fromSafe', 'toSafe', 'creator', 'confirmer']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('from_safe_id')) {
            $query->where('from_safe_id', $request->from_safe_id);
        }
        if ($request->filled('to_safe_id')) {
            $query->where('to_safe_id', $request->to_safe_id);
        }
        if ($request->filled('safe_id')) {
            $safeId = $request->safe_id;
            $query->where(function ($q) use ($safeId) {
                $q->where('from_safe_id', $safeId)->orWhere('to_safe_id', $safeId);
            });
        }
        if ($request->filled('from_date')) {
            $query->whereDate('created_at', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->whereDate('created_at', '<=', $request->to_date);
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(transfer_number, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(courier_name, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(rejection_reason, '')) LIKE ?", ["%{$term}%"]);
            });
        }

        $transfers = $query->latest('id')->paginate($request->input('per_page', 50));

        return response()->json([
            'success' => true,
            'data' => $transfers
        ]);
    }

    /**
     * Store Transfer between Safes
     */
    public function storeTransfer(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'from_safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
                'different:to_safe_id',
            ],
            'to_safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'sent_amount' => 'required|numeric|min:0.01',
            'transfer_type' => 'required|in:intra_branch,inter_branch,bank_deposit,bank_withdrawal,wallet_transfer',
            'transfer_fee' => 'nullable|numeric|min:0',
            'courier_name' => 'nullable|string',
            'notes' => 'nullable|string',
            'auto_confirm' => 'boolean',
        ]);

        $fromSafe = Safe::findOrFail($validated['from_safe_id']);
        $sentAmount = (float) $validated['sent_amount'];
        $transferFee = (float) ($validated['transfer_fee'] ?? 0);

        if ($fromSafe->current_balance < ($sentAmount + $transferFee) && !$fromSafe->allow_overdraft) {
            $sym = CurrencyHelper::symbol($fromSafe->currency_code ?: $fromSafe->tenant_id);
            return response()->json([
                'success' => false,
                'message' => "رصيد الخزينة المحول منها لا يكفي ({$fromSafe->current_balance} {$sym})."
            ], 422);
        }

        try {
            $transfer = DB::transaction(function () use ($validated, $fromSafe, $sentAmount, $transferFee) {
                $count = SafeTransfer::count() + 1;
                $trNumber = 'TR-' . date('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);

                // Deduct from sender safe immediately
                $this->treasuryService->recordTransaction(
                    $fromSafe->id,
                    'credit',
                    'transfer_out',
                    $sentAmount + $transferFee,
                    "تحويل مالي صادر إلى [{$validated['to_safe_id']}] رقم: {$trNumber}"
                );

                $autoConfirm = $validated['auto_confirm'] ?? false;

                $transfer = SafeTransfer::create([
                    'tenant_id' => $fromSafe->tenant_id,
                    'transfer_number' => $trNumber,
                    'transfer_type' => $validated['transfer_type'],
                    'from_safe_id' => $fromSafe->id,
                    'to_safe_id' => $validated['to_safe_id'],
                    'sent_amount' => $sentAmount,
                    'received_amount' => $autoConfirm ? $sentAmount : null,
                    'transfer_fee' => $transferFee,
                    'courier_name' => $validated['courier_name'] ?? null,
                    'status' => $autoConfirm ? 'completed' : 'pending',
                    'notes' => $validated['notes'] ?? 'تحويل مالي بين الخزن',
                    'created_by' => $this->currentUserId(),
                    'confirmed_by' => $autoConfirm ? ($this->currentUserId()) : null,
                    'confirmed_at' => $autoConfirm ? now() : null,
                ]);

                // If auto confirmed (e.g. intra-branch same operator)
                if ($autoConfirm) {
                    $this->treasuryService->recordTransaction(
                        $validated['to_safe_id'],
                        'debit',
                        'transfer_in',
                        $sentAmount,
                        "استلام تحويل مالي وارد من [{$fromSafe->name_ar}] رقم: {$trNumber}"
                    );
                }

                return $transfer;
            });

            return response()->json([
                'success' => true,
                'message' => 'تم إنشاء عملية التحويل بنجاح',
                'data' => $transfer
            ], 201);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * Confirm Transfer
     */
    public function confirmTransfer(Request $request, $id)
    {
        $transfer = SafeTransfer::findOrFail($id);

        if ($transfer->status !== 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'الحوالة ليست في حالة انتظار.'
            ], 422);
        }

        $validated = $request->validate([
            'received_amount' => 'nullable|numeric|min:0.01',
        ]);

        $receivedAmount = (float) ($validated['received_amount'] ?? $transfer->sent_amount);
        $discrepancy = $transfer->sent_amount - $receivedAmount;

        DB::transaction(function () use ($transfer, $receivedAmount, $discrepancy) {
            $status = $discrepancy > 0 ? 'partial_discrepancy' : 'completed';

            $transfer->update([
                'received_amount' => $receivedAmount,
                'discrepancy_amount' => max(0, $discrepancy),
                'status' => $status,
                'confirmed_by' => $this->currentUserId(),
                'confirmed_at' => now(),
            ]);

            // Add received money to destination safe
            $this->treasuryService->recordTransaction(
                $transfer->to_safe_id,
                'debit',
                'transfer_in',
                $receivedAmount,
                "تأكيد استلام تحويل وارد من [{$transfer->fromSafe->name_ar}] رقم: {$transfer->transfer_number}"
            );
        });

        return response()->json([
            'success' => true,
            'message' => 'تم تأكيد استلام الحوالة وإيداعها في الخزينة بنجاح',
            'data' => $transfer
        ]);
    }

    /**
     * Reject Transfer and refund sender
     */
    public function rejectTransfer(Request $request, $id)
    {
        $transfer = SafeTransfer::findOrFail($id);

        if ($transfer->status !== 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن إلغاء حوالة غير معلقة.'
            ], 422);
        }

        $validated = $request->validate([
            'reason' => 'required|string|max:255',
        ]);

        DB::transaction(function () use ($transfer, $validated) {
            $transfer->update([
                'status' => 'cancelled',
                'rejection_reason' => $validated['reason'],
                'confirmed_by' => $this->currentUserId(),
                'confirmed_at' => now(),
            ]);

            // Refund sent amount back to source safe
            $this->treasuryService->recordTransaction(
                $transfer->from_safe_id,
                'debit',
                'reversal_entry',
                $transfer->sent_amount + $transfer->transfer_fee,
                "رد واسترجاع حوالة مرفوضة رقم [{$transfer->transfer_number}] - السبب: {$validated['reason']}"
            );
        });

        return response()->json([
            'success' => true,
            'message' => 'تم رفض الحوالة واسترجاع المبلغ كاملاً إلى الخزينة المرسلة بنجاح'
        ]);
    }

    /**
     * Categories
     */
    public function categories()
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $voucherCategories = SafeVoucherCategory::where('is_active', true)->get();
        $expenseCategories = ExpenseCategory::where('is_active', true)->orderBy('id', 'asc')->get();

        return response()->json([
            'success' => true,
            'data' => [
                'voucher_categories' => $voucherCategories,
                'expense_categories' => $expenseCategories,
            ]
        ]);
    }

    /**
     * Store new Expense Category (Module 11-E Custom Categories)
     */
    public function storeExpenseCategory(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'name_ar' => [
                'required',
                'string',
                'max:150',
                Rule::unique('expense_categories', 'name_ar')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'code' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('expense_categories', 'code')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'is_tax_deductible' => 'boolean',
        ]);

        $code = $validated['code'] ?? ('EXP-' . strtoupper(substr(uniqid(), -6)));

        $category = ExpenseCategory::create([
            'tenant_id' => $tenantId,
            'name_ar' => $validated['name_ar'],
            'code' => $code,
            'is_tax_deductible' => $validated['is_tax_deductible'] ?? false,
            'is_active' => true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء بند المصروف بنجاح',
            'data' => $category
        ], 201);
    }

    /**
     * List Expenses
     */
    public function listExpenses()
    {
        $expenses = Expense::with(['safe', 'category', 'creator'])
            ->latest('id')
            ->paginate(30);

        return response()->json([
            'success' => true,
            'data' => $expenses
        ]);
    }

    /**
     * Store Expense
     */
    public function storeExpense(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'category_id' => [
                'required',
                Rule::exists('expense_categories', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'net_amount' => 'required|numeric|min:0.01',
            'tax_rate' => 'nullable|numeric|min:0|max:100',
            'recipient_name' => 'required|string|max:150',
            'vendor_invoice_number' => 'nullable|string',
            'receipt_image' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $net = (float) $validated['net_amount'];
        $rate = (float) ($validated['tax_rate'] ?? 0);
        $tax = round($net * ($rate / 100), 2);
        $total = $net + $tax;

        try {
            $expense = DB::transaction(function () use ($validated, $tenantId, $net, $rate, $tax, $total) {
                $count = Expense::count() + 1;
                $expNumber = 'EXP-' . date('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);

                $expense = Expense::create([
                    'tenant_id' => $tenantId,
                    'expense_number' => $expNumber,
                    'safe_id' => $validated['safe_id'],
                    'category_id' => $validated['category_id'],
                    'cost_center_name' => 'الفرع الرئيسي',
                    'net_amount' => $net,
                    'tax_rate' => $rate,
                    'tax_amount' => $tax,
                    'total_amount' => $total,
                    'recipient_name' => $validated['recipient_name'],
                    'vendor_invoice_number' => $validated['vendor_invoice_number'] ?? null,
                    'receipt_image_path' => $validated['receipt_image'] ?? null,
                    'notes' => $validated['notes'] ?? 'مصروف تشغيلي',
                    'created_by' => $this->currentUserId(),
                    'approved_by' => $this->currentUserId(),
                ]);

                // Deduct from safe balance
                $this->treasuryService->recordTransaction(
                    $validated['safe_id'],
                    'credit',
                    'payment_voucher',
                    $total,
                    "صرف مصروف تشغيلي [{$expense->expense_number}] للمستفيد: {$expense->recipient_name}",
                    [
                        'source_document_type' => 'Expense',
                        'source_document_id' => $expense->id,
                        'source_document_number' => $expense->expense_number,
                    ]
                );

                return $expense;
            });

            return response()->json([
                'success' => true,
                'message' => 'تم تسجيل المصروف وصرفه من الخزينة بنجاح',
                'data' => $expense
            ], 201);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * Log manual no-sale drawer opening
     */
    public function logDrawerOpen(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'reason' => 'required|string',
            'reason_notes' => 'nullable|string',
            'shift_id' => 'nullable|exists:cashier_shifts,id',
        ]);

        $shiftId = $validated['shift_id'] ?? optional(CashierShift::where('status', 'active')->latest()->first())->id;

        $log = DrawerOpenLog::create([
            'tenant_id' => $tenantId,
            'safe_id' => $validated['safe_id'],
            'shift_id' => $shiftId,
            'cashier_id' => $this->currentUserId(),
            'authorized_by' => $this->currentUserId(),
            'reason' => $validated['reason'],
            'reason_notes' => $validated['reason_notes'] ?? null,
            'opened_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل حركة فتح الدرج في السجل الأمني بنجاح',
            'data' => $log
        ]);
    }

    /**
     * Blind Shift Reconciliation & Closing (Module 11-B)
     */
    public function closeShiftReconciliation(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'shift_id' => [
                'required',
                Rule::exists('cashier_shifts', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'denominations' => 'required|array', // [{"value": 200, "count": 10}, {"value": 100, "count": 5}...]
            'destination_safe_id' => [
                'nullable',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ], // Main safe to transfer cash to
            'retain_float_amount' => 'nullable|numeric|min:0', // Float cash to keep in drawer
            'shortage_action' => 'nullable|in:deduct_from_salary,company_expense,pending_investigation',
            'notes' => 'nullable|string',
        ]);

        // Calculate actual cash counted from denominations
        $totalActualCash = 0.00;
        foreach ($validated['denominations'] as $denom) {
            $val = (float) $denom['value'];
            $cnt = (int) $denom['count'];
            $totalActualCash += ($val * $cnt);
        }
        $totalActualCash = round($totalActualCash, 2);

        $result = DB::transaction(function () use ($validated, $totalActualCash, $tenantId) {
            $shiftQuery = CashierShift::query()->lockForUpdate();
            $safeQuery = Safe::query()->lockForUpdate();
            if ($tenantId) {
                $shiftQuery->where('tenant_id', $tenantId);
                $safeQuery->where('tenant_id', $tenantId);
            }

            $shift = $shiftQuery->findOrFail($validated['shift_id']);

            if ($shift->status === 'closed') {
                return ['already_closed' => true];
            }

            $safe = $safeQuery->findOrFail($validated['safe_id']);

            // Expected balance computed from locked safe inside the transaction
            $expectedCash = round((float) $safe->current_balance, 2);
            $variance = round($totalActualCash - $expectedCash, 2); // positive = surplus, negative = shortage

            // Save denominations breakdown
            ShiftSettlementDenomination::where('shift_id', $shift->id)->delete();
            foreach ($validated['denominations'] as $denom) {
                $val = (float) $denom['value'];
                $cnt = (int) $denom['count'];
                ShiftSettlementDenomination::create([
                    'tenant_id' => $shift->tenant_id ?? $safe->tenant_id,
                    'shift_id' => $shift->id,
                    'denomination_value' => $val,
                    'denomination_type' => $val <= 1.00 ? 'coin' : 'paper',
                    'note_count' => $cnt,
                    'subtotal' => $val * $cnt,
                ]);
            }

            // Close the shift
            $shift->update([
                'status' => 'closed',
                'closed_at' => now(),
                'closing_balance' => $expectedCash,
                'actual_cash_counted' => $totalActualCash,
                'cash_variance' => $variance,
                'notes' => $validated['notes'] ?? 'إغلاق الوردية وتسوية الخزينة بالعد الأعمى',
            ]);

            // If destination safe provided, transfer counted cash (minus retained float)
            $destSafeId = $validated['destination_safe_id'] ?? null;
            $retainedFloat = min($totalActualCash, max(0.0, round((float) ($validated['retain_float_amount'] ?? 0.00), 2)));
            $drawerSettledByTransfer = false;

            if ($destSafeId && (int) $destSafeId !== (int) $safe->id) {
                $destQuery = Safe::query()->lockForUpdate();
                if ($tenantId) {
                    $destQuery->where('tenant_id', $tenantId);
                }
                $destSafe = $destQuery->findOrFail($destSafeId);
                $transferAmount = max(0.0, round($totalActualCash - $retainedFloat, 2));

                if ($transferAmount > 0) {
                    // Transfer from drawer to main safe using collision-free reference numbers
                    $trNo = 'TR-SHIFT-' . date('Ymd') . '-' . strtoupper(Str::random(6));
                    $txNo = 'TX-' . date('Ymd') . '-' . strtoupper(Str::random(6));

                    SafeTransfer::create([
                        'tenant_id' => $safe->tenant_id,
                        'transfer_number' => $trNo,
                        'transfer_type' => 'intra_branch',
                        'from_safe_id' => $safe->id,
                        'to_safe_id' => $destSafe->id,
                        'sent_amount' => $transferAmount,
                        'received_amount' => $transferAmount,
                        'status' => 'completed',
                        'notes' => "ترحيل نقدية إغلاق الوردية [{$shift->shift_number}]",
                        'created_by' => $this->currentUserId(),
                        'confirmed_by' => $this->currentUserId(),
                        'confirmed_at' => now(),
                    ]);

                    $beforeDrawer = (float) $safe->current_balance;
                    $safe->current_balance = $retainedFloat;
                    $safe->save();
                    $drawerSettledByTransfer = true;

                    SafeTransaction::create([
                        'tenant_id' => $safe->tenant_id,
                        'transaction_number' => $txNo,
                        'safe_id' => $safe->id,
                        'shift_id' => $shift->id,
                        'type' => 'credit',
                        'transaction_type' => 'transfer_out',
                        'amount' => $transferAmount,
                        'balance_before' => $beforeDrawer,
                        'balance_after' => $retainedFloat,
                        'source_document_type' => 'SafeTransfer',
                        'source_document_number' => $trNo,
                        'description' => "ترحيل نقدية إغلاق الوردية [{$shift->shift_number}]",
                        'created_by' => $this->currentUserId(),
                    ]);

                    $this->treasuryService->recordTransaction(
                        (int) $destSafe->id,
                        'debit',
                        'transfer_in',
                        $transferAmount,
                        "استلام نقدية إغلاق الوردية [{$shift->shift_number}] من [{$safe->name_ar}]",
                        [
                            'shift_id' => $shift->id,
                            'source_document_type' => 'SafeTransfer',
                            'source_document_number' => $trNo,
                            'created_by' => $this->currentUserId(),
                        ]
                    );
                }
            }

            // No cash left the drawer: the book balance must still follow the physical count,
            // otherwise a 0.00 count against a negative book balance stays out of sync.
            if (!$drawerSettledByTransfer && abs($variance) >= 0.005) {
                $this->treasuryService->recordTransaction(
                    (int) $safe->id,
                    $variance > 0 ? 'debit' : 'credit',
                    $variance > 0 ? 'shift_surplus' : 'shift_shortage',
                    round(abs($variance), 2),
                    "تسوية فرق عد الدرج عند إغلاق الوردية [{$shift->shift_number}]",
                    [
                        'shift_id' => $shift->id,
                        'source_document_type' => 'CashierShift',
                        'source_document_id' => $shift->id,
                        'source_document_number' => $shift->shift_number,
                        'created_by' => $this->currentUserId(),
                        'allow_overdraft' => true,
                    ]
                );
            }

            return [
                'already_closed' => false,
                'expected_cash' => $expectedCash,
                'variance' => $variance,
            ];
        });

        if ($result['already_closed']) {
            return response()->json([
                'success' => false,
                'message' => 'الوردية مغلقة ومسوّاة مسبقاً.',
                'code' => 'SHIFT_ALREADY_CLOSED',
            ], 409);
        }

        $expectedCash = $result['expected_cash'];
        $variance = $result['variance'];

        try {
            $closedShift = \App\Models\CashierShift::find($validated['shift_id']);
            if ($closedShift) {
                app(\App\Services\NotificationDispatcher::class)->emit('shift_closed', [
                    'tenant_id' => $closedShift->tenant_id ? (int) $closedShift->tenant_id : null,
                    'vars' => [
                        'shift_no' => (string) ($closedShift->shift_number ?: $closedShift->id),
                        'cashier_name' => (string) ($request->user()?->name ?: 'كاشير'),
                        'amount' => number_format((float) $totalActualCash, 2),
                        'difference' => number_format((float) $variance, 2),
                    ],
                    'href' => '/admin/treasury',
                    'dedupe_key' => "shift_closed:{$closedShift->id}",
                ]);
            }
        } catch (\Throwable) {
            // Never fail shift closing due to notification errors.
        }

        return response()->json([
            'success' => true,
            'message' => 'تم إنهاء وتسوية الوردية بنجاح بنظام العد الأعمى',
            'data' => [
                'expected_cash' => $expectedCash,
                'actual_cash' => $totalActualCash,
                'variance' => $variance,
                'status' => $variance == 0 ? 'متزن' : ($variance > 0 ? 'زيادة' : 'عجز'),
            ]
        ]);
    }

    /**
     * List drawer open audit logs (Module 11-G)
     */
    public function listDrawerOpenLogs(Request $request)
    {
        $query = DrawerOpenLog::with(['safe', 'shift', 'cashier', 'authorizer']);

        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }
        if ($request->filled('shift_id')) {
            $query->where('shift_id', $request->shift_id);
        }
        if ($request->filled('reason')) {
            $query->where('reason', $request->reason);
        }
        if ($request->filled('from_date')) {
            $query->whereDate('opened_at', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->whereDate('opened_at', '<=', $request->to_date);
        }

        $logs = $query->latest('opened_at')->paginate($request->input('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $logs
        ]);
    }

    /**
     * Get active POS drawer status & check safe-drop threshold (Module 11-G)
     */
    public function getPosDrawerStatus(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $activeShift = CashierShift::where('status', 'active')->latest()->first();

        // Find POS drawer safe (either specified or first active pos_drawer)
        $drawerSafe = null;
        if ($request->filled('safe_id')) {
            $drawerSafe = Safe::find($request->safe_id);
        }
        if (!$drawerSafe) {
            $drawerSafe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first();
        }

        if (!$drawerSafe) {
            // If no pos_drawer exists yet, return empty data gracefully
            return response()->json([
                'success' => false,
                'message' => 'لم يتم العثور على درج كاشير نشط حالياً.'
            ], 404);
        }

        $currentBalance = (float) $drawerSafe->current_balance;
        $maxLimit = (float) ($drawerSafe->max_balance_limit ?? 5000.00);
        $isLimitExceeded = $currentBalance > $maxLimit;
        $excessAmount = max(0, $currentBalance - $maxLimit);

        // Active main vault for safe-drop target
        $mainVault = Safe::where('type', 'main_safe')->where('status', 'active')->first();

        // Pending change requests count
        $pendingChangeRequests = ChangeRequest::where('to_safe_id', $drawerSafe->id)
            ->where('status', 'pending')
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'safe' => $drawerSafe,
                'shift' => $activeShift,
                'main_vault' => $mainVault,
                'current_balance' => $currentBalance,
                'max_balance_limit' => $maxLimit,
                'is_limit_exceeded' => $isLimitExceeded,
                'excess_amount' => $excessAmount,
                'pending_change_requests_count' => $pendingChangeRequests,
            ]
        ]);
    }

    /**
     * Execute Safe-Drop (إخلاء نقدية الدرج الفائضة للخزينة الرئيسية) (Module 11-G)
     */
    public function executeSafeDrop(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'from_safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'to_safe_id' => [
                'nullable',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'amount' => 'required|numeric|min:1',
            'shift_id' => 'nullable|exists:cashier_shifts,id',
            'notes' => 'nullable|string',
        ]);

        $fromSafe = Safe::findOrFail($validated['from_safe_id']);
        $amount = (float) $validated['amount'];

        if ($fromSafe->current_balance < $amount && !$fromSafe->allow_overdraft) {
            $sym = CurrencyHelper::symbol($fromSafe->currency_code ?: $fromSafe->tenant_id);
            return response()->json([
                'success' => false,
                'message' => "رصيد الدرج لا يكفي لإخلاء هذا المبلغ ({$fromSafe->current_balance} {$sym})."
            ], 422);
        }

        // Target safe: default to first active main safe
        $toSafeId = $validated['to_safe_id'] ?? null;
        if (!$toSafeId) {
            $mainSafe = Safe::where('type', 'main_safe')->where('status', 'active')->first();
            if (!$mainSafe) {
                return response()->json([
                    'success' => false,
                    'message' => 'تعذر إيجاد الخزينة الرئيسية لتحويل نقدية الإخلاء إليها.'
                ], 422);
            }
            $toSafeId = $mainSafe->id;
        }

        $toSafe = Safe::findOrFail($toSafeId);

        try {
            $transfer = DB::transaction(function () use ($validated, $fromSafe, $toSafe, $amount) {
                $count = SafeTransfer::count() + 1;
                $trNumber = 'DROP-' . date('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);

                // Safe transaction: credit drawer (safe_drop)
                $this->treasuryService->recordTransaction(
                    $fromSafe->id,
                    'credit',
                    'safe_drop',
                    $amount,
                    "إخلاء نقدية أمان (Safe-Drop) إلى [{$toSafe->name_ar}] - رقم: {$trNumber}",
                    ['shift_id' => $validated['shift_id'] ?? null]
                );

                // Safe transaction: debit main safe
                $this->treasuryService->recordTransaction(
                    $toSafe->id,
                    'debit',
                    'transfer_in',
                    $amount,
                    "توريد نقدية إخلاء أمان (Safe-Drop) واردة من درج [{$fromSafe->name_ar}] - رقم: {$trNumber}",
                    ['shift_id' => $validated['shift_id'] ?? null]
                );

                $transfer = SafeTransfer::create([
                    'tenant_id' => $fromSafe->tenant_id,
                    'transfer_number' => $trNumber,
                    'transfer_type' => 'intra_branch',
                    'from_safe_id' => $fromSafe->id,
                    'to_safe_id' => $toSafe->id,
                    'sent_amount' => $amount,
                    'received_amount' => $amount,
                    'transfer_fee' => 0.00,
                    'status' => 'completed',
                    'notes' => $validated['notes'] ?? 'إخلاء نقدية أمان (Safe-Drop) لتفادي تراكم النقدية بالدرج',
                    'created_by' => $this->currentUserId(),
                    'confirmed_by' => $this->currentUserId(),
                    'confirmed_at' => now(),
                ]);

                return $transfer;
            });

            return response()->json([
                'success' => true,
                'message' => 'تم إخلاء النقدية بنجاح وتوريدها للخزينة الرئيسية',
                'data' => [
                    'transfer' => $transfer,
                    'new_drawer_balance' => (float) Safe::find($fromSafe->id)->current_balance
                ]
            ], 201);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * List Change Requests (Module 11-G)
     */
    public function listChangeRequests(Request $request)
    {
        $query = ChangeRequest::with(['fromSafe', 'toSafe', 'shift', 'cashier', 'fulfiller']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('to_safe_id')) {
            $query->where('to_safe_id', $request->to_safe_id);
        }

        $requests = $query->latest('id')->paginate($request->input('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $requests
        ]);
    }

    /**
     * Store Change Request from Cashier (Module 11-G)
     */
    public function storeChangeRequest(Request $request)
    {
        $tenantId = $this->currentTenantId();
        $validated = $request->validate([
            'to_safe_id' => [
                'required',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'from_safe_id' => [
                'nullable',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'shift_id' => 'nullable|exists:cashier_shifts,id',
            'denominations_breakdown' => 'required|array',
            'total_amount' => 'required|numeric|min:1',
        ]);

        // Default from_safe to main safe
        $fromSafeId = $validated['from_safe_id'] ?? null;
        if (!$fromSafeId) {
            $mainSafe = Safe::where('type', 'main_safe')->where('status', 'active')->first();
            if (!$mainSafe) {
                return response()->json([
                    'success' => false,
                    'message' => 'تعذر تحديد الخزينة الرئيسية لطلب الفكة منها.'
                ], 422);
            }
            $fromSafeId = $mainSafe->id;
        }

        $count = ChangeRequest::count() + 1;
        $reqNumber = 'CRQ-' . date('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);

        $changeRequest = ChangeRequest::create([
            'tenant_id' => $tenantId,
            'request_number' => $reqNumber,
            'from_safe_id' => $fromSafeId,
            'to_safe_id' => $validated['to_safe_id'],
            'shift_id' => $validated['shift_id'] ?? null,
            'cashier_id' => $this->currentUserId(),
            'total_amount' => $validated['total_amount'],
            'denominations_breakdown' => $validated['denominations_breakdown'],
            'status' => 'pending',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إرسال طلب الفكة للمشرف بنجاح',
            'data' => $changeRequest->load(['fromSafe', 'toSafe', 'cashier'])
        ], 201);
    }

    /**
     * Fulfill Change Request (Module 11-G)
     */
    public function fulfillChangeRequest(Request $request, $id)
    {
        $changeRequest = ChangeRequest::findOrFail($id);

        if ($changeRequest->status !== 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'طلب الفكة ليس في حالة انتظار.'
            ], 422);
        }

        $fromSafe = Safe::findOrFail($changeRequest->from_safe_id);
        $toSafe = Safe::findOrFail($changeRequest->to_safe_id);
        $amount = (float) $changeRequest->total_amount;

        if ($fromSafe->current_balance < $amount && !$fromSafe->allow_overdraft) {
            $sym = CurrencyHelper::symbol($fromSafe->currency_code ?: $fromSafe->tenant_id);
            return response()->json([
                'success' => false,
                'message' => "رصيد الخزينة المصدر ({$fromSafe->name_ar}) لا يكفي لصرف الفكة ({$fromSafe->current_balance} {$sym})."
            ], 422);
        }

        try {
            DB::transaction(function () use ($changeRequest, $fromSafe, $toSafe, $amount) {
                // Deduct from Main Safe as float_feed / transfer_out
                $this->treasuryService->recordTransaction(
                    $fromSafe->id,
                    'credit',
                    'transfer_out',
                    $amount,
                    "صرف تغذية فكة لدرج [{$toSafe->name_ar}] - إذن طلب: {$changeRequest->request_number}",
                    ['shift_id' => $changeRequest->shift_id]
                );

                // Add to POS Drawer Safe as float_feed
                $this->treasuryService->recordTransaction(
                    $toSafe->id,
                    'debit',
                    'float_feed',
                    $amount,
                    "استلام تغذية فكة من [{$fromSafe->name_ar}] - إذن طلب: {$changeRequest->request_number}",
                    ['shift_id' => $changeRequest->shift_id]
                );

                $changeRequest->update([
                    'status' => 'fulfilled',
                    'fulfilled_by' => $this->currentUserId(),
                    'fulfilled_at' => now(),
                ]);
            });

            return response()->json([
                'success' => true,
                'message' => 'تمت تلبية طلب الفكة وتغذية رصيد الدرج بنجاح',
                'data' => $changeRequest->fresh(['fromSafe', 'toSafe', 'cashier', 'fulfiller'])
            ]);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * Reject Change Request (Module 11-G)
     */
    public function rejectChangeRequest(Request $request, $id)
    {
        $changeRequest = ChangeRequest::findOrFail($id);

        if ($changeRequest->status !== 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن رفض طلب فكة غير معلق.'
            ], 422);
        }

        $changeRequest->update([
            'status' => 'rejected',
            'fulfilled_by' => $this->currentUserId(),
            'fulfilled_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم رفض طلب الفكة بنجاح'
        ]);
    }
}

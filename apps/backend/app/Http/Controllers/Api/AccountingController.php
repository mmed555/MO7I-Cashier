<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChartOfAccount;
use App\Models\FiscalYear;
use App\Models\JournalEntry;
use App\Services\AccountingService;
use App\Services\EnsureTenantDefaultsService;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AccountingController extends Controller
{
    protected AccountingService $accountingService;

    public function __construct(AccountingService $accountingService)
    {
        $this->accountingService = $accountingService;
    }

    protected function currentTenantId(): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null;
    }

    /**
     * Get Chart of Accounts (دليل وشجرة الحسابات)
     */
    public function chartOfAccounts(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $query = ChartOfAccount::with(['parent'])->orderBy('code', 'asc');

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('is_leaf')) {
            $query->where('is_leaf', filter_var($request->is_leaf, FILTER_VALIDATE_BOOLEAN));
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(code, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(name_ar, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(name_en, '')) LIKE ?", ["%{$term}%"]);
            });
        }

        $accounts = $query->get();

        // Summary statistics
        $stats = [
            'total_assets' => (float) ChartOfAccount::where('type', 'asset')->where('is_leaf', true)->sum('current_balance'),
            'total_liabilities' => (float) ChartOfAccount::where('type', 'liability')->where('is_leaf', true)->sum('current_balance'),
            'total_equity' => (float) ChartOfAccount::where('type', 'equity')->where('is_leaf', true)->sum('current_balance'),
            'total_revenues' => (float) ChartOfAccount::where('type', 'revenue')->where('is_leaf', true)->sum('current_balance'),
            'total_expenses' => (float) ChartOfAccount::where('type', 'expense')->where('is_leaf', true)->sum('current_balance'),
            'accounts_count' => $accounts->count(),
        ];

        return response()->json([
            'success' => true,
            'data' => [
                'accounts' => $accounts,
                'stats' => $stats,
            ]
        ]);
    }

    /**
     * Store Sub-Account in Chart of Accounts
     */
    public function storeAccount(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();
        $tenantId = $this->currentTenantId();

        $validated = $request->validate([
            'parent_id' => [
                'required',
                Rule::exists('chart_of_accounts', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('chart_of_accounts', 'code')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'name_ar' => 'required|string|max:150',
            'name_en' => 'nullable|string|max:150',
            'notes' => 'nullable|string',
        ]);

        $parent = ChartOfAccount::findOrFail($validated['parent_id']);

        $account = ChartOfAccount::create([
            'tenant_id' => $tenantId,
            'parent_id' => $parent->id,
            'code' => $validated['code'],
            'name_ar' => $validated['name_ar'],
            'name_en' => $validated['name_en'] ?? null,
            'type' => $parent->type,
            'nature' => $parent->nature,
            'level' => $parent->level + 1,
            'is_leaf' => true,
            'is_system' => false,
            'current_balance' => 0.00,
            'notes' => $validated['notes'] ?? null,
            'is_active' => true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء الحساب المحاسبي الفرعي بنجاح',
            'data' => $account
        ], 201);
    }

    /**
     * Update Account
     */
    public function updateAccount(Request $request, $id)
    {
        $account = ChartOfAccount::findOrFail($id);

        $validated = $request->validate([
            'name_ar' => 'sometimes|required|string|max:150',
            'name_en' => 'nullable|string|max:150',
            'notes' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $account->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الحساب بنجاح',
            'data' => $account
        ]);
    }

    /**
     * Delete Account
     */
    public function destroyAccount($id)
    {
        $account = ChartOfAccount::findOrFail($id);

        if ($account->is_system) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف الحسابات النظامية الأساسية.'
            ], 422);
        }

        if ($account->children()->count() > 0) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف هذا الحساب لأنه يحتوي على حسابات فرعية تابعة له.'
            ], 422);
        }

        if ($account->journalLines()->count() > 0 || abs($account->current_balance) > 0) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف هذا الحساب لأنه مسجل به قيود محاسبية أو رصيده الحالي لا يساوي صفراً.'
            ], 422);
        }

        $account->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الحساب بنجاح'
        ]);
    }

    /**
     * List Journal Entries (دفتر اليومية العامة)
     */
    public function listJournalEntries(Request $request)
    {
        $query = JournalEntry::with(['lines.account', 'creator', 'fiscalYear'])
            ->latest('entry_date')
            ->latest('id');

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('from_date')) {
            $query->whereDate('entry_date', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->whereDate('entry_date', '<=', $request->to_date);
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw("LOWER(COALESCE(entry_number, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(notes, '')) LIKE ?", ["%{$term}%"])
                  ->orWhereRaw("LOWER(COALESCE(source_document_number, '')) LIKE ?", ["%{$term}%"]);
            });
        }

        $entries = $query->paginate($request->input('per_page', 25));

        return response()->json([
            'success' => true,
            'data' => $entries
        ]);
    }

    /**
     * Store Manual Journal Entry (إنشاء قيد يدوي متزن)
     */
    public function storeJournalEntry(Request $request)
    {
        $validated = $request->validate([
            'entry_date' => 'required|date',
            'notes' => 'required|string|max:500',
            'lines' => 'required|array|min:2',
            'lines.*.account_id' => 'required|exists:chart_of_accounts,id',
            'lines.*.debit' => 'required|numeric|min:0',
            'lines.*.credit' => 'required|numeric|min:0',
            'lines.*.description' => 'nullable|string|max:255',
            'lines.*.cost_center' => 'nullable|string|max:100',
        ]);

        try {
            $entry = $this->accountingService->postEntry([
                'entry_date' => $validated['entry_date'],
                'type' => 'manual',
                'notes' => $validated['notes'],
                'lines' => $validated['lines'],
            ], $this->currentUserId());

            return response()->json([
                'success' => true,
                'message' => "تم تسجيل واعتماد القيد المحاسبي بنجاح رقم [{$entry->entry_number}]",
                'data' => $entry->load('lines.account')
            ], 201);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * Show Single Journal Entry
     */
    public function showJournalEntry($id)
    {
        $entry = JournalEntry::with(['lines.account', 'creator', 'poster', 'fiscalYear'])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $entry
        ]);
    }

    /**
     * Trial Balance (ميزان المراجعة)
     */
    public function trialBalance(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $report = $this->accountingService->getTrialBalance(
            $request->input('from_date'),
            $request->input('to_date')
        );

        return response()->json([
            'success' => true,
            'data' => $report
        ]);
    }

    /**
     * Income Statement / P&L (قائمة الدخل والأرباح والخسائر)
     */
    public function incomeStatement(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $report = $this->accountingService->getIncomeStatement(
            $request->input('from_date'),
            $request->input('to_date')
        );

        return response()->json([
            'success' => true,
            'data' => $report
        ]);
    }

    /**
     * Balance Sheet (الميزانية العمومية)
     */
    public function balanceSheet(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $report = $this->accountingService->getBalanceSheet(
            $request->input('as_of_date')
        );

        return response()->json([
            'success' => true,
            'data' => $report
        ]);
    }

    /**
     * General Ledger for Account (دفتر الأستاذ العام)
     */
    public function generalLedger(Request $request, $accountId)
    {
        $report = $this->accountingService->getGeneralLedger(
            $accountId,
            $request->input('from_date'),
            $request->input('to_date')
        );

        return response()->json([
            'success' => true,
            'data' => $report
        ]);
    }

    /**
     * Zakat & Tax Summary (حاسبة الزكاة والإقرار الضريبي)
     */
    public function zakatAndTax(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $year = $request->input('year', date('Y'));
        $report = $this->accountingService->getZakatAndTaxSummary((int) $year);

        return response()->json([
            'success' => true,
            'data' => $report
        ]);
    }

    /**
     * Post Zakat Adjusting Entry (توليد قيد استحقاق الزكاة آلياً)
     */
    public function postZakatEntry(Request $request)
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $validated = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'safe_id' => 'nullable|exists:safes,id',
            'notes' => 'nullable|string',
        ]);

        $amount = (float) $validated['amount'];
        $zakatExpenseAcc = ChartOfAccount::where('code', '5207')->firstOrFail();
        
        // Target Credit: If paid from safe immediately, choose 1111 or default payable
        $creditAcc = ChartOfAccount::where('code', '1111')->firstOrFail();

        try {
            $entry = $this->accountingService->postEntry([
                'entry_date' => date('Y-m-d'),
                'type' => 'adjustment',
                'notes' => $validated['notes'] ?? 'قيد إثبات وسداد الزكاة الشرعية السنوية',
                'lines' => [
                    [
                        'account_id' => $zakatExpenseAcc->id,
                        'debit' => $amount,
                        'credit' => 0,
                        'description' => 'إثبات استحقاق الزكاة الشرعية للعام المالي',
                    ],
                    [
                        'account_id' => $creditAcc->id,
                        'debit' => 0,
                        'credit' => $amount,
                        'description' => 'سداد الزكاة خصماً من الخزينة الرئيسية',
                    ],
                ]
            ], $this->currentUserId());

            return response()->json([
                'success' => true,
                'message' => "تم توليد واعتماد قيد الزكاة الشرعية بنجاح رقم [{$entry->entry_number}]",
                'data' => $entry
            ]);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 422);
        }
    }

    /**
     * Lock/Close Fiscal Period
     */
    public function lockFiscalPeriod(Request $request)
    {
        $validated = $request->validate([
            'lock_date' => 'required|date',
        ]);

        $year = FiscalYear::latest('id')->first();
        if ($year) {
            $year->update(['lock_date' => $validated['lock_date']]);
        }

        return response()->json([
            'success' => true,
            'message' => "تم تجميد وإقفال الفترة المالية حتى تاريخ [{$validated['lock_date']}] بنجاح."
        ]);
    }

    /**
     * Helper to retrieve current authenticated user id
     */
    protected function currentUserId(): int
    {
        return auth()->id() ?? (\App\Models\User::first()?->id ?? 1);
    }
}

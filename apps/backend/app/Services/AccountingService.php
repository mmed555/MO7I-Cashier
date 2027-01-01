<?php

namespace App\Services;

use App\Models\ChartOfAccount;
use App\Models\FiscalYear;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Support\CurrencyHelper;
use Exception;
use Illuminate\Support\Facades\DB;

class AccountingService
{
    /**
     * Post a balanced double-entry journal entry
     */
    public function postEntry(array $data, ?int $userId = null): JournalEntry
    {
        $lines = $data['lines'] ?? [];
        if (count($lines) < 2) {
            throw new Exception("يجب أن يحتوي القيد المحاسبي المزدوج على طرفين على الأقل (مدين ودائن).");
        }

        $totalDebit = 0.00;
        $totalCredit = 0.00;

        foreach ($lines as $line) {
            $totalDebit += round((float) ($line['debit'] ?? 0), 2);
            $totalCredit += round((float) ($line['credit'] ?? 0), 2);
        }

        $totalDebit = round($totalDebit, 2);
        $totalCredit = round($totalCredit, 2);

        // Strict Balance Guard: Debit must equal Credit
        if (abs($totalDebit - $totalCredit) > 0.001) {
            $sym = CurrencyHelper::symbol();
            throw new Exception("القيد غير متزن محاسبياً! إجمالي المدين ({$totalDebit} {$sym}) لا يتطابق مع إجمالي الدائن ({$totalCredit} {$sym}). الفارق: " . abs($totalDebit - $totalCredit) . " {$sym}.");
        }

        if ($totalDebit <= 0) {
            throw new Exception("قيمة القيد المحاسبي يجب أن تكون أكبر من صفر.");
        }

        return DB::transaction(function () use ($data, $lines, $totalDebit, $totalCredit, $userId) {
            $entryDate = $data['entry_date'] ?? date('Y-m-d');
            $year = date('Y', strtotime($entryDate));

            // Check active fiscal year lock date under lock
            $fiscalYear = FiscalYear::where('start_date', '<=', $entryDate)
                ->where('end_date', '>=', $entryDate)
                ->lockForUpdate()
                ->first();

            if ($fiscalYear && $fiscalYear->lock_date && $entryDate <= $fiscalYear->lock_date->format('Y-m-d')) {
                throw new Exception("لا يمكن تسجيل قيود في هذه الفترة المالية، حيث تم إقفال العمليات حتى تاريخ {$fiscalYear->lock_date->format('Y-m-d')}.");
            }

            // Lock all affected accounts in deterministic order to prevent race conditions and deadlocks
            $accountIds = array_values(array_unique(array_map(
                fn ($line) => (int) $line['account_id'],
                $lines
            )));
            sort($accountIds);

            $lockedAccounts = ChartOfAccount::whereIn('id', $accountIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($accountIds as $accId) {
                if (!$lockedAccounts->has($accId)) {
                    throw new \Illuminate\Database\Eloquent\ModelNotFoundException("ChartOfAccount [{$accId}] not found.");
                }
            }

            // Generate sequential entry number (avoid aggregate + FOR UPDATE on PostgreSQL)
            $count = JournalEntry::whereYear('entry_date', $year)->lockForUpdate()->pluck('id')->count() + 1;
            $entryNumber = $data['entry_number'] ?? ('JE-' . $year . '-' . str_pad((string) $count, 5, '0', STR_PAD_LEFT));

            $entry = JournalEntry::create([
                'entry_number' => $entryNumber,
                'entry_date' => $entryDate,
                'type' => $data['type'] ?? 'manual',
                'source_document_type' => $data['source_document_type'] ?? null,
                'source_document_id' => $data['source_document_id'] ?? null,
                'source_document_number' => $data['source_document_number'] ?? null,
                'total_debit' => $totalDebit,
                'total_credit' => $totalCredit,
                'is_balanced' => true,
                'status' => 'posted',
                'notes' => $data['notes'] ?? null,
                'fiscal_year_id' => $fiscalYear?->id,
                'created_by' => $userId,
                'posted_by' => $userId,
                'posted_at' => now(),
            ]);

            foreach ($lines as $line) {
                /** @var ChartOfAccount $account */
                $account = $lockedAccounts->get((int) $line['account_id']);
                $debit = round((float) ($line['debit'] ?? 0), 2);
                $credit = round((float) ($line['credit'] ?? 0), 2);

                JournalEntryLine::create([
                    'journal_entry_id' => $entry->id,
                    'account_id' => $account->id,
                    'debit' => $debit,
                    'credit' => $credit,
                    'description' => $line['description'] ?? $data['notes'] ?? 'قيد محاسبي',
                    'cost_center' => $line['cost_center'] ?? 'الفرع الرئيسي',
                ]);

                // Update Account Balance according to its nature (account row is locked)
                $delta = $account->nature === 'debit' ? ($debit - $credit) : ($credit - $debit);
                $account->current_balance = round((float) $account->current_balance + $delta, 2);
                $account->save();
            }

            return $entry;
        });
    }

    /**
     * Post an idempotent reversing journal entry for a previously posted source document.
     */
    public function reverseBySource(
        string $sourceType,
        int $sourceId,
        string $reason,
        ?int $userId = null,
    ): ?JournalEntry {
        $reversalType = $sourceType . 'Reversal';

        return DB::transaction(function () use ($sourceType, $sourceId, $reversalType, $reason, $userId) {
            $original = JournalEntry::with('lines')
                ->where('source_document_type', $sourceType)
                ->where('source_document_id', $sourceId)
                ->where('status', 'posted')
                ->latest('id')
                ->lockForUpdate()
                ->first();

            if (!$original || $original->lines->count() < 2) {
                return null;
            }

            $alreadyReversed = JournalEntry::where('source_document_type', $reversalType)
                ->where('source_document_id', $sourceId)
                ->lockForUpdate()
                ->exists();
            if ($alreadyReversed) {
                return null;
            }

            $reversedLines = $original->lines->map(function ($line) use ($reason) {
                return [
                    'account_id' => $line->account_id,
                    'debit' => round((float) $line->credit, 2),
                    'credit' => round((float) $line->debit, 2),
                    'description' => "عكس قيد: {$reason}",
                    'cost_center' => $line->cost_center ?? 'الفرع الرئيسي',
                ];
            })->values()->all();

            return $this->postEntry([
                'entry_date' => date('Y-m-d'),
                'type' => 'automated',
                'source_document_type' => $reversalType,
                'source_document_id' => $sourceId,
                'source_document_number' => $original->source_document_number,
                'notes' => "قيد عكسي آلي للقيد [{$original->entry_number}] - {$reason}",
                'lines' => $reversedLines,
            ], $userId);
        });
    }

    /**
     * Trial Balance (ميزان المراجعة)
     */
    public function getTrialBalance(?string $fromDate = null, ?string $toDate = null): array
    {
        $accounts = ChartOfAccount::where('is_active', true)
            ->orderBy('code', 'asc')
            ->get();

        $rows = [];
        $totalDebit = 0.00;
        $totalCredit = 0.00;

        foreach ($accounts as $acc) {
            $linesQuery = JournalEntryLine::where('account_id', $acc->id)
                ->whereHas('entry', function ($q) use ($fromDate, $toDate) {
                    $q->where('status', 'posted');
                    if ($fromDate) $q->whereDate('entry_date', '>=', $fromDate);
                    if ($toDate) $q->whereDate('entry_date', '<=', $toDate);
                });

            $debitSum = (float) $linesQuery->sum('debit');
            $creditSum = (float) $linesQuery->sum('credit');

            // Skip zero leaf accounts if filtering by dates
            if ($acc->is_leaf && $debitSum == 0 && $creditSum == 0 && abs($acc->current_balance) == 0) {
                continue;
            }

            $netBalance = $acc->nature === 'debit' ? ($debitSum - $creditSum) : ($creditSum - $debitSum);
            if (!$fromDate && !$toDate) {
                $netBalance = (float) $acc->current_balance;
            }

            $endingDebit = $acc->nature === 'debit' ? max(0, $netBalance) : 0;
            $endingCredit = $acc->nature === 'credit' ? max(0, $netBalance) : 0;

            if ($acc->is_leaf) {
                $totalDebit += $endingDebit;
                $totalCredit += $endingCredit;
            }

            $rows[] = [
                'id' => $acc->id,
                'code' => $acc->code,
                'name_ar' => $acc->name_ar,
                'type' => $acc->type,
                'nature' => $acc->nature,
                'level' => $acc->level,
                'is_leaf' => $acc->is_leaf,
                'period_debit' => $debitSum,
                'period_credit' => $creditSum,
                'ending_debit' => $endingDebit,
                'ending_credit' => $endingCredit,
                'current_balance' => $netBalance,
            ];
        }

        return [
            'rows' => $rows,
            'total_debit' => round($totalDebit, 2),
            'total_credit' => round($totalCredit, 2),
            'is_balanced' => abs($totalDebit - $totalCredit) < 0.01,
            'discrepancy' => abs(round($totalDebit - $totalCredit, 2)),
        ];
    }

    /**
     * Income Statement / P&L (قائمة الدخل والأرباح والخسائر)
     */
    public function getIncomeStatement(?string $fromDate = null, ?string $toDate = null): array
    {
        $revenueAccounts = ChartOfAccount::where('type', 'revenue')
            ->where('is_leaf', true)
            ->get();

        $cogsAccount = ChartOfAccount::where('code', '5101')->first();
        $expenseAccounts = ChartOfAccount::where('type', 'expense')
            ->where('code', '!=', '5101')
            ->where('is_leaf', true)
            ->get();

        // Total Revenues
        $revenuesList = [];
        $grossSales = 0.00;
        $returns = 0.00;
        $otherIncome = 0.00;

        foreach ($revenueAccounts as $rev) {
            $lines = JournalEntryLine::where('account_id', $rev->id)
                ->whereHas('entry', function ($q) use ($fromDate, $toDate) {
                    $q->where('status', 'posted');
                    if ($fromDate) $q->whereDate('entry_date', '>=', $fromDate);
                    if ($toDate) $q->whereDate('entry_date', '<=', $toDate);
                });

            $balance = (float) ($rev->nature === 'credit'
                ? ($lines->sum('credit') - $lines->sum('debit'))
                : ($lines->sum('debit') - $lines->sum('credit')));

            if (!$fromDate && !$toDate) {
                $balance = (float) $rev->current_balance;
            }

            if ($rev->code === '4101') $grossSales = $balance;
            elseif ($rev->code === '4102') $returns = abs($balance);
            else $otherIncome += $balance;

            $revenuesList[] = [
                'code' => $rev->code,
                'name_ar' => $rev->name_ar,
                'amount' => $balance,
            ];
        }

        $netSales = max(0, $grossSales - $returns);
        $totalRevenues = $netSales + $otherIncome;

        // Cost of Goods Sold (COGS)
        $cogsAmount = 0.00;
        if ($cogsAccount) {
            $cogsLines = JournalEntryLine::where('account_id', $cogsAccount->id)
                ->whereHas('entry', function ($q) use ($fromDate, $toDate) {
                    $q->where('status', 'posted');
                    if ($fromDate) $q->whereDate('entry_date', '>=', $fromDate);
                    if ($toDate) $q->whereDate('entry_date', '<=', $toDate);
                });
            $cogsAmount = (float) ($cogsLines->sum('debit') - $cogsLines->sum('credit'));
            if (!$fromDate && !$toDate) {
                $cogsAmount = (float) $cogsAccount->current_balance;
            }
        }

        // Gross Profit
        $grossProfit = $netSales - $cogsAmount;

        // Operating Expenses
        $expensesList = [];
        $totalOperatingExpenses = 0.00;

        foreach ($expenseAccounts as $exp) {
            $lines = JournalEntryLine::where('account_id', $exp->id)
                ->whereHas('entry', function ($q) use ($fromDate, $toDate) {
                    $q->where('status', 'posted');
                    if ($fromDate) $q->whereDate('entry_date', '>=', $fromDate);
                    if ($toDate) $q->whereDate('entry_date', '<=', $toDate);
                });

            $balance = (float) ($lines->sum('debit') - $lines->sum('credit'));
            if (!$fromDate && !$toDate) {
                $balance = (float) $exp->current_balance;
            }

            $totalOperatingExpenses += $balance;
            $expensesList[] = [
                'code' => $exp->code,
                'name_ar' => $exp->name_ar,
                'amount' => $balance,
            ];
        }

        $netProfit = ($grossProfit + $otherIncome) - $totalOperatingExpenses;

        return [
            'gross_sales' => round($grossSales, 2),
            'sales_returns' => round($returns, 2),
            'net_sales' => round($netSales, 2),
            'other_income' => round($otherIncome, 2),
            'total_revenues' => round($totalRevenues, 2),
            'cogs' => round($cogsAmount, 2),
            'gross_profit' => round($grossProfit, 2),
            'expenses' => $expensesList,
            'total_operating_expenses' => round($totalOperatingExpenses, 2),
            'net_profit' => round($netProfit, 2),
            'profit_margin_percent' => $totalRevenues > 0 ? round(($netProfit / $totalRevenues) * 100, 2) : 0,
        ];
    }

    /**
     * Balance Sheet (الميزانية العمومية والمركز المالي)
     */
    public function getBalanceSheet(?string $asOfDate = null): array
    {
        $assets = ChartOfAccount::where('type', 'asset')
            ->where('is_leaf', true)
            ->get();

        $liabilities = ChartOfAccount::where('type', 'liability')
            ->where('is_leaf', true)
            ->get();

        $equities = ChartOfAccount::where('type', 'equity')
            ->where('is_leaf', true)
            ->get();

        $totalAssets = (float) $assets->sum('current_balance');
        $totalLiabilities = (float) $liabilities->sum('current_balance');
        $totalEquityWithoutProfit = (float) $equities->sum('current_balance');

        // Net income for the current period belongs to Equity
        $incomeStmt = $this->getIncomeStatement(null, $asOfDate);
        $currentPeriodNetProfit = $incomeStmt['net_profit'];

        $totalEquityAndRetainedEarnings = $totalEquityWithoutProfit + $currentPeriodNetProfit;
        $totalLiabilitiesAndEquity = $totalLiabilities + $totalEquityAndRetainedEarnings;

        return [
            'assets' => $assets->map(fn($a) => ['code' => $a->code, 'name_ar' => $a->name_ar, 'balance' => (float) $a->current_balance]),
            'total_assets' => round($totalAssets, 2),
            'liabilities' => $liabilities->map(fn($l) => ['code' => $l->code, 'name_ar' => $l->name_ar, 'balance' => (float) $l->current_balance]),
            'total_liabilities' => round($totalLiabilities, 2),
            'equity' => $equities->map(fn($e) => ['code' => $e->code, 'name_ar' => $e->name_ar, 'balance' => (float) $e->current_balance]),
            'current_period_net_profit' => round($currentPeriodNetProfit, 2),
            'total_equity' => round($totalEquityAndRetainedEarnings, 2),
            'total_liabilities_and_equity' => round($totalLiabilitiesAndEquity, 2),
            'is_balanced' => abs($totalAssets - $totalLiabilitiesAndEquity) < 0.05,
            'discrepancy' => abs(round($totalAssets - $totalLiabilitiesAndEquity, 2)),
        ];
    }

    /**
     * General Ledger for a specific account (دفتر الأستاذ العام)
     */
    public function getGeneralLedger(int $accountId, ?string $fromDate = null, ?string $toDate = null): array
    {
        $account = ChartOfAccount::findOrFail($accountId);

        $query = JournalEntryLine::with(['entry'])
            ->where('account_id', $accountId)
            ->whereHas('entry', function ($q) use ($fromDate, $toDate) {
                $q->where('status', 'posted');
                if ($fromDate) $q->whereDate('entry_date', '>=', $fromDate);
                if ($toDate) $q->whereDate('entry_date', '<=', $toDate);
            });

        $lines = $query->orderBy('id', 'asc')->get();

        $running = 0.00;
        $detailedLines = [];

        foreach ($lines as $line) {
            $debit = (float) $line->debit;
            $credit = (float) $line->credit;

            if ($account->nature === 'debit') {
                $running += ($debit - $credit);
            } else {
                $running += ($credit - $debit);
            }

            $detailedLines[] = [
                'id' => $line->id,
                'entry_number' => $line->entry->entry_number,
                'entry_date' => $line->entry->entry_date->format('Y-m-d'),
                'description' => $line->description,
                'cost_center' => $line->cost_center,
                'debit' => $debit,
                'credit' => $credit,
                'running_balance' => round($running, 2),
            ];
        }

        return [
            'account' => $account,
            'lines' => $detailedLines,
            'ending_balance' => round($running, 2),
            'total_debit' => round($lines->sum('debit'), 2),
            'total_credit' => round($lines->sum('credit'), 2),
        ];
    }

    /**
     * Zakat Calculation & Tax Returns Summary (حاسبة الزكاة والإقرار الضريبي)
     */
    public function getZakatAndTaxSummary(?int $year = null): array
    {
        $year = $year ?: date('Y');
        $incomeStmt = $this->getIncomeStatement("{$year}-01-01", "{$year}-12-31");
        $netProfit = $incomeStmt['net_profit'];

        // 1. Zakat Base: (Paid Capital 3100 + Retained Earnings 3200 + Net Profit) - Fixed Assets Net (1500)
        $capital = (float) (ChartOfAccount::where('code', '3100')->value('current_balance') ?? 0);
        $retained = (float) (ChartOfAccount::where('code', '3200')->value('current_balance') ?? 0);
        $fixedAssets = (float) (ChartOfAccount::where('code', '1510')->value('current_balance') ?? 0)
                     + (float) (ChartOfAccount::where('code', '1520')->value('current_balance') ?? 0);

        $zakatBase = max(0, ($capital + $retained + $netProfit) - $fixedAssets);
        $zakatDue = round($zakatBase * 0.025, 2); // 2.5% Hijri/Gregorian standard

        // 2. VAT Return (ضريبة القيمة المضافة)
        // Output VAT collected on sales (Account 2120)
        $vatOutputAcc = ChartOfAccount::where('code', '2120')->first();
        $vatOutput = (float) ($vatOutputAcc ? $vatOutputAcc->current_balance : 0);

        // Input VAT paid on operational expenses and purchases (estimated or recorded)
        $vatInput = 0.00; // Deductible VAT on purchases

        $netVatPayable = max(0, $vatOutput - $vatInput);

        return [
            'year' => $year,
            'zakat' => [
                'capital' => $capital,
                'retained_earnings' => $retained,
                'annual_net_profit' => $netProfit,
                'deductible_fixed_assets' => $fixedAssets,
                'zakat_base' => round($zakatBase, 2),
                'zakat_rate_percent' => 2.5,
                'zakat_due_amount' => $zakatDue,
            ],
            'vat' => [
                'gross_sales_taxable' => $incomeStmt['gross_sales'],
                'output_vat_collected' => round($vatOutput, 2),
                'input_vat_deductible' => round($vatInput, 2),
                'net_vat_payable' => round($netVatPayable, 2),
            ],
        ];
    }
}

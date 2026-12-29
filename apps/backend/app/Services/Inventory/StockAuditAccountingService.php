<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\StockAudit;
use App\Services\AccountingService;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Best-effort double-entry accounting poster for stock audit variances.
 * Follows the same safe pattern as SalesController: skips cleanly when
 * the tenant has not seeded ChartOfAccount / FiscalYear tables.
 */
final class StockAuditAccountingService
{
    public function __construct(
        private readonly AccountingService $accountingService,
    ) {
    }

    public function postAuditVariance(
        StockAudit $audit,
        float $shortageValue,
        float $surplusValue,
        ?int $userId = null,
    ): ?JournalEntry {
        $shortage = round(max(0.0, $shortageValue), 2);
        $surplus = round(max(0.0, $surplusValue), 2);

        if ($shortage <= 0 && $surplus <= 0) {
            return null;
        }

        if (!Schema::hasTable('chart_of_accounts') || !Schema::hasTable('journal_entries')) {
            return null;
        }

        try {
            $inventoryAccount = ChartOfAccount::whereIn('code', ['1201', '1210', '1200'])
                ->where('is_leaf', true)
                ->orderByRaw("CASE code WHEN '1201' THEN 0 WHEN '1210' THEN 1 ELSE 2 END")
                ->first();

            $shortageExpenseAccount = ChartOfAccount::whereIn('code', ['5208', '5100', '5204'])
                ->where('is_leaf', true)
                ->orderByRaw("CASE code WHEN '5208' THEN 0 WHEN '5100' THEN 1 ELSE 2 END")
                ->first();

            $surplusIncomeAccount = ChartOfAccount::where('code', '4200')
                ->where('is_leaf', true)
                ->first();

            if (!$inventoryAccount) {
                Log::warning("Accounting auto-post skipped for stock audit {$audit->audit_number}: inventory account (1201/1210/1200) not found.");
                return null;
            }

            $lines = [];

            if ($shortage > 0) {
                if ($shortageExpenseAccount) {
                    $lines[] = [
                        'account_id' => $shortageExpenseAccount->id,
                        'debit' => $shortage,
                        'credit' => 0,
                        'description' => "عجز جرد مخزني [{$audit->audit_number}]",
                    ];
                    $lines[] = [
                        'account_id' => $inventoryAccount->id,
                        'debit' => 0,
                        'credit' => $shortage,
                        'description' => "تخفيض المخزون بعجز الجرد [{$audit->audit_number}]",
                    ];
                } else {
                    Log::warning("Stock audit shortage entry skipped for {$audit->audit_number}: expense account (5208/5100/5204) not found.");
                }
            }

            if ($surplus > 0) {
                if ($surplusIncomeAccount) {
                    $lines[] = [
                        'account_id' => $inventoryAccount->id,
                        'debit' => $surplus,
                        'credit' => 0,
                        'description' => "زيادة مخزون من الجرد [{$audit->audit_number}]",
                    ];
                    $lines[] = [
                        'account_id' => $surplusIncomeAccount->id,
                        'debit' => 0,
                        'credit' => $surplus,
                        'description' => "أرباح تسوية زيادة جرد [{$audit->audit_number}]",
                    ];
                } else {
                    Log::warning("Stock audit surplus entry skipped for {$audit->audit_number}: surplus account (4200) not found (never falls back to sales revenue 4101).");
                }
            }

            if (count($lines) < 2) {
                return null;
            }

            return $this->accountingService->postEntry([
                'entry_date' => date('Y-m-d'),
                'type' => 'automated',
                'source_document_type' => 'StockAudit',
                'source_document_id' => $audit->id,
                'source_document_number' => $audit->audit_number,
                'notes' => "قيد تسوية جرد مخزني رقم [{$audit->audit_number}]",
                'lines' => $lines,
            ], $userId);
        } catch (\Throwable $e) {
            Log::warning("Accounting auto-post skipped for stock audit {$audit->audit_number}: " . $e->getMessage());
            return null;
        }
    }
}

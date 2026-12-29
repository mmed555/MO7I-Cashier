<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ChartOfAccount;
use App\Models\DamagedGoods;
use App\Models\JournalEntry;
use App\Services\AccountingService;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Best-effort double-entry accounting poster for manual damaged/expired goods records.
 * Follows the exact same safe pattern as StockAuditAccountingService: skips cleanly when
 * ChartOfAccount / JournalEntry / FiscalYear tables are not seeded for the tenant.
 */
final class WasteAccountingService
{
    public function __construct(
        private readonly AccountingService $accountingService,
    ) {
    }

    public function postWaste(DamagedGoods $record, ?int $userId = null): ?JournalEntry
    {
        $amount = round(max(0.0, (float) $record->total_cost), 2);
        if ($amount <= 0) {
            return null;
        }

        return $this->postPair(
            record: $record,
            amount: $amount,
            reverse: false,
            userId: $userId,
        );
    }

    public function postWasteReversal(DamagedGoods $record, ?int $userId = null): ?JournalEntry
    {
        $amount = round(max(0.0, (float) $record->total_cost), 2);
        if ($amount <= 0) {
            return null;
        }

        return $this->postPair(
            record: $record,
            amount: $amount,
            reverse: true,
            userId: $userId,
        );
    }

    private function postPair(
        DamagedGoods $record,
        float $amount,
        bool $reverse,
        ?int $userId,
    ): ?JournalEntry {
        if (!Schema::hasTable('chart_of_accounts') || !Schema::hasTable('journal_entries')) {
            return null;
        }

        try {
            $inventoryAccount = ChartOfAccount::whereIn('code', ['1201', '1210', '1200'])
                ->where('is_leaf', true)
                ->orderByRaw("CASE code WHEN '1201' THEN 0 WHEN '1210' THEN 1 ELSE 2 END")
                ->first();

            $wasteExpenseAccount = ChartOfAccount::whereIn('code', ['5208', '5100', '5204'])
                ->where('is_leaf', true)
                ->orderByRaw("CASE code WHEN '5208' THEN 0 WHEN '5100' THEN 1 ELSE 2 END")
                ->first();

            if (!$inventoryAccount || !$wasteExpenseAccount) {
                return null;
            }

            $ref = (string) $record->tracking_number;

            $lines = $reverse
                ? [
                    [
                        'account_id' => $inventoryAccount->id,
                        'debit' => $amount,
                        'credit' => 0,
                        'description' => "عكس تخفيض مخزون - إلغاء محضر هالك [{$ref}]",
                    ],
                    [
                        'account_id' => $wasteExpenseAccount->id,
                        'debit' => 0,
                        'credit' => $amount,
                        'description' => "عكس خسارة تالف وهالك [{$ref}]",
                    ],
                ]
                : [
                    [
                        'account_id' => $wasteExpenseAccount->id,
                        'debit' => $amount,
                        'credit' => 0,
                        'description' => "خسارة بضاعة تالفة/هالكة ({$record->reason}) [{$ref}]",
                    ],
                    [
                        'account_id' => $inventoryAccount->id,
                        'debit' => 0,
                        'credit' => $amount,
                        'description' => "تخفيض المخزون بموجب محضر هالك [{$ref}]",
                    ],
                ];

            return $this->accountingService->postEntry([
                'entry_date' => date('Y-m-d'),
                'type' => 'automated',
                'source_document_type' => $reverse ? 'DamagedGoodsReversal' : 'DamagedGoods',
                'source_document_id' => $record->id,
                'source_document_number' => $ref,
                'notes' => $reverse
                    ? "قيد عكسي لإلغاء محضر هالك رقم [{$ref}]"
                    : "قيد إثبات بضاعة تالفة/هالكة رقم [{$ref}]",
                'lines' => $lines,
            ], $userId);
        } catch (\Throwable $e) {
            Log::warning("Accounting auto-post skipped for damaged_goods {$record->tracking_number}: " . $e->getMessage());
            return null;
        }
    }
}

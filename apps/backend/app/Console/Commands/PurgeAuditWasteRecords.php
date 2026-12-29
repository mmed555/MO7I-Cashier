<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\DamagedGoods;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Safely purge erroneous auto-generated stock-audit waste rows WITHOUT touching
 * warehouse stock quantities, stock transactions, products, or treasury safes.
 */
class PurgeAuditWasteRecords extends Command
{
    protected $signature = 'inventory:purge-audit-waste
        {--tenant= : Target tenant ID (required)}
        {--audits= : Comma-separated source_audit_id values to purge (required)}
        {--execute : Actually delete matching rows (defaults to dry-run preview)}';

    protected $description = 'Delete erroneous unposted auto-generated stock-audit waste rows without touching stock or treasury balances';

    public function handle(): int
    {
        $tenantId = (int) $this->option('tenant');
        if ($tenantId <= 0) {
            $this->error('Option --tenant is required and must be a positive integer.');
            return self::FAILURE;
        }

        $rawAudits = trim((string) $this->option('audits'));
        if ($rawAudits === '') {
            $this->error('Option --audits is required (comma-separated stock_audit IDs, e.g. --audits=1,2,4).');
            return self::FAILURE;
        }

        $auditIds = array_values(array_unique(array_filter(
            array_map('intval', explode(',', $rawAudits)),
            static fn (int $id): bool => $id > 0,
        )));

        if ($auditIds === []) {
            $this->error('No valid positive audit IDs provided in --audits.');
            return self::FAILURE;
        }

        $query = DamagedGoods::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('source_audit_id')
            ->whereIn('source_audit_id', $auditIds);

        $postedCount = (clone $query)->whereNotNull('journal_entry_id')->count();
        if ($postedCount > 0) {
            $this->error("Refusing to purge: {$postedCount} matching record(s) already have linked journal_entry_id values.");
            return self::FAILURE;
        }

        $rows = (clone $query)
            ->selectRaw('source_audit_id, COUNT(*) as cnt, COALESCE(SUM(COALESCE(base_quantity, quantity)), 0) as total_qty, COALESCE(SUM(total_cost), 0) as total_loss')
            ->groupBy('source_audit_id')
            ->orderBy('source_audit_id')
            ->get();

        $totalCount = (int) $rows->sum('cnt');
        if ($totalCount === 0) {
            $this->info("No matching unposted audit waste rows found for tenant #{$tenantId} and audits [" . implode(',', $auditIds) . '].');
            return self::SUCCESS;
        }

        $this->info("Tenant #{$tenantId} — matching auto-generated unposted damaged_goods rows:");
        foreach ($rows as $row) {
            $this->line(sprintf(
                '  audit #%d: %d rows | qty=%.2f | total_cost=%.2f',
                (int) $row->source_audit_id,
                (int) $row->cnt,
                (float) $row->total_qty,
                (float) $row->total_loss,
            ));
        }

        $totalQty = (float) $rows->sum('total_qty');
        $totalLoss = (float) $rows->sum('total_loss');
        $this->line(sprintf('TOTAL: %d rows | qty=%.2f | total_cost=%.2f', $totalCount, $totalQty, $totalLoss));

        if (!$this->option('execute')) {
            $this->warn('DRY RUN ONLY — no rows deleted. Re-run with --execute to delete (stock & treasury will NOT be modified).');
            return self::SUCCESS;
        }

        $deleted = DB::transaction(function () use ($tenantId, $auditIds): int {
            return DamagedGoods::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereNotNull('source_audit_id')
                ->whereNull('journal_entry_id')
                ->whereIn('source_audit_id', $auditIds)
                ->delete();
        });

        $this->info("Deleted {$deleted} erroneous audit waste row(s) for tenant #{$tenantId}. Inventory quantities and treasury balances were NOT modified.");
        return self::SUCCESS;
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Generates collision-free, sequential per-tenant document numbers
 * (e.g. AUD-20261228-0001, TRF-20261228-0001, DMG-20261228-0001)
 * using row-level locking on `document_sequences`.
 */
final class DocumentSequenceService
{
    public function nextNumber(
        ?int $tenantId,
        string $prefix,
        int $pad = 4,
        ?string $dateKey = null,
    ): string {
        $resolvedPrefix = strtoupper(trim($prefix));
        $resolvedDate = $dateKey ?? date('Ymd');

        $execute = function () use ($tenantId, $resolvedPrefix, $resolvedDate, $pad): string {
            $attempts = 0;

            while ($attempts < 5) {
                $attempts++;

                $query = DB::table('document_sequences')
                    ->where('prefix', $resolvedPrefix)
                    ->where('date_key', $resolvedDate);

                if ($tenantId === null) {
                    $query->whereNull('tenant_id');
                } else {
                    $query->where('tenant_id', $tenantId);
                }

                $row = $query->lockForUpdate()->first();

                if ($row) {
                    $next = ((int) $row->last_number) + 1;
                    DB::table('document_sequences')
                        ->where('id', $row->id)
                        ->update([
                            'last_number' => $next,
                            'updated_at' => now(),
                        ]);

                    return $resolvedPrefix . '-' . $resolvedDate . '-' . str_pad((string) $next, $pad, '0', STR_PAD_LEFT);
                }

                try {
                    DB::table('document_sequences')->insert([
                        'tenant_id' => $tenantId,
                        'prefix' => $resolvedPrefix,
                        'date_key' => $resolvedDate,
                        'last_number' => 1,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);

                    return $resolvedPrefix . '-' . $resolvedDate . '-' . str_pad('1', $pad, '0', STR_PAD_LEFT);
                } catch (QueryException) {
                    // Concurrent insert created the row; loop and increment under lock.
                    if ($attempts >= 5) {
                        throw new \RuntimeException("Unable to allocate sequence number for {$resolvedPrefix}-{$resolvedDate}");
                    }
                }
            }

            throw new \RuntimeException("Unable to allocate sequence number for {$resolvedPrefix}-{$resolvedDate}");
        };

        return DB::transactionLevel() > 0 ? $execute() : DB::transaction($execute);
    }
}

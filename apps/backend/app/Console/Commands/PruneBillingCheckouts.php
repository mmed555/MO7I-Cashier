<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\PendingPlatformCheckout;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Expires stale active checkouts and scrubs onboarding PII while preserving
 * financial/audit records (ADR-0034 Rev 2.2.2).
 */
class PruneBillingCheckouts extends Command
{
    protected $signature = 'billing:prune-checkouts';

    protected $description = 'Expire stale billing checkouts and redact expired onboarding PII.';

    public function handle(): int
    {
        $now = CarbonImmutable::now('UTC');

        // 1. Sweep expired active checkouts deterministically by ORDER BY id.
        $expiredCount = DB::transaction(function () use ($now): int {
            $ids = PendingPlatformCheckout::query()
                ->whereIn('status', ['initiated', 'awaiting_payment', 'awaiting_async_payment'])
                ->where('expires_at', '<=', $now)
                ->orderBy('id')
                ->lockForUpdate()
                ->pluck('id');

            if ($ids->isEmpty()) {
                return 0;
            }

            return PendingPlatformCheckout::query()
                ->whereIn('id', $ids)
                ->update([
                    'status' => 'expired',
                    'updated_at' => $now,
                ]);
        });

        // 2. Redact onboarding PII ONLY (30d non-fulfilled, 90d fulfilled) with SKIP LOCKED.
        $redactedCount = $this->redactBatch(['expired', 'cancelled', 'failed'], $now->subDays(30), $now)
            + $this->redactBatch(['fulfilled'], $now->subDays(90), $now);

        $this->info("Expired: {$expiredCount}, PII redacted: {$redactedCount}");

        return self::SUCCESS;
    }

    /**
     * @param array<int, string> $statuses
     */
    private function redactBatch(array $statuses, CarbonImmutable $cutoff, CarbonImmutable $now): int
    {
        return DB::transaction(function () use ($statuses, $cutoff, $now): int {
            $query = PendingPlatformCheckout::query()
                ->where('purpose', 'onboarding')
                ->whereNull('pii_redacted_at')
                ->whereIn('status', $statuses)
                ->where('updated_at', '<=', $cutoff)
                ->orderBy('id');

            if (DB::getDriverName() === 'pgsql') {
                $query->lock('FOR UPDATE SKIP LOCKED');
            } else {
                $query->lockForUpdate();
            }

            $ids = $query->pluck('id');
            if ($ids->isEmpty()) {
                return 0;
            }

            return PendingPlatformCheckout::query()
                ->whereIn('id', $ids)
                ->where('purpose', 'onboarding')
                ->whereNull('pii_redacted_at')
                ->whereIn('status', $statuses)
                ->update([
                    'onboarding_payload' => null,
                    'owner_email_lower' => null,
                    'store_slug_lower' => null,
                    'pii_redacted_at' => $now,
                    'updated_at' => $now,
                ]);
        });
    }
}

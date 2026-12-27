<?php

namespace App\Services;

use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletDeduction;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class DigitalWalletPlanService
{
    public function __construct(
        protected DigitalServiceAccountingService $digitalAccountingService,
    ) {
    }

    /**
     * Attach live calendar-month target progress, pending previous-month target review,
     * and next installment schedule onto each wallet model with minimal batched queries.
     */
    public function enrichWallets(Collection $wallets, ?Carbon $now = null): Collection
    {
        if ($wallets->isEmpty()) {
            return $wallets;
        }

        $now = ($now ? $now->copy() : Carbon::now());
        $curStart = $now->copy()->startOfMonth();
        $curEnd = $now->copy()->endOfMonth();
        $prevStart = $now->copy()->subMonthNoOverflow()->startOfMonth();
        $prevEnd = $now->copy()->subMonthNoOverflow()->endOfMonth();
        $prevPeriodKey = $prevStart->format('Y-m');

        $targetWalletIds = $wallets
            ->filter(fn (DigitalWallet $w) => ($w->wallet_type ?? 'machine') === 'machine' && ($w->plan_type ?? 'owned') === 'target')
            ->pluck('id')
            ->values()
            ->all();

        $curTotals = [];
        $prevTotals = [];
        $settledPrevIds = [];

        if (!empty($targetWalletIds)) {
            $curTotals = DigitalServiceTransaction::whereIn('wallet_id', $targetWalletIds)
                ->where('status', 'completed')
                ->where(function ($q) {
                    $q->whereNull('direction')->orWhere('direction', 'out');
                })
                ->whereBetween('created_at', [$curStart, $curEnd])
                ->selectRaw('wallet_id, SUM(service_amount) as total_out')
                ->groupBy('wallet_id')
                ->pluck('total_out', 'wallet_id')
                ->all();

            $prevTotals = DigitalServiceTransaction::whereIn('wallet_id', $targetWalletIds)
                ->where('status', 'completed')
                ->where(function ($q) {
                    $q->whereNull('direction')->orWhere('direction', 'out');
                })
                ->whereBetween('created_at', [$prevStart, $prevEnd])
                ->selectRaw('wallet_id, SUM(service_amount) as total_out')
                ->groupBy('wallet_id')
                ->pluck('total_out', 'wallet_id')
                ->all();

            $settledPrevIds = DigitalWalletDeduction::whereIn('wallet_id', $targetWalletIds)
                ->where('deduction_type', 'target_penalty')
                ->where('period_key', $prevPeriodKey)
                ->pluck('wallet_id')
                ->flip()
                ->all();
        }

        foreach ($wallets as $wallet) {
            $isMachine = ($wallet->wallet_type ?? 'machine') === 'machine';
            $planType = $isMachine ? ($wallet->plan_type ?? 'owned') : 'owned';
            $wallet->setAttribute('plan_type', $planType);

            if ($planType === 'target' && (float) ($wallet->monthly_target_amount ?? 0) > 0) {
                $target = round((float) $wallet->monthly_target_amount, 2);
                $achieved = round((float) ($curTotals[$wallet->id] ?? 0), 2);
                $remaining = round(max(0.0, $target - $achieved), 2);
                $pct = $target > 0 ? round(min(100.0, ($achieved / $target) * 100), 1) : 100.0;

                $wallet->setAttribute('current_month_achieved', $achieved);
                $wallet->setAttribute('current_month_remaining', $remaining);
                $wallet->setAttribute('current_month_progress_pct', $pct);
                $wallet->setAttribute('current_month_target_met', $achieved >= $target);

                $prevAchieved = round((float) ($prevTotals[$wallet->id] ?? 0), 2);
                $walletCreatedAfterPrevMonth = $wallet->created_at
                    && Carbon::parse($wallet->created_at)->gt($prevEnd);
                $hasSettledPrev = isset($settledPrevIds[$wallet->id]);

                if (!$walletCreatedAfterPrevMonth && !$hasSettledPrev && $prevAchieved < $target) {
                    $wallet->setAttribute('pending_target_review', [
                        'period_key' => $prevPeriodKey,
                        'target_amount' => $target,
                        'achieved_amount' => $prevAchieved,
                        'shortfall_amount' => round(max(0.0, $target - $prevAchieved), 2),
                    ]);
                } else {
                    $wallet->setAttribute('pending_target_review', null);
                }
            } else {
                $wallet->setAttribute('current_month_achieved', 0.0);
                $wallet->setAttribute('current_month_remaining', 0.0);
                $wallet->setAttribute('current_month_progress_pct', 0.0);
                $wallet->setAttribute('current_month_target_met', false);
                $wallet->setAttribute('pending_target_review', null);
            }

            if ($planType === 'installment') {
                $total = $wallet->installment_total_count ? (int) $wallet->installment_total_count : null;
                $paid = (int) ($wallet->installments_paid_count ?? 0);
                $wallet->setAttribute(
                    'installments_remaining_count',
                    $total !== null ? max(0, $total - $paid) : null,
                );
                $wallet->setAttribute(
                    'next_installment_date',
                    $this->computeNextInstallmentDate($wallet, $now)?->format('Y-m-d'),
                );
            } else {
                $wallet->setAttribute('installments_remaining_count', null);
                $wallet->setAttribute('next_installment_date', null);
            }
        }

        return $wallets;
    }

    /**
     * Compute achieved completed outgoing service_amount for a wallet inside a calendar month (YYYY-MM).
     */
    public function getMonthAchievedAmount(int $walletId, string $periodKey): float
    {
        $start = Carbon::createFromFormat('Y-m', $periodKey)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        return round((float) DigitalServiceTransaction::withoutGlobalScopes()
            ->where('wallet_id', $walletId)
            ->where('status', 'completed')
            ->where(function ($q) {
                $q->whereNull('direction')->orWhere('direction', 'out');
            })
            ->whereBetween('created_at', [$start, $end])
            ->sum('service_amount'), 2);
    }

    /**
     * Atomically record an installment or target penalty deduction from a machine wallet.
     * Negative wallet balance is intentionally allowed.
     */
    public function applyDeduction(
        int $walletId,
        string $deductionType,
        string $periodKey,
        float $amount,
        string $source = 'manual',
        ?string $notes = null,
        ?int $userId = null,
        ?Carbon $deductedAt = null,
        bool $bypassTenantScope = false,
    ): array {
        $amount = round(max(0.0, $amount), 2);
        $deductedDate = ($deductedAt ? $deductedAt->copy() : Carbon::today());

        return DB::transaction(function () use (
            $walletId,
            $deductionType,
            $periodKey,
            $amount,
            $source,
            $notes,
            $userId,
            $deductedDate,
            $bypassTenantScope
        ) {
            $query = $bypassTenantScope
                ? DigitalWallet::withoutGlobalScopes()
                : DigitalWallet::query();
            $wallet = $query->whereKey($walletId)->lockForUpdate()->firstOrFail();

            if (($wallet->wallet_type ?? 'machine') !== 'machine') {
                throw new \InvalidArgumentException('الأقساط وغرامات التارجت مخصصة لماكينات الدفع فقط وليس المحافظ الإلكترونية.');
            }

            $existingQuery = $bypassTenantScope
                ? DigitalWalletDeduction::withoutGlobalScopes()
                : DigitalWalletDeduction::query();
            $existing = $existingQuery
                ->where('wallet_id', $wallet->id)
                ->where('deduction_type', $deductionType)
                ->where('period_key', $periodKey)
                ->first();

            if ($existing) {
                throw new \InvalidArgumentException("تم تسجيل هذا الخصم مسبقاً لنفس الفترة ({$periodKey}).");
            }

            $targetSnapshot = null;
            $achievedSnapshot = null;
            if ($deductionType === 'target_penalty') {
                $targetSnapshot = $wallet->monthly_target_amount !== null
                    ? round((float) $wallet->monthly_target_amount, 2)
                    : null;
                $achievedSnapshot = $this->getMonthAchievedAmount($wallet->id, $periodKey);
            }

            if ($amount > 0) {
                // Intentionally allow negative balance per business requirement
                $wallet->current_balance = round((float) $wallet->current_balance - $amount, 2);
            }

            $convertedToOwned = false;
            if ($deductionType === 'installment' && ($wallet->plan_type ?? 'owned') === 'installment') {
                $wallet->installments_paid_count = (int) ($wallet->installments_paid_count ?? 0) + 1;
                $wallet->installment_last_deducted_at = $deductedDate->format('Y-m-d');

                if (
                    ($wallet->installment_mode ?? 'rent') === 'ownership'
                    && $wallet->installment_total_count !== null
                    && (int) $wallet->installment_total_count > 0
                    && (int) $wallet->installments_paid_count >= (int) $wallet->installment_total_count
                ) {
                    $wallet->plan_type = 'owned';
                    $convertedToOwned = true;
                }
            }

            $wallet->save();

            $deduction = DigitalWalletDeduction::create([
                'tenant_id' => $wallet->tenant_id,
                'wallet_id' => $wallet->id,
                'deduction_type' => $deductionType,
                'period_key' => $periodKey,
                'amount' => $amount,
                'target_amount' => $targetSnapshot,
                'achieved_amount' => $achievedSnapshot,
                'source' => $source,
                'deducted_at' => $deductedDate->format('Y-m-d'),
                'notes' => $notes,
                'created_by' => $userId,
            ]);

            if ($amount > 0) {
                $this->digitalAccountingService->postDeductionEntry(
                    $deduction,
                    $wallet,
                    $wallet->tenant_id ? (int) $wallet->tenant_id : null,
                    $userId,
                );
            }

            return [
                'wallet' => $wallet->fresh(),
                'deduction' => $deduction->fresh('creator:id,name'),
                'converted_to_owned' => $convertedToOwned,
            ];
        });
    }

    /**
     * Automatically process due daily and monthly installments across all tenants.
     */
    public function processDueInstallments(?Carbon $asOf = null): array
    {
        $asOf = ($asOf ? $asOf->copy()->startOfDay() : Carbon::today());
        $processed = 0;
        $skipped = 0;
        $converted = 0;

        $wallets = DigitalWallet::withoutGlobalScopes()
            ->where('is_active', true)
            ->where('wallet_type', 'machine')
            ->where('plan_type', 'installment')
            ->where('installment_amount', '>', 0)
            ->get();

        foreach ($wallets as $wallet) {
            if ($wallet->installment_start_date) {
                $start = Carbon::parse($wallet->installment_start_date)->startOfDay();
                if ($asOf->lt($start)) {
                    $skipped++;
                    continue;
                }
            }

            if (
                ($wallet->installment_mode ?? 'rent') === 'ownership'
                && $wallet->installment_total_count !== null
                && (int) $wallet->installment_total_count > 0
                && (int) $wallet->installments_paid_count >= (int) $wallet->installment_total_count
            ) {
                $wallet->plan_type = 'owned';
                $wallet->save();
                $converted++;
                continue;
            }

            $freq = $wallet->installment_frequency ?? 'monthly';
            if ($freq === 'daily') {
                $periodKey = $asOf->format('Y-m-d');
            } else {
                // Monthly: trigger on or after start day-of-month (clamped to month end, default day 1)
                $dueDay = $wallet->installment_start_date
                    ? (int) Carbon::parse($wallet->installment_start_date)->day
                    : 1;
                $effectiveDueDay = min($dueDay, $asOf->daysInMonth);
                if ($asOf->day < $effectiveDueDay) {
                    $skipped++;
                    continue;
                }
                $periodKey = $asOf->format('Y-m');
            }

            $alreadyExists = DigitalWalletDeduction::withoutGlobalScopes()
                ->where('wallet_id', $wallet->id)
                ->where('deduction_type', 'installment')
                ->where('period_key', $periodKey)
                ->exists();

            if ($alreadyExists) {
                $skipped++;
                continue;
            }

            $hadTenantBinding = app()->bound('current_tenant_id');
            $previousTenantId = $hadTenantBinding ? app('current_tenant_id') : null;

            try {
                if ($wallet->tenant_id) {
                    app()->instance('current_tenant_id', (int) $wallet->tenant_id);
                }

                $result = $this->applyDeduction(
                    walletId: $wallet->id,
                    deductionType: 'installment',
                    periodKey: $periodKey,
                    amount: (float) $wallet->installment_amount,
                    source: 'auto',
                    notes: $freq === 'daily' ? 'خصم قسط يومي تلقائي' : 'خصم قسط شهري تلقائي',
                    userId: null,
                    deductedAt: $asOf,
                    bypassTenantScope: true,
                );
                $processed++;
                if ($result['converted_to_owned']) {
                    $converted++;
                }
            } catch (\Throwable) {
                $skipped++;
            } finally {
                if ($hadTenantBinding) {
                    app()->instance('current_tenant_id', $previousTenantId);
                } else {
                    app()->forgetInstance('current_tenant_id');
                }
            }
        }

        return [
            'processed' => $processed,
            'skipped' => $skipped,
            'converted_to_owned' => $converted,
            'as_of' => $asOf->format('Y-m-d'),
        ];
    }

    protected function computeNextInstallmentDate(DigitalWallet $wallet, Carbon $now): ?Carbon
    {
        $today = $now->copy()->startOfDay();
        $freq = $wallet->installment_frequency ?? 'monthly';
        $start = $wallet->installment_start_date
            ? Carbon::parse($wallet->installment_start_date)->startOfDay()
            : $today->copy();

        if ($start->gt($today)) {
            return $start;
        }

        $last = $wallet->installment_last_deducted_at
            ? Carbon::parse($wallet->installment_last_deducted_at)->startOfDay()
            : null;

        if ($freq === 'daily') {
            if ($last && $last->isSameDay($today)) {
                return $today->copy()->addDay();
            }
            return $today;
        }

        $dueDay = (int) $start->day;
        $candidate = $today->copy()->startOfMonth();
        $candidate->day(min($dueDay, $candidate->daysInMonth));

        if ($last && $last->format('Y-m') === $today->format('Y-m')) {
            $nextMonth = $today->copy()->addMonthNoOverflow()->startOfMonth();
            return $nextMonth->day(min($dueDay, $nextMonth->daysInMonth));
        }

        if ($candidate->lt($today)) {
            return $today;
        }

        return $candidate;
    }
}

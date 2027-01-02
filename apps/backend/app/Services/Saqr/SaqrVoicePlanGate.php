<?php

declare(strict_types=1);

namespace App\Services\Saqr;

use App\Models\SaqrVoiceSession;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Services\QuotaGuardService;
use Illuminate\Http\Exceptions\HttpResponseException;

final class SaqrVoicePlanGate
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {}

    /**
     * @return array{
     *     allowed: bool,
     *     feature_enabled: bool,
     *     monthly_minutes_limit: int|null,
     *     used_seconds: int,
     *     used_minutes: float,
     *     remaining_minutes: float|null,
     *     remaining_seconds: int|null,
     *     reason: string|null
     * }
     */
    public function status(int $tenantId): array
    {
        $featureEnabled = $this->isFeatureEnabled($tenantId);
        $limitMinutes = $this->monthlyMinutesLimit($tenantId);
        $usedSeconds = $this->usedSecondsThisMonth($tenantId);
        $usedMinutes = round($usedSeconds / 60, 2);

        $remainingSeconds = $limitMinutes === null
            ? null
            : max(0, ($limitMinutes * 60) - $usedSeconds);
        $remainingMinutes = $remainingSeconds === null
            ? null
            : round($remainingSeconds / 60, 2);

        $reason = null;
        $allowed = true;

        if (! $featureEnabled) {
            $allowed = false;
            $reason = 'plan_disabled';
        } elseif ($remainingSeconds !== null && $remainingSeconds <= 0) {
            $allowed = false;
            $reason = 'quota_exceeded';
        }

        return [
            'allowed' => $allowed,
            'feature_enabled' => $featureEnabled,
            'monthly_minutes_limit' => $limitMinutes,
            'used_seconds' => $usedSeconds,
            'used_minutes' => $usedMinutes,
            'remaining_minutes' => $remainingMinutes,
            'remaining_seconds' => $remainingSeconds,
            'reason' => $reason,
        ];
    }

    /**
     * @return array{
     *     allowed: bool,
     *     feature_enabled: bool,
     *     monthly_minutes_limit: int|null,
     *     used_seconds: int,
     *     used_minutes: float,
     *     remaining_minutes: float|null,
     *     remaining_seconds: int|null,
     *     reason: string|null
     * }
     */
    public function assertSessionAllowed(int $tenantId): array
    {
        $status = $this->status($tenantId);

        if (! $status['feature_enabled']) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'المحادثة الصوتية الحية مع «صقر» غير متاحة في باقة اشتراكك الحالية. يرجى ترقية الباقة لتفعيلها.',
                'code' => 'SAQR_VOICE_PLAN_DISABLED',
            ], 403));
        }

        if ($status['remaining_seconds'] !== null && $status['remaining_seconds'] <= 0) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'تم استنفاد رصيد الدقائق الشهري للمحادثة الصوتية الحية مع «صقر». يمكنك الانتظار للدورة القادمة أو ترقية الباقة.',
                'code' => 'SAQR_VOICE_QUOTA_EXCEEDED',
                'monthly_minutes_limit' => $status['monthly_minutes_limit'],
                'used_minutes' => $status['used_minutes'],
            ], 429));
        }

        return $status;
    }

    private function isFeatureEnabled(int $tenantId): bool
    {
        return $this->quotaGuard->hasFeature($tenantId, 'saqr_live_voice');
    }

    private function monthlyMinutesLimit(int $tenantId): ?int
    {
        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('key', 'saqr_live_voice_monthly_minutes')
            ->where(function ($query): void {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->latest('id')
            ->first();

        if ($override) {
            $raw = strtolower(trim((string) $override->getRawOriginal('value')));
            if ($raw === '' || $raw === 'unlimited' || $raw === 'null' || $raw === '-1') {
                return null;
            }
            if (is_numeric($raw)) {
                return max(0, (int) $raw);
            }
        }

        $tenant = Tenant::with('plan')->find($tenantId);
        $plan = $this->resolvePlan($tenant);
        if (! $plan || ! is_array($plan->features_json)) {
            return 0;
        }

        if (! array_key_exists('saqr_live_voice_monthly_minutes', $plan->features_json)) {
            return null;
        }

        $limit = $plan->features_json['saqr_live_voice_monthly_minutes'];

        return $limit === null ? null : max(0, (int) $limit);
    }

    private function usedSecondsThisMonth(int $tenantId): int
    {
        $monthStart = now()->startOfMonth();

        $recorded = (int) SaqrVoiceSession::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('started_at', '>=', $monthStart)
            ->sum('duration_seconds');

        $activeElapsed = (int) SaqrVoiceSession::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->where('started_at', '>=', $monthStart)
            ->get(['started_at'])
            ->sum(function (SaqrVoiceSession $session): int {
                return $session->started_at ? max(0, (int) $session->started_at->diffInSeconds(now())) : 0;
            });

        return $recorded + $activeElapsed;
    }

    private function resolvePlan(?Tenant $tenant): ?SubscriptionPlan
    {
        if (! $tenant) {
            return null;
        }

        if ($tenant->plan instanceof SubscriptionPlan) {
            return $tenant->plan;
        }

        if ($tenant->plan_id) {
            return SubscriptionPlan::find($tenant->plan_id);
        }

        return null;
    }
}

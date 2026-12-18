<?php

declare(strict_types=1);

namespace App\Services\MediaSearch;

use App\Models\ImageSearchLog;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;

final class ImageSearchPlanGate
{
    public const DEFAULT_FALLBACK_MONTHLY_LIMIT = 30;

    /**
     * @return array{used: int, limit: int|null, remaining: int|null, limit_reached: bool}
     */
    public function platformQuotaStatus(int $tenantId): array
    {
        $limit = $this->monthlyPlatformRequestLimit($tenantId);
        $used = $this->monthlyPlatformRequestCount($tenantId);

        if ($limit === null) {
            return [
                'used' => $used,
                'limit' => null,
                'remaining' => null,
                'limit_reached' => false,
            ];
        }

        $remaining = max(0, $limit - $used);

        return [
            'used' => $used,
            'limit' => $limit,
            'remaining' => $remaining,
            'limit_reached' => $used >= $limit,
        ];
    }

    public function monthlyPlatformRequestLimit(int $tenantId): ?int
    {
        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('key', 'image_search_monthly_requests')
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
            return self::DEFAULT_FALLBACK_MONTHLY_LIMIT;
        }

        if (! array_key_exists('image_search_monthly_requests', $plan->features_json)) {
            return self::DEFAULT_FALLBACK_MONTHLY_LIMIT;
        }

        $limit = $plan->features_json['image_search_monthly_requests'];
        if ($limit === null || $limit === '' || (is_numeric($limit) && (int) $limit < 0)) {
            return null;
        }

        return max(0, (int) $limit);
    }

    public function monthlyPlatformRequestCount(int $tenantId): int
    {
        return ImageSearchLog::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('provider', 'serper')
            ->where('key_source', 'platform')
            ->where('cache_hit', false)
            ->where('created_at', '>=', now()->startOfMonth())
            ->count();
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

        if (! empty($tenant->subscription_plan)) {
            $slug = match (strtolower(trim((string) $tenant->subscription_plan))) {
                'basic', 'starter' => 'starter',
                'growth', 'pro', 'standard' => 'growth',
                'premium', 'enterprise' => 'enterprise',
                default => strtolower(trim((string) $tenant->subscription_plan)),
            };

            return SubscriptionPlan::where('slug', $slug)->first();
        }

        return null;
    }
}

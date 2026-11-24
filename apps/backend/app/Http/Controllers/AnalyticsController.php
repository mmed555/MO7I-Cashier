<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class AnalyticsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $windowStart = $now->copy()->subDays(30);
        $renewalCutoff = $now->copy()->addDays(7);

        $totalTenants = Tenant::count();
        $demoTenants = Tenant::where('is_demo', true)->count();
        $activeTenants = Tenant::where('is_active', true)->count();
        $suspendedTenants = Tenant::where(function ($query): void {
            $query->where('is_active', false)
                ->orWhere('subscription_status', 'suspended');
        })->count();

        $allPlans = SubscriptionPlan::orderBy('sort_order')->orderBy('id')->get();
        $plansById = $allPlans->keyBy('id');
        $plansBySlug = $allPlans->keyBy('slug');

        $billableTenants = Tenant::with('plan')
            ->where('is_active', true)
            ->where(function ($query): void {
                $query->where('is_demo', false)->orWhereNull('is_demo');
            })
            ->where(function ($query): void {
                $query->whereIn('subscription_status', ['active', 'grace_period'])
                    ->orWhereNull('subscription_status');
            })
            ->get();

        $mrr = 0.0;
        $planSubscribers = [];
        $planRevenue = [];

        foreach ($billableTenants as $tenant) {
            $plan = $this->resolveTenantPlan($tenant, $plansById, $plansBySlug);
            $monthlyPrice = $this->resolveMonthlyPlanPrice($plan);

            if ($monthlyPrice <= 0.0) {
                $monthlyPrice = $this->resolveInvoiceFallbackMrr($tenant->id, $windowStart);
            }

            $mrr += $monthlyPrice;

            if ($plan) {
                $planSubscribers[$plan->id] = ($planSubscribers[$plan->id] ?? 0) + 1;
                $planRevenue[$plan->id] = ($planRevenue[$plan->id] ?? 0.0) + $monthlyPrice;
            }
        }

        $mrr = round($mrr, 2);
        $arr = round($mrr * 12, 2);

        $churnedCount = Tenant::where(function ($query): void {
            $query->where('is_demo', false)->orWhereNull('is_demo');
        })
            ->where(function ($query): void {
                $query->where('is_active', false)
                    ->orWhereIn('subscription_status', ['suspended', 'cancelled', 'expired']);
            })
            ->where('updated_at', '>=', $windowStart)
            ->count();

        $activeBase = $billableTenants->count() + $churnedCount;
        $churnRate = $activeBase > 0 ? round(($churnedCount / $activeBase) * 100, 2) : 0.0;

        $planDistribution = $allPlans->map(function (SubscriptionPlan $plan) use ($planSubscribers, $planRevenue): array {
            return [
                'id' => $plan->id,
                'name' => $plan->name,
                'slug' => $plan->slug,
                'subscribers' => (int) ($planSubscribers[$plan->id] ?? 0),
                'revenue' => round((float) ($planRevenue[$plan->id] ?? 0.0), 2),
            ];
        })->values();

        $topPlans = $planDistribution
            ->sortByDesc(fn (array $item): array => [$item['subscribers'], $item['revenue']])
            ->values();

        $expiringRenewals = Tenant::with('plan')
            ->where('is_active', true)
            ->where(function ($query): void {
                $query->where('is_demo', false)->orWhereNull('is_demo');
            })
            ->whereIn('subscription_status', ['active', 'trialing'])
            ->whereNotNull('subscription_expires_at')
            ->whereBetween('subscription_expires_at', [$now, $renewalCutoff])
            ->orderBy('subscription_expires_at')
            ->get()
            ->map(fn (Tenant $tenant): array => $this->formatRenewalAlert($tenant, $now, false))
            ->values();

        $gracePeriodTenants = Tenant::with('plan')
            ->where('subscription_status', 'grace_period')
            ->where(function ($query): void {
                $query->where('is_demo', false)->orWhereNull('is_demo');
            })
            ->orderBy('grace_period_expires_at')
            ->get()
            ->map(fn (Tenant $tenant): array => $this->formatRenewalAlert($tenant, $now, true))
            ->values();

        return response()->json([
            'mrr' => $mrr,
            'arr' => $arr,
            'active_tenants' => $activeTenants,
            'total_tenants' => $totalTenants,
            'demo_tenants' => $demoTenants,
            'suspended_tenants' => $suspendedTenants,
            'churn_rate' => $churnRate,
            'top_plans' => $topPlans,
            'plan_distribution' => $planDistribution,
            'expiring_renewals' => $expiringRenewals,
            'grace_period_tenants' => $gracePeriodTenants,
        ]);
    }

    private function resolveTenantPlan(
        Tenant $tenant,
        Collection $plansById,
        Collection $plansBySlug,
    ): ?SubscriptionPlan {
        if ($tenant->plan instanceof SubscriptionPlan) {
            return $tenant->plan;
        }
        if ($tenant->plan_id && $plansById->has($tenant->plan_id)) {
            return $plansById->get($tenant->plan_id);
        }
        if (! empty($tenant->subscription_plan)) {
            $slug = strtolower(trim((string) $tenant->subscription_plan));
            if ($plansBySlug->has($slug)) {
                return $plansBySlug->get($slug);
            }
        }

        return null;
    }

    private function resolveMonthlyPlanPrice(?SubscriptionPlan $plan): float
    {
        if (! $plan) {
            return 0.0;
        }

        if ($plan->monthly_price > 0) {
            return (float) $plan->monthly_price;
        }

        if ($plan->yearly_price !== null && $plan->yearly_price > 0) {
            return round(((float) $plan->yearly_price) / 12, 2);
        }

        return 0.0;
    }

    private function resolveInvoiceFallbackMrr(int $tenantId, Carbon $windowStart): float
    {
        $latestInvoice = PlatformInvoice::where('tenant_id', $tenantId)
            ->where('status', 'paid')
            ->where(function ($query) use ($windowStart): void {
                $query->where('paid_at', '>=', $windowStart)
                    ->orWhere(function ($sub) use ($windowStart): void {
                        $sub->whereNull('paid_at')->where('created_at', '>=', $windowStart);
                    });
            })
            ->latest('id')
            ->first();

        if (! $latestInvoice) {
            return 0.0;
        }

        if ($latestInvoice->period_start && $latestInvoice->period_end) {
            $days = max(1, $latestInvoice->period_start->diffInDays($latestInvoice->period_end));
            if ($days >= 300) {
                return round(((float) $latestInvoice->amount) / 12, 2);
            }
        }

        return round((float) $latestInvoice->amount, 2);
    }

    private function formatRenewalAlert(Tenant $tenant, Carbon $now, bool $inGracePeriod): array
    {
        $expiresAt = $tenant->subscription_expires_at
            ? Carbon::parse($tenant->subscription_expires_at)
            : null;
        $graceExpiresAt = $tenant->grace_period_expires_at
            ? Carbon::parse($tenant->grace_period_expires_at)
            : null;

        $targetDate = $inGracePeriod ? ($graceExpiresAt ?? $expiresAt) : $expiresAt;
        $daysRemaining = $targetDate
            ? (int) $now->diffInDays($targetDate, false)
            : 0;

        return [
            'tenant_id' => $tenant->id,
            'tenant_name' => $tenant->name,
            'subdomain' => $tenant->subdomain ?? $tenant->slug,
            'plan_name' => $tenant->plan?->name ?? $tenant->subscription_plan,
            'subscription_expires_at' => $expiresAt?->toIso8601String() ?? '',
            'grace_period_expires_at' => $graceExpiresAt?->toIso8601String(),
            'days_remaining' => $daysRemaining,
            'in_grace_period' => $inGracePeriod,
        ];
    }
}

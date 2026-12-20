<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Models\NovaAiLog;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Services\QuotaGuardService;
use Illuminate\Http\Exceptions\HttpResponseException;

final class NovaPlanGate
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {}

    /**
     * @return array{enabled: bool, monthlyRequestLimit: int|null}
     */
    public function status(int $tenantId): array
    {
        if ($this->isDirectSuperAdmin()) {
            return [
                'enabled' => true,
                'monthlyRequestLimit' => null,
            ];
        }

        return [
            'enabled' => $this->isAiEnabled($tenantId),
            'monthlyRequestLimit' => $this->monthlyRequestLimit($tenantId),
        ];
    }

    public function assertChatAllowed(int $tenantId): void
    {
        if ($this->isDirectSuperAdmin()) {
            return;
        }

        if (! $this->isAiEnabled($tenantId)) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'ميزة نوفا الذكية غير متاحة في باقة اشتراكك الحالية. يرجى الترقية لتفعيل المساعد.',
                'code' => 'NOVA_PLAN_DISABLED',
            ], 403));
        }

        $limit = $this->monthlyRequestLimit($tenantId);
        if ($limit === null) {
            return;
        }

        $used = $this->monthlyChatRequestCount($tenantId);
        if ($used >= $limit) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'تم استنفاد حد طلبات نوفا الشهري لهذا المتجر. يرجى الانتظار حتى الدورة القادمة أو ترقية الباقة.',
                'code' => 'NOVA_QUOTA_EXCEEDED',
                'limit' => $limit,
                'used' => $used,
            ], 429));
        }
    }

    private function isDirectSuperAdmin(): bool
    {
        $user = auth()->user();
        $request = request();

        return $user !== null
            && $user->user_type === 'super_admin'
            && (bool) $user->is_active
            && ! $request?->attributes?->get('impersonation_session');
    }

    private function isAiEnabled(int $tenantId): bool
    {
        return $this->quotaGuard->hasFeature($tenantId, 'ai');
    }

    private function monthlyRequestLimit(int $tenantId): ?int
    {
        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('key', 'nova_monthly_requests')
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
            return null;
        }

        $limit = $plan->features_json['nova_monthly_requests'] ?? null;

        return $limit === null ? null : max(0, (int) $limit);
    }

    private function monthlyChatRequestCount(int $tenantId): int
    {
        return NovaAiLog::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('created_at', '>=', now()->startOfMonth())
            ->where('query_type', '!=', 'voice_command')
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

        return null;
    }
}
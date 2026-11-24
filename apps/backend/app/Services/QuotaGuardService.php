<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Employee;
use App\Models\Product;
use App\Models\RegisteredDevice;
use App\Models\SalesInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\Warehouse;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;

class QuotaGuardService
{
    private const RESOURCE_MAP = [
        'employees' => ['canonical' => 'employees', 'limit_key' => 'max_employees'],
        'max_employees' => ['canonical' => 'employees', 'limit_key' => 'max_employees'],
        'branches' => ['canonical' => 'branches', 'limit_key' => 'max_branches'],
        'max_branches' => ['canonical' => 'branches', 'limit_key' => 'max_branches'],
        'products' => ['canonical' => 'products', 'limit_key' => 'max_products'],
        'max_products' => ['canonical' => 'products', 'limit_key' => 'max_products'],
        'warehouses' => ['canonical' => 'warehouses', 'limit_key' => 'max_warehouses'],
        'max_warehouses' => ['canonical' => 'warehouses', 'limit_key' => 'max_warehouses'],
        'monthly_invoices' => ['canonical' => 'monthly_invoices', 'limit_key' => 'max_invoices'],
        'invoices' => ['canonical' => 'monthly_invoices', 'limit_key' => 'max_invoices'],
        'max_invoices' => ['canonical' => 'monthly_invoices', 'limit_key' => 'max_invoices'],
        'devices' => ['canonical' => 'devices', 'limit_key' => 'max_devices'],
        'max_devices' => ['canonical' => 'devices', 'limit_key' => 'max_devices'],
    ];

    public function resolveEffectiveLimit(Tenant|int $tenant, string $resource): ?int
    {
        $mapping = $this->mapResource($resource);
        $tenantModel = $this->resolveTenant($tenant);
        if (!$tenantModel) {
            return null;
        }

        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantModel->id)
            ->where('key', $mapping['limit_key'])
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

        $plan = $this->resolvePlan($tenantModel);
        if (!$plan) {
            return null;
        }

        $limit = $plan->{$mapping['limit_key']};

        return $limit === null ? null : (int) $limit;
    }

    public function getCurrentCount(Tenant|int $tenant, string $resource): int
    {
        $mapping = $this->mapResource($resource);
        $tenantId = $tenant instanceof Tenant ? $tenant->id : $tenant;

        return match ($mapping['canonical']) {
            'employees' => Employee::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->count(),
            'branches' => Schema::hasTable('branches')
                ? DB::table('branches')->where('tenant_id', $tenantId)->count()
                : 0,
            'products' => Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->count(),
            'warehouses' => Warehouse::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->count(),
            'monthly_invoices' => SalesInvoice::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('created_at', '>=', now()->startOfMonth())
                ->count(),
            'devices' => RegisteredDevice::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('is_revoked', false)
                ->count(),
            default => 0,
        };
    }

    /**
     * @return array{allowed: bool, resource: string, limit: int|null, current: int}
     */
    public function checkLimit(Tenant|int $tenant, string $resource): array
    {
        $mapping = $this->mapResource($resource);
        $limit = $this->resolveEffectiveLimit($tenant, $mapping['canonical']);
        $current = $this->getCurrentCount($tenant, $mapping['canonical']);

        return [
            'allowed' => $limit === null || $current < $limit,
            'resource' => $mapping['canonical'],
            'limit' => $limit,
            'current' => $current,
        ];
    }

    public function ensureWithinLimit(Tenant|int|null $tenant, string $resource): void
    {
        if ($tenant === null) {
            return;
        }

        $result = $this->checkLimit($tenant, $resource);
        if ($result['allowed']) {
            return;
        }

        throw new HttpResponseException(response()->json([
            'message' => "تم الوصول إلى الحد الأقصى المسموح به في الباقة الحالية ({$result['resource']}). يرجى ترقية الباقة أو إضافة استثناء.",
            'code' => 'PLAN_LIMIT_REACHED',
            'resource' => $result['resource'],
            'limit' => $result['limit'],
            'current' => $result['current'],
        ], 403));
    }

    public function hasFeature(Tenant|int $tenant, string $featureKey): bool
    {
        $tenantModel = $this->resolveTenant($tenant);
        if (!$tenantModel) {
            return false;
        }

        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantModel->id)
            ->where('key', $featureKey)
            ->where(function ($query): void {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->latest('id')
            ->first();

        if ($override) {
            $raw = strtolower(trim((string) $override->getRawOriginal('value')));

            return in_array($raw, ['1', 'true', 'yes', 'on', 'enabled'], true);
        }

        $plan = $this->resolvePlan($tenantModel);
        if (!$plan || !is_array($plan->features_json)) {
            return false;
        }

        return (bool) ($plan->features_json[$featureKey] ?? false);
    }

    /**
     * @return array{canonical: string, limit_key: string}
     */
    private function mapResource(string $resource): array
    {
        $key = strtolower(trim($resource));
        if (!isset(self::RESOURCE_MAP[$key])) {
            throw new InvalidArgumentException("Unsupported quota resource: {$resource}");
        }

        return self::RESOURCE_MAP[$key];
    }

    private function resolveTenant(Tenant|int|null $tenant): ?Tenant
    {
        if ($tenant instanceof Tenant) {
            return $tenant->loadMissing('plan');
        }
        if (is_int($tenant) && $tenant > 0) {
            return Tenant::with('plan')->find($tenant);
        }

        return null;
    }

    private function resolvePlan(Tenant $tenant): ?SubscriptionPlan
    {
        if ($tenant->plan instanceof SubscriptionPlan) {
            return $tenant->plan;
        }

        if ($tenant->plan_id) {
            return SubscriptionPlan::find($tenant->plan_id);
        }

        if (!empty($tenant->subscription_plan)) {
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

<?php

declare(strict_types=1);

namespace App\Services;

use App\Http\Controllers\Api\PermissionController;
use App\Models\ActionPermission;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class TenantProvisioningService
{
    public function provision(array $data): Tenant
    {
        return DB::transaction(function () use ($data): Tenant {
            $isDemo = (bool) ($data['is_demo'] ?? false);
            [$slug, $subdomain] = $this->resolveSlugAndSubdomain($data, $isDemo);
            [$planId, $subscriptionPlan] = $this->resolvePlan($data);

            $demoExpiresAt = null;
            $subscriptionStatus = $data['subscription_status'] ?? 'active';
            $subscriptionExpiresAt = isset($data['subscription_expires_at'])
                ? Carbon::parse((string) $data['subscription_expires_at'])
                : null;

            if ($isDemo) {
                $hours = $this->resolveDemoDurationHours($data);
                $demoExpiresAt = Carbon::now()->addHours($hours);
                $subscriptionStatus = $data['subscription_status'] ?? 'trialing';
                $subscriptionExpiresAt = $subscriptionExpiresAt ?? $demoExpiresAt->copy();
            }

            $ownerName = (string) ($data['owner_name'] ?? 'مالك المتجر');
            $ownerEmail = (string) ($data['owner_email'] ?? $data['email'] ?? ("owner-{$slug}@mo7i.local"));
            $ownerPhone = $data['owner_phone'] ?? $data['phone'] ?? null;
            $ownerPassword = (string) ($data['owner_password'] ?? $data['password'] ?? Str::random(12));
            $currency = strtoupper(substr((string) ($data['currency'] ?? 'SAR'), 0, 10));

            $tenantPayload = [
                'name' => (string) $data['name'],
                'slug' => $slug,
                'subdomain' => $subdomain,
                'domain' => $data['domain'] ?? null,
                'owner_name' => $ownerName,
                'email' => $ownerEmail,
                'phone' => $ownerPhone,
                'currency' => $currency,
                'plan_id' => $planId,
                'subscription_plan' => $subscriptionPlan,
                'is_active' => $data['is_active'] ?? true,
                'is_demo' => $isDemo,
                'demo_expires_at' => $demoExpiresAt,
                'subscription_status' => $subscriptionStatus,
                'subscription_expires_at' => $subscriptionExpiresAt,
                'grace_period_expires_at' => $data['grace_period_expires_at'] ?? null,
                'stripe_customer_id' => $data['stripe_customer_id'] ?? null,
                'stripe_subscription_id' => $data['stripe_subscription_id'] ?? null,
                'paymob_order_id' => $data['paymob_order_id'] ?? null,
            ];
            if (!empty($data['business_type']) && Schema::hasColumn('tenants', 'business_type')) {
                $tenantPayload['business_type'] = (string) $data['business_type'];
            }

            $tenant = Tenant::create($tenantPayload);

            $owner = $this->provisionOwnerUser($tenant, $ownerName, $ownerEmail, $ownerPassword, $ownerPhone);
            $branchId = $this->provisionDefaultBranchIfSupported($tenant, $owner);
            $this->provisionDefaultWarehouse($tenant, $owner, $branchId);
            $this->provisionDefaultSafe($tenant, $owner);
            $this->provisionDefaultRoles($tenant);
            EnsureTenantDefaultsService::ensure($tenant, $owner);

            return $tenant->load('plan');
        });
    }

    public function provisionDemo(array $data): Tenant
    {
        $slugSeed = Str::slug((string) ($data['name'] ?? 'demo'));
        if ($slugSeed === '') {
            $slugSeed = 'demo';
        }
        $uniqueSuffix = Str::lower(Str::random(6));

        $payload = array_merge([
            'owner_name' => 'مدير التجربة',
            'owner_email' => "demo-{$slugSeed}-{$uniqueSuffix}@mo7i.local",
            'owner_password' => Str::random(12),
        ], $data, [
            'is_demo' => true,
        ]);

        return $this->provision($payload);
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function resolveSlugAndSubdomain(array $data, bool $isDemo): array
    {
        $rawSlug = isset($data['slug']) && trim((string) $data['slug']) !== ''
            ? (string) $data['slug']
            : null;
        $rawSubdomain = isset($data['subdomain']) && trim((string) $data['subdomain']) !== ''
            ? (string) $data['subdomain']
            : null;

        $explicit = $rawSlug !== null || $rawSubdomain !== null;
        $base = Str::slug($rawSlug ?? $rawSubdomain ?? (string) ($data['name'] ?? ''));

        if ($base === '') {
            $prefix = $isDemo ? 'demo-' : 'store-';
            $base = $prefix . Str::lower(Str::random(6));
            $explicit = false;
        }

        $slug = Str::slug($rawSlug ?? $base);
        $subdomain = Str::slug($rawSubdomain ?? $base);

        if ($slug === '') {
            $slug = $base;
        }
        if ($subdomain === '') {
            $subdomain = $slug;
        }

        if (!$explicit || $isDemo) {
            $candidateSlug = $slug;
            $candidateSubdomain = $subdomain;
            while (
                Tenant::where('slug', $candidateSlug)
                    ->orWhere('subdomain', $candidateSubdomain)
                    ->exists()
            ) {
                $suffix = Str::lower(Str::random(4));
                $candidateSlug = "{$slug}-{$suffix}";
                $candidateSubdomain = "{$subdomain}-{$suffix}";
            }
            $slug = $candidateSlug;
            $subdomain = $candidateSubdomain;
        }

        return [$slug, $subdomain];
    }

    /**
     * @return array{0: int|null, 1: string}
     */
    private function resolvePlan(array $data): array
    {
        $hasSlugColumn = Schema::hasColumn('subscription_plans', 'slug');

        if (!empty($data['plan_id'])) {
            $planId = (int) $data['plan_id'];
            $plan = SubscriptionPlan::find($planId);
            $planName = (string) ($data['subscription_plan']
                ?? ($hasSlugColumn ? $plan?->slug : null)
                ?? $plan?->name
                ?? 'basic');

            return [$planId, $planName];
        }

        if (!empty($data['subscription_plan'])) {
            $planIdentifier = (string) $data['subscription_plan'];
            $planQuery = SubscriptionPlan::query()->where('name', $planIdentifier);
            if ($hasSlugColumn) {
                $planQuery->orWhere('slug', $planIdentifier);
            }
            $plan = $planQuery->first();

            return [$plan?->id, $planIdentifier];
        }

        $defaultPlan = SubscriptionPlan::where('is_active', true)->orderBy('id')->first();
        if ($defaultPlan) {
            $planName = (string) (($hasSlugColumn ? $defaultPlan->slug : null) ?? $defaultPlan->name);

            return [$defaultPlan->id, $planName];
        }

        return [null, 'basic'];
    }

    private function resolveDemoDurationHours(array $data): int
    {
        if (!empty($data['duration_hours'])) {
            return max(1, (int) $data['duration_hours']);
        }

        if (!empty($data['demo_hours'])) {
            return max(1, (int) $data['demo_hours']);
        }

        if (!empty($data['duration_days'])) {
            return max(1, (int) $data['duration_days']) * 24;
        }

        if (!empty($data['demo_days'])) {
            return max(1, (int) $data['demo_days']) * 24;
        }

        $hoursSetting = SystemSetting::whereIn('setting_key', [
            'demo_default_hours',
            'demo_duration_hours',
            'default_demo_hours',
        ])->value('setting_value');

        if ($hoursSetting !== null && is_numeric($hoursSetting) && (int) $hoursSetting > 0) {
            return (int) $hoursSetting;
        }

        $daysSetting = SystemSetting::whereIn('setting_key', [
            'demo_default_days',
            'demo_duration_days',
            'default_demo_days',
        ])->value('setting_value');

        if ($daysSetting !== null && is_numeric($daysSetting) && (int) $daysSetting > 0) {
            return (int) $daysSetting * 24;
        }

        return 24;
    }

    private function provisionOwnerUser(
        Tenant $tenant,
        string $name,
        string $email,
        string $password,
        ?string $phone,
    ): User {
        $existingUser = User::where('email', $email)->first();
        if ($existingUser) {
            return $existingUser;
        }

        return User::create([
            'tenant_id' => $tenant->id,
            'name' => $name,
            'email' => $email,
            'password' => Hash::make($password),
            'phone' => $phone,
            'user_type' => 'admin',
            'is_active' => true,
            'two_factor_enabled' => false,
        ]);
    }

    private function provisionDefaultBranchIfSupported(Tenant $tenant, User $owner): ?int
    {
        $branchModel = '\\App\\Models\\Branch';
        if (!Schema::hasTable('branches') || !class_exists($branchModel)) {
            return null;
        }

        $payload = [
            'name' => 'الفرع الرئيسي',
            'is_active' => true,
        ];

        if (Schema::hasColumn('branches', 'tenant_id')) {
            $payload['tenant_id'] = $tenant->id;
        }
        if (Schema::hasColumn('branches', 'code')) {
            $payload['code'] = 'BR-MAIN-' . $tenant->id;
        }
        if (Schema::hasColumn('branches', 'manager_id')) {
            $payload['manager_id'] = $owner->id;
        }

        $branch = $branchModel::create($payload);

        return (int) $branch->id;
    }

    private function provisionDefaultWarehouse(Tenant $tenant, User $owner, ?int $branchId): Warehouse
    {
        return Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-MAIN-' . $tenant->id,
            'name' => 'المستودع الرئيسي',
            'keeper_id' => $owner->id,
            'branch_id' => $branchId,
            'status' => 'active',
        ]);
    }

    private function provisionDefaultSafe(Tenant $tenant, User $owner): Safe
    {
        $currencyCode = strtoupper(substr((string) ($tenant->currency ?: 'SAR'), 0, 3));

        $attributes = [
            'code' => 'SAFE-MAIN-' . $tenant->id,
            'name_ar' => 'الخزينة الرئيسية',
            'name_en' => 'Main Safe',
            'type' => 'main_safe',
            'branch_name' => 'الفرع الرئيسي',
            'currency_code' => $currencyCode,
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'status' => 'active',
            'custodian_id' => $owner->id,
        ];

        if (Schema::hasColumn('safes', 'tenant_id')) {
            $attributes['tenant_id'] = $tenant->id;
        }

        return Safe::create($attributes);
    }

    private function provisionDefaultRoles(Tenant $tenant): void
    {
        $defaultRoles = [
            [
                'name_ar' => 'مدير المتجر',
                'name_en' => 'Store Admin',
                'description' => 'صلاحيات إدارة المتجر الكاملة',
            ],
            [
                'name_ar' => 'مشرف الوردية',
                'name_en' => 'Supervisor',
                'description' => 'صلاحيات الإشراف والموافقات الفورية',
            ],
            [
                'name_ar' => 'كاشير مبيعات',
                'name_en' => 'Cashier',
                'description' => 'صلاحيات نقطة البيع والوردية',
            ],
            [
                'name_ar' => 'محاسب مالي',
                'name_en' => 'Accountant',
                'description' => 'صلاحيات المحاسبة والخزينة والتقارير',
            ],
        ];

        foreach ($defaultRoles as $roleData) {
            $role = Role::create([
                'tenant_id' => $tenant->id,
                'name_ar' => $roleData['name_ar'],
                'name_en' => $roleData['name_en'],
                'description' => $roleData['description'],
                'is_active' => true,
            ]);

            $isFullAdmin = $role->name_en === 'Store Admin';

            foreach (PermissionController::$actionDefinitions as $definition) {
                $isAllowed = $isFullAdmin
                    || in_array($role->name_en, $definition['default_roles'] ?? [], true);

                ActionPermission::create([
                    'tenant_id' => $tenant->id,
                    'role_id' => $role->id,
                    'page_identifier' => $definition['category'] ?? 'pos',
                    'action_code' => $definition['code'],
                    'action_name_ar' => $definition['name_ar'],
                    'action_name_en' => $definition['name_en'],
                    'is_allowed' => $isAllowed,
                    'requires_supervisor_override' => (bool) ($definition['requires_supervisor_override'] ?? true),
                ]);
            }
        }
    }
}

<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

class SubscriptionPlanSeeder extends Seeder
{
    /**
     * Default SaaS tiers aligned with PlanLimit & SuperAdmin API contracts.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function defaultPlans(): array
    {
        return [
            [
                'slug' => 'starter',
                'name' => 'Starter',
                'description' => 'باقة البداية للمتاجر ونقاط البيع الفردية',
                'monthly_price' => 99.00,
                'yearly_price' => 990.00,
                'currency' => 'SAR',
                'trial_days' => 14,
                'max_employees' => 5,
                'max_branches' => 1,
                'max_products' => 500,
                'max_warehouses' => 2,
                'max_invoices' => 1000,
                'max_devices' => 2,
                'sort_order' => 1,
                'is_active' => true,
                'features_json' => [
                    'whatsapp' => false,
                    'ai' => false,
                    'saqr_live_voice' => false,
                    'saqr_live_voice_monthly_minutes' => 0,
                    'image_search_monthly_requests' => 30,
                    'kds' => false,
                    'delivery' => false,
                    'maintenance' => false,
                    'loyalty' => false,
                    'multi_warehouse' => false,
                    'reports' => true,
                ],
            ],
            [
                'slug' => 'growth',
                'name' => 'Growth',
                'description' => 'باقة النمو للمتاجر متعددة الفروع والمخازن والتوصيل',
                'monthly_price' => 249.00,
                'yearly_price' => 2490.00,
                'currency' => 'SAR',
                'trial_days' => 14,
                'max_employees' => 25,
                'max_branches' => 5,
                'max_products' => 5000,
                'max_warehouses' => 10,
                'max_invoices' => 15000,
                'max_devices' => 10,
                'sort_order' => 2,
                'is_active' => true,
                'features_json' => [
                    'whatsapp' => true,
                    'ai' => false,
                    'saqr_live_voice' => true,
                    'saqr_live_voice_monthly_minutes' => 30,
                    'image_search_monthly_requests' => 200,
                    'kds' => true,
                    'delivery' => true,
                    'maintenance' => true,
                    'loyalty' => true,
                    'multi_warehouse' => true,
                    'reports' => true,
                ],
            ],
            [
                'slug' => 'enterprise',
                'name' => 'Enterprise',
                'description' => 'الباقة المؤسسية غير المحدودة مع الذكاء الاصطناعي والنطاق المخصص',
                'monthly_price' => 599.00,
                'yearly_price' => 5990.00,
                'currency' => 'SAR',
                'trial_days' => 30,
                'max_employees' => 500,
                'max_branches' => 100,
                'max_products' => null,
                'max_warehouses' => null,
                'max_invoices' => null,
                'max_devices' => null,
                'sort_order' => 3,
                'is_active' => true,
                'features_json' => [
                    'whatsapp' => true,
                    'ai' => true,
                    'nova_monthly_requests' => 1000,
                    'saqr_live_voice' => true,
                    'saqr_live_voice_monthly_minutes' => 300,
                    'image_search_monthly_requests' => 1000,
                    'kds' => true,
                    'delivery' => true,
                    'maintenance' => true,
                    'loyalty' => true,
                    'multi_warehouse' => true,
                    'reports' => true,
                ],
            ],
        ];
    }

    public function run(): void
    {
        foreach (self::defaultPlans() as $planData) {
            SubscriptionPlan::updateOrCreate(
                ['slug' => $planData['slug']],
                $planData,
            );
        }

        self::reconcileEnterpriseLimitsAgainstGrowth();
    }

    /**
     * Ensure Enterprise tier limits are never below Growth (null = unlimited).
     */
    public static function reconcileEnterpriseLimitsAgainstGrowth(): void
    {
        $growth = SubscriptionPlan::where('slug', 'growth')->first();
        $enterprise = SubscriptionPlan::where('slug', 'enterprise')->first();

        if (!$growth || !$enterprise) {
            return;
        }

        $limitColumns = [
            'max_employees',
            'max_branches',
            'max_products',
            'max_warehouses',
            'max_invoices',
            'max_devices',
        ];

        $updates = [];

        foreach ($limitColumns as $column) {
            $growthVal = $growth->{$column};
            $enterpriseVal = $enterprise->{$column};

            if ($enterpriseVal === null) {
                continue;
            }

            if ($growthVal === null) {
                continue;
            }

            if ((int) $enterpriseVal < (int) $growthVal) {
                $updates[$column] = (int) $growthVal;
            }
        }

        if (!empty($updates)) {
            $enterprise->update($updates);
        }
    }
}

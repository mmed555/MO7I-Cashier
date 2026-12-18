<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\ActionPermission;
use App\Models\Role;
use App\Models\Tenant;
use Illuminate\Database\Seeder;

class ActionPermissionSeeder extends Seeder
{
    /** @var array<int, string> */
    private const ROLE_IDS = [2, 3, 4];

    /** @var array<string, array{name_ar: string, name_en: string, category: string}> */
    public const ACTION_DEFINITIONS = [
        'pos.sale' => [
            'name_ar' => 'إتمام عملية بيع',
            'name_en' => 'Complete POS Sale',
            'category' => 'pos',
        ],
        'pos.void' => [
            'name_ar' => 'إلغاء فاتورة مبيعات',
            'name_en' => 'Void POS Sale',
            'category' => 'pos',
        ],
        'pos.discount' => [
            'name_ar' => 'تطبيق خصم على الفاتورة',
            'name_en' => 'Apply POS Discount',
            'category' => 'pos',
        ],
        'products.manage' => [
            'name_ar' => 'إدارة المنتجات والأسعار',
            'name_en' => 'Manage Products',
            'category' => 'inventory',
        ],
        'inventory.manage' => [
            'name_ar' => 'إدارة المخزون والمستودعات',
            'name_en' => 'Manage Inventory',
            'category' => 'inventory',
        ],
        'purchases.manage' => [
            'name_ar' => 'إدارة المشتريات والموردين',
            'name_en' => 'Manage Purchases',
            'category' => 'purchases',
        ],
        'reports.view' => [
            'name_ar' => 'عرض التقارير والتحليلات',
            'name_en' => 'View Reports',
            'category' => 'reports',
        ],
        'settings.manage' => [
            'name_ar' => 'إدارة إعدادات المتجر',
            'name_en' => 'Manage Store Settings',
            'category' => 'settings',
        ],
        'roles.manage' => [
            'name_ar' => 'إدارة الأدوار والصلاحيات',
            'name_en' => 'Manage Roles',
            'category' => 'settings',
        ],
        'treasury.manage' => [
            'name_ar' => 'إدارة الخزينة والمالية',
            'name_en' => 'Manage Treasury',
            'category' => 'treasury',
        ],
        'storefront.themes' => [
            'name_ar' => 'إدارة ثيمات واجهة المتجر',
            'name_en' => 'Manage Storefront Themes',
            'category' => 'storefront',
        ],
    ];

    public function run(): void
    {
        $roles = Role::query()
            ->whereIn('id', self::ROLE_IDS)
            ->get()
            ->keyBy('id');

        if ($roles->count() < 3) {
            $this->command?->warn('ActionPermissionSeeder: أدوار النظام (2–4) غير موجودة؛ تخطي البذر.');

            return;
        }

        $tenantIds = Tenant::query()->orderBy('id')->pluck('id')->all();
        if ($tenantIds === []) {
            $tenantIds = [null];
        }

        foreach ($tenantIds as $tenantId) {
            foreach (self::ROLE_IDS as $roleId) {
                $role = $roles->get($roleId);
                if ($role === null) {
                    continue;
                }

                foreach (self::ACTION_DEFINITIONS as $actionCode => $meta) {
                    [$isAllowed, $requiresOverride] = $this->resolveMatrix(
                        (int) $roleId,
                        $actionCode,
                    );

                    ActionPermission::updateOrCreate(
                        [
                            'tenant_id' => $tenantId,
                            'role_id' => $roleId,
                            'action_code' => $actionCode,
                        ],
                        [
                            'page_identifier' => $meta['category'],
                            'action_name_ar' => $meta['name_ar'],
                            'action_name_en' => $meta['name_en'],
                            'is_allowed' => $isAllowed,
                            'requires_supervisor_override' => $requiresOverride,
                        ],
                    );
                }
            }
        }
    }

    /**
     * @return array{0: bool, 1: bool} [is_allowed, requires_supervisor_override]
     */
    private function resolveMatrix(int $roleId, string $actionCode): array
    {
        if ($roleId === 2) {
            return [true, false];
        }

        if ($roleId === 3) {
            return match ($actionCode) {
                'pos.sale' => [true, false],
                'pos.void', 'pos.discount' => [false, true],
                default => [false, false],
            };
        }

        if ($roleId === 4) {
            return match ($actionCode) {
                'reports.view', 'treasury.manage', 'products.manage', 'purchases.manage' => [true, false],
                'settings.manage', 'roles.manage', 'storefront.themes' => [false, false],
                default => [false, false],
            };
        }

        return [false, true];
    }
}
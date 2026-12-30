<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\ActionPermission;
use App\Support\PermissionCatalog;
use App\Models\ChartOfAccount;
use App\Models\ExpenseCategory;
use App\Models\FiscalYear;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SafeVoucherCategory;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\Schema;

class EnsureTenantDefaultsService
{
    public static function ensureForCurrentTenant(): void
    {
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : (auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null);

        if (!$tenantId) {
            return;
        }

        $tenant = app()->bound('current_tenant') && app('current_tenant') instanceof Tenant
            ? app('current_tenant')
            : Tenant::find($tenantId);

        if (!$tenant) {
            return;
        }

        self::ensure($tenant, auth()->user());
    }

    public static function ensure(Tenant $tenant, ?User $owner = null): void
    {
        $currencyCode = strtoupper(substr((string) ($tenant->currency ?: 'SAR'), 0, 3));
        $ownerId = $owner?->id ?? User::where('tenant_id', $tenant->id)->orderBy('id')->value('id');

        self::ensureSafes($tenant, $currencyCode, $ownerId);
        self::ensureFiscalYear($tenant);
        self::ensureChartOfAccounts($tenant);
        self::ensureExpenseCategories($tenant);
        self::ensureVoucherCategories($tenant);
        self::ensureRolesAndPermissions($tenant);
    }

    private static function ensureSafes(Tenant $tenant, string $currencyCode, ?int $ownerId): void
    {
        if (!Schema::hasTable('safes')) {
            return;
        }

        $hasAnySafe = Safe::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if (!$hasAnySafe) {
            Safe::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => 'SAFE-MAIN-' . $tenant->id,
                'name_ar' => 'الخزينة الرئيسية',
                'name_en' => 'Main Safe',
                'type' => 'main_safe',
                'branch_name' => 'الفرع الرئيسي',
                'currency_code' => $currencyCode,
                'opening_balance' => 0.00,
                'current_balance' => 0.00,
                'status' => 'active',
                'custodian_id' => $ownerId,
            ]);
        }

        $hasPosDrawer = Safe::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('type', 'pos_drawer')
            ->exists();

        if (!$hasPosDrawer) {
            $posCode = 'SAFE-POS-' . $tenant->id;
            $codeTaken = Safe::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('code', $posCode)
                ->exists();

            Safe::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => $codeTaken ? ($posCode . '-' . time()) : $posCode,
                'name_ar' => 'درج الكاشير الرئيسي',
                'name_en' => 'Main POS Drawer',
                'type' => 'pos_drawer',
                'branch_name' => 'الفرع الرئيسي',
                'currency_code' => $currencyCode,
                'opening_balance' => 0.00,
                'current_balance' => 0.00,
                'max_balance_limit' => 5000.00,
                'status' => 'active',
                'custodian_id' => $ownerId,
            ]);
        }
    }

    private static function ensureFiscalYear(Tenant $tenant): void
    {
        if (!Schema::hasTable('fiscal_years')) {
            return;
        }

        $exists = FiscalYear::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if ($exists) {
            return;
        }

        $year = date('Y');
        FiscalYear::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'name' => "السنة المالية {$year}",
            'start_date' => "{$year}-01-01",
            'end_date' => "{$year}-12-31",
            'is_closed' => false,
        ]);
    }

    private static function ensureChartOfAccounts(Tenant $tenant): void
    {
        if (!Schema::hasTable('chart_of_accounts')) {
            return;
        }

        $exists = ChartOfAccount::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if ($exists) {
            self::ensureInventoryAdjustmentAccounts($tenant);
            return;
        }

        $roots = [
            ['code' => '1000', 'name_ar' => 'الأصول', 'name_en' => 'Assets', 'type' => 'asset', 'nature' => 'debit'],
            ['code' => '2000', 'name_ar' => 'الالتزامات', 'name_en' => 'Liabilities', 'type' => 'liability', 'nature' => 'credit'],
            ['code' => '3000', 'name_ar' => 'حقوق الملكية', 'name_en' => 'Equity', 'type' => 'equity', 'nature' => 'credit'],
            ['code' => '4000', 'name_ar' => 'الإيرادات', 'name_en' => 'Revenues', 'type' => 'revenue', 'nature' => 'credit'],
            ['code' => '5000', 'name_ar' => 'المصروفات', 'name_en' => 'Expenses', 'type' => 'expense', 'nature' => 'debit'],
        ];

        $rootIds = [];
        foreach ($roots as $root) {
            $acc = ChartOfAccount::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => $root['code'],
                'name_ar' => $root['name_ar'],
                'name_en' => $root['name_en'],
                'type' => $root['type'],
                'nature' => $root['nature'],
                'parent_id' => null,
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'current_balance' => 0.00,
                'is_active' => true,
            ]);
            $rootIds[$root['code']] = $acc->id;
        }

        $children = [
            ['parent' => '1000', 'code' => '1111', 'name_ar' => 'الخزينة الرئيسية', 'name_en' => 'Main Safe', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '1000', 'code' => '1112', 'name_ar' => 'درج الكاشير', 'name_en' => 'POS Drawer', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '1000', 'code' => '1120', 'name_ar' => 'البنوك والمحافظ الإلكترونية', 'name_en' => 'Banks & Wallets', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '1000', 'code' => '1140', 'name_ar' => 'سلف وعهد الموظفين', 'name_en' => 'Employee Advances', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '1000', 'code' => '1210', 'name_ar' => 'المخزون السلعي', 'name_en' => 'Inventory', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '2000', 'code' => '2110', 'name_ar' => 'ذمم الموردين', 'name_en' => 'Accounts Payable', 'type' => 'liability', 'nature' => 'credit'],
            ['parent' => '2000', 'code' => '2120', 'name_ar' => 'ضريبة القيمة المضافة المحصلة', 'name_en' => 'Output VAT', 'type' => 'liability', 'nature' => 'credit'],
            ['parent' => '3000', 'code' => '3100', 'name_ar' => 'رأس المال', 'name_en' => 'Paid Capital', 'type' => 'equity', 'nature' => 'credit'],
            ['parent' => '3000', 'code' => '3200', 'name_ar' => 'الأرباح المحتجزة', 'name_en' => 'Retained Earnings', 'type' => 'equity', 'nature' => 'credit'],
            ['parent' => '4000', 'code' => '4101', 'name_ar' => 'إيرادات المبيعات', 'name_en' => 'Sales Revenue', 'type' => 'revenue', 'nature' => 'credit'],
            ['parent' => '4000', 'code' => '4102', 'name_ar' => 'مردودات المبيعات', 'name_en' => 'Sales Returns', 'type' => 'revenue', 'nature' => 'debit'],
            ['parent' => '4000', 'code' => '4200', 'name_ar' => 'أرباح تسويات جرد مخزني', 'name_en' => 'Inventory Audit Surplus Gain', 'type' => 'revenue', 'nature' => 'credit'],
            ['parent' => '5000', 'code' => '5101', 'name_ar' => 'تكلفة البضاعة المباعة', 'name_en' => 'Cost of Goods Sold', 'type' => 'expense', 'nature' => 'debit'],
            ['parent' => '5000', 'code' => '5201', 'name_ar' => 'مصروفات تشغيلية وإدارية', 'name_en' => 'Operating Expenses', 'type' => 'expense', 'nature' => 'debit'],
            ['parent' => '5000', 'code' => '5202', 'name_ar' => 'مصروفات الرواتب والأجور', 'name_en' => 'Payroll Expenses', 'type' => 'expense', 'nature' => 'debit'],
            ['parent' => '5000', 'code' => '5207', 'name_ar' => 'مصروف الزكاة والضرائب', 'name_en' => 'Zakat Expense', 'type' => 'expense', 'nature' => 'debit'],
            ['parent' => '5000', 'code' => '5208', 'name_ar' => 'خسائر تالف وهالك وعجز جرد', 'name_en' => 'Damaged Goods & Inventory Shortage Loss', 'type' => 'expense', 'nature' => 'debit'],
        ];

        foreach ($children as $child) {
            ChartOfAccount::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => $child['code'],
                'name_ar' => $child['name_ar'],
                'name_en' => $child['name_en'],
                'type' => $child['type'],
                'nature' => $child['nature'],
                'parent_id' => $rootIds[$child['parent']] ?? null,
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0.00,
                'is_active' => true,
            ]);
        }
    }

    private static function ensureInventoryAdjustmentAccounts(Tenant $tenant): void
    {
        $missingAccounts = [
            ['parent' => '1000', 'code' => '1140', 'name_ar' => 'سلف وعهد الموظفين', 'name_en' => 'Employee Advances', 'type' => 'asset', 'nature' => 'debit'],
            ['parent' => '4000', 'code' => '4200', 'name_ar' => 'أرباح تسويات جرد مخزني', 'name_en' => 'Inventory Audit Surplus Gain', 'type' => 'revenue', 'nature' => 'credit'],
            ['parent' => '5000', 'code' => '5208', 'name_ar' => 'خسائر تالف وهالك وعجز جرد', 'name_en' => 'Damaged Goods & Inventory Shortage Loss', 'type' => 'expense', 'nature' => 'debit'],
        ];

        foreach ($missingAccounts as $acc) {
            $alreadyExists = ChartOfAccount::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('code', $acc['code'])
                ->exists();

            if ($alreadyExists) {
                continue;
            }

            $parent = ChartOfAccount::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('code', $acc['parent'])
                ->first();

            if (!$parent) {
                continue;
            }

            ChartOfAccount::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => $acc['code'],
                'name_ar' => $acc['name_ar'],
                'name_en' => $acc['name_en'],
                'type' => $acc['type'],
                'nature' => $acc['nature'],
                'parent_id' => $parent->id,
                'level' => $parent->level + 1,
                'is_leaf' => true,
                'is_system' => true,
                'current_balance' => 0.00,
                'is_active' => true,
            ]);
        }
    }

    private static function ensureExpenseCategories(Tenant $tenant): void
    {
        if (!Schema::hasTable('expense_categories')) {
            return;
        }

        $exists = ExpenseCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if ($exists) {
            return;
        }

        $defaults = [
            ['code' => 'EXP-GEN-' . $tenant->id, 'name_ar' => 'مصروفات عمومية ونثرية', 'name_en' => 'General Expenses'],
            ['code' => 'EXP-UTIL-' . $tenant->id, 'name_ar' => 'كهرباء ومياه وإنترنت', 'name_en' => 'Utilities'],
            ['code' => 'EXP-RENT-' . $tenant->id, 'name_ar' => 'إيجار ومرافق', 'name_en' => 'Rent'],
        ];

        foreach ($defaults as $item) {
            ExpenseCategory::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'code' => $item['code'],
                'name_ar' => $item['name_ar'],
                'name_en' => $item['name_en'],
                'is_tax_deductible' => true,
                'is_active' => true,
            ]);
        }
    }

    private static function ensureVoucherCategories(Tenant $tenant): void
    {
        if (!Schema::hasTable('safe_voucher_categories')) {
            return;
        }

        $exists = SafeVoucherCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if ($exists) {
            return;
        }

        $defaults = [
            ['name_ar' => 'إيرادات أخرى', 'name_en' => 'Other Deposits', 'type' => 'deposit'],
            ['name_ar' => 'مصروفات تشغيلية', 'name_en' => 'Operational Withdrawals', 'type' => 'withdrawal'],
            ['name_ar' => 'تغذية / سحب خزينة', 'name_en' => 'Safe Adjustment', 'type' => 'both'],
        ];

        foreach ($defaults as $item) {
            SafeVoucherCategory::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'name_ar' => $item['name_ar'],
                'name_en' => $item['name_en'],
                'type' => $item['type'],
                'is_pos_quick_tag' => true,
                'requires_supervisor_approval' => false,
                'is_active' => true,
            ]);
        }
    }

    private static function ensureRolesAndPermissions(Tenant $tenant): void
    {
        if (!Schema::hasTable('roles') || !Schema::hasTable('action_permissions')) {
            return;
        }

        $hasRoles = Role::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->exists();

        if (!$hasRoles) {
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
                Role::withoutGlobalScopes()->create([
                    'tenant_id' => $tenant->id,
                    'name_ar' => $roleData['name_ar'],
                    'name_en' => $roleData['name_en'],
                    'description' => $roleData['description'],
                    'is_active' => true,
                ]);
            }
        }

        $roles = Role::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->get();

        foreach ($roles as $role) {
            $existingCodes = ActionPermission::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('role_id', $role->id)
                ->pluck('action_code')
                ->all();

            $existingMap = array_flip($existingCodes);
            $isFullAdmin = in_array($role->name_en, ['Super Admin', 'Store Admin'], true);

            foreach (PermissionCatalog::DEFINITIONS as $definition) {
                if (isset($existingMap[$definition['code']])) {
                    continue;
                }

                $isAllowed = $isFullAdmin
                    || in_array($role->name_en, $definition['default_roles'] ?? [], true);

                ActionPermission::withoutGlobalScopes()->create([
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

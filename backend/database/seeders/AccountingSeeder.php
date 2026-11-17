<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\ChartOfAccount;
use App\Models\FiscalYear;
use App\Models\User;

class AccountingSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Create Fiscal Year 2026
        $admin = User::first();
        FiscalYear::firstOrCreate(
            ['name' => 'السنة المالية 2026'],
            [
                'start_date' => '2026-01-01',
                'end_date' => '2026-12-31',
                'is_closed' => false,
                'lock_date' => null,
            ]
        );

        // 2. Chart of Accounts Tree Hierarchy
        $accounts = [
            // LEVEL 1
            [
                'code' => '1000',
                'name_ar' => 'الأصول (Assets)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => null,
            ],
            [
                'code' => '2000',
                'name_ar' => 'الخصوم والالتزامات (Liabilities)',
                'type' => 'liability',
                'nature' => 'credit',
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => null,
            ],
            [
                'code' => '3000',
                'name_ar' => 'حقوق الملكية (Equity)',
                'type' => 'equity',
                'nature' => 'credit',
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => null,
            ],
            [
                'code' => '4000',
                'name_ar' => 'الإيرادات (Revenues)',
                'type' => 'revenue',
                'nature' => 'credit',
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => null,
            ],
            [
                'code' => '5000',
                'name_ar' => 'المصروفات (Expenses)',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 1,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => null,
            ],

            // LEVEL 2 - ASSETS
            [
                'code' => '1100',
                'name_ar' => 'الأصول المتداولة (Current Assets)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 2,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '1000',
            ],
            [
                'code' => '1500',
                'name_ar' => 'الأصول الثابتة (Fixed Assets)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 2,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '1000',
            ],

            // LEVEL 3 - CASH & INVENTORY
            [
                'code' => '1110',
                'name_ar' => 'النقدية وما في حكمها (Cash & Banks)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '1100',
            ],
            [
                'code' => '1120',
                'name_ar' => 'العملاء والمدينون (Accounts Receivable)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1100',
            ],
            [
                'code' => '1200',
                'name_ar' => 'المخزون السلعي (Inventory)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '1100',
            ],
            [
                'code' => '1201',
                'name_ar' => 'مخزون البضائع المتاحة للبيع',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1200',
            ],

            // LEVEL 4 - SAFES & BANKS (LEAF)
            [
                'code' => '1111',
                'name_ar' => 'الخزينة الرئيسية (Main Safe)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1110',
            ],
            [
                'code' => '1112',
                'name_ar' => 'أدراج نقاط البيع والكاشير (POS Drawers)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1110',
            ],
            [
                'code' => '1113',
                'name_ar' => 'الحسابات البنكية (Bank Accounts)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1110',
            ],
            [
                'code' => '1114',
                'name_ar' => 'المحافظ الإلكترونية وإنستاباي (Digital Wallets)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1110',
            ],
            [
                'code' => '1115',
                'name_ar' => 'العهد النثرية للمصروفات (Petty Cash)',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 4,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1110',
            ],

            // FIXED ASSETS (LEAF)
            [
                'code' => '1510',
                'name_ar' => 'ثلاجات ومعدات العرض والتبريد',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => false,
                'parent_code' => '1500',
            ],
            [
                'code' => '1520',
                'name_ar' => 'أجهزة الكاشير والحواسب والباركود',
                'type' => 'asset',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => false,
                'parent_code' => '1500',
            ],
            [
                'code' => '1590',
                'name_ar' => 'مجمع إهلاك الأصول الثابتة',
                'type' => 'asset',
                'nature' => 'credit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '1500',
            ],

            // LEVEL 2 - LIABILITIES
            [
                'code' => '2100',
                'name_ar' => 'الخصوم المتداولة (Current Liabilities)',
                'type' => 'liability',
                'nature' => 'credit',
                'level' => 2,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '2000',
            ],
            [
                'code' => '2110',
                'name_ar' => 'الموردون والدائنون (Accounts Payable)',
                'type' => 'liability',
                'nature' => 'credit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '2100',
            ],
            [
                'code' => '2120',
                'name_ar' => 'ضريبة القيمة المضافة المحصلة (VAT Output)',
                'type' => 'liability',
                'nature' => 'credit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '2100',
            ],
            [
                'code' => '2130',
                'name_ar' => 'مستحقات الرواتب والأجور (Accrued Payroll)',
                'type' => 'liability',
                'nature' => 'credit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '2100',
            ],

            // LEVEL 2 - EQUITY
            [
                'code' => '3100',
                'name_ar' => 'رأس المال المدفوع (Capital)',
                'type' => 'equity',
                'nature' => 'credit',
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '3000',
            ],
            [
                'code' => '3200',
                'name_ar' => 'الأرباح المرحلة والاحتياطيات (Retained Earnings)',
                'type' => 'equity',
                'nature' => 'credit',
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '3000',
            ],
            [
                'code' => '3300',
                'name_ar' => 'جاري الشركاء والمسحوبات الشخصية (Drawings)',
                'type' => 'equity',
                'nature' => 'debit',
                'level' => 2,
                'is_leaf' => true,
                'is_system' => false,
                'parent_code' => '3000',
            ],

            // LEVEL 2 - REVENUES
            [
                'code' => '4100',
                'name_ar' => 'إيرادات النشاط الرئيسي (Sales Revenue)',
                'type' => 'revenue',
                'nature' => 'credit',
                'level' => 2,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '4000',
            ],
            [
                'code' => '4101',
                'name_ar' => 'مبيعات البضائع للجمهور (Sales)',
                'type' => 'revenue',
                'nature' => 'credit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '4100',
            ],
            [
                'code' => '4102',
                'name_ar' => 'مردودات ومسموحات المبيعات (Sales Returns)',
                'type' => 'revenue',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '4100',
            ],
            [
                'code' => '4200',
                'name_ar' => 'إيرادات تشغيلية أخرى (Other Income)',
                'type' => 'revenue',
                'nature' => 'credit',
                'level' => 2,
                'is_leaf' => true,
                'is_system' => false,
                'parent_code' => '4000',
            ],

            // LEVEL 2 - EXPENSES
            [
                'code' => '5100',
                'name_ar' => 'تكلفة البضاعة المباعة (COGS)',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 2,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5000',
            ],
            [
                'code' => '5200',
                'name_ar' => 'المصروفات التشغيلية والإدارية (Operating Expenses)',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 2,
                'is_leaf' => false,
                'is_system' => true,
                'parent_code' => '5000',
            ],
            [
                'code' => '5201',
                'name_ar' => 'إيجار المحل والمخازن',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5202',
                'name_ar' => 'الكهرباء والمياه والإنترنت (فواتير المرافق)',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5203',
                'name_ar' => 'رواتب وأجور ومكافآت الموظفين',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5204',
                'name_ar' => 'نثريات وضيافة وبوفيه',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5205',
                'name_ar' => 'صيانة دورية وأجهزة وقطع غيار',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5206',
                'name_ar' => 'أكياس ومواد تعبئة وتغليف',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
            [
                'code' => '5207',
                'name_ar' => 'مصروف الزكاة الشرعية',
                'type' => 'expense',
                'nature' => 'debit',
                'level' => 3,
                'is_leaf' => true,
                'is_system' => true,
                'parent_code' => '5200',
            ],
        ];

        // Seed accounts maintaining parent IDs
        $createdMap = [];
        foreach ($accounts as $acc) {
            $parentId = null;
            if (!empty($acc['parent_code']) && isset($createdMap[$acc['parent_code']])) {
                $parentId = $createdMap[$acc['parent_code']];
            }

            $model = ChartOfAccount::firstOrCreate(
                ['code' => $acc['code']],
                [
                    'name_ar' => $acc['name_ar'],
                    'type' => $acc['type'],
                    'nature' => $acc['nature'],
                    'level' => $acc['level'],
                    'is_leaf' => $acc['is_leaf'],
                    'is_system' => $acc['is_system'],
                    'parent_id' => $parentId,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            $createdMap[$acc['code']] = $model->id;
        }
    }
}

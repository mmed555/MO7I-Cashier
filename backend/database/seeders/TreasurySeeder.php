<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Safe;
use App\Models\SafeVoucherCategory;
use App\Models\ExpenseCategory;
use App\Models\User;

class TreasurySeeder extends Seeder
{
    /**
     * Run the database seeds for Module 11 - Treasury.
     */
    public function run(): void
    {
        $admin = User::first();
        $adminId = $admin ? $admin->id : null;

        // 1. Initial Safes
        $safes = [
            [
                'code' => 'SAFE-MAIN-01',
                'name_ar' => 'الخزينة الرئيسية (الإدارة)',
                'name_en' => 'Main Vault',
                'type' => 'main_safe',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 35000.00,
                'current_balance' => 35000.00,
                'min_balance_limit' => 5000.00,
                'max_balance_limit' => 100000.00,
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
            [
                'code' => 'SAFE-POS-01',
                'name_ar' => 'درج كاشير 1 (نقطة البيع الرئيسية)',
                'name_en' => 'POS Drawer 01',
                'type' => 'pos_drawer',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 1500.00,
                'current_balance' => 1500.00,
                'min_balance_limit' => 200.00,
                'max_balance_limit' => 5000.00,
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
            [
                'code' => 'SAFE-POS-02',
                'name_ar' => 'درج كاشير 2 (صالة العرض)',
                'name_en' => 'POS Drawer 02',
                'type' => 'pos_drawer',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 1200.00,
                'current_balance' => 1200.00,
                'min_balance_limit' => 200.00,
                'max_balance_limit' => 5000.00,
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
            [
                'code' => 'BNK-NBE-01',
                'name_ar' => 'حساب البنك الأهلي المصري - جاري',
                'name_en' => 'National Bank of Egypt',
                'type' => 'bank_account',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 180000.00,
                'current_balance' => 180000.00,
                'bank_account_number' => '10234059001',
                'bank_iban' => 'EG380002000102340590010000',
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
            [
                'code' => 'WLT-VOD-01',
                'name_ar' => 'محفظة فودافون كاش & InstaPay',
                'name_en' => 'Vodafone Cash & InstaPay',
                'type' => 'digital_wallet',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 6500.00,
                'current_balance' => 6500.00,
                'wallet_phone_number' => '01012345678',
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
            [
                'code' => 'CUSTODY-01',
                'name_ar' => 'عهدة نثريات المشتريات والصيانة',
                'name_en' => 'Petty Cash Custody',
                'type' => 'petty_cash',
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 4000.00,
                'current_balance' => 4000.00,
                'min_balance_limit' => 500.00,
                'max_balance_limit' => 5000.00,
                'status' => 'active',
                'custodian_id' => $adminId,
            ],
        ];

        foreach ($safes as $safe) {
            Safe::firstOrCreate(['code' => $safe['code']], $safe);
        }

        // 2. Voucher Categories
        $voucherCategories = [
            ['name_ar' => 'تحصيل مديونية عميل', 'type' => 'deposit', 'is_pos_quick_tag' => true],
            ['name_ar' => 'إيراد مبيعات خارجي', 'type' => 'deposit', 'is_pos_quick_tag' => false],
            ['name_ar' => 'ضخ سيولة من الشركاء', 'type' => 'deposit', 'is_pos_quick_tag' => false],
            ['name_ar' => 'استرداد سلفة موظف', 'type' => 'deposit', 'is_pos_quick_tag' => false],
            ['name_ar' => 'أخرى (إيداع يدوي)', 'type' => 'deposit', 'is_pos_quick_tag' => false],
            ['name_ar' => 'سداد دفعة لمورد', 'type' => 'withdrawal', 'is_pos_quick_tag' => false],
            ['name_ar' => 'صرف سلفة موظف', 'type' => 'withdrawal', 'is_pos_quick_tag' => true],
            ['name_ar' => 'سداد فواتير (كهرباء، مياه، إنترنت)', 'type' => 'withdrawal', 'is_pos_quick_tag' => false],
            ['name_ar' => 'مصروفات إيجار المحل أو المخازن', 'type' => 'withdrawal', 'is_pos_quick_tag' => false],
            ['name_ar' => 'رواتب ومستحقات موظفين', 'type' => 'withdrawal', 'is_pos_quick_tag' => false],
            ['name_ar' => 'حساب دليفري وتوصيل', 'type' => 'withdrawal', 'is_pos_quick_tag' => true],
            ['name_ar' => 'مستلزمات نظافة وبوفيه', 'type' => 'withdrawal', 'is_pos_quick_tag' => true],
            ['name_ar' => 'صيانة طارئة وقطع غيار', 'type' => 'withdrawal', 'is_pos_quick_tag' => true],
            ['name_ar' => 'أخرى (سحب يدوي)', 'type' => 'withdrawal', 'is_pos_quick_tag' => false],
        ];

        foreach ($voucherCategories as $cat) {
            SafeVoucherCategory::firstOrCreate(['name_ar' => $cat['name_ar']], $cat);
        }

        // 3. Expense Categories
        $expenseCategories = [
            ['code' => 'EXP-UTIL', 'name_ar' => 'فواتير المرافق (كهرباء، مياه، إنترنت)', 'is_tax_deductible' => true],
            ['code' => 'EXP-RENT', 'name_ar' => 'إيجارات الفروع والمخازن', 'is_tax_deductible' => false],
            ['code' => 'EXP-SALARY', 'name_ar' => 'رواتب وأجور ومكافآت العاملين', 'is_tax_deductible' => false],
            ['code' => 'EXP-PACK', 'name_ar' => 'أكياس ومواد التعبئة والتغليف', 'is_tax_deductible' => true],
            ['code' => 'EXP-MAINT', 'name_ar' => 'صيانة ثلاجات وأجهزة الكاشير', 'is_tax_deductible' => true],
            ['code' => 'EXP-PETTY', 'name_ar' => 'مصروفات نثرية وضيافة وبوفيه', 'is_tax_deductible' => false],
        ];

        foreach ($expenseCategories as $ecat) {
            ExpenseCategory::firstOrCreate(['code' => $ecat['code']], $ecat);
        }
    }
}

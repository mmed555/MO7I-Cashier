<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Customer;
use App\Models\CustomerCollection;
use App\Models\CustomerMonthlyPayment;
use Carbon\Carbon;

class CustomerModuleSeeder extends Seeder
{
    public function run(): void
    {
        CustomerCollection::truncate();
        Customer::truncate();

        // 1. Parent VIP Customer (Ahmed Rateb - Family Account)
        $c1 = Customer::create([
            'code' => 'C-1001',
            'name' => 'أحمد راتب عبد الرحمن',
            'phone_1' => '01023456789',
            'phone_2' => '01298765432',
            'national_id' => '29001011234567',
            'address' => 'الشيخ زايد - الحي الثاني - عمارة 45',
            'opening_balance' => 1500.00,
            'balance_type' => 'debit',
            'current_balance' => 2450.00,
            'credit_limit' => 5000.00,
            'credit_status' => 'active',
            'monthly_payment_day' => Carbon::now()->day, // Due today!
            'discount_percentage' => 5.00,
            'loyalty_points' => 380,
            'notes' => 'حساب عائلي رئيسي - رب الأسرة',
        ]);

        // 1-Sub: Sub-account (Son: Omar Ahmed Rateb)
        Customer::create([
            'code' => 'C-1002',
            'name' => 'عمر أحمد راتب (الابن)',
            'phone_1' => '01511223344',
            'parent_id' => $c1->id,
            'opening_balance' => 0.00,
            'balance_type' => 'debit',
            'current_balance' => 0.00,
            'credit_limit' => 1000.00,
            'credit_status' => 'active',
            'notes' => 'حساب فرعي تابع للأب أحمد راتب',
        ]);

        // 2. Overdue Customer (Yasser Mahmoud)
        $c2 = Customer::create([
            'code' => 'C-1003',
            'name' => 'ياسر محمود الشناوي',
            'phone_1' => '01123456780',
            'address' => 'شارع الهرم - محطة العريش',
            'national_id' => '28503021456789',
            'opening_balance' => 800.00,
            'balance_type' => 'debit',
            'current_balance' => 1850.00,
            'credit_limit' => 2000.00,
            'credit_status' => 'overdue',
            'monthly_payment_day' => max(1, Carbon::now()->day - 4), // Overdue by 4 days
            'discount_percentage' => 0.00,
            'loyalty_points' => 120,
            'notes' => 'تأخر عن سداد القسط الشهري السابق',
        ]);

        // 3. Normal Active Customer (Mona El-Sayed - Credit Advance)
        Customer::create([
            'code' => 'C-1004',
            'name' => 'منى السيد عبد العزيز',
            'phone_1' => '01099887766',
            'address' => 'التجمع الخامس - النرجس 3',
            'national_id' => '29505051234567',
            'opening_balance' => 500.00,
            'balance_type' => 'credit',
            'current_balance' => -350.00, // Advance credit (ليه فلوس)
            'credit_limit' => 3000.00,
            'credit_status' => 'active',
            'monthly_payment_day' => 15,
            'discount_percentage' => 3.00,
            'loyalty_points' => 540,
            'notes' => 'عميلة مميزة تدفع مقدماً',
        ]);

        // 4. Blacklisted Customer (Karim Abdallah)
        Customer::create([
            'code' => 'C-1005',
            'name' => 'كريم عبد الله خليل',
            'phone_1' => '01233445566',
            'address' => 'فيصل - العشرين',
            'national_id' => '28808081234567',
            'opening_balance' => 3200.00,
            'balance_type' => 'debit',
            'current_balance' => 3200.00,
            'credit_limit' => 3000.00,
            'credit_status' => 'blacklisted',
            'monthly_payment_day' => 1,
            'discount_percentage' => 0.00,
            'loyalty_points' => 10,
            'notes' => 'تم حظر البيع الآجل لتجاوز الحد والتعثر في السداد',
        ]);

        // 5. Seed sample collections
        CustomerCollection::create([
            'receipt_number' => 'REC-20260901-0001',
            'customer_id' => $c1->id,
            'amount' => 500.00,
            'payment_method' => 'cash',
            'safe_id' => 1,
            'notes' => 'سداد نقدي جزء من الحساب',
            'collected_by' => null,
        ]);

        CustomerCollection::create([
            'receipt_number' => 'REC-20260905-0002',
            'customer_id' => $c2->id,
            'amount' => 300.00,
            'payment_method' => 'wallet',
            'safe_id' => 1,
            'notes' => 'تحويل انستاباي InstaPay',
            'collected_by' => null,
        ]);
    }
}

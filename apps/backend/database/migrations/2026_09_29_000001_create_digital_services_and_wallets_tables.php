<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for Digital Services, Airtime & Utility Bills (Ticket 15).
     */
    public function up(): void
    {
        // 1. Digital Wallets & Operator Portals (محافظ ماكينات وبوابات الدفع الإلكتروني)
        Schema::create('digital_wallets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('name'); // e.g. "محفظة فوري الرئيسية", "محفظة أمان كاشير 1", "فودافون كاش المتجر"
            $table->string('provider_code')->default('fawry'); // fawry, aman, vodafone_cash, opay, meeza, orange, etisalat, we
            $table->decimal('current_balance', 12, 2)->default(0.00);
            $table->string('currency', 10)->default('EGP');
            $table->string('account_number')->nullable(); // رقم الحساب / التاجر لدى المشغل
            $table->decimal('alert_threshold', 12, 2)->default(500.00); // تنبيه انخفاض الرصيد
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 2. Digital Services Catalog (كتالوج الخدمات الرقمية، كروت الشحن، ودفع الفواتير)
        Schema::create('digital_services', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('wallet_id')->nullable()->constrained('digital_wallets')->nullOnDelete();
            $table->string('name'); // e.g. "شحن رصيد فودافون على الهواء", "فاتورة مياه القاهرة", "شحن كارت كهرباء مسبق الدفع"
            $table->string('code')->nullable(); // كود الخدمة لدى المشغل (مثل كود فوري)
            $table->string('category')->default('mobile_recharge'); // mobile_recharge, utility_bill, gift_card, gaming, internet
            $table->string('provider_name')->default('فودافون مصر');
            $table->enum('commission_type', ['percentage', 'fixed'])->default('percentage');
            $table->decimal('commission_rate', 8, 2)->default(2.00); // 2% أو 2 جنيه
            $table->decimal('customer_fee', 8, 2)->default(0.00); // رسوم خدمة إضافية يدفعها العميل إن وجدت
            $table->decimal('min_amount', 10, 2)->default(5.00);
            $table->decimal('max_amount', 10, 2)->default(10000.00);
            $table->json('fixed_amounts')->nullable(); // f.e. [10, 25, 50, 100, 200]
            $table->boolean('requires_inquiry')->default(false); // هل تحتاج استعلام سابق قبل الدفع
            $table->boolean('is_active')->default(true);
            $table->text('instructions')->nullable();
            $table->timestamps();
        });

        // 3. Digital Service Transactions (سجل وسجل حركات المعاملات والشحن الرقمي)
        Schema::create('digital_service_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('service_id')->constrained('digital_services')->cascadeOnDelete();
            $table->foreignId('wallet_id')->constrained('digital_wallets')->cascadeOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
            $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('transaction_ref')->unique();
            $table->string('customer_identifier'); // رقم الهاتف المحمول، رقم المشترك، رقم العداد
            $table->string('customer_name')->nullable();
            $table->decimal('service_amount', 12, 2); // قيمة الشحن الأساسية المخصومة من المشغل
            $table->decimal('customer_charged', 12, 2); // الإجمالي المحصل نقداً من العميل
            $table->decimal('commission_earned', 12, 2)->default(0.00); // هامش الربح المحقق
            $table->enum('status', ['completed', 'pending', 'failed', 'refunded'])->default('completed')->index();
            $table->string('external_ref')->nullable(); // رقم الإيصال أو المرجع من الماكينة/المشغل
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('digital_service_transactions');
        Schema::dropIfExists('digital_services');
        Schema::dropIfExists('digital_wallets');
    }
};

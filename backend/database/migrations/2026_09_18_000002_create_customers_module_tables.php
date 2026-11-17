<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Customers Table
        if (!Schema::hasTable('customers')) {
            Schema::create('customers', function (Blueprint $table) {
                $table->id();
                $table->string('code')->unique();
                $table->string('name');
                $table->text('address')->nullable();
                $table->string('phone_1');
                $table->string('phone_2')->nullable();
                $table->string('national_id', 20)->nullable();
                $table->string('id_card_image_path')->nullable();
                
                // Balances & Accounting
                $table->decimal('opening_balance', 12, 2)->default(0.00);
                $table->string('balance_type')->default('debit'); // 'debit' (عليه فلوس), 'credit' (ليه فلوس)
                $table->decimal('current_balance', 12, 2)->default(0.00); // Positive = owes money (مدين), Negative = has advance credit (دائن)
                
                // Credit Control & Analytics
                $table->decimal('credit_limit', 12, 2)->default(0.00);
                $table->string('credit_status')->default('active'); // 'active', 'overdue', 'blacklisted'
                
                // Scheduling & Promotions
                $table->integer('monthly_payment_day')->nullable(); // 1 to 31
                $table->decimal('discount_percentage', 5, 2)->default(0.00);
                $table->string('promo_code')->nullable();
                
                // Family / Linked Accounts
                $table->foreignId('parent_id')->nullable()->constrained('customers')->nullOnDelete();
                
                // Loyalty & Status
                $table->integer('loyalty_points')->default(0);
                $table->text('notes')->nullable();
                $table->boolean('is_active')->default(true);
                
                $table->timestamps();
            });
        }

        // 2. Customer Collections (إيصالات التحصيل والتنزيل من الحساب)
        if (!Schema::hasTable('customer_collections')) {
            Schema::create('customer_collections', function (Blueprint $table) {
                $table->id();
                $table->string('receipt_number')->unique();
                $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
                $table->decimal('amount', 12, 2);
                $table->string('payment_method')->default('cash'); // 'cash', 'visa', 'wallet', 'cheque'
                $table->unsignedBigInteger('safe_id')->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('collected_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        // 3. Customer Monthly Payments Tracker (متابعة الدفعات الشهرية)
        if (!Schema::hasTable('customer_monthly_payments')) {
            Schema::create('customer_monthly_payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
                $table->integer('year');
                $table->integer('month'); // 1 - 12
                $table->date('due_date');
                $table->decimal('due_amount', 12, 2)->default(0.00);
                $table->decimal('paid_amount', 12, 2)->default(0.00);
                $table->string('payment_status')->default('pending'); // 'pending', 'partially_paid', 'paid', 'overdue'
                $table->date('postponed_to')->nullable();
                $table->text('postpone_reason')->nullable();
                $table->timestamps();
            });
        }

        // 4. Linked / Family Account Logs
        if (!Schema::hasTable('linked_customer_logs')) {
            Schema::create('linked_customer_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('parent_customer_id')->constrained('customers')->cascadeOnDelete();
                $table->foreignId('sub_customer_id')->constrained('customers')->cascadeOnDelete();
                $table->foreignId('sales_invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
                $table->decimal('amount', 12, 2);
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('linked_customer_logs');
        Schema::dropIfExists('customer_monthly_payments');
        Schema::dropIfExists('customer_collections');
        Schema::dropIfExists('customers');
    }
};

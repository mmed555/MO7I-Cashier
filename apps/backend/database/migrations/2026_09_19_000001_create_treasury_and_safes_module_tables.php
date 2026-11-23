<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for Module 11 - Safes, Treasury, and Drawer Management.
     */
    public function up(): void
    {
        // 1. Safes & Treasury Accounts (الخزن وقنوات السيولة)
        if (!Schema::hasTable('safes')) {
            Schema::create('safes', function (Blueprint $table) {
                $table->id();
                $table->string('code')->unique(); // SAFE-MAIN-01, SAFE-POS-01, BNK-NBE-01, WLT-VOD-01, CUSTODY-01
                $table->string('name_ar');
                $table->string('name_en')->nullable();
                $table->enum('type', ['pos_drawer', 'main_safe', 'bank_account', 'digital_wallet', 'petty_cash', 'transit'])->default('pos_drawer');
                $table->string('branch_name')->default('الفرع الرئيسي');
                $table->string('currency_code', 3)->default('EGP');
                
                // Balances & Thresholds
                $table->decimal('opening_balance', 14, 2)->default(0.00);
                $table->decimal('current_balance', 14, 2)->default(0.00);
                $table->decimal('min_balance_limit', 14, 2)->default(0.00);
                $table->decimal('max_balance_limit', 14, 2)->default(10000.00); // Safe-drop limit for POS drawers
                $table->boolean('allow_overdraft')->default(false);
                
                // Details for Bank / Wallets
                $table->string('bank_account_number')->nullable();
                $table->string('bank_iban')->nullable();
                $table->string('wallet_phone_number')->nullable();
                
                $table->enum('status', ['active', 'suspended', 'under_audit', 'closed'])->default('active');
                $table->foreignId('custodian_id')->nullable()->constrained('users')->nullOnDelete();
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->softDeletes();
            });
        }

        // 2. Safe Transactions Ledger (سجل حركات الخزينة التراكمي)
        if (!Schema::hasTable('safe_transactions')) {
            Schema::create('safe_transactions', function (Blueprint $table) {
                $table->id();
                $table->string('transaction_number')->unique();
                $table->foreignId('safe_id')->constrained('safes')->restrictOnDelete();
                $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
                $table->enum('type', ['debit', 'credit']); // debit = وارد/زيادة، credit = منصرف/نقص
                $table->string('transaction_type'); // sales_cash, sales_card, sales_return_cash, receipt_voucher, payment_voucher, transfer_in, transfer_out, safe_drop, float_feed, shift_shortage, shift_surplus, reversal_entry
                
                $table->decimal('amount', 14, 2);
                $table->decimal('balance_before', 14, 2);
                $table->decimal('balance_after', 14, 2);
                
                // Source reference
                $table->string('source_document_type')->nullable(); // SalesInvoice, CashVoucher, SafeTransfer, Expense, ShiftSettlement
                $table->unsignedBigInteger('source_document_id')->nullable();
                $table->string('source_document_number')->nullable();
                
                // Entity reference
                $table->string('entity_type')->nullable(); // customer, supplier, employee, safe, bank
                $table->unsignedBigInteger('entity_id')->nullable();
                $table->string('entity_name')->nullable();
                
                $table->boolean('is_reversal')->default(false);
                $table->unsignedBigInteger('reversed_transaction_id')->nullable();
                $table->text('description');
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                
                $table->index(['safe_id', 'created_at']);
            });
        }

        // 3. Safe-to-Safe Transfers (التحويل المالي والتأكيد المزدوج)
        if (!Schema::hasTable('safe_transfers')) {
            Schema::create('safe_transfers', function (Blueprint $table) {
                $table->id();
                $table->string('transfer_number')->unique();
                $table->enum('transfer_type', ['intra_branch', 'inter_branch', 'bank_deposit', 'bank_withdrawal', 'wallet_transfer'])->default('intra_branch');
                $table->foreignId('from_safe_id')->constrained('safes')->restrictOnDelete();
                $table->foreignId('to_safe_id')->constrained('safes')->restrictOnDelete();
                $table->foreignId('transit_safe_id')->nullable()->constrained('safes')->nullOnDelete();
                
                $table->decimal('sent_amount', 14, 2);
                $table->decimal('received_amount', 14, 2)->nullable();
                $table->decimal('discrepancy_amount', 14, 2)->default(0.00);
                $table->decimal('transfer_fee', 10, 2)->default(0.00);
                
                $table->string('security_pin')->nullable();
                $table->string('courier_name')->nullable();
                $table->enum('status', ['pending', 'completed', 'partial_discrepancy', 'cancelled'])->default('pending');
                $table->text('rejection_reason')->nullable();
                $table->string('attachment_path')->nullable();
                $table->text('notes')->nullable();
                
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('confirmed_at')->nullable();
                $table->timestamps();
            });
        }

        // 4. Safe Voucher Categories (بنود سندات الخزينة)
        if (!Schema::hasTable('safe_voucher_categories')) {
            Schema::create('safe_voucher_categories', function (Blueprint $table) {
                $table->id();
                $table->string('name_ar');
                $table->string('name_en')->nullable();
                $table->enum('type', ['deposit', 'withdrawal', 'both'])->default('both');
                $table->boolean('is_pos_quick_tag')->default(true);
                $table->boolean('requires_supervisor_approval')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        // 5. Cash Vouchers (سندات القبض والصرف)
        if (!Schema::hasTable('cash_vouchers')) {
            Schema::create('cash_vouchers', function (Blueprint $table) {
                $table->id();
                $table->string('voucher_number')->unique();
                $table->enum('type', ['receipt', 'payment']); // receipt = قبض، payment = صرف
                $table->foreignId('safe_id')->constrained('safes')->restrictOnDelete();
                $table->enum('payment_method', ['cash', 'cheque', 'bank_transfer', 'electronic_wallet'])->default('cash');
                
                $table->string('cheque_number')->nullable();
                $table->string('cheque_bank_name')->nullable();
                $table->date('cheque_due_date')->nullable();
                
                $table->decimal('amount', 14, 2);
                $table->string('amount_in_words_ar');
                $table->string('amount_in_words_en')->nullable();
                $table->string('person_name');
                $table->string('person_national_id', 20)->nullable();
                
                $table->foreignId('category_id')->nullable()->constrained('safe_voucher_categories')->nullOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
                $table->foreignId('employee_id')->nullable()->constrained('users')->nullOnDelete();
                
                $table->enum('status', ['draft', 'pending_approval', 'approved', 'voided'])->default('approved');
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('approved_at')->nullable();
                
                $table->boolean('is_voided')->default(false);
                $table->text('void_reason')->nullable();
                $table->string('attachment_path')->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        // 6. Expense Categories (دليل بنود المصروفات)
        if (!Schema::hasTable('expense_categories')) {
            Schema::create('expense_categories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('parent_id')->nullable()->constrained('expense_categories')->nullOnDelete();
                $table->string('code')->unique();
                $table->string('name_ar');
                $table->string('name_en')->nullable();
                $table->boolean('is_tax_deductible')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        // 7. Expenses (سندات المصروفات اليومية)
        if (!Schema::hasTable('expenses')) {
            Schema::create('expenses', function (Blueprint $table) {
                $table->id();
                $table->string('expense_number')->unique();
                $table->foreignId('safe_id')->constrained('safes')->restrictOnDelete();
                $table->foreignId('category_id')->constrained('expense_categories')->restrictOnDelete();
                $table->string('cost_center_name')->default('الفرع الرئيسي');
                
                $table->decimal('net_amount', 14, 2);
                $table->decimal('tax_rate', 5, 2)->default(0.00);
                $table->decimal('tax_amount', 14, 2)->default(0.00);
                $table->decimal('total_amount', 14, 2);
                
                $table->string('recipient_name');
                $table->string('vendor_invoice_number')->nullable();
                $table->boolean('is_recurring')->default(false);
                $table->enum('recurring_interval', ['monthly', 'quarterly', 'yearly'])->nullable();
                $table->date('next_due_date')->nullable();
                
                $table->string('receipt_image_path')->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        // 8. Drawer Open Logs (سجل فتح الأدراج اليدوي بدون بيع)
        if (!Schema::hasTable('drawer_open_logs')) {
            Schema::create('drawer_open_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('safe_id')->constrained('safes')->restrictOnDelete();
                $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
                $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('authorized_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('reason');
                $table->string('reason_notes')->nullable();
                $table->string('snapshot_image_path')->nullable();
                $table->timestamp('opened_at')->useCurrent();
            });
        }

        // 9. Change Requests (طلبات الفكة وتغذية الأدراج)
        if (!Schema::hasTable('change_requests')) {
            Schema::create('change_requests', function (Blueprint $table) {
                $table->id();
                $table->string('request_number')->unique();
                $table->foreignId('from_safe_id')->constrained('safes')->restrictOnDelete(); // Main safe
                $table->foreignId('to_safe_id')->constrained('safes')->restrictOnDelete(); // POS Drawer
                $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
                $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
                $table->decimal('total_amount', 14, 2);
                $table->json('denominations_breakdown'); // {"200": 1, "100": 2, "50": 3...}
                $table->enum('status', ['pending', 'approved', 'rejected', 'fulfilled'])->default('pending');
                $table->foreignId('fulfilled_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('fulfilled_at')->nullable();
                $table->timestamps();
            });
        }

        // 10. Shift Settlement Denominations (مصفوفة فئات النقدية لإغلاق الوردية)
        if (!Schema::hasTable('shift_settlement_denominations')) {
            Schema::create('shift_settlement_denominations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('shift_id')->constrained('cashier_shifts')->cascadeOnDelete();
                $table->decimal('denomination_value', 8, 2); // 200.00, 100.00, 50.00, 20.00, 10.00, 5.00, 1.00, 0.50
                $table->enum('denomination_type', ['paper', 'coin'])->default('paper');
                $table->integer('note_count')->default(0);
                $table->decimal('subtotal', 14, 2)->default(0.00);
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('shift_settlement_denominations');
        Schema::dropIfExists('change_requests');
        Schema::dropIfExists('drawer_open_logs');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
        Schema::dropIfExists('cash_vouchers');
        Schema::dropIfExists('safe_voucher_categories');
        Schema::dropIfExists('safe_transfers');
        Schema::dropIfExists('safe_transactions');
        Schema::dropIfExists('safes');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('digital_wallets')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                if (!Schema::hasColumn('digital_wallets', 'plan_type')) {
                    $table->string('plan_type', 20)->default('owned')->after('wallet_type');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_mode')) {
                    $table->string('installment_mode', 20)->nullable()->after('plan_type');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_frequency')) {
                    $table->string('installment_frequency', 20)->nullable()->after('installment_mode');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_amount')) {
                    $table->decimal('installment_amount', 12, 2)->nullable()->after('installment_frequency');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_start_date')) {
                    $table->date('installment_start_date')->nullable()->after('installment_amount');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_total_count')) {
                    $table->unsignedInteger('installment_total_count')->nullable()->after('installment_start_date');
                }
                if (!Schema::hasColumn('digital_wallets', 'installments_paid_count')) {
                    $table->unsignedInteger('installments_paid_count')->default(0)->after('installment_total_count');
                }
                if (!Schema::hasColumn('digital_wallets', 'installment_last_deducted_at')) {
                    $table->date('installment_last_deducted_at')->nullable()->after('installments_paid_count');
                }
                if (!Schema::hasColumn('digital_wallets', 'monthly_target_amount')) {
                    $table->decimal('monthly_target_amount', 12, 2)->nullable()->after('installment_last_deducted_at');
                }
            });
        }

        if (!Schema::hasTable('digital_wallet_deductions')) {
            Schema::create('digital_wallet_deductions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
                $table->foreignId('wallet_id')->constrained('digital_wallets')->cascadeOnDelete();
                $table->string('deduction_type', 30); // installment, target_penalty
                $table->string('period_key', 20); // YYYY-MM-DD (daily) or YYYY-MM (monthly)
                $table->decimal('amount', 12, 2)->default(0.00);
                $table->decimal('target_amount', 12, 2)->nullable();
                $table->decimal('achieved_amount', 12, 2)->nullable();
                $table->string('source', 20)->default('manual'); // auto, manual
                $table->date('deducted_at');
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(
                    ['wallet_id', 'deduction_type', 'period_key'],
                    'dw_deductions_wallet_type_period_unique'
                );
                $table->index(['tenant_id', 'deducted_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('digital_wallet_deductions');

        if (Schema::hasTable('digital_wallets')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                $cols = [
                    'plan_type',
                    'installment_mode',
                    'installment_frequency',
                    'installment_amount',
                    'installment_start_date',
                    'installment_total_count',
                    'installments_paid_count',
                    'installment_last_deducted_at',
                    'monthly_target_amount',
                ];
                foreach ($cols as $col) {
                    if (Schema::hasColumn('digital_wallets', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};

<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('employee_advances')) {
            Schema::table('employee_advances', function (Blueprint $table) {
                if (!Schema::hasColumn('employee_advances', 'deducted_amount')) {
                    $table->decimal('deducted_amount', 12, 2)->default(0)->after('amount');
                }
                if (!Schema::hasColumn('employee_advances', 'remaining_amount')) {
                    $table->decimal('remaining_amount', 12, 2)->default(0)->after('deducted_amount');
                }
            });

            // Backfill deducted_amount & remaining_amount for existing records
            DB::table('employee_advances')
                ->where('status', 'deducted')
                ->update([
                    'deducted_amount' => DB::raw('amount'),
                    'remaining_amount' => 0,
                ]);

            DB::table('employee_advances')
                ->where('status', '!=', 'deducted')
                ->where('remaining_amount', 0)
                ->update([
                    'deducted_amount' => 0,
                    'remaining_amount' => DB::raw('amount'),
                ]);
        }

        if (!Schema::hasTable('employee_advance_deductions')) {
            Schema::create('employee_advance_deductions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('advance_id')->constrained('employee_advances')->cascadeOnDelete();
                $table->foreignId('payroll_record_id')->constrained('payroll_records')->cascadeOnDelete();
                $table->decimal('amount', 12, 2);
                $table->timestamp('deducted_at')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'advance_id'], 'adv_deductions_tenant_adv_idx');
                $table->index(['tenant_id', 'payroll_record_id'], 'adv_deductions_tenant_pay_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_advance_deductions');

        if (Schema::hasTable('employee_advances')) {
            Schema::table('employee_advances', function (Blueprint $table) {
                if (Schema::hasColumn('employee_advances', 'remaining_amount')) {
                    $table->dropColumn('remaining_amount');
                }
                if (Schema::hasColumn('employee_advances', 'deducted_amount')) {
                    $table->dropColumn('deducted_amount');
                }
            });
        }
    }
};

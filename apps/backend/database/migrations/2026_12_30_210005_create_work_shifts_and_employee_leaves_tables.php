<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('work_shifts')) {
            Schema::create('work_shifts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->string('name_ar', 120);
                $table->string('name_en', 120)->nullable();
                $table->string('start_time', 5)->default('09:00');
                $table->string('end_time', 5)->default('17:00');
                $table->unsignedInteger('grace_minutes')->default(15);
                $table->decimal('overtime_after_hours', 5, 2)->default(8.00);
                $table->boolean('is_overnight')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'is_active'], 'work_shifts_tenant_active_idx');
            });
        }

        if (Schema::hasTable('employees') && !Schema::hasColumn('employees', 'work_shift_id')) {
            Schema::table('employees', function (Blueprint $table) {
                $table->foreignId('work_shift_id')
                    ->nullable()
                    ->after('role_id')
                    ->constrained('work_shifts')
                    ->nullOnDelete();
            });
        }

        if (!Schema::hasTable('employee_leaves')) {
            Schema::create('employee_leaves', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
                $table->string('leave_type', 30)->default('annual'); // annual|sick|unpaid|emergency
                $table->date('start_date');
                $table->date('end_date');
                $table->unsignedInteger('days_count')->default(1);
                $table->string('status', 30)->default('pending'); // pending|approved|rejected
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('approved_at')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'employee_id', 'status'], 'employee_leaves_tenant_emp_status_idx');
                $table->index(['tenant_id', 'start_date', 'end_date'], 'employee_leaves_tenant_dates_idx');
            });
        }

        if (Schema::hasTable('payroll_records')) {
            Schema::table('payroll_records', function (Blueprint $table) {
                if (!Schema::hasColumn('payroll_records', 'unpaid_leave_days')) {
                    $table->unsignedInteger('unpaid_leave_days')->default(0)->after('late_penalties');
                }
                if (!Schema::hasColumn('payroll_records', 'unpaid_leave_deduction')) {
                    $table->decimal('unpaid_leave_deduction', 12, 2)->default(0)->after('unpaid_leave_days');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('payroll_records')) {
            Schema::table('payroll_records', function (Blueprint $table) {
                if (Schema::hasColumn('payroll_records', 'unpaid_leave_deduction')) {
                    $table->dropColumn('unpaid_leave_deduction');
                }
                if (Schema::hasColumn('payroll_records', 'unpaid_leave_days')) {
                    $table->dropColumn('unpaid_leave_days');
                }
            });
        }

        Schema::dropIfExists('employee_leaves');

        if (Schema::hasTable('employees') && Schema::hasColumn('employees', 'work_shift_id')) {
            Schema::table('employees', function (Blueprint $table) {
                $table->dropConstrainedForeignId('work_shift_id');
            });
        }

        Schema::dropIfExists('work_shifts');
    }
};

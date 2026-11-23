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
        // 1. Employees Table
        if (!Schema::hasTable('employees')) {
            Schema::create('employees', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->string('code', 50)->nullable();
                $table->string('name', 150);
                $table->string('username', 100)->nullable();
                $table->string('phone', 50)->nullable();
                $table->string('address', 255)->nullable();
                $table->string('national_id', 14)->nullable(); // 14 chars national ID
                $table->date('hire_date')->nullable();
                $table->decimal('base_salary', 12, 2)->default(0);
                $table->foreignId('role_id')->nullable()->constrained('roles')->nullOnDelete();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('pin_code_hash', 255)->nullable(); // 4-6 digits for fast POS cashier switch
                $table->string('password_hash', 255)->nullable();
                $table->string('status', 30)->default('active'); // active, suspended, vacation
                $table->string('department', 100)->nullable();
                $table->string('job_title', 100)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->softDeletes();

                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'code']);
                $table->index(['tenant_id', 'phone']);
                $table->index(['tenant_id', 'national_id']);
            });
        }

        // 2. Attendance Logs Table
        if (!Schema::hasTable('attendance_logs')) {
            Schema::create('attendance_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
                $table->date('date');
                $table->timestamp('clock_in')->nullable();
                $table->timestamp('clock_out')->nullable();
                $table->decimal('work_hours', 8, 2)->default(0);
                $table->integer('late_minutes')->default(0);
                $table->integer('overtime_minutes')->default(0);
                $table->string('status', 30)->default('present'); // present, late, absent, excused, half_day
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'date']);
                $table->index(['tenant_id', 'employee_id', 'date']);
                $table->index(['tenant_id', 'status']);
            });
        }

        // 3. Employee Advances Table
        if (!Schema::hasTable('employee_advances')) {
            Schema::create('employee_advances', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
                $table->foreignId('safe_id')->constrained('safes')->cascadeOnDelete();
                $table->string('advance_number', 50);
                $table->decimal('amount', 12, 2);
                $table->string('deduction_month', 7); // e.g. "2026-11"
                $table->string('status', 30)->default('pending'); // pending, approved, disbursed, deducted, rejected
                $table->date('request_date');
                $table->timestamp('disbursed_at')->nullable();
                $table->foreignId('disbursed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('deducted_at')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'employee_id']);
                $table->index(['tenant_id', 'deduction_month']);
                $table->index(['tenant_id', 'status']);
                $table->unique(['tenant_id', 'advance_number']);
            });
        }

        // 4. Payroll Records Table
        if (!Schema::hasTable('payroll_records')) {
            Schema::create('payroll_records', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
                $table->string('payroll_number', 50);
                $table->unsignedTinyInteger('month'); // 1-12
                $table->unsignedSmallInteger('year'); // e.g. 2026
                $table->decimal('base_salary', 12, 2)->default(0);
                $table->decimal('allowances', 12, 2)->default(0);
                $table->decimal('overtime_amount', 12, 2)->default(0);
                $table->decimal('deductions', 12, 2)->default(0);
                $table->decimal('late_penalties', 12, 2)->default(0);
                $table->decimal('advances_deducted', 12, 2)->default(0);
                $table->decimal('net_salary', 12, 2)->default(0);
                $table->string('payment_status', 30)->default('draft'); // draft, approved, paid
                $table->foreignId('safe_id')->nullable()->constrained('safes')->nullOnDelete();
                $table->timestamp('paid_at')->nullable();
                $table->foreignId('paid_by')->nullable()->constrained('users')->nullOnDelete();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'employee_id']);
                $table->index(['tenant_id', 'year', 'month']);
                $table->index(['tenant_id', 'payment_status']);
                $table->unique(['tenant_id', 'payroll_number']);
                $table->unique(['tenant_id', 'employee_id', 'year', 'month']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payroll_records');
        Schema::dropIfExists('employee_advances');
        Schema::dropIfExists('attendance_logs');
        Schema::dropIfExists('employees');
    }
};

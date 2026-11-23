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
        // 1. Extend roles table with tenant_id and description if not exists
        if (Schema::hasTable('roles')) {
            Schema::table('roles', function (Blueprint $table) {
                if (!Schema::hasColumn('roles', 'tenant_id')) {
                    $table->foreignId('tenant_id')->nullable()->after('id')->constrained('tenants')->cascadeOnDelete();
                }
                if (!Schema::hasColumn('roles', 'description')) {
                    $table->string('description')->nullable()->after('name_en');
                }
            });
        }

        // 2. Action Permissions Matrix table
        if (!Schema::hasTable('action_permissions')) {
            Schema::create('action_permissions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('role_id')->constrained('roles')->cascadeOnDelete();
                $table->string('page_identifier')->default('pos');
                $table->string('action_code');
                $table->string('action_name_ar')->nullable();
                $table->string('action_name_en')->nullable();
                $table->boolean('is_allowed')->default(false);
                $table->boolean('requires_supervisor_override')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'role_id']);
                $table->index(['action_code']);
            });
        }

        // 3. Supervisor Overrides Audit Log table
        if (!Schema::hasTable('supervisor_overrides')) {
            Schema::create('supervisor_overrides', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->unsignedBigInteger('supervisor_id')->nullable();
                $table->string('supervisor_type')->default('employee');
                $table->string('supervisor_name');
                $table->unsignedBigInteger('cashier_id')->nullable();
                $table->string('cashier_type')->nullable()->default('employee');
                $table->string('cashier_name')->nullable();
                $table->string('action_name');
                $table->string('action_code');
                $table->text('reason')->nullable();
                $table->string('ip_address')->nullable();
                $table->text('user_agent')->nullable();
                $table->json('metadata')->nullable();
                $table->string('override_token')->nullable()->index();
                $table->string('status')->default('approved'); // approved, flagged, rejected
                $table->boolean('is_suspicious')->default(false)->index();
                $table->string('suspicion_reason')->nullable();
                $table->timestamp('authorized_at')->useCurrent();
                $table->timestamps();

                $table->index(['tenant_id', 'cashier_id']);
                $table->index(['tenant_id', 'action_code']);
                $table->index(['tenant_id', 'created_at']);
            });
        }

        // 4. Fraud Guard Alerts table
        if (!Schema::hasTable('fraud_alerts')) {
            Schema::create('fraud_alerts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->unsignedBigInteger('cashier_id')->nullable();
                $table->string('cashier_name')->nullable();
                $table->string('alert_type')->default('excessive_overrides');
                $table->string('severity')->default('warning'); // info, warning, critical
                $table->text('message');
                $table->integer('frequency_count')->default(1);
                $table->integer('time_window_minutes')->default(15);
                $table->boolean('is_resolved')->default(false);
                $table->boolean('shift_locked')->default(false);
                $table->timestamp('resolved_at')->nullable();
                $table->string('resolved_by')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'is_resolved']);
                $table->index(['tenant_id', 'cashier_id']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('fraud_alerts');
        Schema::dropIfExists('supervisor_overrides');
        Schema::dropIfExists('action_permissions');

        if (Schema::hasTable('roles')) {
            Schema::table('roles', function (Blueprint $table) {
                if (Schema::hasColumn('roles', 'tenant_id')) {
                    $table->dropForeign(['tenant_id']);
                    $table->dropColumn('tenant_id');
                }
                if (Schema::hasColumn('roles', 'description')) {
                    $table->dropColumn('description');
                }
            });
        }
    }
};

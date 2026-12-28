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
        $driver = DB::getDriverName();

        // 1. Atomic per-tenant document sequence table (replaces count() + 1)
        if (!Schema::hasTable('document_sequences')) {
            Schema::create('document_sequences', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('prefix', 24);
                $table->string('date_key', 12);
                $table->unsignedBigInteger('last_number')->default(0);
                $table->timestamps();

                $table->unique(['tenant_id', 'prefix', 'date_key'], 'doc_seq_tenant_prefix_date_unique');
            });
        }

        // 2. Upgrade stock_audits with scope, financial totals, lifecycle, and accounting links
        if (Schema::hasTable('stock_audits')) {
            Schema::table('stock_audits', function (Blueprint $table) {
                if (!Schema::hasColumn('stock_audits', 'scope')) {
                    $table->string('scope', 24)->default('all')->after('type');
                }
                if (!Schema::hasColumn('stock_audits', 'scope_value')) {
                    $table->string('scope_value', 160)->nullable()->after('scope');
                }
                if (!Schema::hasColumn('stock_audits', 'total_items')) {
                    $table->integer('total_items')->default(0)->after('status');
                }
                if (!Schema::hasColumn('stock_audits', 'total_shortage_value')) {
                    $table->decimal('total_shortage_value', 14, 2)->default(0.00)->after('total_variance');
                }
                if (!Schema::hasColumn('stock_audits', 'total_surplus_value')) {
                    $table->decimal('total_surplus_value', 14, 2)->default(0.00)->after('total_shortage_value');
                }
                if (!Schema::hasColumn('stock_audits', 'net_variance_value')) {
                    $table->decimal('net_variance_value', 14, 2)->default(0.00)->after('total_surplus_value');
                }
                if (!Schema::hasColumn('stock_audits', 'uncounted_policy')) {
                    $table->string('uncounted_policy', 24)->default('skip')->after('net_variance_value');
                }
                if (!Schema::hasColumn('stock_audits', 'auto_create_waste')) {
                    $table->boolean('auto_create_waste')->default(false)->after('uncounted_policy');
                }
                if (!Schema::hasColumn('stock_audits', 'journal_entry_id')) {
                    $table->unsignedBigInteger('journal_entry_id')->nullable()->after('auto_create_waste');
                }
                if (!Schema::hasColumn('stock_audits', 'approved_by')) {
                    $table->foreignId('approved_by')->nullable()->after('auditor_id')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('stock_audits', 'cancelled_by')) {
                    $table->foreignId('cancelled_by')->nullable()->after('approved_by')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('stock_audits', 'cancelled_at')) {
                    $table->timestamp('cancelled_at')->nullable()->after('completed_at');
                }
                if (!Schema::hasColumn('stock_audits', 'cancel_reason')) {
                    $table->text('cancel_reason')->nullable()->after('cancelled_at');
                }
            });
        }

        // 3. Upgrade stock_audit_items: nullable counted_quantity & variance, financial & audit trail columns
        if (Schema::hasTable('stock_audit_items')) {
            Schema::table('stock_audit_items', function (Blueprint $table) use ($driver) {
                if ($driver !== 'sqlite') {
                    if (Schema::hasColumn('stock_audit_items', 'counted_quantity')) {
                        $table->decimal('counted_quantity', 12, 2)->nullable()->default(null)->change();
                    }
                    if (Schema::hasColumn('stock_audit_items', 'variance')) {
                        $table->decimal('variance', 12, 2)->nullable()->default(null)->change();
                    }
                } else {
                    if (Schema::hasColumn('stock_audit_items', 'counted_quantity')) {
                        $table->decimal('counted_quantity', 12, 2)->nullable()->default(null)->change();
                    }
                    if (Schema::hasColumn('stock_audit_items', 'variance')) {
                        $table->decimal('variance', 12, 2)->nullable()->default(null)->change();
                    }
                }

                if (!Schema::hasColumn('stock_audit_items', 'unit_cost')) {
                    $table->decimal('unit_cost', 12, 2)->default(0.00)->after('variance');
                }
                if (!Schema::hasColumn('stock_audit_items', 'variance_value')) {
                    $table->decimal('variance_value', 14, 2)->nullable()->after('unit_cost');
                }
                if (!Schema::hasColumn('stock_audit_items', 'location_bin')) {
                    $table->string('location_bin', 80)->nullable()->after('variance_value');
                }
                if (!Schema::hasColumn('stock_audit_items', 'snapshot_updated_at')) {
                    $table->timestamp('snapshot_updated_at')->nullable()->after('location_bin');
                }
                if (!Schema::hasColumn('stock_audit_items', 'system_quantity_at_count')) {
                    $table->decimal('system_quantity_at_count', 12, 2)->nullable()->after('snapshot_updated_at');
                }
                if (!Schema::hasColumn('stock_audit_items', 'movement_since_snapshot')) {
                    $table->boolean('movement_since_snapshot')->default(false)->after('system_quantity_at_count');
                }
                if (!Schema::hasColumn('stock_audit_items', 'counted_at')) {
                    $table->timestamp('counted_at')->nullable()->after('movement_since_snapshot');
                }
                if (!Schema::hasColumn('stock_audit_items', 'counted_by')) {
                    $table->foreignId('counted_by')->nullable()->after('counted_at')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('stock_audit_items', 'counted_by_name')) {
                    $table->string('counted_by_name', 120)->nullable()->after('counted_by');
                }
                if (!Schema::hasColumn('stock_audit_items', 'counted_via')) {
                    $table->string('counted_via', 24)->default('web')->after('counted_by_name');
                }
                if (!Schema::hasColumn('stock_audit_items', 'mobile_session_id')) {
                    $table->unsignedBigInteger('mobile_session_id')->nullable()->after('counted_via');
                }
                if (!Schema::hasColumn('stock_audit_items', 'last_client_mutation_id')) {
                    $table->string('last_client_mutation_id', 80)->nullable()->after('mobile_session_id');
                }
            });

            // Safe unique index on (stock_audit_id, product_id) if no duplicates exist
            $hasDuplicates = DB::table('stock_audit_items')
                ->select('stock_audit_id', 'product_id', DB::raw('COUNT(*) as cnt'))
                ->groupBy('stock_audit_id', 'product_id')
                ->havingRaw('COUNT(*) > 1')
                ->exists();

            if (!$hasDuplicates) {
                try {
                    Schema::table('stock_audit_items', function (Blueprint $table) {
                        $table->unique(['stock_audit_id', 'product_id'], 'audit_items_audit_product_unique');
                    });
                } catch (\Throwable) {
                    // Index already exists on rerun
                }
            }
        }

        // 4. Mobile QR Stock Audit Sessions (one-time encrypted token exchange)
        if (!Schema::hasTable('stock_audit_mobile_sessions')) {
            Schema::create('stock_audit_mobile_sessions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('stock_audit_id')->constrained('stock_audits')->cascadeOnDelete();
                $table->foreignId('warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->string('token_hash', 64)->unique();
                $table->string('session_token_hash', 64)->nullable()->unique();
                $table->boolean('requires_pin')->default(false);
                $table->string('pin_hash', 255)->nullable();
                $table->unsignedTinyInteger('pin_attempts')->default(0);
                $table->string('label', 120)->nullable();
                $table->string('counter_name', 120)->nullable();
                $table->string('status', 24)->default('active'); // active | claimed | submitted | expired | revoked
                $table->timestamp('expires_at');
                $table->timestamp('session_expires_at')->nullable();
                $table->timestamp('consumed_at')->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->timestamp('revoked_at')->nullable();
                $table->timestamp('last_activity_at')->nullable();
                $table->unsignedInteger('counted_updates_count')->default(0);
                $table->string('claimed_ip', 64)->nullable();
                $table->string('claimed_user_agent', 255)->nullable();
                $table->foreignId('claimed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('revoked_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['stock_audit_id', 'status'], 'mobile_audit_sessions_audit_status_idx');
                $table->index(['tenant_id', 'expires_at'], 'mobile_audit_sessions_tenant_exp_idx');
            });
        }

        // 5. Link damaged_goods back to stock audits for automatic shortage waste creation
        if (Schema::hasTable('damaged_goods') && !Schema::hasColumn('damaged_goods', 'source_audit_id')) {
            Schema::table('damaged_goods', function (Blueprint $table) {
                $table->unsignedBigInteger('source_audit_id')->nullable()->after('recorded_by')->index();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('damaged_goods') && Schema::hasColumn('damaged_goods', 'source_audit_id')) {
            Schema::table('damaged_goods', function (Blueprint $table) {
                $table->dropColumn('source_audit_id');
            });
        }

        Schema::dropIfExists('stock_audit_mobile_sessions');

        if (Schema::hasTable('stock_audit_items')) {
            try {
                Schema::table('stock_audit_items', function (Blueprint $table) {
                    $table->dropUnique('audit_items_audit_product_unique');
                });
            } catch (\Throwable) {
                // ignore
            }

            Schema::table('stock_audit_items', function (Blueprint $table) {
                $dropCols = [];
                foreach ([
                    'unit_cost',
                    'variance_value',
                    'location_bin',
                    'snapshot_updated_at',
                    'system_quantity_at_count',
                    'movement_since_snapshot',
                    'counted_at',
                    'counted_by_name',
                    'counted_via',
                    'mobile_session_id',
                    'last_client_mutation_id',
                ] as $col) {
                    if (Schema::hasColumn('stock_audit_items', $col)) {
                        $dropCols[] = $col;
                    }
                }
                if (Schema::hasColumn('stock_audit_items', 'counted_by')) {
                    try {
                        $table->dropForeign(['counted_by']);
                    } catch (\Throwable) {
                        // ignore
                    }
                    $dropCols[] = 'counted_by';
                }
                if ($dropCols !== []) {
                    $table->dropColumn($dropCols);
                }
            });
        }

        if (Schema::hasTable('stock_audits')) {
            Schema::table('stock_audits', function (Blueprint $table) {
                $dropCols = [];
                foreach ([
                    'scope',
                    'scope_value',
                    'total_items',
                    'total_shortage_value',
                    'total_surplus_value',
                    'net_variance_value',
                    'uncounted_policy',
                    'auto_create_waste',
                    'journal_entry_id',
                    'cancelled_at',
                    'cancel_reason',
                ] as $col) {
                    if (Schema::hasColumn('stock_audits', $col)) {
                        $dropCols[] = $col;
                    }
                }
                foreach (['approved_by', 'cancelled_by'] as $fk) {
                    if (Schema::hasColumn('stock_audits', $fk)) {
                        try {
                            $table->dropForeign([$fk]);
                        } catch (\Throwable) {
                            // ignore
                        }
                        $dropCols[] = $fk;
                    }
                }
                if ($dropCols !== []) {
                    $table->dropColumn($dropCols);
                }
            });
        }

        Schema::dropIfExists('document_sequences');
    }
};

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
        if (Schema::hasTable('cashier_shifts') && !Schema::hasColumn('cashier_shifts', 'tenant_id')) {
            Schema::table('cashier_shifts', function (Blueprint $table) {
                $table->foreignId('tenant_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('tenants')
                    ->nullOnDelete();
                $table->index(['tenant_id', 'status']);
            });

            if (Schema::hasColumn('cashier_shifts', 'user_id')) {
                DB::statement(<<<'SQL'
                    UPDATE cashier_shifts AS shifts
                    SET tenant_id = users.tenant_id
                    FROM users
                    WHERE shifts.user_id = users.id
                      AND shifts.tenant_id IS NULL
                      AND users.tenant_id IS NOT NULL
                SQL);
            }
        }

        if (Schema::hasTable('safes') && !Schema::hasColumn('safes', 'tenant_id')) {
            Schema::table('safes', function (Blueprint $table) {
                $table->foreignId('tenant_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('tenants')
                    ->nullOnDelete();
                $table->index(['tenant_id', 'status']);
            });

            if (Schema::hasColumn('safes', 'custodian_id')) {
                DB::statement(<<<'SQL'
                    UPDATE safes
                    SET tenant_id = users.tenant_id
                    FROM users
                    WHERE safes.custodian_id = users.id
                      AND safes.tenant_id IS NULL
                      AND users.tenant_id IS NOT NULL
                SQL);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('cashier_shifts') && Schema::hasColumn('cashier_shifts', 'tenant_id')) {
            Schema::table('cashier_shifts', function (Blueprint $table) {
                $table->dropConstrainedForeignId('tenant_id');
            });
        }

        if (Schema::hasTable('safes') && Schema::hasColumn('safes', 'tenant_id')) {
            Schema::table('safes', function (Blueprint $table) {
                $table->dropConstrainedForeignId('tenant_id');
            });
        }
    }
};

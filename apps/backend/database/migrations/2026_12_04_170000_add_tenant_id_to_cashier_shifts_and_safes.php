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
        }

        if (Schema::hasTable('cashier_shifts') && Schema::hasColumn('cashier_shifts', 'tenant_id')) {
            $this->backfillCashierShifts();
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
        }

        if (Schema::hasTable('safes') && Schema::hasColumn('safes', 'tenant_id')) {
            $this->backfillSafes();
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

    private function backfillCashierShifts(): void
    {
        if (!Schema::hasColumn('cashier_shifts', 'user_id')) {
            return;
        }

        $rows = DB::table('cashier_shifts')
            ->whereNull('tenant_id')
            ->whereNotNull('user_id')
            ->select(['id', 'user_id'])
            ->get();

        foreach ($rows as $row) {
            $tenantId = DB::table('users')->where('id', $row->user_id)->value('tenant_id');
            if ($tenantId === null) {
                continue;
            }

            DB::table('cashier_shifts')->where('id', $row->id)->update([
                'tenant_id' => $tenantId,
            ]);
        }
    }

    private function backfillSafes(): void
    {
        if (!Schema::hasColumn('safes', 'custodian_id')) {
            return;
        }

        $rows = DB::table('safes')
            ->whereNull('tenant_id')
            ->whereNotNull('custodian_id')
            ->select(['id', 'custodian_id'])
            ->get();

        foreach ($rows as $row) {
            $tenantId = DB::table('users')->where('id', $row->custodian_id)->value('tenant_id');
            if ($tenantId === null) {
                continue;
            }

            DB::table('safes')->where('id', $row->id)->update([
                'tenant_id' => $tenantId,
            ]);
        }
    }
};

<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Production (MariaDB/MySQL) cannot run PostgreSQL partial unique indexes.
 * Repair DBs that created theme_instances then failed on the partial index,
 * and add active_tenant_key uniqueness for MySQL-compatible one-active-per-tenant.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('theme_instances')) {
            return;
        }

        if (! Schema::hasColumn('theme_instances', 'active_tenant_key')) {
            Schema::table('theme_instances', function (Blueprint $table): void {
                $table->unsignedBigInteger('active_tenant_key')->nullable()->unique();
            });
        }

        // Backfill: one active row per tenant gets active_tenant_key = tenant_id.
        DB::table('theme_instances')
            ->where('is_active', true)
            ->whereNull('active_tenant_key')
            ->orderBy('id')
            ->get(['id', 'tenant_id'])
            ->groupBy('tenant_id')
            ->each(function ($rows): void {
                $keeper = $rows->first();
                DB::table('theme_instances')->where('id', $keeper->id)->update([
                    'active_tenant_key' => $keeper->tenant_id,
                ]);
                $extraIds = $rows->slice(1)->pluck('id')->all();
                if ($extraIds !== []) {
                    DB::table('theme_instances')->whereIn('id', $extraIds)->update([
                        'is_active' => false,
                        'active_tenant_key' => null,
                    ]);
                }
            });

        $driver = Schema::getConnection()->getDriverName();
        if (in_array($driver, ['pgsql'], true)) {
            $exists = collect(Schema::getIndexes('theme_instances'))
                ->contains(fn (array $idx): bool => ($idx['name'] ?? null) === 'theme_instances_one_active_per_tenant');
            if (! $exists) {
                DB::statement(
                    'CREATE UNIQUE INDEX theme_instances_one_active_per_tenant ON theme_instances (tenant_id) WHERE is_active = true'
                );
            }
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('theme_instances')) {
            return;
        }

        if (Schema::hasColumn('theme_instances', 'active_tenant_key')) {
            Schema::table('theme_instances', function (Blueprint $table): void {
                $table->dropUnique(['active_tenant_key']);
                $table->dropColumn('active_tenant_key');
            });
        }
    }
};

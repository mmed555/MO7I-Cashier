<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('warehouses')) {
            Schema::table('warehouses', function (Blueprint $table) {
                if (!Schema::hasColumn('warehouses', 'warehouse_type')) {
                    $table->string('warehouse_type', 20)->default('regular')->after('status');
                }
                if (!Schema::hasColumn('warehouses', 'is_default_display')) {
                    $table->boolean('is_default_display')->default(false)->after('warehouse_type');
                }
            });

            // Deduplicate any pre-existing (tenant_id, code) collisions before enforcing uniqueness.
            $duplicates = DB::table('warehouses')
                ->select('tenant_id', 'code', DB::raw('COUNT(*) as cnt'))
                ->groupBy('tenant_id', 'code')
                ->havingRaw('COUNT(*) > 1')
                ->get();

            foreach ($duplicates as $dup) {
                $rows = DB::table('warehouses')
                    ->where('code', $dup->code)
                    ->when(
                        $dup->tenant_id === null,
                        fn ($q) => $q->whereNull('tenant_id'),
                        fn ($q) => $q->where('tenant_id', $dup->tenant_id),
                    )
                    ->orderBy('id')
                    ->get();

                foreach ($rows->skip(1) as $row) {
                    $newCode = substr((string) $row->code, 0, 38) . '-' . $row->id;
                    DB::table('warehouses')->where('id', $row->id)->update(['code' => $newCode]);
                }
            }

            $existingWhIndexes = collect(Schema::getIndexes('warehouses'))->pluck('name')->all();
            Schema::table('warehouses', function (Blueprint $table) use ($existingWhIndexes) {
                if (!in_array('warehouses_tenant_status_idx', $existingWhIndexes, true)) {
                    $table->index(['tenant_id', 'status'], 'warehouses_tenant_status_idx');
                }
                if (!in_array('warehouses_tenant_type_idx', $existingWhIndexes, true)) {
                    $table->index(['tenant_id', 'warehouse_type'], 'warehouses_tenant_type_idx');
                }
                if (!in_array('warehouses_tenant_code_unique', $existingWhIndexes, true)) {
                    $table->unique(['tenant_id', 'code'], 'warehouses_tenant_code_unique');
                }
            });
        }

        if (Schema::hasTable('warehouse_inventory')) {
            Schema::table('warehouse_inventory', function (Blueprint $table) {
                if (!Schema::hasColumn('warehouse_inventory', 'min_stock_level')) {
                    $table->decimal('min_stock_level', 12, 3)->nullable()->after('reserved_quantity');
                }
                if (!Schema::hasColumn('warehouse_inventory', 'reorder_point')) {
                    $table->decimal('reorder_point', 12, 3)->nullable()->after('min_stock_level');
                }
            });

            $existingInvIndexes = collect(Schema::getIndexes('warehouse_inventory'))->pluck('name')->all();
            Schema::table('warehouse_inventory', function (Blueprint $table) use ($existingInvIndexes) {
                if (!in_array('wh_inv_tenant_wh_idx', $existingInvIndexes, true)) {
                    $table->index(['tenant_id', 'warehouse_id'], 'wh_inv_tenant_wh_idx');
                }
                if (!in_array('wh_inv_tenant_prod_idx', $existingInvIndexes, true)) {
                    $table->index(['tenant_id', 'product_id'], 'wh_inv_tenant_prod_idx');
                }
                if (!in_array('wh_inv_tenant_qty_idx', $existingInvIndexes, true)) {
                    $table->index(['tenant_id', 'quantity'], 'wh_inv_tenant_qty_idx');
                }
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (!Schema::hasColumn('products', 'reorder_point')) {
                    $table->decimal('reorder_point', 10, 3)->nullable()->default(null)->after('min_stock_level');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('warehouses')) {
            $existingWhIndexes = collect(Schema::getIndexes('warehouses'))->pluck('name')->all();
            Schema::table('warehouses', function (Blueprint $table) use ($existingWhIndexes) {
                if (in_array('warehouses_tenant_code_unique', $existingWhIndexes, true)) {
                    $table->dropUnique('warehouses_tenant_code_unique');
                }
                if (in_array('warehouses_tenant_type_idx', $existingWhIndexes, true)) {
                    $table->dropIndex('warehouses_tenant_type_idx');
                }
                if (in_array('warehouses_tenant_status_idx', $existingWhIndexes, true)) {
                    $table->dropIndex('warehouses_tenant_status_idx');
                }
                if (Schema::hasColumn('warehouses', 'is_default_display')) {
                    $table->dropColumn('is_default_display');
                }
                if (Schema::hasColumn('warehouses', 'warehouse_type')) {
                    $table->dropColumn('warehouse_type');
                }
            });
        }

        if (Schema::hasTable('warehouse_inventory')) {
            $existingInvIndexes = collect(Schema::getIndexes('warehouse_inventory'))->pluck('name')->all();
            Schema::table('warehouse_inventory', function (Blueprint $table) use ($existingInvIndexes) {
                if (in_array('wh_inv_tenant_qty_idx', $existingInvIndexes, true)) {
                    $table->dropIndex('wh_inv_tenant_qty_idx');
                }
                if (in_array('wh_inv_tenant_prod_idx', $existingInvIndexes, true)) {
                    $table->dropIndex('wh_inv_tenant_prod_idx');
                }
                if (in_array('wh_inv_tenant_wh_idx', $existingInvIndexes, true)) {
                    $table->dropIndex('wh_inv_tenant_wh_idx');
                }
                if (Schema::hasColumn('warehouse_inventory', 'reorder_point')) {
                    $table->dropColumn('reorder_point');
                }
                if (Schema::hasColumn('warehouse_inventory', 'min_stock_level')) {
                    $table->dropColumn('min_stock_level');
                }
            });
        }

        if (Schema::hasTable('products') && Schema::hasColumn('products', 'reorder_point')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('reorder_point');
            });
        }
    }
};

<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('damaged_goods')) {
            return;
        }

        Schema::table('damaged_goods', function (Blueprint $table) {
            if (!Schema::hasColumn('damaged_goods', 'product_unit_id')) {
                $table->unsignedBigInteger('product_unit_id')->nullable()->after('product_id');
            }
            if (!Schema::hasColumn('damaged_goods', 'unit_name')) {
                $table->string('unit_name', 80)->nullable()->after('product_unit_id');
            }
            if (!Schema::hasColumn('damaged_goods', 'conversion_factor')) {
                $table->decimal('conversion_factor', 12, 4)->default(1.0000)->after('unit_name');
            }
            if (!Schema::hasColumn('damaged_goods', 'base_quantity')) {
                $table->decimal('base_quantity', 12, 4)->nullable()->after('conversion_factor');
            }
            if (!Schema::hasColumn('damaged_goods', 'stock_deducted')) {
                $table->boolean('stock_deducted')->default(true)->after('disposal_status');
            }
            if (!Schema::hasColumn('damaged_goods', 'journal_entry_id')) {
                $table->unsignedBigInteger('journal_entry_id')->nullable()->after('source_audit_id');
            }
            if (!Schema::hasColumn('damaged_goods', 'reversed_at')) {
                $table->timestamp('reversed_at')->nullable()->after('disposed_at');
            }
            if (!Schema::hasColumn('damaged_goods', 'reversed_by')) {
                $table->unsignedBigInteger('reversed_by')->nullable()->after('reversed_at');
            }
            if (!Schema::hasColumn('damaged_goods', 'reversal_reason')) {
                $table->text('reversal_reason')->nullable()->after('reversed_by');
            }
        });

        // Composite indexes for PostgreSQL/SQLite query performance under multi-tenancy
        $existingIndexes = collect(Schema::getIndexes('damaged_goods'))
            ->pluck('name')
            ->all();

        $indexes = [
            'damaged_goods_tenant_id_idx' => ['tenant_id', 'id'],
            'damaged_goods_tenant_warehouse_idx' => ['tenant_id', 'warehouse_id'],
            'damaged_goods_tenant_reason_idx' => ['tenant_id', 'reason'],
            'damaged_goods_tenant_status_idx' => ['tenant_id', 'disposal_status'],
            'damaged_goods_tenant_created_idx' => ['tenant_id', 'created_at'],
        ];

        Schema::table('damaged_goods', function (Blueprint $table) use ($indexes, $existingIndexes) {
            foreach ($indexes as $name => $columns) {
                if (!in_array($name, $existingIndexes, true)) {
                    $table->index($columns, $name);
                }
            }
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('damaged_goods')) {
            return;
        }

        $existingIndexes = collect(Schema::getIndexes('damaged_goods'))
            ->pluck('name')
            ->all();

        $indexes = [
            'damaged_goods_tenant_id_idx',
            'damaged_goods_tenant_warehouse_idx',
            'damaged_goods_tenant_reason_idx',
            'damaged_goods_tenant_status_idx',
            'damaged_goods_tenant_created_idx',
        ];

        Schema::table('damaged_goods', function (Blueprint $table) use ($indexes, $existingIndexes) {
            foreach ($indexes as $name) {
                if (in_array($name, $existingIndexes, true)) {
                    $table->dropIndex($name);
                }
            }
        });

        Schema::table('damaged_goods', function (Blueprint $table) {
            $dropCols = array_values(array_filter([
                'product_unit_id',
                'unit_name',
                'conversion_factor',
                'base_quantity',
                'stock_deducted',
                'journal_entry_id',
                'reversed_at',
                'reversed_by',
                'reversal_reason',
            ], fn (string $col) => Schema::hasColumn('damaged_goods', $col)));

            if ($dropCols !== []) {
                $table->dropColumn($dropCols);
            }
        });
    }
};

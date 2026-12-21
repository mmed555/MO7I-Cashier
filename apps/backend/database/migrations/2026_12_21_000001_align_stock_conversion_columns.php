<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Align unit conversion columns (`product_unit_id`, `conversion_factor`, `base_quantity`)
     * across sales and purchasing item tables for unified stock ledger precision.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        $this->alignTable('sales_invoice_items', $driver, copyUnitFactor: false);
        $this->alignTable('sales_return_items', $driver, copyUnitFactor: false);
        $this->alignTable('purchase_invoice_items', $driver, copyUnitFactor: true);
        $this->alignTable('purchase_return_items', $driver, copyUnitFactor: true);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();

        foreach ([
            'purchase_return_items',
            'purchase_invoice_items',
            'sales_return_items',
            'sales_invoice_items',
        ] as $tableName) {
            if (!Schema::hasTable($tableName)) {
                continue;
            }

            if ($driver !== 'sqlite' && Schema::hasColumn($tableName, 'product_unit_id')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    try {
                        $table->dropForeign([$tableName . '_product_unit_id_foreign']);
                    } catch (\Throwable) {
                        try {
                            $table->dropForeign(['product_unit_id']);
                        } catch (\Throwable) {
                            // Ignore if foreign key was not present.
                        }
                    }
                });
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                $toDrop = [];

                if (Schema::hasColumn($tableName, 'base_quantity')) {
                    $toDrop[] = 'base_quantity';
                }
                if (Schema::hasColumn($tableName, 'product_unit_id')) {
                    $toDrop[] = 'product_unit_id';
                }
                if (
                    in_array($tableName, ['sales_return_items', 'purchase_invoice_items', 'purchase_return_items'], true)
                    && Schema::hasColumn($tableName, 'conversion_factor')
                ) {
                    $toDrop[] = 'conversion_factor';
                }

                if ($toDrop !== []) {
                    $table->dropColumn($toDrop);
                }
            });
        }
    }

    private function alignTable(string $tableName, string $driver, bool $copyUnitFactor): void
    {
        if (!Schema::hasTable($tableName)) {
            return;
        }

        $hasProductUnits = Schema::hasTable('product_units');

        Schema::table($tableName, function (Blueprint $table) use ($tableName, $driver, $hasProductUnits) {
            if (!Schema::hasColumn($tableName, 'product_unit_id')) {
                if ($driver !== 'sqlite' && $hasProductUnits) {
                    $table->foreignId('product_unit_id')
                        ->nullable()
                        ->constrained('product_units')
                        ->nullOnDelete();
                } else {
                    $table->unsignedBigInteger('product_unit_id')->nullable()->index();
                }
            }

            if (!Schema::hasColumn($tableName, 'conversion_factor')) {
                $table->decimal('conversion_factor', 14, 4)->default(1.0000);
            }

            if (!Schema::hasColumn($tableName, 'base_quantity')) {
                $table->decimal('base_quantity', 14, 4)->default(0.0000);
            }
        });

        // Widen existing sales_invoice_items.conversion_factor from decimal(8,3) to decimal(14,4)
        // on drivers that support in-place column modification reliably.
        if (
            $tableName === 'sales_invoice_items'
            && $driver !== 'sqlite'
            && Schema::hasColumn($tableName, 'conversion_factor')
        ) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->decimal('conversion_factor', 14, 4)->default(1.0000)->change();
            });
        }

        if ($copyUnitFactor && Schema::hasColumn($tableName, 'unit_factor') && Schema::hasColumn($tableName, 'conversion_factor')) {
            DB::table($tableName)->update([
                'conversion_factor' => DB::raw('CASE WHEN unit_factor IS NULL OR unit_factor <= 0 THEN 1 ELSE unit_factor END'),
            ]);
        }

        if (
            Schema::hasColumn($tableName, 'quantity')
            && Schema::hasColumn($tableName, 'conversion_factor')
            && Schema::hasColumn($tableName, 'base_quantity')
        ) {
            DB::table($tableName)->update([
                'base_quantity' => DB::raw('ROUND(quantity * CASE WHEN conversion_factor IS NULL OR conversion_factor <= 0 THEN 1 ELSE conversion_factor END, 4)'),
            ]);
        }
    }
};

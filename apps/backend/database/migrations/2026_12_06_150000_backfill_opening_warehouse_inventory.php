<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Backfill missing warehouse_inventory rows for existing products that carry
     * positive catalog stock_quantity so warehouse totals match the catalog.
     */
    public function up(): void
    {
        if (
            !Schema::hasTable('products')
            || !Schema::hasTable('warehouses')
            || !Schema::hasTable('warehouse_inventory')
        ) {
            return;
        }

        $now = now();

        DB::table('products')
            ->whereNotNull('tenant_id')
            ->where('stock_quantity', '>', 0)
            ->orderBy('id')
            ->chunkById(200, function ($products) use ($now): void {
                foreach ($products as $product) {
                    $hasInventory = DB::table('warehouse_inventory')
                        ->where('product_id', $product->id)
                        ->exists();

                    if ($hasInventory) {
                        continue;
                    }

                    $warehouse = DB::table('warehouses')
                        ->where('tenant_id', $product->tenant_id)
                        ->where('status', 'active')
                        ->orderBy('id')
                        ->first()
                        ?? DB::table('warehouses')
                            ->where('tenant_id', $product->tenant_id)
                            ->orderBy('id')
                            ->first();

                    if (!$warehouse) {
                        $warehouseId = DB::table('warehouses')->insertGetId([
                            'tenant_id' => $product->tenant_id,
                            'code' => 'WH-MAIN-' . $product->tenant_id,
                            'name' => 'المستودع الرئيسي',
                            'status' => 'active',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    } else {
                        $warehouseId = $warehouse->id;
                    }

                    DB::table('warehouse_inventory')->insert([
                        'tenant_id' => $product->tenant_id,
                        'warehouse_id' => $warehouseId,
                        'product_id' => $product->id,
                        'quantity' => round((float) $product->stock_quantity, 2),
                        'reserved_quantity' => 0,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            });
    }

    public function down(): void
    {
        // Non-destructive data backfill.
    }
};

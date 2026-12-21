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
        if (!Schema::hasTable('product_barcodes')) {
            Schema::create('product_barcodes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_unit_id')->constrained('product_units')->cascadeOnDelete();
                $table->string('barcode', 100);
                $table->string('type', 24)->default('manufacturer'); // manufacturer | carton | internal | alias
                $table->boolean('is_primary')->default(false);
                $table->timestamps();

                $table->unique(['tenant_id', 'barcode'], 'product_barcodes_tenant_barcode_unique');
                $table->index(['tenant_id', 'product_unit_id', 'is_primary'], 'product_barcodes_tenant_unit_primary_idx');
            });
        }

        if (!Schema::hasTable('barcode_backfill_conflicts')) {
            Schema::create('barcode_backfill_conflicts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
                $table->foreignId('product_unit_id')->nullable()->constrained('product_units')->nullOnDelete();
                $table->string('barcode', 100);
                $table->string('reason', 120);
                $table->timestamp('resolved_at')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'resolved_at'], 'barcode_conflicts_tenant_resolved_idx');
                $table->index(['tenant_id', 'barcode'], 'barcode_conflicts_tenant_barcode_idx');
            });
        }

        $this->backfillBarcodes();
    }

    public function down(): void
    {
        Schema::dropIfExists('barcode_backfill_conflicts');
        Schema::dropIfExists('product_barcodes');
    }

    private function backfillBarcodes(): void
    {
        if (!Schema::hasTable('product_barcodes') || !Schema::hasTable('barcode_backfill_conflicts')) {
            return;
        }

        $now = now();

        /** @var array<int, array<string, array{unit_id: int, product_id: int|null}>> $seenBarcodes */
        $seenBarcodes = [];
        /** @var array<int, array<int, bool>> $unitsWithPrimary */
        $unitsWithPrimary = [];
        /** @var array<string, bool> $seenConflicts */
        $seenConflicts = [];

        $existingBarcodes = DB::table('product_barcodes')
            ->leftJoin('product_units', 'product_units.id', '=', 'product_barcodes.product_unit_id')
            ->select([
                'product_barcodes.tenant_id',
                'product_barcodes.product_unit_id',
                'product_barcodes.barcode',
                'product_barcodes.is_primary',
                'product_units.product_id',
            ])
            ->get();

        foreach ($existingBarcodes as $row) {
            $tenantId = (int) $row->tenant_id;
            $unitId = (int) $row->product_unit_id;
            $code = (string) $row->barcode;
            $seenBarcodes[$tenantId][$code] = [
                'unit_id' => $unitId,
                'product_id' => $row->product_id !== null ? (int) $row->product_id : null,
            ];
            if ((bool) $row->is_primary) {
                $unitsWithPrimary[$tenantId][$unitId] = true;
            }
        }

        $existingConflicts = DB::table('barcode_backfill_conflicts')
            ->select(['tenant_id', 'product_id', 'product_unit_id', 'barcode', 'reason'])
            ->get();

        foreach ($existingConflicts as $conflict) {
            $key = $this->conflictKey(
                (int) $conflict->tenant_id,
                $conflict->product_id !== null ? (int) $conflict->product_id : null,
                $conflict->product_unit_id !== null ? (int) $conflict->product_unit_id : null,
                (string) $conflict->barcode,
                (string) $conflict->reason,
            );
            $seenConflicts[$key] = true;
        }

        // 1. Backfill from product_units.barcode (first occurrence wins as primary).
        if (Schema::hasTable('product_units') && Schema::hasColumn('product_units', 'barcode')) {
            DB::table('product_units')
                ->select(['id', 'tenant_id', 'product_id', 'unit_type', 'factor', 'barcode'])
                ->whereNotNull('barcode')
                ->where('barcode', '!=', '')
                ->orderBy('id')
                ->chunkById(500, function ($units) use (&$seenBarcodes, &$unitsWithPrimary, &$seenConflicts, $now): void {
                    foreach ($units as $unit) {
                        if ($unit->tenant_id === null) {
                            continue;
                        }

                        $tenantId = (int) $unit->tenant_id;
                        $productId = $unit->product_id !== null ? (int) $unit->product_id : null;
                        $unitId = (int) $unit->id;
                        $barcode = trim((string) $unit->barcode);

                        if ($barcode === '') {
                            continue;
                        }

                        if (mb_strlen($barcode, 'UTF-8') > 100) {
                            $this->logConflictOnce(
                                $seenConflicts,
                                $tenantId,
                                $productId,
                                $unitId,
                                mb_substr($barcode, 0, 100, 'UTF-8'),
                                'barcode_too_long',
                                $now,
                            );
                            continue;
                        }

                        if (!isset($seenBarcodes[$tenantId][$barcode])) {
                            $isPrimary = !isset($unitsWithPrimary[$tenantId][$unitId]);
                            $isCarton = ($unit->unit_type === 'large') && ((float) ($unit->factor ?? 1) > 1.0);

                            DB::table('product_barcodes')->insert([
                                'tenant_id' => $tenantId,
                                'product_unit_id' => $unitId,
                                'barcode' => $barcode,
                                'type' => $isCarton ? 'carton' : 'manufacturer',
                                'is_primary' => $isPrimary,
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);

                            $seenBarcodes[$tenantId][$barcode] = [
                                'unit_id' => $unitId,
                                'product_id' => $productId,
                            ];
                            if ($isPrimary) {
                                $unitsWithPrimary[$tenantId][$unitId] = true;
                            }
                            continue;
                        }

                        // Already registered for this exact unit (idempotent rerun).
                        if ($seenBarcodes[$tenantId][$barcode]['unit_id'] === $unitId) {
                            continue;
                        }

                        $this->logConflictOnce(
                            $seenConflicts,
                            $tenantId,
                            $productId,
                            $unitId,
                            $barcode,
                            'duplicate_unit_barcode',
                            $now,
                        );
                    }
                });
        }

        // 2. Backfill orphaned products.barcode rows that have no unit carrying that barcode.
        if (
            Schema::hasTable('products')
            && Schema::hasColumn('products', 'barcode')
            && Schema::hasTable('product_units')
        ) {
            $productColumns = ['id', 'tenant_id', 'barcode', 'unit'];
            foreach (['show_in_store', 'purchase_price', 'selling_price', 'price', 'half_wholesale_price', 'wholesale_price', 'min_price'] as $col) {
                if (Schema::hasColumn('products', $col)) {
                    $productColumns[] = $col;
                }
            }

            DB::table('products')
                ->select($productColumns)
                ->whereNotNull('barcode')
                ->where('barcode', '!=', '')
                ->orderBy('id')
                ->chunkById(500, function ($products) use (&$seenBarcodes, &$unitsWithPrimary, &$seenConflicts, $now): void {
                    foreach ($products as $product) {
                        if ($product->tenant_id === null) {
                            continue;
                        }

                        $tenantId = (int) $product->tenant_id;
                        $productId = (int) $product->id;
                        $barcode = trim((string) $product->barcode);

                        if ($barcode === '') {
                            continue;
                        }

                        if (mb_strlen($barcode, 'UTF-8') > 100) {
                            $this->logConflictOnce(
                                $seenConflicts,
                                $tenantId,
                                $productId,
                                null,
                                mb_substr($barcode, 0, 100, 'UTF-8'),
                                'barcode_too_long',
                                $now,
                            );
                            continue;
                        }

                        if (isset($seenBarcodes[$tenantId][$barcode])) {
                            if ($seenBarcodes[$tenantId][$barcode]['product_id'] === $productId) {
                                continue;
                            }

                            $this->logConflictOnce(
                                $seenConflicts,
                                $tenantId,
                                $productId,
                                null,
                                $barcode,
                                'duplicate_product_barcode',
                                $now,
                            );
                            continue;
                        }

                        $unit = DB::table('product_units')
                            ->select(['id', 'barcode'])
                            ->where('tenant_id', $tenantId)
                            ->where('product_id', $productId)
                            ->orderByDesc('is_default_sale')
                            ->orderBy('id')
                            ->first();

                        if (!$unit) {
                            $sellingPrice = (float) ($product->selling_price ?? $product->price ?? 0);
                            $unitId = (int) DB::table('product_units')->insertGetId([
                                'tenant_id' => $tenantId,
                                'product_id' => $productId,
                                'name' => trim((string) ($product->unit ?? '')) ?: 'قطعة',
                                'unit_type' => 'base',
                                'parent_unit_name' => null,
                                'factor' => 1.0,
                                'barcode' => $barcode,
                                'is_default_sale' => true,
                                'is_default_purchase' => true,
                                'show_in_store' => isset($product->show_in_store) ? (bool) $product->show_in_store : true,
                                'purchase_price' => (float) ($product->purchase_price ?? 0),
                                'selling_price' => $sellingPrice,
                                'half_wholesale_price' => $product->half_wholesale_price ?? null,
                                'wholesale_price' => $product->wholesale_price ?? null,
                                'min_price' => $product->min_price ?? null,
                                'image' => null,
                                'sort_order' => 0,
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);
                        } else {
                            $unitId = (int) $unit->id;
                            if ($unit->barcode === null || trim((string) $unit->barcode) === '') {
                                DB::table('product_units')
                                    ->where('id', $unitId)
                                    ->update(['barcode' => $barcode, 'updated_at' => $now]);
                            }
                        }

                        $isPrimary = !isset($unitsWithPrimary[$tenantId][$unitId]);

                        DB::table('product_barcodes')->insert([
                            'tenant_id' => $tenantId,
                            'product_unit_id' => $unitId,
                            'barcode' => $barcode,
                            'type' => $isPrimary ? 'manufacturer' : 'alias',
                            'is_primary' => $isPrimary,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);

                        $seenBarcodes[$tenantId][$barcode] = [
                            'unit_id' => $unitId,
                            'product_id' => $productId,
                        ];
                        if ($isPrimary) {
                            $unitsWithPrimary[$tenantId][$unitId] = true;
                        }
                    }
                });
        }
    }

    /**
     * @param array<string, bool> $seenConflicts
     */
    private function logConflictOnce(
        array &$seenConflicts,
        int $tenantId,
        ?int $productId,
        ?int $productUnitId,
        string $barcode,
        string $reason,
        mixed $now,
    ): void {
        $key = $this->conflictKey($tenantId, $productId, $productUnitId, $barcode, $reason);
        if (isset($seenConflicts[$key])) {
            return;
        }

        DB::table('barcode_backfill_conflicts')->insert([
            'tenant_id' => $tenantId,
            'product_id' => $productId,
            'product_unit_id' => $productUnitId,
            'barcode' => $barcode,
            'reason' => $reason,
            'resolved_at' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $seenConflicts[$key] = true;
    }

    private function conflictKey(
        int $tenantId,
        ?int $productId,
        ?int $productUnitId,
        string $barcode,
        string $reason,
    ): string {
        return implode('|', [
            (string) $tenantId,
            (string) ($productId ?? ''),
            (string) ($productUnitId ?? ''),
            $barcode,
            $reason,
        ]);
    }
};

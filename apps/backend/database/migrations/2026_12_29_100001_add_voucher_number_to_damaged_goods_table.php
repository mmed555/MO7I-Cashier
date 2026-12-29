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
            if (!Schema::hasColumn('damaged_goods', 'voucher_number')) {
                $table->string('voucher_number', 64)->nullable()->after('tracking_number');
            }
            if (!Schema::hasColumn('damaged_goods', 'voucher_notes')) {
                $table->text('voucher_notes')->nullable()->after('voucher_number');
            }
        });

        $existingIndexes = collect(Schema::getIndexes('damaged_goods'))
            ->pluck('name')
            ->all();

        if (!in_array('damaged_goods_tenant_voucher_idx', $existingIndexes, true)) {
            Schema::table('damaged_goods', function (Blueprint $table) {
                $table->index(['tenant_id', 'voucher_number'], 'damaged_goods_tenant_voucher_idx');
            });
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('damaged_goods')) {
            return;
        }

        $existingIndexes = collect(Schema::getIndexes('damaged_goods'))
            ->pluck('name')
            ->all();

        if (in_array('damaged_goods_tenant_voucher_idx', $existingIndexes, true)) {
            Schema::table('damaged_goods', function (Blueprint $table) {
                $table->dropIndex('damaged_goods_tenant_voucher_idx');
            });
        }

        Schema::table('damaged_goods', function (Blueprint $table) {
            if (Schema::hasColumn('damaged_goods', 'voucher_notes')) {
                $table->dropColumn('voucher_notes');
            }
            if (Schema::hasColumn('damaged_goods', 'voucher_number')) {
                $table->dropColumn('voucher_number');
            }
        });
    }
};

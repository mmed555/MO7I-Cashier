<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('tenants')) {
            return;
        }

        Schema::table('tenants', function (Blueprint $table) {
            if (!Schema::hasColumn('tenants', 'vat_rate')) {
                $table->decimal('vat_rate', 5, 2)->nullable()->after('currency');
            }
            if (!Schema::hasColumn('tenants', 'vat_mode')) {
                $table->string('vat_mode', 20)->nullable()->after('vat_rate');
            }
        });

        // Backfill defaults from currency when unset.
        DB::table('tenants')->orderBy('id')->chunkById(100, function ($tenants) {
            foreach ($tenants as $tenant) {
                $currency = strtoupper((string) ($tenant->currency ?: 'SAR'));
                $rate = $tenant->vat_rate;
                $mode = $tenant->vat_mode;
                if ($rate === null || $mode === null || $mode === '') {
                    $defaults = $currency === 'EGP'
                        ? ['vat_rate' => 14.00, 'vat_mode' => 'exclusive']
                        : ['vat_rate' => 15.00, 'vat_mode' => 'inclusive'];
                    DB::table('tenants')->where('id', $tenant->id)->update([
                        'vat_rate' => $rate ?? $defaults['vat_rate'],
                        'vat_mode' => ($mode === null || $mode === '') ? $defaults['vat_mode'] : $mode,
                    ]);
                }
            }
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('tenants')) {
            return;
        }

        Schema::table('tenants', function (Blueprint $table) {
            if (Schema::hasColumn('tenants', 'vat_mode')) {
                $table->dropColumn('vat_mode');
            }
            if (Schema::hasColumn('tenants', 'vat_rate')) {
                $table->dropColumn('vat_rate');
            }
        });
    }
};

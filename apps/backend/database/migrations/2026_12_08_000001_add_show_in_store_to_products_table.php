<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            if (!Schema::hasColumn('products', 'show_in_store')) {
                $table->boolean('show_in_store')->default(true)->after('is_scale_item');
            }
            if (!Schema::hasColumn('products', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('show_in_store');
            }
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $drop = [];
            if (Schema::hasColumn('products', 'show_in_store')) {
                $drop[] = 'show_in_store';
            }
            if (Schema::hasColumn('products', 'is_active')) {
                $drop[] = 'is_active';
            }
            if (!empty($drop)) {
                $table->dropColumn($drop);
            }
        });
    }
};

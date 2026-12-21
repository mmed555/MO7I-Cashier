<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('product_families')) {
            Schema::table('product_families', function (Blueprint $table) {
                if (!Schema::hasColumn('product_families', 'images_json')) {
                    $table->json('images_json')->nullable();
                }
                if (!Schema::hasColumn('product_families', 'allow_online_order')) {
                    $table->boolean('allow_online_order')->default(true);
                }
                if (!Schema::hasColumn('product_families', 'product_type')) {
                    $table->string('product_type', 32)->default('standard');
                }
                if (!Schema::hasColumn('product_families', 'is_scale_item')) {
                    $table->boolean('is_scale_item')->default(false);
                }
                if (!Schema::hasColumn('product_families', 'default_min_stock_level')) {
                    $table->decimal('default_min_stock_level', 10, 3)->nullable()->default(0);
                }
                if (!Schema::hasColumn('product_families', 'reorder_quantity')) {
                    $table->decimal('reorder_quantity', 10, 3)->nullable()->default(0);
                }
                if (!Schema::hasColumn('product_families', 'expiry_date')) {
                    $table->date('expiry_date')->nullable();
                }
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (!Schema::hasColumn('products', 'product_type')) {
                    $table->string('product_type', 32)->default('standard');
                }
                if (!Schema::hasColumn('products', 'allow_online_order')) {
                    $table->boolean('allow_online_order')->default(true);
                }
                if (!Schema::hasColumn('products', 'reorder_quantity')) {
                    $table->decimal('reorder_quantity', 10, 3)->nullable()->default(0);
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('product_families')) {
            Schema::table('product_families', function (Blueprint $table) {
                $cols = [];
                foreach ([
                    'images_json',
                    'allow_online_order',
                    'product_type',
                    'is_scale_item',
                    'default_min_stock_level',
                    'reorder_quantity',
                    'expiry_date',
                ] as $col) {
                    if (Schema::hasColumn('product_families', $col)) {
                        $cols[] = $col;
                    }
                }
                if ($cols !== []) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                $cols = [];
                foreach (['product_type', 'allow_online_order', 'reorder_quantity'] as $col) {
                    if (Schema::hasColumn('products', $col)) {
                        $cols[] = $col;
                    }
                }
                if ($cols !== []) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};

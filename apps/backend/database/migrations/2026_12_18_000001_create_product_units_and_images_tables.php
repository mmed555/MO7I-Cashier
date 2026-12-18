<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('product_units')) {
            Schema::create('product_units', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->string('name', 100);
                $table->string('unit_type', 20)->default('base'); // base | large
                $table->string('parent_unit_name', 100)->nullable();
                $table->decimal('factor', 14, 4)->default(1);
                $table->string('barcode', 100)->nullable();
                $table->boolean('is_default_sale')->default(false);
                $table->boolean('is_default_purchase')->default(false);
                $table->boolean('show_in_store')->default(true);
                $table->decimal('purchase_price', 12, 2)->default(0);
                $table->decimal('selling_price', 12, 2)->default(0);
                $table->decimal('half_wholesale_price', 12, 2)->nullable();
                $table->decimal('wholesale_price', 12, 2)->nullable();
                $table->decimal('min_price', 12, 2)->nullable();
                $table->string('image', 500)->nullable();
                $table->integer('sort_order')->default(0);
                $table->timestamps();

                $table->index(['tenant_id', 'product_id']);
                $table->index(['tenant_id', 'barcode']);
            });
        }

        if (!Schema::hasTable('product_images')) {
            Schema::create('product_images', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->foreignId('product_unit_id')->nullable()->constrained('product_units')->cascadeOnDelete();
                $table->string('disk', 32)->default('public');
                $table->string('path', 500)->nullable();
                $table->string('thumbnail_path', 500)->nullable();
                $table->text('url');
                $table->text('thumbnail_url')->nullable();
                $table->string('alt_text', 255)->nullable();
                $table->string('mime_type', 100)->nullable();
                $table->unsignedInteger('size_bytes')->nullable();
                $table->boolean('is_primary')->default(false);
                $table->integer('sort_order')->default(0);
                $table->timestamps();

                $table->index(['tenant_id', 'product_id']);
                $table->index(['tenant_id', 'product_unit_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('product_images');
        Schema::dropIfExists('product_units');
    }
};

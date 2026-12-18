<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('global_catalog_products')) {
            Schema::create('global_catalog_products', function (Blueprint $table): void {
                $table->id();
                $table->string('name', 255);
                $table->string('name_en', 255)->nullable();
                $table->string('normalized_name', 255)->index();
                $table->string('brand', 120)->nullable()->index();
                $table->string('category_name', 150)->nullable()->index();
                $table->text('description')->nullable();
                $table->string('barcode', 100)->nullable()->index();
                $table->string('unit', 50)->default('قطعة');
                $table->boolean('is_scale_item')->default(false);
                $table->decimal('suggested_retail_price', 12, 2)->nullable();
                $table->json('units_json')->nullable();
                $table->json('images_json')->nullable();
                $table->string('primary_image_url', 1024)->nullable();
                $table->string('primary_thumbnail_url', 1024)->nullable();

                $table->string('source_type', 32)->default('admin')->index(); // admin | merchant_submission
                $table->foreignId('source_tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
                $table->unsignedBigInteger('source_product_id')->nullable()->index();
                $table->foreignId('submitted_by_user_id')->nullable()->constrained('users')->nullOnDelete();

                $table->string('status', 32)->default('pending_review')->index(); // pending_review | approved | rejected | archived
                $table->timestamp('verified_at')->nullable();
                $table->foreignId('verified_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->text('rejection_reason')->nullable();
                $table->json('quality_checklist')->nullable();
                $table->unsignedInteger('imports_count')->default(0);
                $table->timestamps();

                $table->index(['status', 'category_name'], 'gcp_status_category_idx');
                $table->index(['source_tenant_id', 'source_product_id'], 'gcp_source_idx');
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table): void {
                if (! Schema::hasColumn('products', 'name_en')) {
                    $table->string('name_en', 255)->nullable()->after('name');
                }
                if (! Schema::hasColumn('products', 'global_catalog_product_id')) {
                    $table->foreignId('global_catalog_product_id')
                        ->nullable()
                        ->after('category_id')
                        ->constrained('global_catalog_products')
                        ->nullOnDelete();
                    $table->index(['tenant_id', 'global_catalog_product_id'], 'products_tenant_catalog_idx');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table): void {
                if (Schema::hasColumn('products', 'global_catalog_product_id')) {
                    $table->dropConstrainedForeignId('global_catalog_product_id');
                }
                if (Schema::hasColumn('products', 'name_en')) {
                    $table->dropColumn('name_en');
                }
            });
        }

        Schema::dropIfExists('global_catalog_products');
    }
};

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
        if (!Schema::hasTable('product_families')) {
            Schema::create('product_families', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('name', 200);
                $table->string('name_en', 200)->nullable();
                $table->string('slug', 220);
                $table->text('description')->nullable();
                $table->foreignId('category_id')->nullable()->constrained('product_categories')->nullOnDelete();
                $table->foreignId('brand_id')->nullable()->constrained('brands')->nullOnDelete();
                $table->string('primary_image_url', 1000)->nullable();
                $table->boolean('is_taxable')->default(true);
                $table->boolean('show_in_store')->default(true);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->unique(['tenant_id', 'slug'], 'pf_tenant_slug_unique');
                $table->index(['tenant_id', 'brand_id'], 'pf_tenant_brand_idx');
                $table->index(['tenant_id', 'category_id'], 'pf_tenant_category_idx');
            });
        }

        if (!Schema::hasTable('product_attributes')) {
            Schema::create('product_attributes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('name', 100);
                $table->string('code', 60);
                $table->integer('sort_order')->default(0);
                $table->timestamps();

                $table->unique(['tenant_id', 'code'], 'pa_tenant_code_unique');
            });
        }

        if (!Schema::hasTable('product_attribute_values')) {
            Schema::create('product_attribute_values', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('attribute_id')->constrained('product_attributes')->cascadeOnDelete();
                $table->string('value', 100);
                $table->string('color_hex', 16)->nullable();
                $table->integer('sort_order')->default(0);
                $table->timestamps();

                $table->unique(['tenant_id', 'attribute_id', 'value'], 'pav_tenant_attr_value_unique');
            });
        }

        if (!Schema::hasTable('product_family_attributes')) {
            Schema::create('product_family_attributes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_family_id')->constrained('product_families')->cascadeOnDelete();
                $table->foreignId('attribute_id')->constrained('product_attributes')->cascadeOnDelete();
                $table->integer('sort_order')->default(0);

                $table->unique(['product_family_id', 'attribute_id'], 'pfa_family_attr_unique');
            });
        }

        if (!Schema::hasTable('product_attribute_value_assignments')) {
            Schema::create('product_attribute_value_assignments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->foreignId('attribute_id')->constrained('product_attributes')->cascadeOnDelete();
                $table->foreignId('attribute_value_id')->constrained('product_attribute_values')->cascadeOnDelete();

                $table->unique(['product_id', 'attribute_id'], 'pava_product_attr_unique');
                $table->index(['tenant_id', 'attribute_value_id'], 'pava_tenant_val_idx');
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (!Schema::hasColumn('products', 'product_family_id')) {
                    $table->foreignId('product_family_id')
                        ->nullable()
                        ->constrained('product_families')
                        ->nullOnDelete();
                }

                if (!Schema::hasColumn('products', 'variant_signature')) {
                    $table->string('variant_signature', 255)->nullable();
                }
            });

            if (!$this->indexExists('products', 'products_tenant_family_sig_unique')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->unique(
                        ['tenant_id', 'product_family_id', 'variant_signature'],
                        'products_tenant_family_sig_unique'
                    );
                });
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('products')) {
            if ($this->indexExists('products', 'products_tenant_family_sig_unique')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->dropUnique('products_tenant_family_sig_unique');
                });
            }

            if (Schema::hasColumn('products', 'product_family_id')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->dropConstrainedForeignId('product_family_id');
                });
            }

            if (Schema::hasColumn('products', 'variant_signature')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->dropColumn('variant_signature');
                });
            }
        }

        Schema::dropIfExists('product_attribute_value_assignments');
        Schema::dropIfExists('product_family_attributes');
        Schema::dropIfExists('product_attribute_values');
        Schema::dropIfExists('product_attributes');
        Schema::dropIfExists('product_families');
    }

    private function indexExists(string $table, string $indexName): bool
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'sqlite') {
            $indexes = DB::select("PRAGMA index_list('{$table}')");
            foreach ($indexes as $index) {
                if (($index->name ?? null) === $indexName) {
                    return true;
                }
            }
            return false;
        }

        if ($driver === 'pgsql') {
            $row = DB::selectOne(
                'SELECT 1 FROM pg_indexes WHERE tablename = ? AND indexname = ?',
                [$table, $indexName]
            );
            return $row !== null;
        }

        // mysql / mariadb
        $dbName = DB::connection()->getDatabaseName();
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = ? AND index_name = ? LIMIT 1',
            [$dbName, $table, $indexName]
        );
        return $row !== null;
    }
};

<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('brands')) {
            Schema::create('brands', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('name', 120);
                $table->string('name_en', 120)->nullable();
                $table->string('slug', 140);
                $table->string('logo_url', 1000)->nullable();
                $table->integer('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->unique(['tenant_id', 'slug'], 'brands_tenant_slug_unique');
                $table->index(['tenant_id', 'is_active', 'sort_order'], 'brands_tenant_active_sort_idx');
                $table->index(['tenant_id', 'name'], 'brands_tenant_name_idx');
            });
        }

        if (Schema::hasTable('products') && !Schema::hasColumn('products', 'brand_id')) {
            Schema::table('products', function (Blueprint $table) {
                $column = $table->foreignId('brand_id')->nullable();
                if (Schema::hasColumn('products', 'brand')) {
                    $column->after('brand');
                }
                $column->constrained('brands')->nullOnDelete();
                $table->index(['tenant_id', 'brand_id'], 'products_tenant_brand_idx');
            });
        }

        $this->backfillBrandsFromProducts();
    }

    public function down(): void
    {
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'brand_id')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropIndex('products_tenant_brand_idx');
                $table->dropConstrainedForeignId('brand_id');
            });
        }

        Schema::dropIfExists('brands');
    }

    private function backfillBrandsFromProducts(): void
    {
        if (
            !Schema::hasTable('brands')
            || !Schema::hasTable('products')
            || !Schema::hasColumn('products', 'brand')
            || !Schema::hasColumn('products', 'brand_id')
        ) {
            return;
        }

        /** @var array<int, array<string, int>> $tenantBrands */
        $tenantBrands = [];
        /** @var array<int, array<string, bool>> $tenantSlugs */
        $tenantSlugs = [];

        $existingBrands = DB::table('brands')
            ->select(['id', 'tenant_id', 'name', 'slug'])
            ->orderBy('id')
            ->get();

        foreach ($existingBrands as $existing) {
            $tenantId = (int) $existing->tenant_id;
            $normalized = $this->normalizeBrandName((string) $existing->name);
            $folded = $this->foldKey($normalized);
            if ($folded !== '' && !isset($tenantBrands[$tenantId][$folded])) {
                $tenantBrands[$tenantId][$folded] = (int) $existing->id;
            }
            $tenantSlugs[$tenantId][(string) $existing->slug] = true;
        }

        $now = now();

        DB::table('products')
            ->select(['id', 'tenant_id', 'brand', 'brand_id'])
            ->whereNotNull('brand')
            ->where('brand', '!=', '')
            ->orderBy('id')
            ->chunkById(500, function ($products) use (&$tenantBrands, &$tenantSlugs, $now): void {
                foreach ($products as $product) {
                    if ($product->brand_id !== null || $product->tenant_id === null) {
                        continue;
                    }

                    $tenantId = (int) $product->tenant_id;
                    $normalized = $this->normalizeBrandName((string) $product->brand);
                    if ($normalized === '') {
                        continue;
                    }

                    $folded = $this->foldKey($normalized);

                    if (!isset($tenantBrands[$tenantId][$folded])) {
                        $slug = $this->generateUniqueSlug($normalized, $folded, $tenantSlugs[$tenantId] ?? []);
                        $brandId = (int) DB::table('brands')->insertGetId([
                            'tenant_id' => $tenantId,
                            'name' => mb_substr($normalized, 0, 120, 'UTF-8'),
                            'name_en' => null,
                            'slug' => $slug,
                            'logo_url' => null,
                            'sort_order' => 0,
                            'is_active' => true,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);

                        $tenantBrands[$tenantId][$folded] = $brandId;
                        $tenantSlugs[$tenantId][$slug] = true;
                    } else {
                        $brandId = $tenantBrands[$tenantId][$folded];
                    }

                    DB::table('products')
                        ->where('id', (int) $product->id)
                        ->whereNull('brand_id')
                        ->update(['brand_id' => $brandId]);
                }
            });
    }

    private function normalizeBrandName(string $raw): string
    {
        $collapsed = preg_replace('/\s+/u', ' ', trim($raw));

        return is_string($collapsed) ? $collapsed : trim($raw);
    }

    private function foldKey(string $normalized): string
    {
        return mb_strtolower($normalized, 'UTF-8');
    }

    /**
     * @param array<string, bool> $usedSlugs
     */
    private function generateUniqueSlug(string $normalized, string $folded, array $usedSlugs): string
    {
        $base = Str::slug($normalized);
        if ($base === '') {
            $base = 'brand-' . substr(sha1($folded), 0, 10);
        }

        $base = substr($base, 0, 128);
        $candidate = $base;
        $counter = 2;

        while (isset($usedSlugs[$candidate])) {
            $candidate = $base . '-' . $counter;
            $counter++;
        }

        return $candidate;
    }
};

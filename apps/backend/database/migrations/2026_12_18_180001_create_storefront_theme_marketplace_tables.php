<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Themes T3 (#109): Catalog Theme, Package Version, Theme Entitlement, Theme Instance.
 *
 * Platform catalog rows are global. Entitlements and Instances are tenant-scoped.
 * Package versions are immutable blobs referenced by Instances via package_version_id.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('catalog_themes')) {
            Schema::create('catalog_themes', function (Blueprint $table): void {
                $table->id();
                $table->string('handle', 100)->unique();
                $table->string('name');
                $table->text('description')->nullable();
                $table->string('pricing_model', 32); // free | one_time | subscription
                $table->string('status', 32)->default('draft'); // draft | published | archived
                $table->string('cover_path', 1024)->nullable(); // required before publish
                $table->string('author_label', 120)->default('MUQTAREN');
                $table->boolean('is_platform_default')->default(false);
                $table->unsignedBigInteger('current_package_version_id')->nullable();
                $table->timestamp('published_at')->nullable();
                $table->timestamps();

                $table->index(['status', 'pricing_model']);
            });
        }

        if (! Schema::hasTable('theme_package_versions')) {
            Schema::create('theme_package_versions', function (Blueprint $table): void {
                $table->id();
                // Null catalog_theme_id = Tenant custom upload package (not marketplace SKU).
                $table->foreignId('catalog_theme_id')
                    ->nullable()
                    ->constrained('catalog_themes')
                    ->nullOnDelete();
                // Set for Tenant custom uploads; null for platform catalog packages.
                $table->foreignId('tenant_id')
                    ->nullable()
                    ->constrained('tenants')
                    ->cascadeOnDelete();
                $table->string('version', 64);
                $table->string('version_hash', 64);
                // Immutable object-disk path, e.g. storefront-themes/{catalog_theme_id}/{version_hash}/
                $table->string('storage_path', 1024);
                $table->json('manifest_json')->nullable();
                $table->unsignedBigInteger('package_bytes')->nullable();
                $table->boolean('is_immutable')->default(true);
                $table->timestamps();

                $table->unique(['catalog_theme_id', 'version'], 'theme_pkg_versions_catalog_version_unique');
                $table->unique(['version_hash'], 'theme_pkg_versions_version_hash_unique');
                $table->index(['tenant_id', 'catalog_theme_id']);
            });
        }

        if (Schema::hasTable('catalog_themes') && ! $this->hasForeignKey('catalog_themes', 'catalog_themes_current_package_version_id_foreign')) {
            Schema::table('catalog_themes', function (Blueprint $table): void {
                $table->foreign('current_package_version_id', 'catalog_themes_current_package_version_id_foreign')
                    ->references('id')
                    ->on('theme_package_versions')
                    ->nullOnDelete();
            });
        }

        if (! Schema::hasTable('theme_entitlements')) {
            Schema::create('theme_entitlements', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('catalog_theme_id')
                    ->nullable()
                    ->constrained('catalog_themes')
                    ->nullOnDelete();
                // Custom uploads pin the entitled package version; catalog installs may leave null.
                $table->foreignId('package_version_id')
                    ->nullable()
                    ->constrained('theme_package_versions')
                    ->nullOnDelete();
                $table->string('source', 32); // free_install | one_time_purchase | subscription | custom_upload
                $table->string('pricing_model', 32); // free | one_time | subscription | custom
                $table->string('status', 32)->default('active'); // active | past_due | expired
                $table->timestamp('current_period_start')->nullable();
                $table->timestamp('current_period_end')->nullable();
                $table->timestamp('grace_period_expires_at')->nullable();
                $table->string('external_subscription_id', 191)->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'catalog_theme_id']);
            });
        }

        if (! Schema::hasTable('theme_instances')) {
            Schema::create('theme_instances', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('entitlement_id')
                    ->constrained('theme_entitlements')
                    ->cascadeOnDelete();
                $table->foreignId('package_version_id')
                    ->constrained('theme_package_versions')
                    ->restrictOnDelete();
                $table->string('name');
                $table->boolean('is_active')->default(false);
                // MySQL/MariaDB stand-in for a partial unique index: set to tenant_id only when active.
                $table->unsignedBigInteger('active_tenant_key')->nullable()->unique();
                $table->json('draft_overrides')->nullable();
                $table->json('published_overrides')->nullable();
                $table->timestamp('activated_at')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'is_active']);
                $table->index(['tenant_id', 'entitlement_id']);
            });
        }

        // Exactly one active Theme Instance per Tenant.
        // PostgreSQL: partial unique index. MySQL/MariaDB: unique nullable active_tenant_key (above).
        $driver = Schema::getConnection()->getDriverName();
        if (
            in_array($driver, ['pgsql'], true)
            && ! $this->hasIndex('theme_instances', 'theme_instances_one_active_per_tenant')
        ) {
            DB::statement(
                'CREATE UNIQUE INDEX theme_instances_one_active_per_tenant ON theme_instances (tenant_id) WHERE is_active = true'
            );
        }
    }

    public function down(): void
    {
        if ($this->hasIndex('theme_instances', 'theme_instances_one_active_per_tenant')) {
            DB::statement('DROP INDEX IF EXISTS theme_instances_one_active_per_tenant');
        }

        Schema::dropIfExists('theme_instances');
        Schema::dropIfExists('theme_entitlements');

        if (Schema::hasTable('catalog_themes') && $this->hasForeignKey('catalog_themes', 'catalog_themes_current_package_version_id_foreign')) {
            Schema::table('catalog_themes', function (Blueprint $table): void {
                $table->dropForeign('catalog_themes_current_package_version_id_foreign');
            });
        }

        Schema::dropIfExists('theme_package_versions');
        Schema::dropIfExists('catalog_themes');
    }

    private function hasIndex(string $table, string $index): bool
    {
        $indexes = Schema::getIndexes($table);

        foreach ($indexes as $entry) {
            if (($entry['name'] ?? null) === $index) {
                return true;
            }
        }

        return false;
    }

    private function hasForeignKey(string $table, string $foreignKey): bool
    {
        if (! Schema::hasTable($table)) {
            return false;
        }

        $foreignKeys = Schema::getForeignKeys($table);

        foreach ($foreignKeys as $entry) {
            if (($entry['name'] ?? null) === $foreignKey) {
                return true;
            }
        }

        return false;
    }
};

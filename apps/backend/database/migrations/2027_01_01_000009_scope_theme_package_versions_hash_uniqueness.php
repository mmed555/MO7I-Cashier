<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * MO7I-SEC-020: Scope theme_package_versions hash uniqueness per owner
 * (tenant_id for custom uploads, catalog_theme_id for platform catalog packages)
 * so identical archive SHA-256 hashes never collide or overwrite across tenants/catalog.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('theme_package_versions')) {
            return;
        }

        if ($this->hasIndex('theme_package_versions', 'theme_pkg_versions_version_hash_unique')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->dropUnique('theme_pkg_versions_version_hash_unique');
            });
        }

        if (! $this->hasIndex('theme_package_versions', 'theme_pkg_versions_version_hash_index')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->index(['version_hash'], 'theme_pkg_versions_version_hash_index');
            });
        }

        $driver = DB::getDriverName();
        if (in_array($driver, ['pgsql', 'sqlite'], true)) {
            DB::statement(
                'CREATE UNIQUE INDEX IF NOT EXISTS theme_pkg_versions_tenant_hash_unique '
                .'ON theme_package_versions (tenant_id, version_hash) WHERE tenant_id IS NOT NULL'
            );
            DB::statement(
                'CREATE UNIQUE INDEX IF NOT EXISTS theme_pkg_versions_catalog_hash_unique '
                .'ON theme_package_versions (catalog_theme_id, version_hash) '
                .'WHERE tenant_id IS NULL AND catalog_theme_id IS NOT NULL'
            );
        } elseif (! $this->hasIndex('theme_package_versions', 'theme_pkg_versions_scoped_hash_unique')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->unique(
                    ['tenant_id', 'catalog_theme_id', 'version_hash'],
                    'theme_pkg_versions_scoped_hash_unique',
                );
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('theme_package_versions')) {
            return;
        }

        $driver = DB::getDriverName();
        if (in_array($driver, ['pgsql', 'sqlite'], true)) {
            DB::statement('DROP INDEX IF EXISTS theme_pkg_versions_tenant_hash_unique');
            DB::statement('DROP INDEX IF EXISTS theme_pkg_versions_catalog_hash_unique');
        } elseif ($this->hasIndex('theme_package_versions', 'theme_pkg_versions_scoped_hash_unique')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->dropUnique('theme_pkg_versions_scoped_hash_unique');
            });
        }

        if ($this->hasIndex('theme_package_versions', 'theme_pkg_versions_version_hash_index')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->dropIndex('theme_pkg_versions_version_hash_index');
            });
        }

        if (! $this->hasIndex('theme_package_versions', 'theme_pkg_versions_version_hash_unique')) {
            Schema::table('theme_package_versions', function (Blueprint $table): void {
                $table->unique(['version_hash'], 'theme_pkg_versions_version_hash_unique');
            });
        }
    }

    private function hasIndex(string $table, string $index): bool
    {
        foreach (Schema::getIndexes($table) as $entry) {
            if (($entry['name'] ?? null) === $index) {
                return true;
            }
        }

        return false;
    }
};

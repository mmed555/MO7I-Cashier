<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('customers') || !Schema::hasColumn('customers', 'code')) {
            return;
        }

        Schema::table('customers', function (Blueprint $table) {
            // Global uniqueness collided across tenants (C-0001 per empty tenant → 500).
            $table->dropUnique('customers_code_unique');
        });

        if (Schema::hasColumn('customers', 'tenant_id')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->unique(['tenant_id', 'code'], 'customers_tenant_id_code_unique');
            });
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('customers') || !Schema::hasColumn('customers', 'code')) {
            return;
        }

        if (Schema::hasColumn('customers', 'tenant_id')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->dropUnique('customers_tenant_id_code_unique');
            });
        }

        Schema::table('customers', function (Blueprint $table) {
            $table->unique('code', 'customers_code_unique');
        });
    }
};

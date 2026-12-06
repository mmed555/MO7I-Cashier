<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Customer codes were globally unique, so tenant B auto-generating C-0001
     * collided with tenant A and returned HTTP 500. Scope uniqueness per tenant.
     */
    public function up(): void
    {
        if (!Schema::hasTable('customers')) {
            return;
        }

        $this->dropGlobalCodeUnique();

        if (
            Schema::hasColumn('customers', 'tenant_id')
            && !$this->hasIndexNamed('customers', 'customers_tenant_id_code_unique')
        ) {
            Schema::table('customers', function (Blueprint $table) {
                $table->unique(['tenant_id', 'code'], 'customers_tenant_id_code_unique');
            });
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('customers')) {
            return;
        }

        if ($this->hasIndexNamed('customers', 'customers_tenant_id_code_unique')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->dropUnique('customers_tenant_id_code_unique');
            });
        }

        if (!$this->hasIndexNamed('customers', 'customers_code_unique')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->unique('code');
            });
        }
    }

    private function dropGlobalCodeUnique(): void
    {
        foreach (['customers_code_unique', 'code'] as $index) {
            try {
                Schema::table('customers', function (Blueprint $table) use ($index) {
                    if ($index === 'code') {
                        $table->dropUnique(['code']);
                    } else {
                        $table->dropUnique($index);
                    }
                });

                return;
            } catch (\Throwable $ignored) {
                // Try the next known index name / signature.
            }
        }
    }

    private function hasIndexNamed(string $table, string $indexName): bool
    {
        if (!method_exists(Schema::class, 'getIndexes')) {
            return false;
        }

        foreach (Schema::getIndexes($table) as $index) {
            if (($index['name'] ?? null) === $indexName) {
                return true;
            }
        }

        return false;
    }
};

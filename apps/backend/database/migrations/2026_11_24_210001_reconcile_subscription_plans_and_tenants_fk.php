<?php

declare(strict_types=1);

use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscription_plans', function (Blueprint $table): void {
            if (!Schema::hasColumn('subscription_plans', 'slug')) {
                $table->string('slug', 100)->nullable()->after('name');
            }
            if (!Schema::hasColumn('subscription_plans', 'description')) {
                $table->text('description')->nullable()->after('slug');
            }
            if (!Schema::hasColumn('subscription_plans', 'currency')) {
                $table->string('currency', 10)->default('SAR')->after('yearly_price');
            }
            if (!Schema::hasColumn('subscription_plans', 'trial_days')) {
                $table->integer('trial_days')->default(14)->after('currency');
            }
            if (!Schema::hasColumn('subscription_plans', 'max_products')) {
                $table->integer('max_products')->nullable()->after('max_branches');
            }
            if (!Schema::hasColumn('subscription_plans', 'max_warehouses')) {
                $table->integer('max_warehouses')->nullable()->after('max_products');
            }
            if (!Schema::hasColumn('subscription_plans', 'max_devices')) {
                $table->integer('max_devices')->nullable()->after('max_invoices');
            }
            if (!Schema::hasColumn('subscription_plans', 'sort_order')) {
                $table->integer('sort_order')->default(0)->after('max_devices');
            }

            $table->decimal('yearly_price', 10, 2)->nullable()->change();
            $table->integer('max_employees')->nullable()->change();
            $table->integer('max_branches')->nullable()->change();
        });

        $existingPlans = DB::table('subscription_plans')->orderBy('id')->get();
        $usedSlugs = [];
        foreach ($existingPlans as $plan) {
            if (!empty($plan->slug)) {
                $usedSlugs[] = (string) $plan->slug;
                continue;
            }

            $candidate = Str::slug((string) ($plan->name ?? 'plan')) ?: 'plan-' . $plan->id;
            $slug = $candidate;
            $suffix = 2;
            while (in_array($slug, $usedSlugs, true)) {
                $slug = $candidate . '-' . $suffix;
                $suffix++;
            }
            $usedSlugs[] = $slug;

            DB::table('subscription_plans')
                ->where('id', $plan->id)
                ->update(['slug' => $slug]);
        }

        if (!$this->hasIndex('subscription_plans', 'subscription_plans_slug_unique')) {
            Schema::table('subscription_plans', function (Blueprint $table): void {
                $table->unique('slug', 'subscription_plans_slug_unique');
            });
        }

        // Ensure canonical starter / growth / enterprise tiers exist so tenants.plan_id FK
        // and existing test fixtures referencing plan_id = 1/2 always resolve cleanly.
        (new SubscriptionPlanSeeder())->run();

        Schema::table('tenants', function (Blueprint $table): void {
            if (!Schema::hasColumn('tenants', 'domain_verified_at')) {
                $table->timestamp('domain_verified_at')->nullable()->after('domain');
            }
            if (!Schema::hasColumn('tenants', 'plan_id')) {
                $table->unsignedBigInteger('plan_id')->nullable()->after('currency');
            }
        });

        $planBySlug = DB::table('subscription_plans')->pluck('id', 'slug');
        $starterId = $planBySlug['starter'] ?? DB::table('subscription_plans')->orderBy('id')->value('id');
        $growthId = $planBySlug['growth'] ?? $starterId;
        $enterpriseId = $planBySlug['enterprise'] ?? $growthId ?? $starterId;
        $validPlanIds = DB::table('subscription_plans')->pluck('id')->map(fn ($id) => (int) $id)->all();

        $tenants = DB::table('tenants')->select('id', 'plan_id', 'subscription_plan')->get();
        foreach ($tenants as $tenant) {
            $currentPlanId = $tenant->plan_id !== null ? (int) $tenant->plan_id : null;
            if ($currentPlanId !== null && in_array($currentPlanId, $validPlanIds, true)) {
                continue;
            }

            $legacyPlan = strtolower(trim((string) ($tenant->subscription_plan ?? '')));
            $mappedPlanId = match ($legacyPlan) {
                'enterprise', 'premium' => $enterpriseId,
                'growth', 'pro', 'standard' => $growthId,
                default => $starterId,
            };

            DB::table('tenants')
                ->where('id', $tenant->id)
                ->update(['plan_id' => $mappedPlanId]);
        }

        if (!$this->hasForeignKey('tenants', 'tenants_plan_id_foreign')) {
            Schema::table('tenants', function (Blueprint $table): void {
                $table->foreign('plan_id', 'tenants_plan_id_foreign')
                    ->references('id')
                    ->on('subscription_plans')
                    ->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tenants')) {
            if ($this->hasForeignKey('tenants', 'tenants_plan_id_foreign')) {
                Schema::table('tenants', function (Blueprint $table): void {
                    $table->dropForeign('tenants_plan_id_foreign');
                });
            }

            if (Schema::hasColumn('tenants', 'domain_verified_at')) {
                Schema::table('tenants', function (Blueprint $table): void {
                    $table->dropColumn('domain_verified_at');
                });
            }
        }

        if (Schema::hasTable('subscription_plans')) {
            if ($this->hasIndex('subscription_plans', 'subscription_plans_slug_unique')) {
                Schema::table('subscription_plans', function (Blueprint $table): void {
                    $table->dropUnique('subscription_plans_slug_unique');
                });
            }

            $columns = array_values(array_filter([
                'slug',
                'description',
                'currency',
                'trial_days',
                'max_products',
                'max_warehouses',
                'max_devices',
                'sort_order',
            ], fn (string $column): bool => Schema::hasColumn('subscription_plans', $column)));

            if (!empty($columns)) {
                Schema::table('subscription_plans', function (Blueprint $table) use ($columns): void {
                    $table->dropColumn($columns);
                });
            }
        }
    }

    private function hasIndex(string $table, string $indexName): bool
    {
        $driver = DB::getDriverName();
        if ($driver === 'pgsql') {
            return DB::table('pg_indexes')
                ->where('tablename', $table)
                ->where('indexname', $indexName)
                ->exists();
        }
        if ($driver === 'sqlite') {
            $indexes = DB::select("PRAGMA index_list('{$table}')");
            foreach ($indexes as $index) {
                if (($index->name ?? null) === $indexName) {
                    return true;
                }
            }

            return false;
        }

        return false;
    }

    private function hasForeignKey(string $table, string $constraintName): bool
    {
        $driver = DB::getDriverName();
        if ($driver === 'pgsql') {
            return DB::table('information_schema.table_constraints')
                ->where('table_name', $table)
                ->where('constraint_name', $constraintName)
                ->where('constraint_type', 'FOREIGN KEY')
                ->exists();
        }
        if ($driver === 'sqlite') {
            $foreignKeys = DB::select("PRAGMA foreign_key_list('{$table}')");
            foreach ($foreignKeys as $foreignKey) {
                if (($foreignKey->from ?? null) === 'plan_id') {
                    return true;
                }
            }

            return false;
        }

        return false;
    }
};

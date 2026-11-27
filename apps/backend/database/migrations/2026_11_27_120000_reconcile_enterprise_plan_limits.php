<?php

declare(strict_types=1);

use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const LIMIT_COLUMNS = [
        'max_employees',
        'max_branches',
        'max_products',
        'max_warehouses',
        'max_invoices',
        'max_devices',
    ];

    public function up(): void
    {
        if (!Schema::hasTable('subscription_plans')) {
            return;
        }

        (new SubscriptionPlanSeeder())->run();

        $growth = DB::table('subscription_plans')->where('slug', 'growth')->first();
        $enterprise = DB::table('subscription_plans')->where('slug', 'enterprise')->first();

        if (!$growth || !$enterprise) {
            return;
        }

        $updates = [];

        foreach (self::LIMIT_COLUMNS as $column) {
            $growthVal = $growth->{$column} ?? null;
            $enterpriseVal = $enterprise->{$column} ?? null;

            // null = unlimited on enterprise tier is always acceptable
            if ($enterpriseVal === null) {
                continue;
            }

            if ($growthVal === null) {
                // Growth unlimited but enterprise capped — lift enterprise to at least a high tier default
                $updates[$column] = max((int) $enterpriseVal, 100000);
                continue;
            }

            if ((int) $enterpriseVal < (int) $growthVal) {
                $updates[$column] = (int) $growthVal;
            }
        }

        if (!empty($updates)) {
            DB::table('subscription_plans')->where('id', $enterprise->id)->update($updates);
        }
    }

    public function down(): void
    {
        // Data reconciliation only — no destructive rollback.
    }
};
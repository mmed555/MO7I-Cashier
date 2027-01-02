<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public $withinTransaction = false;

    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table): void {
            if (! Schema::hasColumn('tenants', 'last_paid_period_end')) {
                $table->timestampTz('last_paid_period_end')->nullable();
            }
            if (! Schema::hasColumn('tenants', 'billing_period')) {
                $table->string('billing_period', 16)->nullable();
            }
            if (! Schema::hasColumn('tenants', 'suspended_reason')) {
                $table->string('suspended_reason', 64)->nullable();
            }
            if (! Schema::hasColumn('tenants', 'last_fulfilled_checkout_at')) {
                $table->timestampTz('last_fulfilled_checkout_at')->nullable();
            }
            if (! Schema::hasColumn('tenants', 'last_stripe_sub_event_at')) {
                $table->timestampTz('last_stripe_sub_event_at')->nullable();
            }
        });

        // Backfill last_paid_period_end from MAX(period_end) of paid invoices;
        // fallback to subscription_expires_at EXCLUDING trialing tenants with zero paid invoices.
        if (Schema::hasTable('platform_invoices')) {
            DB::statement("
                UPDATE tenants
                SET last_paid_period_end = (
                    SELECT MAX(period_end)
                    FROM platform_invoices
                    WHERE platform_invoices.tenant_id = tenants.id
                      AND platform_invoices.status = 'paid'
                      AND platform_invoices.period_end IS NOT NULL
                )
                WHERE last_paid_period_end IS NULL
            ");
        }

        if (Schema::hasColumn('tenants', 'subscription_expires_at') && Schema::hasColumn('tenants', 'subscription_status')) {
            DB::statement("
                UPDATE tenants
                SET last_paid_period_end = subscription_expires_at
                WHERE last_paid_period_end IS NULL
                  AND subscription_expires_at IS NOT NULL
                  AND subscription_status <> 'trialing'
            ");
        }

        $driver = DB::getDriverName();
        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_billing_period_check');
            DB::statement("ALTER TABLE tenants ADD CONSTRAINT tenants_billing_period_check CHECK (billing_period IS NULL OR billing_period IN ('monthly', 'yearly'))");

            if (Schema::hasColumn('tenants', 'stripe_subscription_id')) {
                DB::statement('CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS tenants_stripe_sub_unique ON tenants (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL');
            }
            if (Schema::hasColumn('tenants', 'paymob_order_id')) {
                DB::statement('CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS tenants_paymob_order_unique ON tenants (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            }
        } else {
            if (Schema::hasColumn('tenants', 'stripe_subscription_id')) {
                DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS tenants_stripe_sub_unique ON tenants (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL');
            }
            if (Schema::hasColumn('tenants', 'paymob_order_id')) {
                DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS tenants_paymob_order_unique ON tenants (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            }
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS tenants_stripe_sub_unique');
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS tenants_paymob_order_unique');
            DB::statement('ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_billing_period_check');
        } else {
            DB::statement('DROP INDEX IF EXISTS tenants_stripe_sub_unique');
            DB::statement('DROP INDEX IF EXISTS tenants_paymob_order_unique');
        }

        Schema::table('tenants', function (Blueprint $table): void {
            $columns = array_filter([
                'last_paid_period_end',
                'billing_period',
                'suspended_reason',
                'last_fulfilled_checkout_at',
                'last_stripe_sub_event_at',
            ], static fn (string $col): bool => Schema::hasColumn('tenants', $col));

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};

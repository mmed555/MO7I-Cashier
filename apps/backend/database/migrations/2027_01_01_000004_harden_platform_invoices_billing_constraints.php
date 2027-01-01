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
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE platform_invoices ALTER COLUMN amount TYPE NUMERIC(12,3)');
            if (Schema::hasTable('subscription_plans')) {
                if (Schema::hasColumn('subscription_plans', 'monthly_price')) {
                    DB::statement('ALTER TABLE subscription_plans ALTER COLUMN monthly_price TYPE NUMERIC(12,3)');
                }
                if (Schema::hasColumn('subscription_plans', 'yearly_price')) {
                    DB::statement('ALTER TABLE subscription_plans ALTER COLUMN yearly_price TYPE NUMERIC(12,3)');
                }
            }
            DB::statement('CREATE SEQUENCE IF NOT EXISTS platform_invoice_number_seq START WITH 1 INCREMENT BY 1');
        }

        Schema::table('platform_invoices', function (Blueprint $table): void {
            if (! Schema::hasColumn('platform_invoices', 'pending_checkout_id')) {
                $table->foreignId('pending_checkout_id')->nullable()->constrained('pending_platform_checkouts')->nullOnDelete();
            }
            if (! Schema::hasColumn('platform_invoices', 'amount_cents')) {
                $table->bigInteger('amount_cents')->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'refunded_amount_cents')) {
                $table->bigInteger('refunded_amount_cents')->default(0);
            }
            if (! Schema::hasColumn('platform_invoices', 'refund_source')) {
                $table->string('refund_source', 32)->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'has_open_dispute')) {
                $table->boolean('has_open_dispute')->default(false);
            }
            if (! Schema::hasColumn('platform_invoices', 'open_dispute_id')) {
                $table->string('open_dispute_id', 128)->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'stripe_payment_intent_id')) {
                $table->string('stripe_payment_intent_id', 128)->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'stripe_charge_id')) {
                $table->string('stripe_charge_id', 128)->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'paymob_order_id')) {
                $table->string('paymob_order_id', 64)->nullable();
            }
            if (! Schema::hasColumn('platform_invoices', 'paymob_transaction_id')) {
                $table->string('paymob_transaction_id', 64)->nullable();
            }
        });

        // Normalize empty external_reference to NULL and lowercase gateway before unique index.
        DB::table('platform_invoices')
            ->whereRaw("TRIM(COALESCE(external_reference, '')) = ''")
            ->whereNotNull('external_reference')
            ->update(['external_reference' => null]);

        if (Schema::hasColumn('platform_invoices', 'gateway')) {
            DB::statement("UPDATE platform_invoices SET gateway = LOWER(TRIM(gateway)) WHERE gateway IS NOT NULL");
        }

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE platform_invoices DROP CONSTRAINT IF EXISTS platform_invoices_refunded_non_negative_check');
            DB::statement('ALTER TABLE platform_invoices ADD CONSTRAINT platform_invoices_refunded_non_negative_check CHECK (refunded_amount_cents >= 0)');
            DB::statement('ALTER TABLE platform_invoices DROP CONSTRAINT IF EXISTS platform_invoices_refund_source_check');
            DB::statement("ALTER TABLE platform_invoices ADD CONSTRAINT platform_invoices_refund_source_check CHECK (refund_source IS NULL OR refund_source IN ('stripe_refund', 'paymob_refund', 'dispute_lost'))");

            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_external_reference_index');
            DB::statement('CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS platform_invoices_gateway_ext_ref_unique ON platform_invoices (gateway, external_reference) WHERE external_reference IS NOT NULL');
            DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_invoices_stripe_pi_idx ON platform_invoices (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL');
            DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_invoices_stripe_ch_idx ON platform_invoices (stripe_charge_id) WHERE stripe_charge_id IS NOT NULL');
            DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_invoices_paymob_order_idx ON platform_invoices (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_invoices_paymob_txn_idx ON platform_invoices (paymob_transaction_id) WHERE paymob_transaction_id IS NOT NULL');
        } else {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS platform_invoices_gateway_ext_ref_unique ON platform_invoices (gateway, external_reference) WHERE external_reference IS NOT NULL');
            DB::statement('CREATE INDEX IF NOT EXISTS platform_invoices_stripe_pi_idx ON platform_invoices (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL');
            DB::statement('CREATE INDEX IF NOT EXISTS platform_invoices_stripe_ch_idx ON platform_invoices (stripe_charge_id) WHERE stripe_charge_id IS NOT NULL');
            DB::statement('CREATE INDEX IF NOT EXISTS platform_invoices_paymob_order_idx ON platform_invoices (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            DB::statement('CREATE INDEX IF NOT EXISTS platform_invoices_paymob_txn_idx ON platform_invoices (paymob_transaction_id) WHERE paymob_transaction_id IS NOT NULL');
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_gateway_ext_ref_unique');
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_stripe_pi_idx');
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_stripe_ch_idx');
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_paymob_order_idx');
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS platform_invoices_paymob_txn_idx');
            DB::statement('ALTER TABLE platform_invoices DROP CONSTRAINT IF EXISTS platform_invoices_refunded_non_negative_check');
            DB::statement('ALTER TABLE platform_invoices DROP CONSTRAINT IF EXISTS platform_invoices_refund_source_check');
            DB::statement('DROP SEQUENCE IF EXISTS platform_invoice_number_seq');
        } else {
            DB::statement('DROP INDEX IF EXISTS platform_invoices_gateway_ext_ref_unique');
            DB::statement('DROP INDEX IF EXISTS platform_invoices_stripe_pi_idx');
            DB::statement('DROP INDEX IF EXISTS platform_invoices_stripe_ch_idx');
            DB::statement('DROP INDEX IF EXISTS platform_invoices_paymob_order_idx');
            DB::statement('DROP INDEX IF EXISTS platform_invoices_paymob_txn_idx');
        }

        Schema::table('platform_invoices', function (Blueprint $table): void {
            if (Schema::hasColumn('platform_invoices', 'pending_checkout_id')) {
                $table->dropConstrainedForeignId('pending_checkout_id');
            }
            $columns = array_filter([
                'amount_cents',
                'refunded_amount_cents',
                'refund_source',
                'has_open_dispute',
                'open_dispute_id',
                'stripe_payment_intent_id',
                'stripe_charge_id',
                'paymob_order_id',
                'paymob_transaction_id',
            ], static fn (string $col): bool => Schema::hasColumn('platform_invoices', $col));

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};

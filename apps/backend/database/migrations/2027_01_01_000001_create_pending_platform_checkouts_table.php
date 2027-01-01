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
        Schema::create('pending_platform_checkouts', function (Blueprint $table): void {
            $table->id();
            $table->string('checkout_reference', 64)->unique();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->restrictOnDelete();
            $table->foreignId('plan_id')->constrained('subscription_plans')->restrictOnDelete();
            $table->foreignId('superseded_by_checkout_id')->nullable()->constrained('pending_platform_checkouts')->nullOnDelete();
            $table->string('purpose', 32); // onboarding | upgrade | renewal
            $table->string('gateway', 16); // stripe | paymob
            $table->string('gateway_checkout_id', 191)->nullable();
            $table->string('paymob_order_id', 64)->nullable();
            $table->string('stripe_subscription_id', 128)->nullable();
            $table->string('billing_period', 16); // monthly | yearly
            $table->bigInteger('expected_amount_cents');
            $table->string('expected_currency', 3);
            $table->string('status', 32)->default('initiated');
            $table->string('owner_email_lower', 255)->nullable();
            $table->string('store_slug_lower', 128)->nullable();
            $table->json('onboarding_payload')->nullable();
            $table->timestampTz('pii_redacted_at')->nullable();
            $table->timestampTz('expires_at');
            $table->timestampTz('consumed_at')->nullable();
            $table->timestampsTz();

            $table->index(['tenant_id', 'status'], 'pending_checkouts_tenant_status_idx');
            $table->index(['status', 'expires_at'], 'pending_checkouts_status_expires_idx');
        });

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement("
                ALTER TABLE pending_platform_checkouts
                ADD CONSTRAINT pending_checkouts_purpose_check
                    CHECK (purpose IN ('onboarding', 'upgrade', 'renewal')),
                ADD CONSTRAINT pending_checkouts_gateway_check
                    CHECK (gateway IN ('stripe', 'paymob')),
                ADD CONSTRAINT pending_checkouts_billing_period_check
                    CHECK (billing_period IN ('monthly', 'yearly')),
                ADD CONSTRAINT pending_checkouts_amount_positive_check
                    CHECK (expected_amount_cents > 0),
                ADD CONSTRAINT pending_checkouts_status_check
                    CHECK (status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment', 'fulfilled', 'expired', 'cancelled', 'failed', 'needs_reconciliation')),
                ADD CONSTRAINT pending_checkouts_tenant_purpose_pii_check
                    CHECK (
                        (purpose = 'onboarding' AND tenant_id IS NULL AND (
                            (pii_redacted_at IS NULL AND onboarding_payload IS NOT NULL AND owner_email_lower IS NOT NULL AND store_slug_lower IS NOT NULL)
                            OR (pii_redacted_at IS NOT NULL AND status IN ('expired', 'cancelled', 'failed', 'fulfilled') AND onboarding_payload IS NULL AND owner_email_lower IS NULL AND store_slug_lower IS NULL)
                        ))
                        OR (purpose IN ('upgrade', 'renewal') AND tenant_id IS NOT NULL)
                    )
            ");

            DB::statement('CREATE UNIQUE INDEX pending_checkouts_gateway_checkout_unique ON pending_platform_checkouts (gateway, gateway_checkout_id) WHERE gateway_checkout_id IS NOT NULL');
            DB::statement('CREATE UNIQUE INDEX pending_checkouts_paymob_order_unique ON pending_platform_checkouts (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_tenant_purpose_unique ON pending_platform_checkouts (tenant_id, purpose) WHERE tenant_id IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_owner_email_unique ON pending_platform_checkouts (owner_email_lower) WHERE purpose = 'onboarding' AND owner_email_lower IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_store_slug_unique ON pending_platform_checkouts (store_slug_lower) WHERE purpose = 'onboarding' AND store_slug_lower IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
        } else {
            DB::statement('CREATE UNIQUE INDEX pending_checkouts_gateway_checkout_unique ON pending_platform_checkouts (gateway, gateway_checkout_id) WHERE gateway_checkout_id IS NOT NULL');
            DB::statement('CREATE UNIQUE INDEX pending_checkouts_paymob_order_unique ON pending_platform_checkouts (paymob_order_id) WHERE paymob_order_id IS NOT NULL');
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_tenant_purpose_unique ON pending_platform_checkouts (tenant_id, purpose) WHERE tenant_id IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_owner_email_unique ON pending_platform_checkouts (owner_email_lower) WHERE purpose = 'onboarding' AND owner_email_lower IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
            DB::statement("CREATE UNIQUE INDEX pending_checkouts_active_store_slug_unique ON pending_platform_checkouts (store_slug_lower) WHERE purpose = 'onboarding' AND store_slug_lower IS NOT NULL AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment')");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('pending_platform_checkouts');
    }
};

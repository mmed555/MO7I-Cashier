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
        Schema::create('processed_webhook_events', function (Blueprint $table): void {
            $table->id();
            $table->string('gateway', 16); // stripe | paymob
            $table->string('provider_event_id', 191);
            $table->string('event_type', 100);
            $table->string('provider_object_id', 191)->nullable();
            $table->string('business_key', 255)->nullable();
            $table->boolean('signature_verified')->default(false);
            $table->string('status', 32)->default('received');
            $table->string('reason_code', 64)->nullable();
            $table->char('payload_sha256', 64);
            $table->timestampTz('provider_created_at')->nullable();
            $table->timestampTz('period_end_at')->nullable();
            $table->integer('attempt_count')->default(1);
            $table->text('last_error')->nullable();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('checkout_id')->nullable()->constrained('pending_platform_checkouts')->nullOnDelete();
            $table->foreignId('platform_invoice_id')->nullable()->constrained('platform_invoices')->nullOnDelete();
            $table->timestampTz('processed_at')->nullable();
            $table->timestampsTz();

            $table->unique(['gateway', 'provider_event_id'], 'processed_webhooks_gateway_event_unique');
            $table->index(['status', 'created_at'], 'processed_webhooks_status_created_idx');
            $table->index(['gateway', 'provider_object_id'], 'processed_webhooks_obj_idx');
        });

        DB::statement('CREATE UNIQUE INDEX processed_webhooks_gateway_bkey_unique ON processed_webhook_events (gateway, business_key) WHERE business_key IS NOT NULL');

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("
                ALTER TABLE processed_webhook_events
                ADD CONSTRAINT processed_webhooks_gateway_check
                    CHECK (gateway IN ('stripe', 'paymob')),
                ADD CONSTRAINT processed_webhooks_status_check
                    CHECK (status IN ('received', 'processing', 'processed', 'duplicate', 'ignored', 'rejected', 'failed', 'needs_reconciliation')),
                ADD CONSTRAINT processed_webhooks_attempt_count_check
                    CHECK (attempt_count >= 1)
            ");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('processed_webhook_events');
    }
};

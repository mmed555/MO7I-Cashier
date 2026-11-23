<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for offline sync and client UUID idempotency.
     */
    public function up(): void
    {
        Schema::table('sales_invoices', function (Blueprint $table) {
            if (!Schema::hasColumn('sales_invoices', 'client_uuid')) {
                $table->uuid('client_uuid')->nullable()->unique()->after('id');
            }
            if (!Schema::hasColumn('sales_invoices', 'terminal_id')) {
                $table->string('terminal_id')->nullable()->after('device_name');
            }
            if (!Schema::hasColumn('sales_invoices', 'is_offline_sale')) {
                $table->boolean('is_offline_sale')->default(false)->after('status');
            }
            if (!Schema::hasColumn('sales_invoices', 'synced_at')) {
                $table->timestamp('synced_at')->nullable()->after('updated_at');
            }
        });

        Schema::create('sync_event_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id');
            $table->string('terminal_id');
            $table->uuid('event_id')->unique();
            $table->string('event_type');
            $table->json('payload');
            $table->enum('status', ['processed', 'duplicate', 'failed'])->default('processed');
            $table->text('error_message')->nullable();
            $table->timestamp('synced_at')->useCurrent();
            $table->timestamps();

            $table->index(['tenant_id', 'terminal_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sync_event_logs');

        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->dropColumn(['client_uuid', 'terminal_id', 'is_offline_sale', 'synced_at']);
        });
    }
};

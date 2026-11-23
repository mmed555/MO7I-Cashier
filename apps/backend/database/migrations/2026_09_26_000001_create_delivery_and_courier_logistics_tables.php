<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for Delivery Agents & Courier Logistics (Module 11).
     */
    public function up(): void
    {
        // 1. Delivery Agents Table (دليل وسجل مناديب وسائقي التوصيل)
        Schema::create('delivery_agents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->string('name', 150);
            $table->string('phone', 50);
            $table->string('vehicle_type', 50)->default('motorcycle'); // motorcycle, car, bicycle, van
            $table->string('plate_number', 50)->nullable();
            $table->decimal('commission_rate', 8, 2)->default(0.00); // عمولة أو مكافأة التوصيل
            $table->string('status', 30)->default('available'); // available, on_delivery, busy, offline
            $table->decimal('current_cash_balance', 12, 2)->default(0.00); // رصيد العهدة النقدية المحصلة ولم تسلم للخزينة
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'phone']);
            $table->index(['tenant_id', 'employee_id']);
        });

        // 2. Delivery Orders Table (أوامر التوصيل والتوجيه الميداني)
        Schema::create('delivery_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('delivery_order_number', 50);
            $table->foreignId('invoice_id')->constrained('sales_invoices')->cascadeOnDelete();
            $table->foreignId('delivery_agent_id')->nullable()->constrained('delivery_agents')->nullOnDelete();
            $table->string('customer_name', 150)->nullable();
            $table->string('customer_phone', 50)->nullable();
            $table->text('customer_address')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('order_amount', 12, 2)->default(0.00);
            $table->decimal('delivery_fee', 10, 2)->default(0.00);
            $table->decimal('total_to_collect', 12, 2)->default(0.00);
            $table->decimal('cod_collected', 12, 2)->default(0.00);
            $table->string('status', 30)->default('pending'); // pending, dispatched, in_transit, delivered, failed, returned, cancelled
            $table->timestamp('dispatched_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('returned_at')->nullable();
            $table->text('failure_reason')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'delivery_agent_id']);
            $table->index(['tenant_id', 'invoice_id']);
            $table->unique(['tenant_id', 'delivery_order_number']);
        });

        // 3. Courier Cash Settlements Table (تسويات عهد النقدية المحصلة مع الخزينة)
        Schema::create('courier_settlements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('settlement_number', 50);
            $table->foreignId('delivery_agent_id')->constrained('delivery_agents')->cascadeOnDelete();
            $table->foreignId('safe_id')->constrained('safes')->cascadeOnDelete();
            $table->decimal('amount', 12, 2);
            $table->decimal('agent_balance_before', 12, 2)->default(0.00);
            $table->decimal('agent_balance_after', 12, 2)->default(0.00);
            $table->decimal('safe_balance_before', 12, 2)->default(0.00);
            $table->decimal('safe_balance_after', 12, 2)->default(0.00);
            $table->date('settlement_date');
            $table->text('notes')->nullable();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'delivery_agent_id']);
            $table->index(['tenant_id', 'safe_id']);
            $table->index(['tenant_id', 'settlement_date']);
            $table->unique(['tenant_id', 'settlement_number']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('courier_settlements');
        Schema::dropIfExists('delivery_orders');
        Schema::dropIfExists('delivery_agents');
    }
};

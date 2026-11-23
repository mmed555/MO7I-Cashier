<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for the Kitchen Display System (KDS - Ticket 14).
     */
    public function up(): void
    {
        // 1. Kitchen Orders (طلبات المطبخ وشاشة الـ KDS)
        Schema::create('kitchen_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
            $table->string('order_number')->index();
            $table->string('order_type')->default('dine_in'); // dine_in, takeaway, delivery
            $table->string('table_number')->nullable();
            $table->integer('guest_count')->default(1);
            $table->string('waiter_name')->nullable();
            $table->string('cashier_name')->nullable();
            $table->enum('status', ['pending', 'preparing', 'ready', 'served', 'cancelled'])->default('pending')->index();
            $table->enum('priority', ['normal', 'urgent', 'vip'])->default('normal');
            $table->string('station')->default('kitchen'); // kitchen, grill, beverages, bakery, all
            $table->integer('target_prep_minutes')->default(15);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ready_at')->nullable();
            $table->timestamp('served_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 2. Kitchen Order Items (بنود وأصناف طلب المطبخ)
        Schema::create('kitchen_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('kitchen_order_id')->constrained('kitchen_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('item_name');
            $table->decimal('quantity', 10, 2)->default(1.00);
            $table->string('station')->default('kitchen');
            $table->json('modifiers')->nullable(); // e.g. ["بدون بصل", "صوص حار إضافي", "استواء كامل"]
            $table->text('notes')->nullable();
            $table->enum('status', ['pending', 'preparing', 'ready', 'cancelled'])->default('pending')->index();
            $table->timestamp('ready_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('kitchen_order_items');
        Schema::dropIfExists('kitchen_orders');
    }
};

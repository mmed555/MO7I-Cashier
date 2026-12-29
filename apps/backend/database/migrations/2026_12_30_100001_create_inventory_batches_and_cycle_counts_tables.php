<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('product_batches')) {
            Schema::create('product_batches', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->unsignedBigInteger('warehouse_id')->index();
                $table->unsignedBigInteger('product_id')->index();
                $table->string('batch_number', 80)->index();
                $table->date('manufacture_date')->nullable();
                $table->date('expiry_date')->nullable()->index();
                $table->decimal('quantity', 12, 2)->default(0);
                $table->decimal('remaining_quantity', 12, 2)->default(0);
                $table->decimal('unit_cost', 12, 2)->default(0);
                $table->string('supplier_name', 160)->nullable();
                $table->string('status', 32)->default('active')->index();
                $table->text('notes')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamps();

                $table->unique(
                    ['tenant_id', 'warehouse_id', 'product_id', 'batch_number'],
                    'product_batches_tenant_wh_prod_lot_unique'
                );

                $table->foreign('warehouse_id')
                    ->references('id')
                    ->on('warehouses')
                    ->onDelete('cascade');

                $table->foreign('product_id')
                    ->references('id')
                    ->on('products')
                    ->onDelete('cascade');
            });
        }

        if (!Schema::hasTable('cycle_count_schedules')) {
            Schema::create('cycle_count_schedules', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->string('schedule_code', 64)->index();
                $table->unsignedBigInteger('warehouse_id')->index();
                $table->string('name', 180);
                $table->string('abc_class', 8)->default('ALL');
                $table->string('scope', 32)->default('abc');
                $table->string('scope_value', 160)->nullable();
                $table->unsignedInteger('frequency_days')->default(30);
                $table->timestamp('last_run_at')->nullable();
                $table->timestamp('next_due_at')->nullable()->index();
                $table->unsignedBigInteger('last_audit_id')->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->boolean('auto_blind')->default(false);
                $table->text('notes')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamps();

                $table->foreign('warehouse_id')
                    ->references('id')
                    ->on('warehouses')
                    ->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('cycle_count_schedules');
        Schema::dropIfExists('product_batches');
    }
};

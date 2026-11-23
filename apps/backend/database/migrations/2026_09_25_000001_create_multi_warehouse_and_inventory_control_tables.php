<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for Ticket 8: Multi-Warehouse Management & Inventory Control Core.
     */
    public function up(): void
    {
        // 1. Warehouses (المخازن ومستودعات الفروع)
        if (!Schema::hasTable('warehouses')) {
            Schema::create('warehouses', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('code')->index();
                $table->string('name');
                $table->string('address')->nullable();
                $table->string('phone')->nullable();
                $table->foreignId('keeper_id')->nullable()->constrained('users')->nullOnDelete();
                $table->unsignedBigInteger('branch_id')->nullable();
                $table->enum('status', ['active', 'suspended', 'archived'])->default('active');
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        // 2. Warehouse Stock Balances (أرصدة المخزون بالمخازن)
        if (!Schema::hasTable('warehouse_inventory')) {
            Schema::create('warehouse_inventory', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('quantity', 12, 2)->default(0.00);
                $table->decimal('reserved_quantity', 12, 2)->default(0.00);
                $table->string('location_bin')->nullable();
                $table->timestamps();

                $table->unique(['warehouse_id', 'product_id'], 'wh_inv_wh_prod_unique');
            });
        }

        // 3. Stock Transactions Ledger (سجل حركة المخزون)
        if (!Schema::hasTable('stock_transactions')) {
            Schema::create('stock_transactions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->enum('type', ['in', 'out', 'adjust']);
                $table->decimal('quantity', 12, 2);
                $table->decimal('balance_after', 12, 2);
                $table->string('reference_type')->nullable(); // warehouse_transfer, stock_audit, damaged_goods, manual_adjustment
                $table->unsignedBigInteger('reference_id')->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['warehouse_id', 'product_id']);
                $table->index(['reference_type', 'reference_id']);
            });
        }

        // 4. Inter-Warehouse Transfers (التحويلات بين المخازن)
        if (!Schema::hasTable('warehouse_transfers')) {
            Schema::create('warehouse_transfers', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('transfer_number')->index();
                $table->foreignId('from_warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->foreignId('to_warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->enum('status', ['pending', 'approved', 'received', 'rejected'])->default('pending');
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('approved_at')->nullable();
                $table->timestamp('received_at')->nullable();
                $table->timestamps();
            });
        }

        // 5. Transfer Items (بنود التحويلات المخزنية)
        if (!Schema::hasTable('warehouse_transfer_items')) {
            Schema::create('warehouse_transfer_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('warehouse_transfer_id')->constrained('warehouse_transfers')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('quantity', 12, 2);
                $table->decimal('received_quantity', 12, 2)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        // 6. Stock Audits (الجرد الفعلي والمطابقة)
        if (!Schema::hasTable('stock_audits')) {
            Schema::create('stock_audits', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('audit_number')->index();
                $table->foreignId('warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->enum('type', ['blind', 'guided'])->default('guided');
                $table->enum('status', ['draft', 'in_progress', 'completed', 'cancelled'])->default('draft');
                $table->integer('counted_items')->default(0);
                $table->decimal('total_variance', 12, 2)->default(0.00);
                $table->text('notes')->nullable();
                $table->foreignId('auditor_id')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('completed_at')->nullable();
                $table->timestamps();
            });
        }

        // 7. Stock Audit Items (بنود الجرد الفعلي)
        if (!Schema::hasTable('stock_audit_items')) {
            Schema::create('stock_audit_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('stock_audit_id')->constrained('stock_audits')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('system_quantity', 12, 2)->default(0.00);
                $table->decimal('counted_quantity', 12, 2)->default(0.00);
                $table->decimal('variance', 12, 2)->default(0.00);
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        // 8. Damaged & Expired Goods (التالف والمنتهي الصلاحية والهوالك)
        if (!Schema::hasTable('damaged_goods')) {
            Schema::create('damaged_goods', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('tracking_number')->index();
                $table->foreignId('warehouse_id')->constrained('warehouses')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('quantity', 12, 2);
                $table->decimal('cost_value', 12, 2)->default(0.00);
                $table->decimal('total_cost', 12, 2)->default(0.00);
                $table->enum('reason', ['damaged', 'expired', 'lost', 'other'])->default('damaged');
                $table->enum('disposal_status', ['pending', 'disposed', 'repaired', 'written_off'])->default('disposed');
                $table->text('notes')->nullable();
                $table->string('image_url')->nullable();
                $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('disposed_at')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('damaged_goods');
        Schema::dropIfExists('stock_audit_items');
        Schema::dropIfExists('stock_audits');
        Schema::dropIfExists('warehouse_transfer_items');
        Schema::dropIfExists('warehouse_transfers');
        Schema::dropIfExists('stock_transactions');
        Schema::dropIfExists('warehouse_inventory');
        Schema::dropIfExists('warehouses');
    }
};

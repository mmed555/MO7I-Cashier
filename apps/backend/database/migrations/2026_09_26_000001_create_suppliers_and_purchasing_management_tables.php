<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Suppliers Directory (دليل وسجل الموردين والشركات)
        if (!Schema::hasTable('suppliers')) {
            Schema::create('suppliers', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('code', 50);
                $table->string('name');
                $table->string('phone', 50)->nullable();
                $table->string('address', 500)->nullable();
                $table->string('tax_number', 50)->nullable();
                $table->decimal('opening_balance', 14, 2)->default(0.00);
                $table->string('balance_type', 20)->default('credit');
                $table->decimal('current_balance', 14, 2)->default(0.00);
                $table->text('notes')->nullable();
                $table->string('status', 20)->default('active');
                $table->timestamps();
                $table->softDeletes();

                $table->index(['tenant_id', 'code']);
                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'current_balance']);
            });
        }

        // 2. Purchase Invoices (فواتير المشتريات الواردة)
        if (!Schema::hasTable('purchase_invoices')) {
            Schema::create('purchase_invoices', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('invoice_number', 50);
                $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
                $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
                $table->foreignId('safe_id')->nullable()->constrained('safes')->nullOnDelete();
                $table->date('invoice_date');
                $table->decimal('subtotal', 14, 2)->default(0.00);
                $table->decimal('discount_amount', 14, 2)->default(0.00);
                $table->decimal('tax_amount', 14, 2)->default(0.00);
                $table->decimal('shipping_cost', 14, 2)->default(0.00);
                $table->decimal('total_amount', 14, 2)->default(0.00);
                $table->decimal('paid_amount', 14, 2)->default(0.00);
                $table->decimal('remaining_amount', 14, 2)->default(0.00);
                $table->string('payment_status', 20)->default('credit');
                $table->string('payment_method', 50)->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['tenant_id', 'invoice_number']);
                $table->index(['tenant_id', 'supplier_id']);
                $table->index(['tenant_id', 'warehouse_id']);
                $table->index(['tenant_id', 'invoice_date']);
            });
        }

        // 3. Purchase Invoice Items (بنود فواتير المشتريات)
        if (!Schema::hasTable('purchase_invoice_items')) {
            Schema::create('purchase_invoice_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('purchase_invoice_id')->constrained('purchase_invoices')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
                $table->string('unit_name', 50)->default('قطعة');
                $table->decimal('unit_factor', 10, 4)->default(1.0000);
                $table->decimal('quantity', 12, 2);
                $table->decimal('unit_price', 14, 2);
                $table->decimal('subtotal', 14, 2);
                $table->string('batch_number', 100)->nullable();
                $table->date('expiry_date')->nullable();
                $table->decimal('landed_cost', 14, 2)->default(0.00);
                $table->timestamps();

                $table->index(['purchase_invoice_id']);
                $table->index(['product_id']);
            });
        }

        // 4. Purchase Returns (مرتجعات المشتريات)
        if (!Schema::hasTable('purchase_returns')) {
            Schema::create('purchase_returns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('return_number', 50);
                $table->foreignId('purchase_invoice_id')->nullable()->constrained('purchase_invoices')->nullOnDelete();
                $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
                $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
                $table->foreignId('safe_id')->nullable()->constrained('safes')->nullOnDelete();
                $table->date('return_date');
                $table->decimal('total_amount', 14, 2)->default(0.00);
                $table->string('refund_method', 30)->default('credit_balance');
                $table->string('refund_status', 20)->default('completed');
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['tenant_id', 'return_number']);
                $table->index(['tenant_id', 'supplier_id']);
                $table->index(['tenant_id', 'warehouse_id']);
            });
        }

        // 5. Purchase Return Items (بنود مرتجعات المشتريات)
        if (!Schema::hasTable('purchase_return_items')) {
            Schema::create('purchase_return_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('purchase_return_id')->constrained('purchase_returns')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
                $table->string('unit_name', 50)->default('قطعة');
                $table->decimal('unit_factor', 10, 4)->default(1.0000);
                $table->decimal('quantity', 12, 2);
                $table->decimal('unit_price', 14, 2);
                $table->decimal('subtotal', 14, 2);
                $table->string('batch_number', 100)->nullable();
                $table->timestamps();

                $table->index(['purchase_return_id']);
                $table->index(['product_id']);
            });
        }

        // 6. Supplier Payments Disbursement (سندات صرف دفعات الموردين من الخزائن)
        if (!Schema::hasTable('supplier_payments')) {
            Schema::create('supplier_payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
                $table->string('payment_number', 50);
                $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
                $table->foreignId('safe_id')->constrained('safes')->restrictOnDelete();
                $table->decimal('amount', 14, 2);
                $table->string('payment_method', 30)->default('cash');
                $table->date('payment_date');
                $table->string('reference_number', 100)->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['tenant_id', 'payment_number']);
                $table->index(['tenant_id', 'supplier_id']);
                $table->index(['tenant_id', 'safe_id']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('supplier_payments');
        Schema::dropIfExists('purchase_return_items');
        Schema::dropIfExists('purchase_returns');
        Schema::dropIfExists('purchase_invoice_items');
        Schema::dropIfExists('purchase_invoices');
        Schema::dropIfExists('suppliers');
    }
};

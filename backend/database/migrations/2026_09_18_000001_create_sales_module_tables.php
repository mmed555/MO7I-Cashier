<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for the complete Sales Module (Module 02).
     */
    public function up(): void
    {
        // 1. Cashier Shifts (الورديات)
        Schema::create('cashier_shifts', function (Blueprint $table) {
            $table->id();
            $table->string('shift_number')->unique();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cashier_name')->default('كاشير رئيسي');
            $table->string('branch_name')->default('الفرع الرئيسي - النرجس');
            $table->decimal('opening_balance', 12, 2)->default(0.00); // رصيد افتتاحي
            $table->decimal('closing_balance', 12, 2)->nullable();
            $table->decimal('actual_cash_counted', 12, 2)->nullable();
            $table->decimal('cash_variance', 12, 2)->nullable(); // عجز أو زيادة
            $table->enum('status', ['active', 'closed', 'audited'])->default('active');
            $table->timestamp('opened_at')->useCurrent();
            $table->timestamp('closed_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 2. Sales Invoices (فواتير المبيعات)
        Schema::create('sales_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('invoice_no')->unique();
            $table->string('invoice_type')->default('pos_quick'); // pos_quick, standard, delivery, takeaway, quotation
            $table->enum('status', ['completed', 'draft', 'suspended', 'partially_returned', 'fully_returned', 'voided'])->default('completed');
            $table->string('source')->default('POS'); // POS, Website, Mobile App, Call Center
            $table->string('payment_method')->default('cash'); // cash, card, mixed, credit, vodafone_cash, instapay, points
            
            // Relations & Metadata
            $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
            $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('client_name')->default('عميل نقدي يومي');
            $table->string('client_phone')->nullable();
            $table->string('branch_name')->default('الفرع الرئيسي');
            $table->string('warehouse_name')->default('المخزن الرئيسي');
            $table->string('delivery_driver_name')->nullable();
            $table->string('device_name')->default('POS-Terminal-01');

            // Financial Calculations
            $table->decimal('subtotal', 12, 2)->default(0.00);
            $table->decimal('discount_amount', 12, 2)->default(0.00);
            $table->decimal('tax_amount', 12, 2)->default(0.00);
            $table->decimal('delivery_fee', 12, 2)->default(0.00);
            $table->decimal('total_net', 12, 2)->default(0.00);
            $table->decimal('paid_amount', 12, 2)->default(0.00);
            $table->decimal('remaining_amount', 12, 2)->default(0.00);
            $table->decimal('change_amount', 12, 2)->default(0.00);
            $table->decimal('total_cost', 12, 2)->default(0.00);
            $table->decimal('total_profit', 12, 2)->default(0.00);
            
            $table->integer('print_count')->default(1);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 3. Sales Invoice Items (أصناف وبنود فاتورة المبيعات)
        Schema::create('sales_invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_id')->constrained('sales_invoices')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_name');
            $table->string('sku')->nullable();
            $table->string('barcode')->nullable();
            $table->string('unit_name')->default('قطعة');
            $table->decimal('conversion_factor', 8, 3)->default(1.000);
            $table->decimal('quantity', 10, 3)->default(1.000);
            $table->decimal('unit_price', 10, 2)->default(0.00);
            $table->decimal('cost_price', 10, 2)->default(0.00);
            $table->decimal('discount_amount', 10, 2)->default(0.00);
            $table->decimal('tax_amount', 10, 2)->default(0.00);
            $table->decimal('total_price', 12, 2)->default(0.00);
            $table->decimal('profit_amount', 12, 2)->default(0.00);
            $table->decimal('returned_quantity', 10, 3)->default(0.000);
            $table->string('warehouse_name')->default('المخزن الرئيسي');
            $table->timestamps();
        });

        // 4. Suspended / Held Invoices (الفواتير المعلقة)
        Schema::create('suspended_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('hold_ref_number')->unique();
            $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
            $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('client_name')->default('عميل يومي');
            $table->string('reference_note')->nullable(); // اسم العميل، رقم الطاولة، رقم مؤقت
            $table->decimal('total_amount', 12, 2)->default(0.00);
            $table->integer('items_count')->default(0);
            $table->json('items_payload'); // Complete items state
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });

        // 5. Sales Returns Invoices (فواتير مرتجعات المبيعات)
        Schema::create('sales_returns_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('return_no')->unique();
            $table->foreignId('original_invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
            $table->string('original_invoice_no')->nullable();
            $table->foreignId('shift_id')->nullable()->constrained('cashier_shifts')->nullOnDelete();
            $table->foreignId('cashier_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('client_name')->default('عميل نقدي');
            $table->enum('refund_method', ['cash', 'card', 'client_credit', 'voucher'])->default('cash');
            $table->decimal('subtotal', 12, 2)->default(0.00);
            $table->decimal('discount_reverted', 12, 2)->default(0.00);
            $table->decimal('tax_reverted', 12, 2)->default(0.00);
            $table->decimal('net_refund', 12, 2)->default(0.00);
            $table->string('reason')->nullable();
            $table->string('warehouse_name')->default('المخزن الرئيسي');
            $table->timestamps();
        });

        // 6. Sales Return Items (أصناف المرتجع)
        Schema::create('sales_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('return_invoice_id')->constrained('sales_returns_invoices')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_name');
            $table->string('unit_name')->default('قطعة');
            $table->decimal('quantity', 10, 3)->default(1.000);
            $table->decimal('unit_price', 10, 2)->default(0.00);
            $table->decimal('refund_amount', 12, 2)->default(0.00);
            $table->string('condition')->default('good'); // good, damaged
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales_return_items');
        Schema::dropIfExists('sales_returns_invoices');
        Schema::dropIfExists('suspended_invoices');
        Schema::dropIfExists('sales_invoice_items');
        Schema::dropIfExists('sales_invoices');
        Schema::dropIfExists('cashier_shifts');
    }
};

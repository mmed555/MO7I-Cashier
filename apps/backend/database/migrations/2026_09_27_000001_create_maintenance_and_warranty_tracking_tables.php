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
        // 1. Warranty Policies
        if (!Schema::hasTable('warranty_policies')) {
            Schema::create('warranty_policies', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('name');
                $table->string('code')->nullable();
                $table->integer('duration_days')->default(30);
                $table->string('coverage_type')->default('full'); // full, parts_only, labor_only
                $table->text('terms_conditions')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'is_active']);
                $table->index(['tenant_id', 'code']);
            });
        }

        // 2. Maintenance Tickets & Device Intake
        if (!Schema::hasTable('maintenance_tickets')) {
            Schema::create('maintenance_tickets', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('ticket_number'); // Format: MT-YYYYMMDD-XXXX
                $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
                $table->string('customer_name');
                $table->string('customer_phone');
                $table->string('customer_email')->nullable();
                $table->string('device_type')->default('smartphone'); // smartphone, tablet, laptop, desktop, printer, pos_terminal, appliance, other
                $table->string('brand');
                $table->string('model');
                $table->string('serial_number')->nullable(); // Serial or IMEI
                $table->string('color')->nullable();
                $table->string('passcode')->nullable(); // Screen lock PIN/pattern for technician testing
                $table->json('accessories_received')->nullable(); // JSON array of accessories
                $table->text('physical_condition_notes')->nullable();
                $table->text('reported_fault'); // Customer's defect description
                $table->text('diagnosis_notes')->nullable(); // Technician inspection findings
                $table->unsignedBigInteger('technician_id')->nullable();
                $table->string('technician_name')->nullable();
                // Workflow: received -> diagnosing -> quoted -> approved -> in_progress -> ready_for_pickup -> delivered -> unrepairable / cancelled
                $table->string('status')->default('received');
                $table->string('priority')->default('normal'); // low, normal, high, urgent
                $table->decimal('cost_estimate', 12, 2)->default(0.00);
                $table->decimal('labor_cost', 12, 2)->default(0.00);
                $table->decimal('parts_cost', 12, 2)->default(0.00);
                $table->decimal('total_price', 12, 2)->default(0.00);
                $table->decimal('paid_amount', 12, 2)->default(0.00);
                $table->string('payment_status')->default('unpaid'); // unpaid, partial, paid
                $table->integer('warranty_duration_days')->default(0);
                $table->dateTime('warranty_expires_at')->nullable();
                $table->dateTime('completed_at')->nullable();
                $table->dateTime('delivered_at')->nullable();
                $table->text('pickup_signature')->nullable();
                $table->text('notes')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'ticket_number']);
                $table->index(['tenant_id', 'serial_number']);
                $table->index(['tenant_id', 'customer_phone']);
                $table->index(['tenant_id', 'customer_id']);
                $table->index(['tenant_id', 'technician_id']);
            });
        }

        // 3. Maintenance Parts Used & Inventory Deduction
        if (!Schema::hasTable('maintenance_parts_used')) {
            Schema::create('maintenance_parts_used', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('maintenance_ticket_id')->constrained('maintenance_tickets')->cascadeOnDelete();
                $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
                $table->foreignId('warehouse_id')->nullable()->constrained('warehouses')->nullOnDelete();
                $table->string('part_name');
                $table->string('part_number')->nullable();
                $table->decimal('quantity', 12, 2)->default(1.00);
                $table->decimal('unit_cost', 12, 2)->default(0.00);
                $table->decimal('unit_price', 12, 2)->default(0.00);
                $table->decimal('subtotal_cost', 12, 2)->default(0.00);
                $table->decimal('subtotal_price', 12, 2)->default(0.00);
                $table->boolean('is_stock_deducted')->default(false);
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'maintenance_ticket_id']);
                $table->index(['tenant_id', 'product_id']);
                $table->index(['tenant_id', 'warehouse_id']);
            });
        }

        // 4. Product Warranties
        if (!Schema::hasTable('product_warranties')) {
            Schema::create('product_warranties', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('warranty_policy_id')->nullable()->constrained('warranty_policies')->nullOnDelete();
                $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
                $table->string('product_name')->nullable();
                $table->string('serial_number'); // Serial, IMEI, or unique device barcode
                $table->string('invoice_barcode')->nullable();
                $table->foreignId('sales_invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
                $table->foreignId('maintenance_ticket_id')->nullable()->constrained('maintenance_tickets')->nullOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
                $table->string('customer_name')->nullable();
                $table->string('customer_phone')->nullable();
                $table->date('start_date');
                $table->date('end_date');
                $table->string('status')->default('active'); // active, expired, voided, claimed
                $table->integer('claims_count')->default(0);
                $table->text('terms')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'serial_number']);
                $table->index(['tenant_id', 'invoice_barcode']);
                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'customer_id']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_warranties');
        Schema::dropIfExists('maintenance_parts_used');
        Schema::dropIfExists('maintenance_tickets');
        Schema::dropIfExists('warranty_policies');
    }
};

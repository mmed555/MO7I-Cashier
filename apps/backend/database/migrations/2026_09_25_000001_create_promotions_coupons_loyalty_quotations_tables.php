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
        // Add tenant_id to customers table if not exists for multi-tenant isolation
        if (Schema::hasTable('customers') && !Schema::hasColumn('customers', 'tenant_id')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->foreignId('tenant_id')->nullable()->after('id')->constrained('tenants')->cascadeOnDelete();
                $table->index('tenant_id');
            });
        }

        // Add tenant_id and customer_id to sales_invoices table if not exists
        if (Schema::hasTable('sales_invoices')) {
            Schema::table('sales_invoices', function (Blueprint $table) {
                if (!Schema::hasColumn('sales_invoices', 'tenant_id')) {
                    $table->foreignId('tenant_id')->nullable()->after('id')->constrained('tenants')->cascadeOnDelete();
                    $table->index('tenant_id');
                }
                if (!Schema::hasColumn('sales_invoices', 'customer_id')) {
                    $table->foreignId('customer_id')->nullable()->after('cashier_id')->constrained('customers')->nullOnDelete();
                    $table->index('customer_id');
                }
            });
        }

        // 1. Promotional Rules Engine
        if (!Schema::hasTable('promotions')) {
            Schema::create('promotions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('name');
                $table->string('type'); // 'percentage', 'fixed_amount', 'bogo', 'bundle'
                $table->json('rules_payload')->nullable();
                $table->dateTime('start_date')->nullable();
                $table->dateTime('end_date')->nullable();
                $table->decimal('min_purchase_amount', 12, 2)->default(0.00);
                $table->boolean('is_active')->default(true);
                $table->integer('priority')->default(0);
                $table->text('description')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'is_active']);
                $table->index(['tenant_id', 'type']);
            });
        }

        // 2. Discount Coupons System
        if (!Schema::hasTable('coupons')) {
            Schema::create('coupons', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('code');
                $table->string('discount_type'); // 'percentage', 'fixed'
                $table->decimal('discount_value', 12, 2);
                $table->decimal('min_spend', 12, 2)->default(0.00);
                $table->decimal('max_discount', 12, 2)->nullable();
                $table->integer('usage_limit')->nullable();
                $table->integer('times_used')->default(0);
                $table->dateTime('expires_at')->nullable();
                $table->boolean('is_active')->default(true);
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'code']);
                $table->index(['tenant_id', 'is_active']);
            });
        }

        // 3. Customer Loyalty Points Ledger
        if (!Schema::hasTable('loyalty_points')) {
            Schema::create('loyalty_points', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
                $table->foreignId('sales_invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
                $table->string('type'); // 'earn', 'redeem', 'adjust'
                $table->integer('points_earned')->default(0);
                $table->integer('points_redeemed')->default(0);
                $table->integer('balance_after')->default(0);
                $table->decimal('amount_spent', 12, 2)->nullable();
                $table->decimal('discount_received', 12, 2)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'customer_id']);
                $table->index(['tenant_id', 'sales_invoice_id']);
            });
        }

        // 4. Formal Price Quotations
        if (!Schema::hasTable('price_quotations')) {
            Schema::create('price_quotations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->string('quote_number');
                $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
                $table->string('customer_name')->nullable();
                $table->string('customer_phone')->nullable();
                $table->date('issue_date')->nullable();
                $table->date('valid_until')->nullable();
                $table->decimal('subtotal', 12, 2)->default(0.00);
                $table->decimal('discount_amount', 12, 2)->default(0.00);
                $table->decimal('tax_amount', 12, 2)->default(0.00);
                $table->decimal('total_amount', 12, 2)->default(0.00);
                $table->string('status')->default('draft'); // 'draft', 'sent', 'accepted', 'rejected', 'converted'
                $table->foreignId('converted_sales_invoice_id')->nullable()->constrained('sales_invoices')->nullOnDelete();
                $table->text('notes')->nullable();
                $table->text('terms_conditions')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['tenant_id', 'quote_number']);
                $table->index(['tenant_id', 'status']);
                $table->index(['tenant_id', 'customer_id']);
            });
        }

        // 5. Price Quotation Items
        if (!Schema::hasTable('price_quotation_items')) {
            Schema::create('price_quotation_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('price_quotation_id')->constrained('price_quotations')->cascadeOnDelete();
                $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
                $table->string('product_name');
                $table->string('unit_name')->nullable();
                $table->decimal('quantity', 12, 2)->default(1.00);
                $table->decimal('unit_price', 12, 2)->default(0.00);
                $table->decimal('discount_rate', 5, 2)->default(0.00);
                $table->decimal('discount_amount', 12, 2)->default(0.00);
                $table->decimal('tax_rate', 5, 2)->default(0.00);
                $table->decimal('tax_amount', 12, 2)->default(0.00);
                $table->decimal('subtotal', 12, 2)->default(0.00);
                $table->decimal('total_amount', 12, 2)->default(0.00);
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['price_quotation_id', 'product_id']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('price_quotation_items');
        Schema::dropIfExists('price_quotations');
        Schema::dropIfExists('loyalty_points');
        Schema::dropIfExists('coupons');
        Schema::dropIfExists('promotions');

        if (Schema::hasTable('customers') && Schema::hasColumn('customers', 'tenant_id')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->dropConstrainedForeignId('tenant_id');
            });
        }
    }
};

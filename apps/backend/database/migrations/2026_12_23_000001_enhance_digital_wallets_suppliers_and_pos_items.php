<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Link digital wallets to suppliers, add wallet top-up invoices,
     * and allow digital services inside POS sales invoices.
     */
    public function up(): void
    {
        if (Schema::hasTable('digital_wallets') && !Schema::hasColumn('digital_wallets', 'supplier_id')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                $table->foreignId('supplier_id')
                    ->nullable()
                    ->after('tenant_id')
                    ->constrained('suppliers')
                    ->nullOnDelete();
            });
        }

        if (!Schema::hasTable('digital_wallet_topups')) {
            Schema::create('digital_wallet_topups', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
                $table->string('invoice_number', 64)->index();
                $table->foreignId('wallet_id')->constrained('digital_wallets')->cascadeOnDelete();
                $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
                $table->foreignId('safe_id')->nullable()->constrained('safes')->nullOnDelete();
                $table->date('invoice_date');
                $table->decimal('amount', 12, 2); // الرصيد المشحون فعلياً داخل المحفظة
                $table->decimal('commission_discount', 12, 2)->default(0.00); // خصم أو عمولة المورد على الشحنة
                $table->decimal('net_cost', 12, 2); // صافي المستحق للمورد (amount - commission_discount)
                $table->decimal('paid_amount', 12, 2)->default(0.00); // المسدد نقداً / من الخزينة
                $table->decimal('remaining_amount', 12, 2)->default(0.00); // المتبقي آجل على حساب المورد
                $table->string('payment_status', 20)->default('paid')->index(); // paid, partial, credit
                $table->string('payment_method', 30)->default('cash'); // cash, bank_transfer, card, check, credit
                $table->string('reference_number', 100)->nullable();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('sales_invoice_items')) {
            Schema::table('sales_invoice_items', function (Blueprint $table) {
                if (!Schema::hasColumn('sales_invoice_items', 'item_type')) {
                    $table->string('item_type', 30)->default('product')->after('product_id');
                }
                if (!Schema::hasColumn('sales_invoice_items', 'digital_service_id')) {
                    $table->foreignId('digital_service_id')
                        ->nullable()
                        ->after('item_type')
                        ->constrained('digital_services')
                        ->nullOnDelete();
                }
                if (!Schema::hasColumn('sales_invoice_items', 'digital_service_transaction_id')) {
                    $table->foreignId('digital_service_transaction_id')
                        ->nullable()
                        ->after('digital_service_id')
                        ->constrained('digital_service_transactions')
                        ->nullOnDelete();
                }
                if (!Schema::hasColumn('sales_invoice_items', 'customer_identifier')) {
                    $table->string('customer_identifier', 100)->nullable()->after('barcode');
                }
                if (!Schema::hasColumn('sales_invoice_items', 'service_amount')) {
                    $table->decimal('service_amount', 12, 2)->nullable()->after('customer_identifier');
                }
                if (!Schema::hasColumn('sales_invoice_items', 'service_fee')) {
                    $table->decimal('service_fee', 12, 2)->nullable()->after('service_amount');
                }
            });
        }

        if (Schema::hasTable('digital_service_transactions')) {
            Schema::table('digital_service_transactions', function (Blueprint $table) {
                if (!Schema::hasColumn('digital_service_transactions', 'sales_invoice_id')) {
                    $table->foreignId('sales_invoice_id')
                        ->nullable()
                        ->after('shift_id')
                        ->constrained('sales_invoices')
                        ->nullOnDelete();
                }
                if (!Schema::hasColumn('digital_service_transactions', 'sales_invoice_item_id')) {
                    $table->foreignId('sales_invoice_item_id')
                        ->nullable()
                        ->after('sales_invoice_id')
                        ->constrained('sales_invoice_items')
                        ->nullOnDelete();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('digital_service_transactions')) {
            Schema::table('digital_service_transactions', function (Blueprint $table) {
                if (Schema::hasColumn('digital_service_transactions', 'sales_invoice_item_id')) {
                    $table->dropConstrainedForeignId('sales_invoice_item_id');
                }
                if (Schema::hasColumn('digital_service_transactions', 'sales_invoice_id')) {
                    $table->dropConstrainedForeignId('sales_invoice_id');
                }
            });
        }

        if (Schema::hasTable('sales_invoice_items')) {
            Schema::table('sales_invoice_items', function (Blueprint $table) {
                if (Schema::hasColumn('sales_invoice_items', 'digital_service_transaction_id')) {
                    $table->dropConstrainedForeignId('digital_service_transaction_id');
                }
                if (Schema::hasColumn('sales_invoice_items', 'digital_service_id')) {
                    $table->dropConstrainedForeignId('digital_service_id');
                }
                foreach (['service_fee', 'service_amount', 'customer_identifier', 'item_type'] as $col) {
                    if (Schema::hasColumn('sales_invoice_items', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('digital_wallet_topups');

        if (Schema::hasTable('digital_wallets') && Schema::hasColumn('digital_wallets', 'supplier_id')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                $table->dropConstrainedForeignId('supplier_id');
            });
        }
    }
};

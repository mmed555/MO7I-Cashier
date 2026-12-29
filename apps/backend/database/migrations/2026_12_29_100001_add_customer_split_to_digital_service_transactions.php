<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Allow e-wallet receive ('in') transactions to be split between
     * physical cash paid out from the drawer and credit applied to a customer account.
     */
    public function up(): void
    {
        if (!Schema::hasTable('digital_service_transactions')) {
            return;
        }

        Schema::table('digital_service_transactions', function (Blueprint $table) {
            if (!Schema::hasColumn('digital_service_transactions', 'customer_id')) {
                $table->foreignId('customer_id')
                    ->nullable()
                    ->after('safe_id')
                    ->constrained('customers')
                    ->nullOnDelete();
            }

            if (!Schema::hasColumn('digital_service_transactions', 'customer_credit_amount')) {
                $table->decimal('customer_credit_amount', 12, 2)
                    ->default(0.00)
                    ->after('customer_charged');
            }
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('digital_service_transactions')) {
            return;
        }

        Schema::table('digital_service_transactions', function (Blueprint $table) {
            if (Schema::hasColumn('digital_service_transactions', 'customer_id')) {
                $table->dropConstrainedForeignId('customer_id');
            }

            if (Schema::hasColumn('digital_service_transactions', 'customer_credit_amount')) {
                $table->dropColumn('customer_credit_amount');
            }
        });
    }
};

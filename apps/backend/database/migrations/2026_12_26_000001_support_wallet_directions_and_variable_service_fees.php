<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Separate payment machines (variable bills & fixed recharge cards)
     * from two-way e-wallets (receive/send treasuries with per-direction fees),
     * and link direct digital transactions to safes & directions.
     */
    public function up(): void
    {
        if (Schema::hasTable('digital_wallets')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                if (!Schema::hasColumn('digital_wallets', 'wallet_type')) {
                    $table->string('wallet_type', 20)->default('machine')->after('provider_code');
                }
                if (!Schema::hasColumn('digital_wallets', 'receive_fee_type')) {
                    $table->string('receive_fee_type', 20)->default('percentage')->after('alert_threshold');
                }
                if (!Schema::hasColumn('digital_wallets', 'receive_fee_rate')) {
                    $table->decimal('receive_fee_rate', 8, 2)->default(0.00)->after('receive_fee_type');
                }
                if (!Schema::hasColumn('digital_wallets', 'send_fee_type')) {
                    $table->string('send_fee_type', 20)->default('percentage')->after('receive_fee_rate');
                }
                if (!Schema::hasColumn('digital_wallets', 'send_fee_rate')) {
                    $table->decimal('send_fee_rate', 8, 2)->default(0.00)->after('send_fee_type');
                }
            });
        }

        if (Schema::hasTable('digital_services')) {
            Schema::table('digital_services', function (Blueprint $table) {
                if (!Schema::hasColumn('digital_services', 'service_mode')) {
                    $table->string('service_mode', 30)->default('airtime')->after('category');
                }
                if (!Schema::hasColumn('digital_services', 'allow_variable_fee')) {
                    $table->boolean('allow_variable_fee')->default(false)->after('customer_fee');
                }
            });
        }

        if (Schema::hasTable('digital_service_transactions')) {
            Schema::table('digital_service_transactions', function (Blueprint $table) {
                if (!Schema::hasColumn('digital_service_transactions', 'direction')) {
                    $table->string('direction', 20)->default('out')->after('wallet_id');
                }
                if (!Schema::hasColumn('digital_service_transactions', 'safe_id')) {
                    $table->foreignId('safe_id')
                        ->nullable()
                        ->after('direction')
                        ->constrained('safes')
                        ->nullOnDelete();
                }
                if (!Schema::hasColumn('digital_service_transactions', 'customer_fee')) {
                    $table->decimal('customer_fee', 12, 2)->default(0.00)->after('service_amount');
                }
            });

            // Allow direct e-wallet send/receive transfers without requiring a catalog service
            Schema::table('digital_service_transactions', function (Blueprint $table) {
                $table->unsignedBigInteger('service_id')->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('digital_service_transactions')) {
            Schema::table('digital_service_transactions', function (Blueprint $table) {
                if (Schema::hasColumn('digital_service_transactions', 'safe_id')) {
                    $table->dropConstrainedForeignId('safe_id');
                }
                foreach (['customer_fee', 'direction'] as $col) {
                    if (Schema::hasColumn('digital_service_transactions', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('digital_services')) {
            Schema::table('digital_services', function (Blueprint $table) {
                foreach (['allow_variable_fee', 'service_mode'] as $col) {
                    if (Schema::hasColumn('digital_services', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('digital_wallets')) {
            Schema::table('digital_wallets', function (Blueprint $table) {
                foreach (['send_fee_rate', 'send_fee_type', 'receive_fee_rate', 'receive_fee_type', 'wallet_type'] as $col) {
                    if (Schema::hasColumn('digital_wallets', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};

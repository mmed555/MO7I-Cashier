<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('digital_services')) {
            return;
        }

        Schema::table('digital_services', function (Blueprint $table) {
            if (!Schema::hasColumn('digital_services', 'fee_mode')) {
                // exclusive: customer pays wallet_cost + profit (e.g. internet bill 437 + 8 = 445)
                // inclusive: customer pays total & profit is inside it (e.g. electricity card 100, wallet 95.2, profit 4.8)
                $table->string('fee_mode', 20)->default('exclusive')->after('service_mode');
            }
            if (!Schema::hasColumn('digital_services', 'card_presets')) {
                // Structured recharge card catalog: [{ label, customer_price, wallet_cost, profit }]
                $table->json('card_presets')->nullable()->after('fixed_amounts');
            }
        });

        // Allow a service/card catalog item to be shared across all payment machines
        Schema::table('digital_services', function (Blueprint $table) {
            $table->unsignedBigInteger('wallet_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('digital_services')) {
            return;
        }

        Schema::table('digital_services', function (Blueprint $table) {
            foreach (['card_presets', 'fee_mode'] as $col) {
                if (Schema::hasColumn('digital_services', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};

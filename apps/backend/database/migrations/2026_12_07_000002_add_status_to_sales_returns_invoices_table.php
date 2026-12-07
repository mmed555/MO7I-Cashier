<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('sales_returns_invoices') && !Schema::hasColumn('sales_returns_invoices', 'status')) {
            Schema::table('sales_returns_invoices', function (Blueprint $table) {
                $table->string('status', 32)->default('completed')->after('refund_method');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('sales_returns_invoices') && Schema::hasColumn('sales_returns_invoices', 'status')) {
            Schema::table('sales_returns_invoices', function (Blueprint $table) {
                $table->dropColumn('status');
            });
        }
    }
};

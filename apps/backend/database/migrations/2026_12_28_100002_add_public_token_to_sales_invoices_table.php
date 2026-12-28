<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('sales_invoices') || Schema::hasColumn('sales_invoices', 'public_token')) {
            return;
        }

        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->string('public_token', 64)->nullable()->unique();
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('sales_invoices') || !Schema::hasColumn('sales_invoices', 'public_token')) {
            return;
        }

        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->dropUnique(['public_token']);
            $table->dropColumn('public_token');
        });
    }
};

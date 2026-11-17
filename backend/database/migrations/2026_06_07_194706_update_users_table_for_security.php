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
        Schema::table('users', function (Blueprint $table) {
            $table->string('pin_code')->nullable();
            $table->string('whatsapp_number')->unique()->nullable();
            $table->boolean('is_active')->default(false);
            $table->boolean('two_factor_enabled')->default(false);
            $table->enum('two_factor_type', ['none', 'email', 'whatsapp', 'both'])->default('none');
            $table->string('user_type')->default('tenant_user'); // super_admin or tenant_user
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        //
    }
};

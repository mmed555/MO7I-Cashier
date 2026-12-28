<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tenant_store_profiles')) {
            return;
        }

        Schema::create('tenant_store_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->unique()->constrained('tenants')->cascadeOnDelete();
            $table->string('store_name_en', 255)->nullable();
            $table->string('tagline', 255)->nullable();
            $table->text('about_us')->nullable();
            $table->string('primary_color', 20)->default('#0F4C3A');
            $table->string('secondary_color', 20)->default('#F6C667');
            $table->json('logos_json')->nullable();
            $table->json('contact_json')->nullable();
            $table->json('policies_json')->nullable();
            $table->json('invoice_prefs_json')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tenant_store_profiles');
    }
};

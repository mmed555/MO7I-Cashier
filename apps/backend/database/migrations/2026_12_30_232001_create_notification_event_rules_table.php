<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('notification_event_rules')) {
            Schema::create('notification_event_rules', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->string('event_code', 80)->index();
                $table->boolean('is_active')->default(true);
                $table->boolean('in_app_enabled')->default(true);
                $table->boolean('device_enabled')->default(true);
                $table->boolean('whatsapp_enabled')->default(false);
                $table->string('severity', 24)->nullable(); // null = event default
                $table->string('title_template', 190)->nullable();
                $table->text('body_template')->nullable();
                $table->text('whatsapp_template')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'event_code'], 'notif_event_rules_tenant_code_unique');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_event_rules');
    }
};

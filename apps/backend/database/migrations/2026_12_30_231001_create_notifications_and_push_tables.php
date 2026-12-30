<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('app_notifications')) {
            Schema::create('app_notifications', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('type', 64)->index();
                $table->string('severity', 24)->default('info'); // info | warning | critical
                $table->string('title', 190);
                $table->text('body');
                $table->string('href', 255)->nullable();
                $table->string('dedupe_key', 160)->nullable();
                $table->json('meta')->nullable();
                $table->timestamp('read_at')->nullable()->index();
                $table->timestamps();

                $table->index(['tenant_id', 'user_id', 'read_at'], 'app_notif_tenant_user_read_idx');
                $table->unique(['tenant_id', 'user_id', 'dedupe_key'], 'app_notif_tenant_user_dedupe_unique');
            });
        }

        if (!Schema::hasTable('push_subscriptions')) {
            Schema::create('push_subscriptions', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->unsignedBigInteger('user_id')->index();
                $table->text('endpoint');
                $table->char('endpoint_hash', 64)->unique();
                $table->text('p256dh')->nullable();
                $table->text('auth')->nullable();
                $table->string('device_label', 120)->nullable();
                $table->string('user_agent', 255)->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->timestamp('last_used_at')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'user_id', 'is_active'], 'push_sub_tenant_user_active_idx');
            });
        }

        if (!Schema::hasTable('notification_preferences')) {
            Schema::create('notification_preferences', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->unsignedBigInteger('user_id')->unique();
                $table->boolean('in_app_enabled')->default(true);
                $table->boolean('device_enabled')->default(true);
                $table->boolean('sound_enabled')->default(true);
                $table->json('alert_types')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_preferences');
        Schema::dropIfExists('push_subscriptions');
        Schema::dropIfExists('app_notifications');
    }
};

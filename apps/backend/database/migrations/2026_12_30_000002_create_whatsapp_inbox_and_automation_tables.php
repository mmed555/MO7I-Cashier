<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('whatsapp_conversations')) {
            Schema::create('whatsapp_conversations', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->index();
                $table->unsignedBigInteger('session_id')->nullable()->index();
                $table->unsignedBigInteger('customer_id')->nullable()->index();
                $table->string('contact_phone', 32);
                $table->string('contact_name', 150)->nullable();
                $table->string('last_message_preview', 255)->nullable();
                $table->timestamp('last_message_at')->nullable()->index();
                $table->unsignedInteger('unread_count')->default(0);
                $table->string('status', 20)->default('open')->index(); // open, resolved, bot
                $table->boolean('ai_auto_reply_enabled')->default(false);
                $table->timestamps();

                $table->unique(['tenant_id', 'contact_phone']);
                $table->foreign('session_id')->references('id')->on('whatsapp_sessions')->nullOnDelete();
                $table->foreign('customer_id')->references('id')->on('customers')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('whatsapp_messages')) {
            Schema::create('whatsapp_messages', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->index();
                $table->unsignedBigInteger('conversation_id')->index();
                $table->unsignedBigInteger('session_id')->nullable()->index();
                $table->string('direction', 16); // inbound, outbound
                $table->string('sender_type', 20)->default('customer'); // customer, staff, ai, system
                $table->string('external_message_id', 120)->nullable()->index();
                $table->text('body');
                $table->string('media_url', 2048)->nullable();
                $table->string('status', 20)->default('received'); // received, sent, delivered, read, failed
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->index(['conversation_id', 'created_at']);
                $table->foreign('conversation_id')->references('id')->on('whatsapp_conversations')->cascadeOnDelete();
                $table->foreign('session_id')->references('id')->on('whatsapp_sessions')->nullOnDelete();
            });
        }

        if (Schema::hasTable('tenants') && ! Schema::hasColumn('tenants', 'whatsapp_settings')) {
            Schema::table('tenants', function (Blueprint $table): void {
                $table->json('whatsapp_settings')->nullable()->after('media_search_settings');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_messages');
        Schema::dropIfExists('whatsapp_conversations');

        if (Schema::hasTable('tenants') && Schema::hasColumn('tenants', 'whatsapp_settings')) {
            Schema::table('tenants', function (Blueprint $table): void {
                $table->dropColumn('whatsapp_settings');
            });
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for WhatsApp Automation & Customer Engagement (Ticket 16).
     */
    public function up(): void
    {
        // 1. WhatsApp Sessions (جلسات ربط الواتساب وQR Pairing)
        Schema::create('whatsapp_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('session_name'); // e.g. "خدمة العملاء الرئيسية", "إشعارات الفواتير"
            $table->string('phone_number')->nullable();
            $table->enum('status', ['connected', 'connecting', 'disconnected', 'qr_ready'])->default('disconnected')->index();
            $table->text('qr_code')->nullable(); // QR code string / base64 for pairing
            $table->string('provider')->default('baileys'); // baileys, evolution, meta_cloud
            $table->string('webhook_url')->nullable();
            $table->integer('battery_level')->nullable();
            $table->boolean('is_default')->default(false);
            $table->timestamp('last_active_at')->nullable();
            $table->timestamps();
        });

        // 2. WhatsApp Message Templates (قوالب الرسائل الجاهزة والمتغيرات)
        Schema::create('whatsapp_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('name'); // e.g. "فاتورة مبيعات جديدة", "تذكير بسداد قسط", "عروض الجمعة البيضاء"
            $table->string('code')->index(); // invoice_receipt, payment_receipt, debt_reminder, order_ready, promotional_broadcast
            $table->string('category')->default('transactional'); // transactional, reminder, marketing, otp
            $table->text('message_body'); // Supports placeholders: {client_name}, {invoice_no}, {amount}, {date}, etc.
            $table->enum('media_type', ['none', 'pdf', 'image', 'document'])->default('none');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 3. WhatsApp Promotional Campaigns (حملات البث الجماعي والتسويق المقسم)
        Schema::create('whatsapp_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('session_id')->nullable()->constrained('whatsapp_sessions')->nullOnDelete();
            $table->foreignId('template_id')->nullable()->constrained('whatsapp_templates')->nullOnDelete();
            $table->string('name');
            $table->string('target_segment')->default('all'); // all, debtors, vip, inactive_30_days, wholesalers
            $table->text('message_body');
            $table->enum('status', ['draft', 'scheduled', 'running', 'completed', 'cancelled'])->default('draft')->index();
            $table->timestamp('scheduled_at')->nullable();
            $table->integer('total_recipients')->default(0);
            $table->integer('sent_count')->default(0);
            $table->integer('failed_count')->default(0);
            $table->integer('rate_limit_per_minute')->default(30); // Anti-ban rate limiting
            $table->timestamps();
        });

        // 4. WhatsApp Message Logs (سجل وتتبع تسليم الرسائل الفردية والجماعية)
        Schema::create('whatsapp_message_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('session_id')->nullable()->constrained('whatsapp_sessions')->nullOnDelete();
            $table->foreignId('campaign_id')->nullable()->constrained('whatsapp_campaigns')->nullOnDelete();
            $table->string('recipient_phone');
            $table->string('recipient_name')->nullable();
            $table->text('message_body');
            $table->string('media_url')->nullable();
            $table->string('message_type')->default('transactional'); // invoice, receipt, reminder, campaign, custom
            $table->enum('status', ['sent', 'delivered', 'read', 'failed'])->default('sent')->index();
            $table->string('external_message_id')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('whatsapp_message_logs');
        Schema::dropIfExists('whatsapp_campaigns');
        Schema::dropIfExists('whatsapp_templates');
        Schema::dropIfExists('whatsapp_sessions');
    }
};

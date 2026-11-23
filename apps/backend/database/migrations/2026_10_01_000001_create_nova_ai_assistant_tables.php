<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for Nova AI Assistant & Operational Automation (Ticket 19).
     */
    public function up(): void
    {
        // 1. Nova AI Conversation & Audit Logs (سجلات المحادثات والقرارات الذكية)
        Schema::create('nova_ai_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('session_id')->nullable()->index();
            $table->string('query_type')->default('chat')->index(); // chat, voice_command, replenishment, anomaly, ocr_scan
            $table->text('prompt');
            $table->text('response_text');
            $table->json('actions_triggered')->nullable(); // Executed/suggested UI or ERP actions
            $table->json('context_data')->nullable(); // Snapshot of referenced metrics, entities
            $table->integer('feedback_rating')->nullable(); // 1 for helpful, -1 for unhelpful
            $table->timestamps();
        });

        // 2. Nova Operational Rules & Automated Triggers (قواعد الأتمتة التشغيلية والإنذار المبكر)
        Schema::create('nova_operational_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('rule_code')->index(); // e.g. stock_critical_reorder, unusual_discount_alert, unclosed_shift_warning
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('trigger_type'); // stock_depletion, anomaly_detected, daily_forecast, cash_discrepancy
            $table->json('conditions')->nullable();
            $table->string('action_type')->default('notify'); // auto_po_draft, notify, alert_supervisor
            $table->json('action_payload')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_triggered_at')->nullable();
            $table->timestamps();
        });

        // 3. Nova OCR Scans & Smart Document Drafts (مسح فواتير الموردين بالكاميرا والـ OCR)
        Schema::create('nova_ocr_scans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('file_name')->nullable();
            $table->string('document_type')->default('supplier_invoice'); // supplier_invoice, receipt, barcode_batch
            $table->json('extracted_data'); // supplier_name, invoice_no, items[{name, matched_id, qty, price, total}], subtotal, tax, total
            $table->text('raw_text')->nullable();
            $table->decimal('confidence_score', 5, 2)->default(95.00);
            $table->enum('status', ['parsed', 'converted_to_invoice', 'rejected'])->default('parsed')->index();
            $table->foreignId('converted_purchase_invoice_id')->nullable()->constrained('purchase_invoices')->nullOnDelete();
            $table->timestamps();
        });

        // 4. Nova Predictive Replenishment Suggestions (مقترحات إعادة الطلب التنبؤية والتوريد الآلي)
        Schema::create('nova_replenishment_suggestions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->foreignId('warehouse_id')->nullable()->constrained('warehouses')->nullOnDelete();
            $table->decimal('current_stock', 15, 2)->default(0);
            $table->decimal('daily_burn_rate', 15, 2)->default(0); // Average sold per day
            $table->integer('days_until_depletion')->default(0); // Estimated days to zero stock
            $table->decimal('suggested_reorder_qty', 15, 2)->default(0);
            $table->decimal('estimated_cost', 15, 2)->default(0);
            $table->enum('urgency', ['critical', 'high', 'medium', 'low'])->default('medium')->index();
            $table->enum('status', ['pending', 'ordered', 'dismissed'])->default('pending')->index();
            $table->timestamp('generated_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('nova_replenishment_suggestions');
        Schema::dropIfExists('nova_ocr_scans');
        Schema::dropIfExists('nova_operational_rules');
        Schema::dropIfExists('nova_ai_logs');
    }
};

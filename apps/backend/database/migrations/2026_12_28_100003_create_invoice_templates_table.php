<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('invoice_templates')) {
            return;
        }

        Schema::create('invoice_templates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->cascadeOnDelete();
            $table->string('document_type', 40);
            $table->string('name', 120);
            $table->string('description', 255)->nullable();
            $table->string('paper_size', 16)->default('A4');
            $table->string('orientation', 16)->default('portrait');
            $table->string('layout_key', 40)->default('classic');
            $table->string('language_mode', 16)->default('ar');
            $table->json('config_json');
            $table->longText('custom_html')->nullable();
            $table->longText('custom_css')->nullable();
            $table->boolean('is_system_preset')->default(false);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'document_type', 'is_default'], 'inv_tpl_tenant_doc_default_idx');
            $table->index(['is_system_preset', 'document_type'], 'inv_tpl_preset_doc_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_templates');
    }
};

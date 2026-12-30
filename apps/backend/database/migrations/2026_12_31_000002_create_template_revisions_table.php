<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('template_revisions')) {
            Schema::create('template_revisions', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->nullable()->index();
                $table->unsignedBigInteger('branch_id')->nullable()->index();
                $table->string('template_type', 40)->index(); // notification_event | whatsapp_template | invoice_template
                $table->string('template_key', 120)->index(); // event_code | wa template id/code | invoice template id
                $table->unsignedInteger('version')->default(1);
                $table->json('snapshot_json');
                $table->string('change_summary', 255)->nullable();
                $table->unsignedBigInteger('created_by')->nullable()->index();
                $table->timestamps();

                $table->index(
                    ['tenant_id', 'template_type', 'template_key', 'version'],
                    'tpl_revisions_lookup_idx'
                );
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('template_revisions');
    }
};

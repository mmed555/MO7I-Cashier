<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('notification_event_rules')) {
            return;
        }

        Schema::table('notification_event_rules', function (Blueprint $table) {
            if (! Schema::hasColumn('notification_event_rules', 'branch_id')) {
                $table->unsignedBigInteger('branch_id')->nullable()->after('tenant_id')->index();
            }
            if (! Schema::hasColumn('notification_event_rules', 'whatsapp_attach_pdf')) {
                $table->boolean('whatsapp_attach_pdf')->default(false)->after('whatsapp_enabled');
            }
        });

        try {
            Schema::table('notification_event_rules', function (Blueprint $table) {
                $table->dropUnique('notif_event_rules_tenant_code_unique');
            });
        } catch (\Throwable) {
            // Index may already be replaced or absent in fresh test schemas.
        }

        try {
            Schema::table('notification_event_rules', function (Blueprint $table) {
                $table->unique(['tenant_id', 'branch_id', 'event_code'], 'notif_event_rules_tenant_branch_code_unique');
            });
        } catch (\Throwable) {
            // Ignore if already created.
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('notification_event_rules')) {
            return;
        }

        try {
            Schema::table('notification_event_rules', function (Blueprint $table) {
                $table->dropUnique('notif_event_rules_tenant_branch_code_unique');
            });
        } catch (\Throwable) {
            // Ignore if missing.
        }

        Schema::table('notification_event_rules', function (Blueprint $table) {
            if (Schema::hasColumn('notification_event_rules', 'whatsapp_attach_pdf')) {
                $table->dropColumn('whatsapp_attach_pdf');
            }
            if (Schema::hasColumn('notification_event_rules', 'branch_id')) {
                $table->dropColumn('branch_id');
            }
        });

        try {
            Schema::table('notification_event_rules', function (Blueprint $table) {
                $table->unique(['tenant_id', 'event_code'], 'notif_event_rules_tenant_code_unique');
            });
        } catch (\Throwable) {
            // Ignore if duplicate rows exist during rollback.
        }
    }
};

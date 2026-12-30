<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('whatsapp_message_logs')) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            $constraints = DB::select(
                "SELECT c.conname
                 FROM pg_constraint c
                 JOIN pg_class t ON c.conrelid = t.oid
                 WHERE t.relname = 'whatsapp_message_logs'
                   AND c.contype = 'c'
                   AND pg_get_constraintdef(c.oid) ILIKE '%status%'"
            );

            foreach ($constraints as $constraint) {
                $name = str_replace('"', '""', (string) $constraint->conname);
                DB::statement("ALTER TABLE whatsapp_message_logs DROP CONSTRAINT IF EXISTS \"{$name}\"");
            }

            DB::statement(
                "ALTER TABLE whatsapp_message_logs
                 ADD CONSTRAINT whatsapp_message_logs_status_check
                 CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed'))"
            );

            return;
        }

        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::statement(
                "ALTER TABLE whatsapp_message_logs
                 MODIFY COLUMN status ENUM('queued', 'sent', 'delivered', 'read', 'failed') NOT NULL DEFAULT 'sent'"
            );

            return;
        }

        if ($driver === 'sqlite') {
            Schema::table('whatsapp_message_logs', function (Blueprint $table): void {
                $table->string('status', 20)->default('sent')->change();
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('whatsapp_message_logs')) {
            return;
        }

        if (DB::table('whatsapp_message_logs')->where('status', 'queued')->exists()) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE whatsapp_message_logs DROP CONSTRAINT IF EXISTS whatsapp_message_logs_status_check');
            DB::statement(
                "ALTER TABLE whatsapp_message_logs
                 ADD CONSTRAINT whatsapp_message_logs_status_check
                 CHECK (status IN ('sent', 'delivered', 'read', 'failed'))"
            );

            return;
        }

        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::statement(
                "ALTER TABLE whatsapp_message_logs
                 MODIFY COLUMN status ENUM('sent', 'delivered', 'read', 'failed') NOT NULL DEFAULT 'sent'"
            );
        }
    }
};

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
        if (! Schema::hasTable('push_subscriptions')) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_hash_unique');
            DB::statement('DROP INDEX IF EXISTS push_subscriptions_endpoint_hash_unique');
            DB::statement('CREATE INDEX IF NOT EXISTS push_sub_endpoint_hash_idx ON push_subscriptions (endpoint_hash)');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS push_sub_tenant_user_endpoint_unique ON push_subscriptions (tenant_id, user_id, endpoint_hash)');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS push_sub_null_tenant_user_endpoint_unique ON push_subscriptions (user_id, endpoint_hash) WHERE tenant_id IS NULL');

            return;
        }

        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->dropUnique(['endpoint_hash']);
            $table->index('endpoint_hash', 'push_sub_endpoint_hash_idx');
            $table->unique(['tenant_id', 'user_id', 'endpoint_hash'], 'push_sub_tenant_user_endpoint_unique');
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('push_subscriptions')) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('DROP INDEX IF EXISTS push_sub_null_tenant_user_endpoint_unique');
            DB::statement('DROP INDEX IF EXISTS push_sub_tenant_user_endpoint_unique');
            DB::statement('DROP INDEX IF EXISTS push_sub_endpoint_hash_idx');
            DB::statement('DROP INDEX IF EXISTS push_subscriptions_endpoint_hash_unique');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_endpoint_hash_unique ON push_subscriptions (endpoint_hash)');

            return;
        }

        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->dropUnique('push_sub_tenant_user_endpoint_unique');
            $table->dropIndex('push_sub_endpoint_hash_idx');
            $table->unique('endpoint_hash', 'push_subscriptions_endpoint_hash_unique');
        });
    }
};

<?php

declare(strict_types=1);

use App\Services\EnsureTenantDefaultsService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (
            !Schema::hasTable('users')
            || !Schema::hasColumn('users', 'role_id')
            || !Schema::hasTable('roles')
            || !Schema::hasTable('tenants')
        ) {
            return;
        }

        $tenantIds = DB::table('users')
            ->whereIn('user_type', ['admin', 'owner'])
            ->whereNull('role_id')
            ->whereNotNull('tenant_id')
            ->distinct()
            ->pluck('tenant_id');

        foreach ($tenantIds as $tenantId) {
            $tenant = \App\Models\Tenant::find($tenantId);
            if (!$tenant) {
                continue;
            }

            EnsureTenantDefaultsService::ensure($tenant);

            $storeAdminRoleId = DB::table('roles')
                ->where('tenant_id', $tenantId)
                ->where('name_en', 'Store Admin')
                ->value('id');

            if (!$storeAdminRoleId) {
                continue;
            }

            DB::table('users')
                ->where('tenant_id', $tenantId)
                ->whereIn('user_type', ['admin', 'owner'])
                ->whereNull('role_id')
                ->update(['role_id' => $storeAdminRoleId]);
        }
    }

    public function down(): void
    {
        // Non-destructive data backfill; do not clear role assignments on rollback.
    }
};

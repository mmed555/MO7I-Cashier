<?php

use App\Models\ActionPermission;
use App\Models\Role;
use App\Support\PermissionCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('roles') || !Schema::hasTable('action_permissions')) {
            return;
        }

        $roles = Role::withoutGlobalScopes()
            ->where('is_active', true)
            ->get();

        foreach ($roles as $role) {
            if ($role->tenant_id === null) {
                continue;
            }

            $existingCodes = ActionPermission::withoutGlobalScopes()
                ->where('tenant_id', $role->tenant_id)
                ->where('role_id', $role->id)
                ->pluck('action_code')
                ->all();

            $existingMap = array_flip($existingCodes);
            $isFullAdmin = in_array($role->name_en, ['Super Admin', 'Store Admin'], true);

            foreach (PermissionCatalog::DEFINITIONS as $definition) {
                if (isset($existingMap[$definition['code']])) {
                    continue;
                }

                $isAllowed = $isFullAdmin
                    || in_array($role->name_en, $definition['default_roles'] ?? [], true);

                ActionPermission::withoutGlobalScopes()->create([
                    'tenant_id' => $role->tenant_id,
                    'role_id' => $role->id,
                    'page_identifier' => $definition['category'] ?? 'pos',
                    'action_code' => $definition['code'],
                    'action_name_ar' => $definition['name_ar'],
                    'action_name_en' => $definition['name_en'],
                    'is_allowed' => $isAllowed,
                    'requires_supervisor_override' => (bool) ($definition['requires_supervisor_override'] ?? true),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Additive data backfill migration; do not remove tenant-customized permissions on rollback.
    }
};

<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Tenant;
use App\Services\EnsureTenantDefaultsService;
use App\Support\PermissionCatalog;
use Illuminate\Database\Seeder;

class ActionPermissionSeeder extends Seeder
{
    /**
     * Canonical definitions sourced from PermissionCatalog (replaces legacy dot-notation codes).
     *
     * @var array<int, array<string, mixed>>
     */
    public const ACTION_DEFINITIONS = PermissionCatalog::DEFINITIONS;

    public function run(): void
    {
        $tenants = Tenant::query()->orderBy('id')->get();

        if ($tenants->isEmpty()) {
            $this->command?->warn('ActionPermissionSeeder: لا يوجد متاجر (tenants)؛ تخطي البذر.');

            return;
        }

        foreach ($tenants as $tenant) {
            EnsureTenantDefaultsService::ensure($tenant);
        }
    }
}
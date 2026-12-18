<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\ThemeEntitlement;
use App\Models\ThemeInstance;
use App\Models\ThemePackageVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ThemeInstance>
 */
class ThemeInstanceFactory extends Factory
{
    protected $model = ThemeInstance::class;

    public function definition(): array
    {
        return [
            'tenant_id' => null,
            'entitlement_id' => ThemeEntitlement::factory(),
            'package_version_id' => ThemePackageVersion::factory(),
            'name' => fake()->words(2, true),
            'is_active' => false,
            'draft_overrides' => [
                'settings' => ['primary_color' => '#0f766e'],
                'templates' => [],
            ],
            'published_overrides' => [
                'settings' => [],
                'templates' => [],
            ],
            'activated_at' => null,
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (ThemeInstance $instance): void {
            if (! $instance->tenant_id && $instance->entitlement_id) {
                $entitlement = ThemeEntitlement::withoutGlobalScopes()->find($instance->entitlement_id);
                if ($entitlement) {
                    $instance->tenant_id = $entitlement->tenant_id;
                }
            }
        })->afterCreating(function (ThemeInstance $instance): void {
            if (! $instance->tenant_id && $instance->entitlement_id) {
                $entitlement = ThemeEntitlement::withoutGlobalScopes()->find($instance->entitlement_id);
                if ($entitlement && (int) $instance->tenant_id !== (int) $entitlement->tenant_id) {
                    $instance->forceFill(['tenant_id' => $entitlement->tenant_id])->saveQuietly();
                }
            }
        });
    }

    public function active(): static
    {
        return $this->state(function (array $attributes): array {
            $tenantId = $attributes['tenant_id'] ?? null;

            return [
                'is_active' => true,
                'active_tenant_key' => $tenantId,
                'activated_at' => now(),
            ];
        });
    }
}

<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\CatalogTheme;
use App\Models\Tenant;
use App\Models\ThemeEntitlement;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ThemeEntitlement>
 */
class ThemeEntitlementFactory extends Factory
{
    protected $model = ThemeEntitlement::class;

    public function definition(): array
    {
        return [
            // tenant_id must be supplied by the caller (no TenantFactory in-repo).
            'tenant_id' => null,
            'catalog_theme_id' => CatalogTheme::factory(),
            'package_version_id' => null,
            'source' => ThemeEntitlement::SOURCE_FREE_INSTALL,
            'pricing_model' => ThemeEntitlement::PRICING_FREE,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
            'current_period_start' => null,
            'current_period_end' => null,
            'grace_period_expires_at' => null,
            'external_subscription_id' => null,
        ];
    }

    public function forTenant(Tenant $tenant): static
    {
        return $this->state(fn (): array => [
            'tenant_id' => $tenant->id,
        ]);
    }

    public function freeInstall(CatalogTheme $theme): static
    {
        return $this->state(fn (): array => [
            'catalog_theme_id' => $theme->id,
            'source' => ThemeEntitlement::SOURCE_FREE_INSTALL,
            'pricing_model' => ThemeEntitlement::PRICING_FREE,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
        ]);
    }

    public function subscription(): static
    {
        return $this->state(fn (): array => [
            'source' => ThemeEntitlement::SOURCE_SUBSCRIPTION,
            'pricing_model' => ThemeEntitlement::PRICING_SUBSCRIPTION,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
            'current_period_start' => now(),
            'current_period_end' => now()->addMonth(),
        ]);
    }

    public function expired(): static
    {
        return $this->state(fn (): array => [
            'status' => ThemeEntitlement::STATUS_EXPIRED,
            'current_period_end' => now()->subDays(4),
            'grace_period_expires_at' => now()->subDay(),
        ]);
    }
}

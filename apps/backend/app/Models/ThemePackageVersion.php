<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Immutable Storefront Theme Package version on object/media disk.
 *
 * Platform catalog packages have catalog_theme_id set and tenant_id null.
 * Tenant custom uploads have tenant_id set (and usually null catalog_theme_id).
 *
 * Custom-upload rows use BelongsToTenant-style scoping only when tenant_id is present;
 * platform catalog versions remain globally readable.
 */
class ThemePackageVersion extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'manifest_json' => 'array',
            'is_immutable' => 'boolean',
            'package_bytes' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::addGlobalScope('tenant_custom_packages', function (Builder $builder): void {
            $tenantId = app()->bound('current_tenant_id')
                ? app('current_tenant_id')
                : config('tenant.current_id');

            if (! $tenantId) {
                return;
            }

            // Platform catalog packages (tenant_id null) + this Tenant's custom uploads.
            $builder->where(function (Builder $query) use ($tenantId): void {
                $query->whereNull($query->getModel()->getTable().'.tenant_id')
                    ->orWhere($query->getModel()->getTable().'.tenant_id', $tenantId);
            });
        });
    }

    public function catalogTheme(): BelongsTo
    {
        return $this->belongsTo(CatalogTheme::class, 'catalog_theme_id');
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function instances(): HasMany
    {
        return $this->hasMany(ThemeInstance::class, 'package_version_id');
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(ThemeEntitlement::class, 'package_version_id');
    }

    public function isCustomUpload(): bool
    {
        return $this->tenant_id !== null;
    }

    /**
     * Build the immutable storage path convention from ADR 0023.
     */
    public static function buildStoragePath(?int $catalogThemeId, string $versionHash, ?int $tenantId = null): string
    {
        if ($catalogThemeId !== null) {
            return "storefront-themes/{$catalogThemeId}/{$versionHash}/";
        }

        return 'storefront-themes/custom/'.($tenantId ?? 'unknown')."/{$versionHash}/";
    }

    /**
     * Bypass the hybrid scope (e.g. SuperAdmin catalog admin).
     */
    public function scopeWithoutTenantPackageScope(Builder $query): Builder
    {
        return $query->withoutGlobalScope('tenant_custom_packages');
    }
}

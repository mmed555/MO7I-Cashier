<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Platform Theme Marketplace SKU (Catalog Theme).
 * Global — not tenant-scoped.
 */
class CatalogTheme extends Model
{
    use HasFactory;

    public const PRICING_FREE = 'free';

    public const PRICING_ONE_TIME = 'one_time';

    public const PRICING_SUBSCRIPTION = 'subscription';

    public const STATUS_DRAFT = 'draft';

    public const STATUS_PUBLISHED = 'published';

    public const STATUS_ARCHIVED = 'archived';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_platform_default' => 'boolean',
            'published_at' => 'datetime',
        ];
    }

    public function packageVersions(): HasMany
    {
        return $this->hasMany(ThemePackageVersion::class, 'catalog_theme_id');
    }

    public function currentPackageVersion(): BelongsTo
    {
        return $this->belongsTo(ThemePackageVersion::class, 'current_package_version_id');
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(ThemeEntitlement::class, 'catalog_theme_id');
    }

    public function requiresCoverForPublish(): bool
    {
        return filled($this->cover_path);
    }
}

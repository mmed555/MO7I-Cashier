<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tenant right to use a catalog Storefront Theme (or a custom upload).
 */
class ThemeEntitlement extends Model
{
    use BelongsToTenant;
    use HasFactory;

    public const SOURCE_FREE_INSTALL = 'free_install';

    public const SOURCE_ONE_TIME_PURCHASE = 'one_time_purchase';

    public const SOURCE_SUBSCRIPTION = 'subscription';

    public const SOURCE_CUSTOM_UPLOAD = 'custom_upload';

    public const PRICING_FREE = 'free';

    public const PRICING_ONE_TIME = 'one_time';

    public const PRICING_SUBSCRIPTION = 'subscription';

    public const PRICING_CUSTOM = 'custom';

    public const STATUS_ACTIVE = 'active';

    public const STATUS_PAST_DUE = 'past_due';

    public const STATUS_EXPIRED = 'expired';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'current_period_start' => 'datetime',
            'current_period_end' => 'datetime',
            'grace_period_expires_at' => 'datetime',
        ];
    }

    public function catalogTheme(): BelongsTo
    {
        return $this->belongsTo(CatalogTheme::class, 'catalog_theme_id');
    }

    public function packageVersion(): BelongsTo
    {
        return $this->belongsTo(ThemePackageVersion::class, 'package_version_id');
    }

    public function instances(): HasMany
    {
        return $this->hasMany(ThemeInstance::class, 'entitlement_id');
    }

    public function isUsable(): bool
    {
        if (in_array($this->pricing_model, [self::PRICING_FREE, self::PRICING_CUSTOM, self::PRICING_ONE_TIME], true)) {
            return $this->status !== self::STATUS_EXPIRED;
        }

        return in_array($this->status, [self::STATUS_ACTIVE, self::STATUS_PAST_DUE], true);
    }

    public function allowsNewInstances(): bool
    {
        if (in_array($this->pricing_model, [self::PRICING_FREE, self::PRICING_CUSTOM], true)) {
            return $this->status !== self::STATUS_EXPIRED;
        }

        if ($this->pricing_model === self::PRICING_ONE_TIME) {
            return $this->status === self::STATUS_ACTIVE;
        }

        // subscription: only while active (not past_due/expired for new Instance creation)
        return $this->status === self::STATUS_ACTIVE;
    }
}

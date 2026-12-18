<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Tenant installed copy of a Storefront Theme Package version + draft/published overrides.
 * Exactly one Instance may be active per Tenant.
 */
class ThemeInstance extends Model
{
    use BelongsToTenant;
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'draft_overrides' => 'array',
            'published_overrides' => 'array',
            'activated_at' => 'datetime',
        ];
    }

    public function entitlement(): BelongsTo
    {
        return $this->belongsTo(ThemeEntitlement::class, 'entitlement_id');
    }

    public function packageVersion(): BelongsTo
    {
        return $this->belongsTo(ThemePackageVersion::class, 'package_version_id');
    }

    /**
     * Mark this Instance active and deactivate any other Instance for the same Tenant.
     * DB backstop: PostgreSQL partial unique index and/or unique nullable active_tenant_key (MySQL).
     */
    public function activate(): self
    {
        return DB::transaction(function (): self {
            $tenantId = (int) $this->tenant_id;

            static::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('is_active', true)
                ->whereKeyNot($this->getKey())
                ->update([
                    'is_active' => false,
                    'active_tenant_key' => null,
                ]);

            $this->forceFill([
                'is_active' => true,
                'active_tenant_key' => $tenantId,
                'activated_at' => now(),
            ])->save();

            return $this->refresh();
        });
    }

    public function deactivate(): self
    {
        $this->forceFill([
            'is_active' => false,
            'active_tenant_key' => null,
        ])->save();

        return $this->refresh();
    }

    /**
     * Atomically copy draft overrides → published overrides.
     */
    public function publishDraft(): self
    {
        $this->forceFill([
            'published_overrides' => $this->draft_overrides ?? [],
        ])->save();

        return $this->refresh();
    }

    public static function activeForTenant(int $tenantId): ?self
    {
        return static::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->first();
    }

    protected static function booted(): void
    {
        static::saving(function (ThemeInstance $instance): void {
            if ($instance->is_active) {
                if (! $instance->tenant_id) {
                    throw new RuntimeException('Theme Instance requires tenant_id before activation.');
                }
                $instance->active_tenant_key = (int) $instance->tenant_id;

                return;
            }

            $instance->active_tenant_key = null;
        });
    }
}

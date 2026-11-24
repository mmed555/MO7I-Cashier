<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TenantOverride extends Model
{
    use HasFactory, BelongsToTenant;

    public const LIMIT_KEYS = [
        'max_employees',
        'max_branches',
        'max_products',
        'max_warehouses',
        'max_invoices',
        'max_devices',
    ];

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'tenant_id' => 'integer',
            'created_by' => 'integer',
            'expires_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where(function (Builder $subQuery): void {
            $subQuery->whereNull('expires_at')
                ->orWhere('expires_at', '>', now());
        });
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function isLimitKey(): bool
    {
        return in_array($this->key, self::LIMIT_KEYS, true);
    }

    public function typedValue(): int|bool|string|null
    {
        $raw = $this->attributes['value'] ?? null;
        if ($raw === null) {
            return null;
        }

        $trimmed = trim((string) $raw);
        $lower = strtolower($trimmed);

        if ($lower === 'true') {
            return true;
        }
        if ($lower === 'false') {
            return false;
        }
        if ($lower === 'null') {
            return null;
        }
        if (preg_match('/^-?\d+$/', $trimmed) === 1) {
            return (int) $trimmed;
        }

        return $trimmed;
    }

    public function toArray(): array
    {
        $data = parent::toArray();
        $data['value'] = $this->typedValue();
        $data['limit_key'] = $this->isLimitKey() ? $this->key : null;
        $data['feature_key'] = $this->isLimitKey() ? null : $this->key;

        return $data;
    }
}

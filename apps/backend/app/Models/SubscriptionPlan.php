<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class SubscriptionPlan extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'monthly_price' => 'float',
            'yearly_price' => 'float',
            'trial_days' => 'integer',
            'max_employees' => 'integer',
            'max_branches' => 'integer',
            'max_products' => 'integer',
            'max_warehouses' => 'integer',
            'max_invoices' => 'integer',
            'max_devices' => 'integer',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
            'features_json' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (SubscriptionPlan $plan): void {
            if (empty($plan->slug) && !empty($plan->name)) {
                $baseSlug = Str::slug($plan->name);
                $plan->slug = $baseSlug !== '' ? $baseSlug : 'plan-' . Str::lower(Str::random(6));
            }
            if ($plan->currency === null || $plan->currency === '') {
                $plan->currency = 'SAR';
            }
            if ($plan->trial_days === null) {
                $plan->trial_days = 14;
            }
            if ($plan->sort_order === null) {
                $plan->sort_order = 0;
            }
        });
    }

    public function tenants(): HasMany
    {
        return $this->hasMany(Tenant::class, 'plan_id');
    }
}

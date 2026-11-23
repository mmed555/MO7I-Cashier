<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NovaReplenishmentSuggestion extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'nova_replenishment_suggestions';

    protected $guarded = [];

    protected $casts = [
        'current_stock' => 'float',
        'daily_burn_rate' => 'float',
        'days_until_depletion' => 'integer',
        'suggested_reorder_qty' => 'float',
        'estimated_cost' => 'float',
        'generated_at' => 'datetime',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}

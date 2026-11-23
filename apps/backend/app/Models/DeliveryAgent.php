<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class DeliveryAgent extends Model
{
    use HasFactory, SoftDeletes, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'commission_rate' => 'decimal:2',
        'current_cash_balance' => 'decimal:2',
    ];

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(DeliveryOrder::class, 'delivery_agent_id');
    }

    public function activeOrders(): HasMany
    {
        return $this->hasMany(DeliveryOrder::class, 'delivery_agent_id')
            ->whereIn('status', ['dispatched', 'in_transit']);
    }

    public function settlements(): HasMany
    {
        return $this->hasMany(CourierSettlement::class, 'delivery_agent_id');
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DigitalService extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'commission_rate' => 'decimal:2',
        'customer_fee' => 'decimal:2',
        'min_amount' => 'decimal:2',
        'max_amount' => 'decimal:2',
        'fixed_amounts' => 'array',
        'card_presets' => 'array',
        'allow_variable_fee' => 'boolean',
        'requires_inquiry' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function wallet(): BelongsTo
    {
        return $this->belongsTo(DigitalWallet::class, 'wallet_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(DigitalServiceTransaction::class, 'service_id');
    }

    /**
     * Compute commission earned on a given recharge/payment amount.
     */
    public function calculateCommission(float $amount): float
    {
        $rate = (float) $this->commission_rate;
        if ($this->commission_type === 'percentage') {
            return round(($amount * $rate) / 100, 2);
        }

        return round($rate, 2);
    }
}

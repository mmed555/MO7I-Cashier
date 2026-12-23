<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DigitalWallet extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'current_balance' => 'decimal:2',
        'alert_threshold' => 'decimal:2',
        'is_active' => 'boolean',
    ];

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id');
    }

    public function services(): HasMany
    {
        return $this->hasMany(DigitalService::class, 'wallet_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(DigitalServiceTransaction::class, 'wallet_id');
    }

    public function topups(): HasMany
    {
        return $this->hasMany(DigitalWalletTopup::class, 'wallet_id');
    }

    public function hasSufficientBalance(float $amount): bool
    {
        return (float) $this->current_balance >= $amount;
    }

    public function deductBalance(float $amount): void
    {
        $this->decrement('current_balance', $amount);
    }

    public function topUpBalance(float $amount): void
    {
        $this->increment('current_balance', $amount);
    }
}

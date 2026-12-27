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
        'receive_fee_rate' => 'decimal:2',
        'send_fee_rate' => 'decimal:2',
        'installment_amount' => 'decimal:2',
        'installment_start_date' => 'date',
        'installment_total_count' => 'integer',
        'installments_paid_count' => 'integer',
        'installment_last_deducted_at' => 'date',
        'monthly_target_amount' => 'decimal:2',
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

    public function deductions(): HasMany
    {
        return $this->hasMany(DigitalWalletDeduction::class, 'wallet_id');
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

    public function isEWallet(): bool
    {
        return ($this->wallet_type ?? 'machine') === 'ewallet';
    }

    /**
     * Compute default fee for a given wallet transfer direction ('in' = receive, 'out' = send).
     */
    public function calculateDirectionFee(string $direction, float $amount): float
    {
        if ($direction === 'in') {
            $type = $this->receive_fee_type ?? 'percentage';
            $rate = (float) ($this->receive_fee_rate ?? 0);
        } else {
            $type = $this->send_fee_type ?? 'percentage';
            $rate = (float) ($this->send_fee_rate ?? 0);
        }

        if ($type === 'percentage') {
            return round(($amount * $rate) / 100, 2);
        }

        return round($rate, 2);
    }
}

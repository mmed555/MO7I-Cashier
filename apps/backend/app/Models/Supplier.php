<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Supplier extends Model
{
    use HasFactory, SoftDeletes, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'opening_balance' => 'decimal:2',
        'current_balance' => 'decimal:2',
    ];

    protected static function booted(): void
    {
        static::creating(function (Supplier $supplier) {
            if (!isset($supplier->current_balance) || $supplier->current_balance == 0) {
                $opening = (float) ($supplier->opening_balance ?? 0);
                if ($opening > 0) {
                    $supplier->current_balance = ($supplier->balance_type === 'debit') ? -$opening : $opening;
                } else {
                    $supplier->current_balance = 0.00;
                }
            }
        });
    }

    public function purchaseInvoices(): HasMany
    {
        return $this->hasMany(PurchaseInvoice::class, 'supplier_id');
    }

    public function purchaseReturns(): HasMany
    {
        return $this->hasMany(PurchaseReturn::class, 'supplier_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SupplierPayment::class, 'supplier_id');
    }

    public function digitalWallets(): HasMany
    {
        return $this->hasMany(DigitalWallet::class, 'supplier_id');
    }

    public function digitalWalletTopups(): HasMany
    {
        return $this->hasMany(DigitalWalletTopup::class, 'supplier_id');
    }
}

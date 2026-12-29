<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DigitalServiceTransaction extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'service_amount' => 'decimal:2',
        'customer_fee' => 'decimal:2',
        'customer_charged' => 'decimal:2',
        'customer_credit_amount' => 'decimal:2',
        'commission_earned' => 'decimal:2',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(DigitalService::class, 'service_id');
    }

    public function wallet(): BelongsTo
    {
        return $this->belongsTo(DigitalWallet::class, 'wallet_id');
    }

    public function safe(): BelongsTo
    {
        return $this->belongsTo(Safe::class, 'safe_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function salesInvoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'sales_invoice_id');
    }

    public function salesInvoiceItem(): BelongsTo
    {
        return $this->belongsTo(SalesInvoiceItem::class, 'sales_invoice_item_id');
    }
}

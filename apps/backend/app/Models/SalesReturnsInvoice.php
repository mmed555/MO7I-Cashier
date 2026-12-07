<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SalesReturnsInvoice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $appends = [
        'return_number',
        'customer_name',
        'total_amount',
        'return_type',
    ];

    public function getReturnNumberAttribute(): ?string
    {
        return $this->return_no;
    }

    public function getCustomerNameAttribute(): ?string
    {
        return $this->client_name;
    }

    public function getTotalAmountAttribute(): float
    {
        return (float) ($this->net_refund ?? 0);
    }

    public function getReturnTypeAttribute(): string
    {
        return $this->original_invoice_id ? 'linked' : 'free';
    }

    public function getStatusAttribute($value): string
    {
        return $value ?: 'completed';
    }

    public function originalInvoice()
    {
        return $this->belongsTo(SalesInvoice::class, 'original_invoice_id');
    }

    public function items()
    {
        return $this->hasMany(SalesReturnItem::class, 'return_invoice_id');
    }

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }

    public function cashier()
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }
}

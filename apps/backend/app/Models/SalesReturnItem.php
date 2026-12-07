<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SalesReturnItem extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $appends = [
        'unit',
        'net_price',
        'subtotal',
    ];

    public function getUnitAttribute(): ?string
    {
        return $this->unit_name;
    }

    public function getNetPriceAttribute(): float
    {
        return (float) ($this->unit_price ?? 0);
    }

    public function getSubtotalAttribute(): float
    {
        return (float) ($this->refund_amount ?? 0);
    }

    public function returnInvoice()
    {
        return $this->belongsTo(SalesReturnsInvoice::class, 'return_invoice_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

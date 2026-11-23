<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\BelongsToTenant;

class SalesInvoice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    public function items()
    {
        return $this->hasMany(SalesInvoiceItem::class, 'invoice_id');
    }

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }

    public function cashier()
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function returns()
    {
        return $this->hasMany(SalesReturnsInvoice::class, 'original_invoice_id');
    }

    public function deliveryOrder()
    {
        return $this->hasOne(DeliveryOrder::class, 'invoice_id');
    }

    public function kitchenOrder()
    {
        return $this->hasOne(KitchenOrder::class, 'invoice_id');
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SalesReturnsInvoice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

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

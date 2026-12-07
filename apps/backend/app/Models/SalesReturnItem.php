<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SalesReturnItem extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    public function returnInvoice()
    {
        return $this->belongsTo(SalesReturnsInvoice::class, 'return_invoice_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

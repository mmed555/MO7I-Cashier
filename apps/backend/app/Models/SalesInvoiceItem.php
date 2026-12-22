<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SalesInvoiceItem extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    public function invoice()
    {
        return $this->belongsTo(SalesInvoice::class, 'invoice_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function digitalService()
    {
        return $this->belongsTo(DigitalService::class, 'digital_service_id');
    }

    public function digitalServiceTransaction()
    {
        return $this->belongsTo(DigitalServiceTransaction::class, 'digital_service_transaction_id');
    }
}

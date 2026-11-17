<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CashierShift extends Model
{
    use HasFactory;

    protected $guarded = [];

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function invoices()
    {
        return $this->hasMany(SalesInvoice::class, 'shift_id');
    }

    public function suspendedInvoices()
    {
        return $this->hasMany(SuspendedInvoice::class, 'shift_id');
    }

    public function returnInvoices()
    {
        return $this->hasMany(SalesReturnsInvoice::class, 'shift_id');
    }
}

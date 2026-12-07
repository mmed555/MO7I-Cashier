<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CustomerMonthlyPayment extends Model
{
    use BelongsToTenant, HasFactory;

    protected $guarded = [];

    protected $casts = [
        'due_date' => 'date',
        'postponed_to' => 'date',
        'due_amount' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'year' => 'integer',
        'month' => 'integer',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }
}

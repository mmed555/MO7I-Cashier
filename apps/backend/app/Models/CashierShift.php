<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CashierShift extends Model
{
    use BelongsToTenant;
    use HasFactory;

    protected $guarded = [];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function cashier(): BelongsTo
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

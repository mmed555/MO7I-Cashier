<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ShiftSettlementDenomination extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'denomination_value' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'note_count' => 'integer',
    ];

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }
}

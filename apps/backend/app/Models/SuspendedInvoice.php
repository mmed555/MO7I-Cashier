<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SuspendedInvoice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'items_payload' => 'array',
        'expires_at' => 'datetime',
    ];

    protected $appends = [
        'items_data',
        'customer_name',
        'hold_reason',
    ];

    public function getItemsDataAttribute(): array
    {
        $payload = $this->items_payload;
        if (is_string($payload)) {
            $decoded = json_decode($payload, true);
            return is_array($decoded) ? $decoded : [];
        }
        return is_array($payload) ? $payload : [];
    }

    public function getCustomerNameAttribute(): ?string
    {
        return $this->client_name;
    }

    public function getHoldReasonAttribute(): ?string
    {
        return $this->reference_note;
    }

    public function cashier()
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }
}

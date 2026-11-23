<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductWarranty extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'claims_count' => 'integer',
    ];

    public function policy(): BelongsTo
    {
        return $this->belongsTo(WarrantyPolicy::class, 'warranty_policy_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(MaintenanceTicket::class, 'maintenance_ticket_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function salesInvoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'sales_invoice_id');
    }

    /**
     * Check if the warranty is currently valid.
     */
    public function isValid(): bool
    {
        if ($this->status !== 'active') {
            return false;
        }

        $today = Carbon::today();
        return Carbon::parse($this->end_date)->endOfDay()->gte($today);
    }

    /**
     * Get remaining days until warranty expires.
     */
    public function getDaysRemainingAttribute(): int
    {
        $today = Carbon::today();
        $endDate = Carbon::parse($this->end_date)->endOfDay();

        if ($endDate->lt($today)) {
            return 0;
        }

        return (int) $today->diffInDays($endDate);
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class KitchenOrder extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'started_at' => 'datetime',
        'ready_at' => 'datetime',
        'served_at' => 'datetime',
        'target_prep_minutes' => 'integer',
        'guest_count' => 'integer',
    ];

    protected $appends = [
        'elapsed_minutes',
        'wait_status',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(KitchenOrderItem::class, 'kitchen_order_id');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'invoice_id');
    }

    /**
     * Compute elapsed minutes from creation or until ready/served.
     */
    public function getElapsedMinutesAttribute(): int
    {
        $endTime = $this->ready_at ?? ($this->served_at ?? Carbon::now());
        if (!$this->created_at) {
            return 0;
        }
        return (int) max(0, $this->created_at->diffInMinutes($endTime));
    }

    /**
     * Compute wait alert status: normal (green), warning (yellow), delayed (red).
     */
    public function getWaitStatusAttribute(): string
    {
        if (in_array($this->status, ['served', 'cancelled'])) {
            return 'completed';
        }

        $elapsed = $this->elapsed_minutes;
        $target = $this->target_prep_minutes > 0 ? $this->target_prep_minutes : 15;

        if ($elapsed > $target) {
            return 'delayed'; // Red
        }

        if ($elapsed > ($target * 0.66)) {
            return 'warning'; // Yellow
        }

        return 'normal'; // Green
    }
}

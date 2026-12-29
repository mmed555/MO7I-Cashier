<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CycleCountSchedule extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'cycle_count_schedules';

    protected $guarded = [];

    protected $casts = [
        'tenant_id' => 'integer',
        'warehouse_id' => 'integer',
        'frequency_days' => 'integer',
        'last_audit_id' => 'integer',
        'last_run_at' => 'datetime',
        'next_due_at' => 'datetime',
        'is_active' => 'boolean',
        'auto_blind' => 'boolean',
        'created_by' => 'integer',
    ];

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function lastAudit(): BelongsTo
    {
        return $this->belongsTo(StockAudit::class, 'last_audit_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

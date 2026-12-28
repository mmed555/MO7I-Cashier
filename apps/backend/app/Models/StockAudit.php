<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StockAudit extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'warehouse_id' => 'integer',
        'auditor_id' => 'integer',
        'approved_by' => 'integer',
        'cancelled_by' => 'integer',
        'journal_entry_id' => 'integer',
        'total_items' => 'integer',
        'counted_items' => 'integer',
        'total_variance' => 'decimal:2',
        'total_shortage_value' => 'decimal:2',
        'total_surplus_value' => 'decimal:2',
        'net_variance_value' => 'decimal:2',
        'auto_create_waste' => 'boolean',
        'completed_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function auditor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'auditor_id');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(StockAuditItem::class, 'stock_audit_id');
    }

    public function mobileSessions(): HasMany
    {
        return $this->hasMany(StockAuditMobileSession::class, 'stock_audit_id');
    }

    public function damagedGoods(): HasMany
    {
        return $this->hasMany(DamagedGoods::class, 'source_audit_id');
    }
}

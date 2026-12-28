<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockAuditItem extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'stock_audit_id' => 'integer',
        'product_id' => 'integer',
        'counted_by' => 'integer',
        'mobile_session_id' => 'integer',
        'system_quantity' => 'decimal:2',
        'system_quantity_at_count' => 'decimal:2',
        'counted_quantity' => 'decimal:2',
        'variance' => 'decimal:2',
        'unit_cost' => 'decimal:2',
        'variance_value' => 'decimal:2',
        'movement_since_snapshot' => 'boolean',
        'snapshot_updated_at' => 'datetime',
        'counted_at' => 'datetime',
    ];

    public function audit(): BelongsTo
    {
        return $this->belongsTo(StockAudit::class, 'stock_audit_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function counter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'counted_by');
    }

    public function mobileSession(): BelongsTo
    {
        return $this->belongsTo(StockAuditMobileSession::class, 'mobile_session_id');
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DamagedGoods extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'damaged_goods';

    protected $guarded = [];

    protected $casts = [
        'warehouse_id' => 'integer',
        'product_id' => 'integer',
        'product_unit_id' => 'integer',
        'recorded_by' => 'integer',
        'reversed_by' => 'integer',
        'source_audit_id' => 'integer',
        'journal_entry_id' => 'integer',
        'quantity' => 'decimal:2',
        'conversion_factor' => 'decimal:4',
        'base_quantity' => 'decimal:4',
        'cost_value' => 'decimal:2',
        'total_cost' => 'decimal:2',
        'stock_deducted' => 'boolean',
        'disposed_at' => 'datetime',
        'reversed_at' => 'datetime',
    ];

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function productUnit(): BelongsTo
    {
        return $this->belongsTo(ProductUnit::class, 'product_unit_id');
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function reverser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reversed_by');
    }

    public function sourceAudit(): BelongsTo
    {
        return $this->belongsTo(StockAudit::class, 'source_audit_id');
    }
}

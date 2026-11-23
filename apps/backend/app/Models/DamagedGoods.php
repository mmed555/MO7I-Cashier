<?php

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
        'recorded_by' => 'integer',
        'quantity' => 'decimal:2',
        'cost_value' => 'decimal:2',
        'total_cost' => 'decimal:2',
        'disposed_at' => 'datetime',
    ];

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

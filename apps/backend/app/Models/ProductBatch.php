<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductBatch extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'product_batches';

    protected $guarded = [];

    protected $casts = [
        'tenant_id' => 'integer',
        'warehouse_id' => 'integer',
        'product_id' => 'integer',
        'manufacture_date' => 'date:Y-m-d',
        'expiry_date' => 'date:Y-m-d',
        'quantity' => 'decimal:2',
        'remaining_quantity' => 'decimal:2',
        'unit_cost' => 'decimal:2',
        'created_by' => 'integer',
    ];

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

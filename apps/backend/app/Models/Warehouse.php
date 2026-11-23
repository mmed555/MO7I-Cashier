<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use InvalidArgumentException;

class Warehouse extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'branch_id' => 'integer',
        'keeper_id' => 'integer',
    ];

    protected static function booted(): void
    {
        static::updating(function (Warehouse $warehouse) {
            if ($warehouse->isDirty('status') && in_array($warehouse->status, ['suspended', 'archived'])) {
                $hasPositiveStock = WarehouseInventory::where('warehouse_id', $warehouse->id)
                    ->where('quantity', '>', 0)
                    ->exists();

                if ($hasPositiveStock) {
                    throw new InvalidArgumentException('Cannot suspend or archive warehouse with positive stock. All inventory must be transferred or adjusted first.');
                }
            }
        });
    }

    public function keeper(): BelongsTo
    {
        return $this->belongsTo(User::class, 'keeper_id');
    }

    public function inventory(): HasMany
    {
        return $this->hasMany(WarehouseInventory::class, 'warehouse_id');
    }

    public function stockTransactions(): HasMany
    {
        return $this->hasMany(StockTransaction::class, 'warehouse_id');
    }

    public function outgoingTransfers(): HasMany
    {
        return $this->hasMany(WarehouseTransfer::class, 'from_warehouse_id');
    }

    public function incomingTransfers(): HasMany
    {
        return $this->hasMany(WarehouseTransfer::class, 'to_warehouse_id');
    }

    public function stockAudits(): HasMany
    {
        return $this->hasMany(StockAudit::class, 'warehouse_id');
    }

    public function damagedGoods(): HasMany
    {
        return $this->hasMany(DamagedGoods::class, 'warehouse_id');
    }
}

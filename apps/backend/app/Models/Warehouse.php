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

    public const TYPE_REGULAR = 'regular';
    public const TYPE_DISPLAY = 'display';
    public const TYPE_BRANCH = 'branch';
    public const TYPES = [self::TYPE_REGULAR, self::TYPE_DISPLAY, self::TYPE_BRANCH];

    protected $guarded = [];

    protected $casts = [
        'branch_id' => 'integer',
        'keeper_id' => 'integer',
        'is_default_display' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::updating(function (Warehouse $warehouse) {
            if ($warehouse->isDirty('status') && in_array($warehouse->status, ['suspended', 'archived'], true)) {
                $hasStockOrReserved = WarehouseInventory::where('warehouse_id', $warehouse->id)
                    ->where(function ($q) {
                        $q->where('quantity', '>', 0)
                            ->orWhere('reserved_quantity', '>', 0);
                    })
                    ->exists();

                if ($hasStockOrReserved) {
                    throw new InvalidArgumentException('لا يمكن إيقاف أو أرشفة المخزن طالما يحتوي على أرصدة بضاعة أو كميات محجوزة. يرجى نقل أو تسوية المخزون أولاً.');
                }

                $hasOpenTransfers = WarehouseTransfer::where(function ($q) use ($warehouse) {
                    $q->where('from_warehouse_id', $warehouse->id)
                        ->orWhere('to_warehouse_id', $warehouse->id);
                })
                    ->whereIn('status', ['pending', 'approved'])
                    ->exists();

                if ($hasOpenTransfers) {
                    throw new InvalidArgumentException('لا يمكن إيقاف أو أرشفة المخزن لوجود تحويلات مخزنية معلقة أو معتمدة قيد التنفيذ.');
                }

                $hasOpenAudits = StockAudit::where('warehouse_id', $warehouse->id)
                    ->whereIn('status', ['draft', 'in_progress'])
                    ->exists();

                if ($hasOpenAudits) {
                    throw new InvalidArgumentException('لا يمكن إيقاف أو أرشفة المخزن لوجود جلسات جرد مفتوحة قيد التنفيذ.');
                }

                $warehouse->is_default_display = false;
            }

            if ($warehouse->isDirty('warehouse_type') && $warehouse->warehouse_type !== self::TYPE_DISPLAY) {
                $warehouse->is_default_display = false;
            }
        });
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeDisplay($query)
    {
        return $query->where('warehouse_type', self::TYPE_DISPLAY);
    }

    public function scopeRegular($query)
    {
        return $query->where('warehouse_type', self::TYPE_REGULAR);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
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

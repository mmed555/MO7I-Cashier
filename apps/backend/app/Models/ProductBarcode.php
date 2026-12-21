<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductBarcode extends Model
{
    use HasFactory, BelongsToTenant;

    public const TYPE_MANUFACTURER = 'manufacturer';
    public const TYPE_CARTON = 'carton';
    public const TYPE_INTERNAL = 'internal';
    public const TYPE_ALIAS = 'alias';

    public const ALLOWED_TYPES = [
        self::TYPE_MANUFACTURER,
        self::TYPE_CARTON,
        self::TYPE_INTERNAL,
        self::TYPE_ALIAS,
    ];

    protected $guarded = [];

    protected $casts = [
        'is_primary' => 'boolean',
    ];

    public function unit(): BelongsTo
    {
        return $this->belongsTo(ProductUnit::class, 'product_unit_id');
    }
}

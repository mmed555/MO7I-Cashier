<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductUnit extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'factor' => 'float',
        'is_default_sale' => 'boolean',
        'is_default_purchase' => 'boolean',
        'show_in_store' => 'boolean',
        'purchase_price' => 'float',
        'selling_price' => 'float',
        'half_wholesale_price' => 'float',
        'wholesale_price' => 'float',
        'min_price' => 'float',
        'sort_order' => 'integer',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class, 'product_unit_id')
            ->orderByDesc('is_primary')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function barcodes(): HasMany
    {
        return $this->hasMany(ProductBarcode::class, 'product_unit_id')
            ->orderByDesc('is_primary')
            ->orderBy('id');
    }
}

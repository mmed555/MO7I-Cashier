<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\BelongsToTenant;

class Product extends Model
{
    /** @use HasFactory<\Database\Factories\ProductFactory> */
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected static function booted(): void
    {
        static::creating(function (Product $product) {
            if ($product->price === null && $product->selling_price !== null) {
                $product->price = $product->selling_price;
            } elseif ($product->price === null) {
                $product->price = 0.00;
            }
            if ($product->selling_price === null && $product->price !== null) {
                $product->selling_price = $product->price;
            }
            if ($product->stock_quantity === null && isset($product->attributes['current_stock'])) {
                $product->stock_quantity = $product->attributes['current_stock'];
            }
        });
    }

    public function units(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(ProductUnit::class)
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function images(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(ProductImage::class)
            ->whereNull('product_unit_id')
            ->orderByDesc('is_primary')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function allImages(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(ProductImage::class)
            ->orderByDesc('is_primary')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function globalCatalogProduct(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(GlobalCatalogProduct::class, 'global_catalog_product_id');
    }

    public function brand(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Brand::class, 'brand_id');
    }

    public function family(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(ProductFamily::class, 'product_family_id');
    }

    public function attributeValues(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->belongsToMany(
            ProductAttributeValue::class,
            'product_attribute_value_assignments',
            'product_id',
            'attribute_value_id',
        )->withPivot(['attribute_id']);
    }

    public function getNameArAttribute(): string
    {
        return $this->attributes['name_ar'] ?? ($this->attributes['name'] ?? '');
    }

    public function getCurrentStockAttribute()
    {
        return $this->attributes['stock_quantity'] ?? 0;
    }

    public function setCurrentStockAttribute($value): void
    {
        $this->attributes['stock_quantity'] = $value;
    }
}


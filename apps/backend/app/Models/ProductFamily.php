<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductFamily extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'is_taxable' => 'boolean',
        'show_in_store' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class, 'brand_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    public function attributes(): BelongsToMany
    {
        return $this->belongsToMany(
            ProductAttribute::class,
            'product_family_attributes',
            'product_family_id',
            'attribute_id'
        )
            ->withPivot(['tenant_id', 'sort_order'])
            ->orderBy('product_family_attributes.sort_order')
            ->orderBy('product_attributes.sort_order')
            ->orderBy('product_attributes.id');
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'product_family_id')
            ->orderBy('id');
    }
}

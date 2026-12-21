<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductAttribute extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'sort_order' => 'integer',
    ];

    public function values(): HasMany
    {
        return $this->hasMany(ProductAttributeValue::class, 'attribute_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function families(): BelongsToMany
    {
        return $this->belongsToMany(
            ProductFamily::class,
            'product_family_attributes',
            'attribute_id',
            'product_family_id'
        )
            ->withPivot(['tenant_id', 'sort_order']);
    }
}

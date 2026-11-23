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
        });
    }
}

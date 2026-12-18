<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SharedProductMedia extends Model
{
    use HasFactory;

    protected $table = 'shared_product_media';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'width' => 'integer',
            'height' => 'integer',
            'usage_count' => 'integer',
            'last_used_at' => 'datetime',
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ImageSearchLog extends Model
{
    use HasFactory;

    public $timestamps = false;

    protected $table = 'image_search_logs';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'cache_hit' => 'boolean',
            'results_count' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}

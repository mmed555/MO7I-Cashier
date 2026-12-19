<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GuidedTourStep extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected $casts = [
        'guided_tour_id' => 'integer',
        'step_order' => 'integer',
        'is_interactive' => 'boolean',
    ];

    public function tour(): BelongsTo
    {
        return $this->belongsTo(GuidedTour::class, 'guided_tour_id');
    }
}

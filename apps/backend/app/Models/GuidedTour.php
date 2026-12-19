<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GuidedTour extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected $casts = [
        'version' => 'integer',
        'is_active' => 'boolean',
        'auto_launch' => 'boolean',
        'target_roles' => 'array',
        'sort_order' => 'integer',
    ];

    public function steps(): HasMany
    {
        return $this->hasMany(GuidedTourStep::class, 'guided_tour_id')->orderBy('step_order');
    }

    public function progressRecords(): HasMany
    {
        return $this->hasMany(UserTourProgress::class, 'tour_key', 'tour_key');
    }
}

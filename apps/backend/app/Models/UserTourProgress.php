<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserTourProgress extends Model
{
    use HasFactory, BelongsToTenant;

    public const STATUS_IN_PROGRESS = 'in_progress';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_SKIPPED = 'skipped';
    public const STATUS_DISMISSED = 'dismissed';

    protected $table = 'user_tour_progress';

    protected $guarded = [];

    protected $casts = [
        'user_id' => 'integer',
        'tenant_id' => 'integer',
        'last_step_index' => 'integer',
        'seen_version' => 'integer',
        'views_count' => 'integer',
        'replayed_count' => 'integer',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'skipped_at' => 'datetime',
        'last_seen_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function tour(): BelongsTo
    {
        return $this->belongsTo(GuidedTour::class, 'tour_key', 'tour_key');
    }
}

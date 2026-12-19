<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserOnboardingState extends Model
{
    use HasFactory, BelongsToTenant;

    public const STATUS_NOT_STARTED = 'not_started';
    public const STATUS_IN_PROGRESS = 'in_progress';
    public const STATUS_DEFERRED = 'deferred';
    public const STATUS_COMPLETED = 'completed';

    protected $guarded = [];

    protected $casts = [
        'user_id' => 'integer',
        'tenant_id' => 'integer',
        'current_step' => 'integer',
        'draft_payload' => 'array',
        'started_at' => 'datetime',
        'deferred_at' => 'datetime',
        'completed_at' => 'datetime',
        'welcome_tour_seen_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

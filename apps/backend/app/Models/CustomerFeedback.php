<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\FeedbackUpdateVisibility;
use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CustomerFeedback extends Model
{
    use BelongsToTenant;
    use HasFactory;

    protected $table = 'customer_feedbacks';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'replied_at' => 'datetime',
            'status_updated_at' => 'datetime',
            'webhook_last_sent_at' => 'datetime',
            'votes_count' => 'integer',
            'unique_tenants_count' => 'integer',
            'priority_score' => 'decimal:2',
            'webhook_attempts' => 'integer',
            'context_json' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function votes(): HasMany
    {
        return $this->hasMany(FeedbackVote::class, 'feedback_id');
    }

    /**
     * Strictly merchant/public-visible timeline updates only.
     */
    public function publicUpdates(): HasMany
    {
        return $this->hasMany(FeedbackUpdate::class, 'feedback_id')
            ->where('visibility', FeedbackUpdateVisibility::PUBLIC->value)
            ->orderBy('created_at')
            ->orderBy('id');
    }

    /**
     * Full timeline including internal_note rows — SuperAdmin only.
     */
    public function allUpdates(): HasMany
    {
        return $this->hasMany(FeedbackUpdate::class, 'feedback_id')
            ->orderBy('created_at')
            ->orderBy('id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(FeedbackAttachment::class, 'feedback_id')
            ->orderBy('id');
    }

    public function duplicateOf(): BelongsTo
    {
        return $this->belongsTo(self::class, 'duplicate_of_id')->withoutGlobalScopes();
    }

    public function duplicates(): HasMany
    {
        return $this->hasMany(self::class, 'duplicate_of_id')->withoutGlobalScopes();
    }

    public function webhookEvents(): HasMany
    {
        return $this->hasMany(FeedbackWebhookEvent::class, 'feedback_id')
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }
}

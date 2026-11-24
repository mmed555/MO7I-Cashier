<?php

declare(strict_types=1);

namespace App\Models;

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
            'votes_count' => 'integer',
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
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NovaAiLog extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'nova_ai_logs';

    protected $guarded = [];

    protected $casts = [
        'actions_triggered' => 'array',
        'context_data' => 'array',
        'feedback_rating' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}

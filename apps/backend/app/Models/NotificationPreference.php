<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationPreference extends Model
{
    use HasFactory;

    protected $table = 'notification_preferences';

    protected $guarded = [];

    protected $casts = [
        'tenant_id' => 'integer',
        'user_id' => 'integer',
        'in_app_enabled' => 'boolean',
        'device_enabled' => 'boolean',
        'sound_enabled' => 'boolean',
        'alert_types' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WhatsAppSession extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'whatsapp_sessions';

    protected $guarded = [];

    protected $hidden = [
        'provider_meta',
    ];

    protected $appends = [
        'is_byo_key',
    ];

    protected $casts = [
        'is_default' => 'boolean',
        'battery_level' => 'integer',
        'last_active_at' => 'datetime',
        'provider_meta' => 'array',
    ];

    public function getIsByoKeyAttribute(): bool
    {
        return (bool) data_get($this->provider_meta, 'is_byo_key', false);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(WhatsAppCampaign::class, 'session_id');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(WhatsAppMessageLog::class, 'session_id');
    }
}

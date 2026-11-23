<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NovaOperationalRule extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'nova_operational_rules';

    protected $guarded = [];

    protected $casts = [
        'conditions' => 'array',
        'action_payload' => 'array',
        'is_active' => 'boolean',
        'last_triggered_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}

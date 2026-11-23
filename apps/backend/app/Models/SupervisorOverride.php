<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupervisorOverride extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'supervisor_overrides';

    protected $guarded = [];

    protected $casts = [
        'metadata' => 'array',
        'is_suspicious' => 'boolean',
        'authorized_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function supervisor()
    {
        return $this->supervisor_type === 'user'
            ? $this->belongsTo(User::class, 'supervisor_id')
            : $this->belongsTo(Employee::class, 'supervisor_id');
    }

    public function cashier()
    {
        return $this->cashier_type === 'user'
            ? $this->belongsTo(User::class, 'cashier_id')
            : $this->belongsTo(Employee::class, 'cashier_id');
    }
}

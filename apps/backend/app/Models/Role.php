<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope('tenant_or_system', function (Builder $builder) {
            $tenantId = app()->bound('current_tenant_id')
                ? app('current_tenant_id')
                : config('tenant.current_id');

            if ($tenantId) {
                $builder->where(function ($q) use ($tenantId) {
                    $q->where('roles.tenant_id', $tenantId)
                      ->orWhereNull('roles.tenant_id');
                });
            }
        });

        static::creating(function ($model) {
            if (empty($model->tenant_id) && app()->bound('current_tenant_id')) {
                $model->tenant_id = app('current_tenant_id');
            }
        });
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function actionPermissions(): HasMany
    {
        return $this->hasMany(ActionPermission::class, 'role_id');
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class, 'role_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'role_id');
    }

    public function hasActionPermission(string $actionCode): bool
    {
        if (is_null($this->tenant_id) && in_array($this->name_en, ['Super Admin', 'Store Admin'], true)) {
            return true;
        }

        $perm = $this->actionPermissions()->where('action_code', $actionCode)->first();
        return $perm ? (bool) $perm->is_allowed : false;
    }
}

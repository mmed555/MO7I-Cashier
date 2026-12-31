<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const PLATFORM_ROLES = ['owner', 'support', 'billing'];

    protected $guarded = [];

    protected $attributes = [
        'is_active' => true,
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'two_factor_enabled' => 'boolean',
            'platform_role' => 'string',
        ];
    }

    public function isSuperAdmin(): bool
    {
        return $this->user_type === 'super_admin';
    }

    public function hasPlatformRole(string|array ...$roles): bool
    {
        if (!$this->isSuperAdmin()) {
            return false;
        }

        $allowed = [];
        foreach ($roles as $role) {
            $parts = is_array($role) ? $role : preg_split('/[,|]/', $role);
            foreach ($parts as $part) {
                $trimmed = trim((string) $part);
                if ($trimmed !== '') {
                    $allowed[] = $trimmed;
                }
            }
        }

        if (empty($allowed)) {
            return true;
        }

        return in_array($this->platform_role, $allowed, true);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function role()
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    public function employee()
    {
        return $this->hasOne(Employee::class, 'user_id');
    }

    public function hasActionPermission(string $actionCode): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        if (!empty($this->role_id)) {
            if (!$this->relationLoaded('role')) {
                $this->load('role');
            }

            if (!$this->role || !$this->role->is_active) {
                return false;
            }

            return $this->role->hasActionPermission($actionCode);
        }

        return in_array($this->user_type, ['owner', 'admin', 'tenant_admin'], true);
    }

    public function auditLogs()
    {
        return $this->hasMany(AuditLog::class, 'actor_id');
    }
}

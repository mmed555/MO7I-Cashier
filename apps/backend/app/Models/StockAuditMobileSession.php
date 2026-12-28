<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockAuditMobileSession extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'stock_audit_mobile_sessions';

    protected $guarded = [];

    protected $hidden = [
        'token_hash',
        'session_token_hash',
        'pin_hash',
    ];

    protected $casts = [
        'tenant_id' => 'integer',
        'stock_audit_id' => 'integer',
        'warehouse_id' => 'integer',
        'requires_pin' => 'boolean',
        'pin_attempts' => 'integer',
        'counted_updates_count' => 'integer',
        'claimed_by_user_id' => 'integer',
        'created_by' => 'integer',
        'revoked_by' => 'integer',
        'expires_at' => 'datetime',
        'session_expires_at' => 'datetime',
        'consumed_at' => 'datetime',
        'submitted_at' => 'datetime',
        'revoked_at' => 'datetime',
        'last_activity_at' => 'datetime',
    ];

    public function audit(): BelongsTo
    {
        return $this->belongsTo(StockAudit::class, 'stock_audit_id');
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }

    public function claimedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'claimed_by_user_id');
    }

    public function isQrExpired(): bool
    {
        return $this->expires_at === null || $this->expires_at->isPast();
    }

    public function isSessionExpired(): bool
    {
        return $this->session_expires_at === null || $this->session_expires_at->isPast();
    }

    public function effectiveStatus(): string
    {
        if ($this->revoked_at !== null || $this->status === 'revoked') {
            return 'revoked';
        }
        if ($this->submitted_at !== null || $this->status === 'submitted') {
            return 'submitted';
        }
        if ($this->status === 'claimed') {
            return $this->isSessionExpired() ? 'expired' : 'claimed';
        }
        if ($this->consumed_at !== null) {
            return 'claimed';
        }
        if ($this->isQrExpired()) {
            return 'expired';
        }

        return 'active';
    }
}

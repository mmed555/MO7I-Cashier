<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Safe extends Model
{
    use BelongsToTenant;
    use HasFactory;
    use SoftDeletes;

    protected $guarded = [];

    protected $casts = [
        'opening_balance' => 'decimal:2',
        'current_balance' => 'decimal:2',
        'min_balance_limit' => 'decimal:2',
        'max_balance_limit' => 'decimal:2',
        'allow_overdraft' => 'boolean',
    ];

    protected $appends = ['name'];

    public function getNameAttribute(): string
    {
        return $this->attributes['name_ar'] ?? $this->name_ar ?? $this->attributes['name_en'] ?? $this->code ?? '';
    }

    protected static function booted(): void
    {
        static::creating(function (Safe $safe) {
            if (isset($safe->name) && empty($safe->name_ar)) {
                $safe->name_ar = $safe->name;
                unset($safe->name);
            }
            if (empty($safe->code)) {
                $safe->code = 'SAFE-' . strtoupper(uniqid());
            }
        });
    }

    public function custodian()
    {
        return $this->belongsTo(User::class, 'custodian_id');
    }

    public function transactions()
    {
        return $this->hasMany(SafeTransaction::class, 'safe_id')->latest('id');
    }

    public function outgoingTransfers()
    {
        return $this->hasMany(SafeTransfer::class, 'from_safe_id');
    }

    public function incomingTransfers()
    {
        return $this->hasMany(SafeTransfer::class, 'to_safe_id');
    }

    public function vouchers()
    {
        return $this->hasMany(CashVoucher::class, 'safe_id');
    }

    public function expenses()
    {
        return $this->hasMany(Expense::class, 'safe_id');
    }

    public function drawerOpenLogs()
    {
        return $this->hasMany(DrawerOpenLog::class, 'safe_id');
    }
}

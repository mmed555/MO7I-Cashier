<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EmployeeAdvance extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'amount' => 'decimal:2',
        'deducted_amount' => 'decimal:2',
        'remaining_amount' => 'decimal:2',
        'request_date' => 'date:Y-m-d',
        'disbursed_at' => 'datetime',
        'deducted_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $advance): void {
            if (!isset($advance->deducted_amount)) {
                $advance->deducted_amount = 0;
            }
            if (!isset($advance->remaining_amount)) {
                $advance->remaining_amount = $advance->status === 'deducted' ? 0 : ($advance->amount ?? 0);
            }
        });
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function safe(): BelongsTo
    {
        return $this->belongsTo(Safe::class, 'safe_id');
    }

    public function disbursedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'disbursed_by');
    }

    public function deductions(): HasMany
    {
        return $this->hasMany(EmployeeAdvanceDeduction::class, 'advance_id');
    }
}

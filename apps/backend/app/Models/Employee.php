<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Hash;

class Employee extends Model
{
    use HasFactory, SoftDeletes, BelongsToTenant;

    protected $guarded = [];

    protected $hidden = [
        'password_hash',
        'pin_code_hash',
    ];

    protected $appends = [
        'has_pin',
    ];

    protected $casts = [
        'hire_date' => 'date:Y-m-d',
        'base_salary' => 'decimal:2',
    ];

    public function getHasPinAttribute(): bool
    {
        return !empty($this->attributes['pin_code_hash'] ?? null);
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    public function workShift(): BelongsTo
    {
        return $this->belongsTo(WorkShift::class, 'work_shift_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function attendanceLogs(): HasMany
    {
        return $this->hasMany(AttendanceLog::class, 'employee_id');
    }

    public function leaves(): HasMany
    {
        return $this->hasMany(EmployeeLeave::class, 'employee_id');
    }

    public function advances(): HasMany
    {
        return $this->hasMany(EmployeeAdvance::class, 'employee_id');
    }

    public function payrolls(): HasMany
    {
        return $this->hasMany(PayrollRecord::class, 'employee_id');
    }

    public function deliveryAgent()
    {
        return $this->hasOne(DeliveryAgent::class, 'employee_id');
    }

    /**
     * Verify POS Quick PIN code (4-6 digits)
     */
    public function verifyPin(string $pin): bool
    {
        if (empty($this->pin_code_hash)) {
            return false;
        }

        return Hash::check($pin, $this->pin_code_hash);
    }

    /**
     * Check if employee has permission for a specific action
     */
    public function hasActionPermission(string $actionCode): bool
    {
        if (!$this->role) {
            $this->load('role');
        }

        return $this->role ? $this->role->hasActionPermission($actionCode) : false;
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DrawerOpenLog extends Model
{
    use HasFactory, BelongsToTenant;

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = [
        'opened_at' => 'datetime',
    ];

    public function safe()
    {
        return $this->belongsTo(Safe::class, 'safe_id');
    }

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }

    public function cashier()
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function authorizer()
    {
        return $this->belongsTo(User::class, 'authorized_by');
    }
}

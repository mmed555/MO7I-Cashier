<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SafeVoucherCategory extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'is_pos_quick_tag' => 'boolean',
        'requires_supervisor_approval' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function vouchers()
    {
        return $this->hasMany(CashVoucher::class, 'category_id');
    }
}

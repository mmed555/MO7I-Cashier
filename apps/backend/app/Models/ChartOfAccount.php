<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ChartOfAccount extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'chart_of_accounts';

    protected $guarded = [];

    protected $casts = [
        'is_leaf' => 'boolean',
        'is_system' => 'boolean',
        'is_active' => 'boolean',
        'current_balance' => 'decimal:2',
        'level' => 'integer',
    ];

    public function parent()
    {
        return $this->belongsTo(ChartOfAccount::class, 'parent_id');
    }

    public function children()
    {
        return $this->hasMany(ChartOfAccount::class, 'parent_id')->orderBy('code', 'asc');
    }

    public function journalLines()
    {
        return $this->hasMany(JournalEntryLine::class, 'account_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class PageActionMeta extends Model
{
    use HasFactory;

    protected $table = 'page_actions_meta';
    protected $guarded = [];

    public function page()
    {
        return $this->belongsTo(SystemPage::class, 'page_id');
    }
}

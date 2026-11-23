<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class SystemPage extends Model
{
    use HasFactory;

    protected $table = 'system_pages';
    protected $guarded = [];

    protected $casts = [
        'is_active'   => 'boolean',
        'is_menu_item'=> 'boolean',
        'sort_order'  => 'integer',
    ];

    public function parent()
    {
        return $this->belongsTo(SystemPage::class, 'parent_id');
    }

    public function children()
    {
        return $this->hasMany(SystemPage::class, 'parent_id')->orderBy('sort_order', 'asc');
    }

    public function actions()
    {
        return $this->hasMany(PageActionMeta::class, 'page_id');
    }

    public function section()
    {
        return $this->belongsTo(PageSection::class, 'section_id');
    }
}

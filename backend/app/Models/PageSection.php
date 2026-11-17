<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class PageSection extends Model
{
    use HasFactory;

    protected $table = 'page_sections';
    protected $guarded = [];

    protected $casts = [
        'is_active'  => 'boolean',
        'sort_order' => 'integer',
    ];

    public function pages()
    {
        return $this->hasMany(SystemPage::class, 'section_id')->orderBy('sort_order', 'asc');
    }
}

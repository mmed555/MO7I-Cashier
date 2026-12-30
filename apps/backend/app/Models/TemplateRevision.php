<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TemplateRevision extends Model
{
    use HasFactory;

    protected $table = 'template_revisions';

    protected $guarded = [];

    protected $casts = [
        'tenant_id' => 'integer',
        'branch_id' => 'integer',
        'version' => 'integer',
        'snapshot_json' => 'array',
        'created_by' => 'integer',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

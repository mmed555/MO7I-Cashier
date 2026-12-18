<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GlobalCatalogProduct extends Model
{
    use HasFactory;

    public const STATUS_PENDING_REVIEW = 'pending_review';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_ARCHIVED = 'archived';

    public const SOURCE_ADMIN = 'admin';
    public const SOURCE_MERCHANT = 'merchant_submission';

    protected $guarded = [];

    protected $casts = [
        'is_scale_item' => 'boolean',
        'suggested_retail_price' => 'float',
        'units_json' => 'array',
        'images_json' => 'array',
        'quality_checklist' => 'array',
        'verified_at' => 'datetime',
        'imports_count' => 'integer',
    ];

    public function sourceTenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'source_tenant_id');
    }

    public function submittedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by_user_id');
    }

    public function verifiedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by_user_id');
    }
}

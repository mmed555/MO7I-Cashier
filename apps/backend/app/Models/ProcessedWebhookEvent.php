<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProcessedWebhookEvent extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'signature_verified' => 'boolean',
            'attempt_count' => 'integer',
            'provider_created_at' => 'datetime',
            'period_end_at' => 'datetime',
            'processed_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function checkout(): BelongsTo
    {
        return $this->belongsTo(PendingPlatformCheckout::class, 'checkout_id');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(PlatformInvoice::class, 'platform_invoice_id');
    }
}

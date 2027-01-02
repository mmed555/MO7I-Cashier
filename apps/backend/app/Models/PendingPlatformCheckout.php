<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PendingPlatformCheckout extends Model
{
    protected $guarded = [];

    protected $hidden = [
        'onboarding_payload',
    ];

    protected function casts(): array
    {
        return [
            'expected_amount_cents' => 'integer',
            'onboarding_payload' => 'array',
            'pii_redacted_at' => 'datetime',
            'expires_at' => 'datetime',
            'consumed_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'plan_id');
    }

    public function supersededBy(): BelongsTo
    {
        return $this->belongsTo(self::class, 'superseded_by_checkout_id');
    }

    public function webhookEvents(): HasMany
    {
        return $this->hasMany(ProcessedWebhookEvent::class, 'checkout_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(PlatformInvoice::class, 'pending_checkout_id');
    }
}

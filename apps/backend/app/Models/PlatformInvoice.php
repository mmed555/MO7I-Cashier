<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PlatformInvoice extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'amount_cents' => 'integer',
            'refunded_amount_cents' => 'integer',
            'has_open_dispute' => 'boolean',
            'period_start' => 'datetime',
            'period_end' => 'datetime',
            'paid_at' => 'datetime',
            'due_date' => 'datetime',
        ];
    }

    public static function generateNextInvoiceNumber(): string
    {
        $date = now()->utc()->format('Ymd');

        if (DB::getDriverName() === 'pgsql') {
            $row = DB::selectOne("SELECT nextval('platform_invoice_number_seq') AS seq");
            $seq = str_pad((string) ($row->seq ?? 1), 6, '0', STR_PAD_LEFT);
            return "INV-{$date}-{$seq}";
        }

        return 'INV-'.$date.'-'.strtoupper(Str::random(10));
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'plan_id');
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function pendingCheckout(): BelongsTo
    {
        return $this->belongsTo(PendingPlatformCheckout::class, 'pending_checkout_id');
    }

    public function webhookEvents(): HasMany
    {
        return $this->hasMany(ProcessedWebhookEvent::class, 'platform_invoice_id');
    }
}

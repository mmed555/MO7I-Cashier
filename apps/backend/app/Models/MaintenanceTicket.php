<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class MaintenanceTicket extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $hidden = [
        'passcode',
    ];

    protected $casts = [
        'accessories_received' => 'array',
        'cost_estimate' => 'decimal:2',
        'labor_cost' => 'decimal:2',
        'parts_cost' => 'decimal:2',
        'total_price' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'warranty_duration_days' => 'integer',
        'warranty_expires_at' => 'datetime',
        'completed_at' => 'datetime',
        'delivered_at' => 'datetime',
        'technician_id' => 'integer',
        'customer_id' => 'integer',
        'created_by' => 'integer',
    ];

    public const STATUS_RECEIVED = 'received';
    public const STATUS_DIAGNOSING = 'diagnosing';
    public const STATUS_QUOTED = 'quoted';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_IN_PROGRESS = 'in_progress';
    public const STATUS_READY_FOR_PICKUP = 'ready_for_pickup';
    public const STATUS_DELIVERED = 'delivered';
    public const STATUS_UNREPAIRABLE = 'unrepairable';
    public const STATUS_CANCELLED = 'cancelled';

    public const ALLOWED_STATUSES = [
        self::STATUS_RECEIVED,
        self::STATUS_DIAGNOSING,
        self::STATUS_QUOTED,
        self::STATUS_APPROVED,
        self::STATUS_IN_PROGRESS,
        self::STATUS_READY_FOR_PICKUP,
        self::STATUS_DELIVERED,
        self::STATUS_UNREPAIRABLE,
        self::STATUS_CANCELLED,
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function partsUsed(): HasMany
    {
        return $this->hasMany(MaintenancePartUsed::class, 'maintenance_ticket_id');
    }

    public function warranties(): HasMany
    {
        return $this->hasMany(ProductWarranty::class, 'maintenance_ticket_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function technician(): BelongsTo
    {
        return $this->belongsTo(User::class, 'technician_id');
    }

    /**
     * Generate sequential ticket number: MT-YYYYMMDD-XXXX
     */
    public static function generateTicketNumber(?int $tenantId = null): string
    {
        $today = Carbon::today()->format('Ymd');
        $prefix = "MT-{$today}-";

        $lastTicket = self::withoutGlobalScopes()
            ->when($tenantId, fn($q) => $q->where('tenant_id', $tenantId))
            ->where('ticket_number', 'like', "{$prefix}%")
            ->orderBy('id', 'desc')
            ->first();

        $sequence = 1;
        if ($lastTicket && preg_match('/MT-\d{8}-(\d{4})/', $lastTicket->ticket_number, $matches)) {
            $sequence = ((int) $matches[1]) + 1;
        }

        return $prefix . str_pad((string) $sequence, 4, '0', STR_PAD_LEFT);
    }

    /**
     * Validate whether transitioning from current status to target status is valid.
     */
    public function canTransitionTo(string $targetStatus): bool
    {
        if ($this->status === $targetStatus) {
            return true;
        }

        // Terminal states cannot be easily changed except reopen
        if (in_array($this->status, [self::STATUS_DELIVERED, self::STATUS_CANCELLED, self::STATUS_UNREPAIRABLE])) {
            return false;
        }

        // Allow cancellation or unrepairable from active states
        if (in_array($targetStatus, [self::STATUS_CANCELLED, self::STATUS_UNREPAIRABLE])) {
            return true;
        }

        $allowedTransitions = [
            self::STATUS_RECEIVED => [self::STATUS_DIAGNOSING, self::STATUS_QUOTED, self::STATUS_IN_PROGRESS],
            self::STATUS_DIAGNOSING => [self::STATUS_QUOTED, self::STATUS_APPROVED, self::STATUS_IN_PROGRESS],
            self::STATUS_QUOTED => [self::STATUS_APPROVED, self::STATUS_IN_PROGRESS],
            self::STATUS_APPROVED => [self::STATUS_IN_PROGRESS, self::STATUS_READY_FOR_PICKUP],
            self::STATUS_IN_PROGRESS => [self::STATUS_READY_FOR_PICKUP],
            self::STATUS_READY_FOR_PICKUP => [self::STATUS_DELIVERED, self::STATUS_IN_PROGRESS],
        ];

        return in_array($targetStatus, $allowedTransitions[$this->status] ?? []);
    }

    /**
     * Recalculate ticket totals from parts used and labor cost.
     */
    public function recalculateTotals(): void
    {
        $parts = $this->partsUsed()->get();

        $partsCostTotal = (float) $parts->sum('subtotal_cost');
        $partsPriceTotal = (float) $parts->sum('subtotal_price');
        $laborCost = (float) $this->labor_cost;

        $this->parts_cost = round($partsCostTotal, 2);
        $this->total_price = round($laborCost + $partsPriceTotal, 2);

        // Update payment status
        if ((float) $this->paid_amount >= (float) $this->total_price && (float) $this->total_price > 0) {
            $this->payment_status = 'paid';
        } elseif ((float) $this->paid_amount > 0) {
            $this->payment_status = 'partial';
        } else {
            $this->payment_status = 'unpaid';
        }

        $this->save();
    }

    /**
     * Deduct stock for all spare parts linked to inventory.
     */
    public function deductSparePartsStock(?int $userId = null): void
    {
        $parts = $this->partsUsed()
            ->whereNotNull('product_id')
            ->whereNotNull('warehouse_id')
            ->where('is_stock_deducted', false)
            ->get();

        foreach ($parts as $part) {
            $inventory = WarehouseInventory::where('warehouse_id', $part->warehouse_id)
                ->where('product_id', $part->product_id)
                ->first();

            $currentQty = $inventory ? (float) $inventory->quantity : 0.00;
            $deductQty = (float) $part->quantity;
            $newQty = max(0, $currentQty - $deductQty);

            if ($inventory) {
                $inventory->quantity = $newQty;
                $inventory->save();
            } else {
                WarehouseInventory::create([
                    'tenant_id' => $this->tenant_id,
                    'warehouse_id' => $part->warehouse_id,
                    'product_id' => $part->product_id,
                    'quantity' => 0.00,
                    'reserved_quantity' => 0.00,
                ]);
            }

            // Create stock transaction audit entry
            StockTransaction::create([
                'tenant_id' => $this->tenant_id,
                'warehouse_id' => $part->warehouse_id,
                'product_id' => $part->product_id,
                'type' => 'out',
                'quantity' => $deductQty,
                'balance_after' => $newQty,
                'reference_type' => 'maintenance_ticket',
                'reference_id' => $this->id,
                'notes' => "صرف قطع غيار تذكرة صيانة رقم {$this->ticket_number}: {$part->part_name}",
                'created_by' => $userId,
            ]);

            $part->is_stock_deducted = true;
            $part->save();
        }
    }

    /**
     * Create or update warranty record on ticket delivery.
     */
    public function issueWarrantyOnDelivery(): ?ProductWarranty
    {
        if ($this->warranty_duration_days <= 0) {
            return null;
        }

        $startDate = Carbon::today();
        $endDate = Carbon::today()->addDays($this->warranty_duration_days);

        $this->warranty_expires_at = $endDate->endOfDay();
        $this->save();

        return ProductWarranty::updateOrCreate(
            [
                'tenant_id' => $this->tenant_id,
                'maintenance_ticket_id' => $this->id,
            ],
            [
                'serial_number' => $this->serial_number ?: $this->ticket_number,
                'product_name' => "إصلاح {$this->brand} {$this->model}",
                'customer_id' => $this->customer_id,
                'customer_name' => $this->customer_name,
                'customer_phone' => $this->customer_phone,
                'start_date' => $startDate->toDateString(),
                'end_date' => $endDate->toDateString(),
                'status' => 'active',
                'terms' => "ضمان صيانة وإصلاح لمدة {$this->warranty_duration_days} يوم يشمل القطع والعمل المنجز.",
                'notes' => "صادر آلياً عند تسليم تذكرة الصيانة رقم {$this->ticket_number}",
            ]
        );
    }
}

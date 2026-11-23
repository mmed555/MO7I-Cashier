<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class LoyaltyPoint extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'points_earned' => 'integer',
        'points_redeemed' => 'integer',
        'balance_after' => 'integer',
        'amount_spent' => 'decimal:2',
        'discount_received' => 'decimal:2',
    ];

    // Standard conversion constants:
    // 1 point per 10 currency units spent
    public const SPEND_PER_POINT = 10.0;
    // 1 point = 0.10 currency discount (10 points = 1 currency unit)
    public const DISCOUNT_PER_POINT = 0.10;

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'sales_invoice_id');
    }

    /**
     * Earn points for a customer based on money spent.
     */
    public static function earn(Customer $customer, float $amountSpent, ?int $invoiceId = null, ?string $notes = null): self
    {
        return DB::transaction(function () use ($customer, $amountSpent, $invoiceId, $notes) {
            $customer = Customer::lockForUpdate()->find($customer->id);
            $pointsToEarn = (int) floor($amountSpent / self::SPEND_PER_POINT);
            if ($pointsToEarn < 0) {
                $pointsToEarn = 0;
            }

            $newBalance = ($customer->loyalty_points ?? 0) + $pointsToEarn;
            $customer->loyalty_points = $newBalance;
            $customer->save();

            return self::create([
                'tenant_id' => $customer->tenant_id ?? app('current_tenant_id'),
                'customer_id' => $customer->id,
                'sales_invoice_id' => $invoiceId,
                'type' => 'earn',
                'points_earned' => $pointsToEarn,
                'points_redeemed' => 0,
                'balance_after' => $newBalance,
                'amount_spent' => $amountSpent,
                'discount_received' => 0,
                'notes' => $notes ?: "اكتساب نقاط عن فاتورة بقيمة " . number_format($amountSpent, 2),
            ]);
        });
    }

    /**
     * Redeem points for checkout discount balance.
     */
    public static function redeem(Customer $customer, int $pointsToRedeem, ?int $invoiceId = null, ?string $notes = null): array
    {
        return DB::transaction(function () use ($customer, $pointsToRedeem, $invoiceId, $notes) {
            $customer = Customer::lockForUpdate()->find($customer->id);
            $currentBalance = (int) ($customer->loyalty_points ?? 0);

            if ($pointsToRedeem <= 0) {
                return [
                    'success' => false,
                    'message' => 'عدد النقاط المراد استبدالها يجب أن يكون أكبر من الصفر',
                    'discount_amount' => 0,
                ];
            }

            if ($pointsToRedeem > $currentBalance) {
                return [
                    'success' => false,
                    'message' => "رصيد النقاط غير كافٍ. الرصيد الحالي: {$currentBalance} نقطة",
                    'discount_amount' => 0,
                ];
            }

            $discountAmount = round($pointsToRedeem * self::DISCOUNT_PER_POINT, 2);
            $newBalance = $currentBalance - $pointsToRedeem;
            $customer->loyalty_points = $newBalance;
            $customer->save();

            $record = self::create([
                'tenant_id' => $customer->tenant_id ?? app('current_tenant_id'),
                'customer_id' => $customer->id,
                'sales_invoice_id' => $invoiceId,
                'type' => 'redeem',
                'points_earned' => 0,
                'points_redeemed' => $pointsToRedeem,
                'balance_after' => $newBalance,
                'amount_spent' => 0,
                'discount_received' => $discountAmount,
                'notes' => $notes ?: "استبدال {$pointsToRedeem} نقطة بخصم " . number_format($discountAmount, 2),
            ]);

            return [
                'success' => true,
                'discount_amount' => $discountAmount,
                'points_redeemed' => $pointsToRedeem,
                'remaining_balance' => $newBalance,
                'record' => $record,
            ];
        });
    }

    /**
     * Manually adjust points balance.
     */
    public static function adjust(Customer $customer, int $pointsChange, string $notes): self
    {
        return DB::transaction(function () use ($customer, $pointsChange, $notes) {
            $customer = Customer::lockForUpdate()->find($customer->id);
            $currentBalance = (int) ($customer->loyalty_points ?? 0);
            $newBalance = max(0, $currentBalance + $pointsChange);

            $customer->loyalty_points = $newBalance;
            $customer->save();

            return self::create([
                'tenant_id' => $customer->tenant_id ?? app('current_tenant_id'),
                'customer_id' => $customer->id,
                'type' => 'adjust',
                'points_earned' => $pointsChange > 0 ? $pointsChange : 0,
                'points_redeemed' => $pointsChange < 0 ? abs($pointsChange) : 0,
                'balance_after' => $newBalance,
                'notes' => $notes,
            ]);
        });
    }
}

<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Coupon extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'discount_value' => 'decimal:2',
        'min_spend' => 'decimal:2',
        'max_discount' => 'decimal:2',
        'usage_limit' => 'integer',
        'times_used' => 'integer',
        'expires_at' => 'datetime',
        'is_active' => 'boolean',
    ];

    /**
     * Mutator to always uppercase code.
     */
    public function setCodeAttribute($value): void
    {
        $this->attributes['code'] = strtoupper(trim((string) $value));
    }

    /**
     * Scope active coupons.
     */
    public function scopeActive($query)
    {
        $now = Carbon::now();

        return $query->where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('expires_at')
                  ->orWhere('expires_at', '>=', $now);
            })
            ->where(function ($q) {
                $q->whereNull('usage_limit')
                  ->orWhereRaw('times_used < usage_limit');
            });
    }

    /**
     * Validate coupon against cart subtotal and compute discount.
     */
    public function validateCart(float $subtotal): array
    {
        if (!$this->is_active) {
            return [
                'valid' => false,
                'discount' => 0,
                'message' => 'كوبون الخصم غير نشط أو تم إيقافه',
            ];
        }

        $now = Carbon::now();
        if ($this->expires_at && $now->gt($this->expires_at)) {
            return [
                'valid' => false,
                'discount' => 0,
                'message' => 'انتهت صلاحية هذا الكوبون',
            ];
        }

        if ($this->usage_limit !== null && $this->times_used >= $this->usage_limit) {
            return [
                'valid' => false,
                'discount' => 0,
                'message' => 'وصل هذا الكوبون إلى الحد الأقصى لعدد مرات الاستخدام',
            ];
        }

        if ($subtotal < (float) $this->min_spend) {
            return [
                'valid' => false,
                'discount' => 0,
                'message' => 'الحد الأدنى لقيمة الطلب لتفعيل هذا الكوبون هو ' . number_format($this->min_spend, 2),
            ];
        }

        $discount = 0.0;
        if ($this->discount_type === 'percentage') {
            $raw = ($subtotal * (float) $this->discount_value) / 100;
            if ($this->max_discount !== null && (float) $this->max_discount > 0) {
                $discount = min($raw, (float) $this->max_discount);
            } else {
                $discount = min($raw, $subtotal);
            }
        } else {
            // Fixed discount
            $discount = min((float) $this->discount_value, $subtotal);
        }

        $discount = round($discount, 2);

        return [
            'valid' => true,
            'discount' => $discount,
            'code' => $this->code,
            'discount_type' => $this->discount_type,
            'discount_value' => (float) $this->discount_value,
            'message' => 'تم تطبيق الكوبون بنجاح وفرت ' . number_format($discount, 2),
            'coupon_id' => $this->id,
        ];
    }

    /**
     * Increment usage counter.
     */
    public function recordUsage(): void
    {
        $this->increment('times_used');
    }
}

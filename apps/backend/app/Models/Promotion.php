<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Promotion extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'rules_payload' => 'array',
        'start_date' => 'datetime',
        'end_date' => 'datetime',
        'min_purchase_amount' => 'decimal:2',
        'is_active' => 'boolean',
        'priority' => 'integer',
    ];

    /**
     * Scope active promotions within date range.
     */
    public function scopeActive($query)
    {
        $now = Carbon::now();

        return $query->where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('start_date')
                  ->orWhere('start_date', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('end_date')
                  ->orWhere('end_date', '>=', $now);
            })
            ->orderBy('priority', 'desc');
    }

    /**
     * Calculate discount for a given set of cart items and cart subtotal.
     * Items format: [['product_id' => int, 'quantity' => float, 'unit_price' => float]]
     */
    public function calculateDiscount(array $items, float $cartSubtotal): array
    {
        if (!$this->is_active) {
            return ['applies' => false, 'discount' => 0, 'reason' => 'العرض الترويجي غير نشط'];
        }

        $now = Carbon::now();
        if ($this->start_date && $now->lt($this->start_date)) {
            return ['applies' => false, 'discount' => 0, 'reason' => 'العرض الترويجي لم يبدأ بعد'];
        }
        if ($this->end_date && $now->gt($this->end_date)) {
            return ['applies' => false, 'discount' => 0, 'reason' => 'انتهت صلاحية العرض الترويجي'];
        }

        if ($cartSubtotal < (float) $this->min_purchase_amount) {
            return [
                'applies' => false,
                'discount' => 0,
                'reason' => 'الحد الأدنى للطلب للاستفادة من العرض هو ' . $this->min_purchase_amount,
            ];
        }

        $rules = $this->rules_payload ?? [];
        $discount = 0.0;
        $applies = false;
        $details = '';

        switch ($this->type) {
            case 'percentage':
                $pct = (float) ($rules['discount_percentage'] ?? 0);
                if ($pct <= 0) break;

                $targetProductIds = $rules['applicable_product_ids'] ?? [];
                if (!empty($targetProductIds)) {
                    $eligibleSubtotal = 0.0;
                    foreach ($items as $item) {
                        if (in_array($item['product_id'], $targetProductIds)) {
                            $eligibleSubtotal += ($item['quantity'] * $item['unit_price']);
                        }
                    }
                    if ($eligibleSubtotal > 0) {
                        $discount = round(($eligibleSubtotal * $pct) / 100, 2);
                        $applies = true;
                        $details = "خصم {$pct}% على منتجات محددة";
                    }
                } else {
                    $discount = round(($cartSubtotal * $pct) / 100, 2);
                    $applies = true;
                    $details = "خصم {$pct}% على إجمالي السلة";
                }
                break;

            case 'fixed_amount':
                $fixed = (float) ($rules['discount_amount'] ?? 0);
                if ($fixed > 0) {
                    $discount = min($fixed, $cartSubtotal);
                    $applies = true;
                    $details = "خصم مبلغ ثابت بقيمة {$discount}";
                }
                break;

            case 'bogo':
                // Buy X get Y free or at discounted rate
                // buy_product_id, buy_quantity, get_product_id, get_quantity, discount_percentage
                $buyProductId = (int) ($rules['buy_product_id'] ?? 0);
                $buyQty = (float) ($rules['buy_quantity'] ?? 1);
                $getProductId = (int) ($rules['get_product_id'] ?? $buyProductId);
                $getQty = (float) ($rules['get_quantity'] ?? 1);
                $freePct = (float) ($rules['discount_percentage'] ?? 100);

                // Find buy item quantity
                $actualBuyQty = 0;
                $getItemPrice = 0;
                $actualGetQty = 0;

                foreach ($items as $item) {
                    if ($item['product_id'] == $buyProductId) {
                        $actualBuyQty += $item['quantity'];
                    }
                    if ($item['product_id'] == $getProductId) {
                        $actualGetQty += $item['quantity'];
                        $getItemPrice = (float) $item['unit_price'];
                    }
                }

                if ($buyProductId == $getProductId) {
                    // e.g. Buy 2 get 1 free -> need at least buyQty + getQty in cart
                    $neededPerSet = $buyQty + $getQty;
                    $sets = floor($actualBuyQty / $neededPerSet);
                    if ($sets > 0) {
                        $freeItems = $sets * $getQty;
                        $discount = round(($freeItems * $getItemPrice * $freePct) / 100, 2);
                        $applies = true;
                        $details = "عرض اشترِ {$buyQty} واحصل على {$getQty} مجاناً ({$sets} أطقم)";
                    }
                } else {
                    // Different buy and get products
                    if ($actualBuyQty >= $buyQty && $actualGetQty >= $getQty) {
                        $sets = min(floor($actualBuyQty / $buyQty), floor($actualGetQty / $getQty));
                        $freeItems = $sets * $getQty;
                        $discount = round(($freeItems * $getItemPrice * $freePct) / 100, 2);
                        $applies = true;
                        $details = "عرض شراء مركب: {$sets} أطقم مؤهلة";
                    }
                }
                break;

            case 'bundle':
                // Bundle of multiple products together for a bundle_price or bundle_discount_amount
                $bundleProductIds = $rules['bundle_product_ids'] ?? [];
                $bundlePrice = isset($rules['bundle_price']) ? (float) $rules['bundle_price'] : null;
                $bundleDiscount = isset($rules['bundle_discount_amount']) ? (float) $rules['bundle_discount_amount'] : null;

                if (!empty($bundleProductIds)) {
                    // Check if all bundle products are present in cart
                    $cartProductCounts = [];
                    $cartProductPrices = [];
                    foreach ($items as $item) {
                        $pid = $item['product_id'];
                        $cartProductCounts[$pid] = ($cartProductCounts[$pid] ?? 0) + $item['quantity'];
                        $cartProductPrices[$pid] = (float) $item['unit_price'];
                    }

                    $canBundle = true;
                    $maxBundles = PHP_INT_MAX;
                    $sumStandardPrice = 0.0;

                    foreach ($bundleProductIds as $bId) {
                        if (empty($cartProductCounts[$bId]) || $cartProductCounts[$bId] < 1) {
                            $canBundle = false;
                            break;
                        }
                        $maxBundles = min($maxBundles, (int) floor($cartProductCounts[$bId]));
                        $sumStandardPrice += ($cartProductPrices[$bId] ?? 0);
                    }

                    if ($canBundle && $maxBundles > 0) {
                        if ($bundlePrice !== null) {
                            $savingsPerBundle = max(0, $sumStandardPrice - $bundlePrice);
                            $discount = round($savingsPerBundle * $maxBundles, 2);
                        } elseif ($bundleDiscount !== null) {
                            $discount = round($bundleDiscount * $maxBundles, 2);
                        }
                        if ($discount > 0) {
                            $applies = true;
                            $details = "عرض باقة منتجات ({$maxBundles} باقات)";
                        }
                    }
                }
                break;
        }

        return [
            'applies' => $applies,
            'discount' => $discount,
            'reason' => $details ?: ($applies ? 'تم تطبيق العرض الترويجي' : 'لم تنطبق شروط العرض'),
            'promotion_id' => $this->id,
            'promotion_name' => $this->name,
            'type' => $this->type,
        ];
    }
}

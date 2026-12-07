<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PriceQuotationItem extends Model
{
    use BelongsToTenant, HasFactory;

    protected $guarded = [];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'discount_rate' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'tax_rate' => 'decimal:2',
        'tax_amount' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'total_amount' => 'decimal:2',
    ];

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(PriceQuotation::class, 'price_quotation_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * Calculate line item totals automatically.
     */
    public static function calculateLineTotals(float $qty, float $price, float $discountRate = 0, float $taxRate = 0): array
    {
        $rawSubtotal = round($qty * $price, 2);
        $discountAmount = round(($rawSubtotal * $discountRate) / 100, 2);
        $taxableAmount = max(0, $rawSubtotal - $discountAmount);
        $taxAmount = round(($taxableAmount * $taxRate) / 100, 2);
        $total = round($taxableAmount + $taxAmount, 2);

        return [
            'subtotal' => $rawSubtotal,
            'discount_amount' => $discountAmount,
            'tax_amount' => $taxAmount,
            'total_amount' => $total,
        ];
    }
}

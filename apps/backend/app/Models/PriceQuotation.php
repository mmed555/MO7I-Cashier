<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Exception;

class PriceQuotation extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'issue_date' => 'date',
        'valid_until' => 'date',
        'subtotal' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'tax_amount' => 'decimal:2',
        'total_amount' => 'decimal:2',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(PriceQuotationItem::class, 'price_quotation_id');
    }

    public function convertedInvoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'converted_sales_invoice_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Recalculate quotation totals based on line items.
     */
    public function recalculateTotals(): void
    {
        $subtotal = 0.0;
        $discount = 0.0;
        $tax = 0.0;
        $total = 0.0;

        foreach ($this->items as $item) {
            $subtotal += (float) $item->subtotal;
            $discount += (float) $item->discount_amount;
            $tax += (float) $item->tax_amount;
            $total += (float) $item->total_amount;
        }

        $this->update([
            'subtotal' => round($subtotal, 2),
            'discount_amount' => round($discount, 2),
            'tax_amount' => round($tax, 2),
            'total_amount' => round($total, 2),
        ]);
    }

    /**
     * Convert this quotation into an official Sales Invoice.
     */
    public function convertToSalesInvoice(?int $cashierId = null, ?int $shiftId = null): SalesInvoice
    {
        if ($this->status === 'converted' || $this->converted_sales_invoice_id) {
            throw new Exception("عرض السعر رقم {$this->quote_number} تم تحويله مسبقاً لفاتورة مبيعات.");
        }

        return DB::transaction(function () use ($cashierId, $shiftId) {
            // Eager load items
            $this->loadMissing('items');

            if ($this->items->isEmpty()) {
                throw new Exception("لا يمكن تحويل عرض سعر فارغ بدون أصناف.");
            }

            // Generate invoice number
            $invoiceNumber = 'INV-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -5));

            $salesInvoice = SalesInvoice::create([
                'tenant_id' => $this->tenant_id ?? app('current_tenant_id'),
                'invoice_no' => $invoiceNumber,
                'invoice_type' => 'quotation_converted',
                'status' => 'completed',
                'source' => 'PriceQuotation',
                'payment_method' => 'credit', // Default converted quotation payment method
                'shift_id' => $shiftId,
                'cashier_id' => $cashierId,
                'customer_id' => $this->customer_id,
                'client_name' => $this->customer_name ?: ($this->customer?->name ?? 'عميل عرض أسعار'),
                'client_phone' => $this->customer_phone ?: ($this->customer?->phone_1 ?? null),
                'subtotal' => $this->subtotal,
                'discount_amount' => $this->discount_amount,
                'tax_amount' => $this->tax_amount,
                'delivery_fee' => 0.00,
                'total_net' => $this->total_amount,
                'paid_amount' => 0.00,
                'remaining_amount' => $this->total_amount,
                'notes' => "محولة من عرض السعر رقم: {$this->quote_number}. " . ($this->notes ? "ملاحظات: {$this->notes}" : ''),
            ]);

            // Create sales invoice items
            foreach ($this->items as $item) {
                SalesInvoiceItem::create([
                    'invoice_id' => $salesInvoice->id,
                    'product_id' => $item->product_id,
                    'product_name' => $item->product_name,
                    'unit_name' => $item->unit_name ?? 'قطعة',
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'discount_amount' => $item->discount_amount,
                    'tax_amount' => $item->tax_amount,
                    'total_price' => $item->total_amount,
                ]);
            }

            // Update quotation status
            $this->update([
                'status' => 'converted',
                'converted_sales_invoice_id' => $salesInvoice->id,
            ]);

            return $salesInvoice;
        });
    }
}

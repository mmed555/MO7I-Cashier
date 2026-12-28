<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\BelongsToTenant;
use Illuminate\Support\Str;

class SalesInvoice extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected static function booted(): void
    {
        static::creating(function (SalesInvoice $invoice): void {
            if (empty($invoice->public_token)) {
                $invoice->public_token = self::generateUniquePublicToken();
            }
        });
    }

    public function ensurePublicToken(): string
    {
        if (!empty($this->public_token)) {
            return (string) $this->public_token;
        }

        $this->public_token = self::generateUniquePublicToken();
        $this->saveQuietly();

        return (string) $this->public_token;
    }

    private static function generateUniquePublicToken(): string
    {
        do {
            $token = Str::random(48);
        } while (static::withoutGlobalScopes()->where('public_token', $token)->exists());

        return $token;
    }

    public function items()
    {
        return $this->hasMany(SalesInvoiceItem::class, 'invoice_id');
    }

    public function shift()
    {
        return $this->belongsTo(CashierShift::class, 'shift_id');
    }

    public function cashier()
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function returns()
    {
        return $this->hasMany(SalesReturnsInvoice::class, 'original_invoice_id');
    }

    public function deliveryOrder()
    {
        return $this->hasOne(DeliveryOrder::class, 'invoice_id');
    }

    public function kitchenOrder()
    {
        return $this->hasOne(KitchenOrder::class, 'invoice_id');
    }
}

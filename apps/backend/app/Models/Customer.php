<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\BelongsToTenant;

class Customer extends Model
{
    use HasFactory, BelongsToTenant;

    protected $guarded = [];

    protected $casts = [
        'opening_balance' => 'decimal:2',
        'current_balance' => 'decimal:2',
        'credit_limit' => 'decimal:2',
        'discount_percentage' => 'decimal:2',
        'loyalty_points' => 'integer',
        'monthly_payment_day' => 'integer',
        'is_active' => 'boolean',
    ];

    public function getPhoneAttribute(): ?string
    {
        return $this->phone_1 ?? $this->phone_2;
    }

    /**
     * Parent account for family/corporate billing
     */
    public function parent()
    {
        return $this->belongsTo(Customer::class, 'parent_id');
    }

    /**
     * Sub-accounts linked to this parent
     */
    public function subAccounts()
    {
        return $this->hasMany(Customer::class, 'parent_id');
    }

    /**
     * Sales Invoices
     */
    public function salesInvoices()
    {
        return $this->hasMany(SalesInvoice::class, 'customer_id');
    }

    /**
     * Collections / Payments from this customer
     */
    public function collections()
    {
        return $this->hasMany(CustomerCollection::class, 'customer_id');
    }

    /**
     * Monthly payment schedules
     */
    public function monthlyPayments()
    {
        return $this->hasMany(CustomerMonthlyPayment::class, 'customer_id');
    }

    /**
     * Linked logs
     */
    public function linkedLogs()
    {
        return $this->hasMany(LinkedCustomerLog::class, 'parent_customer_id');
    }

    /**
     * Loyalty points transactions
     */
    public function loyaltyPoints()
    {
        return $this->hasMany(LoyaltyPoint::class, 'customer_id')->latest();
    }

    /**
     * Price quotations
     */
    public function priceQuotations()
    {
        return $this->hasMany(PriceQuotation::class, 'customer_id')->latest();
    }
}

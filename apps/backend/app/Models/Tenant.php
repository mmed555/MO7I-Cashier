<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Tenant extends Model
{
    use HasFactory;
    
    protected $guarded = [];

    protected $hidden = [
        'nova_settings',
        'whatsapp_settings',
        'media_search_settings',
        'stripe_customer_id',
        'stripe_subscription_id',
        'paymob_order_id',
        'domain_verification_token',
        'last_fulfilled_checkout_at',
        'last_stripe_sub_event_at',
    ];

    protected $casts = [
        'theme_settings' => 'array',
        'nova_settings' => 'array',
        'media_search_settings' => 'array',
        'whatsapp_settings' => 'array',
        'is_active' => 'boolean',
        'is_demo' => 'boolean',
        'demo_expires_at' => 'datetime',
        'subscription_expires_at' => 'datetime',
        'onboarding_completed_at' => 'datetime',
        'grace_period_expires_at' => 'datetime',
        'domain_verified_at' => 'datetime',
        'vat_rate' => 'float',
    ];

    protected static function booted(): void
    {
        static::creating(function ($tenant) {
            if (empty($tenant->subdomain)) {
                $tenant->subdomain = $tenant->slug ?? \Illuminate\Support\Str::slug($tenant->name ?? 'tenant');
            }
            if (empty($tenant->slug)) {
                $tenant->slug = $tenant->subdomain ?? \Illuminate\Support\Str::slug($tenant->name ?? 'tenant');
            }
        });
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'plan_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(SalesInvoice::class);
    }

    public function impersonationSessions(): HasMany
    {
        return $this->hasMany(ImpersonationSession::class);
    }

    public function killSwitches(): HasMany
    {
        return $this->hasMany(KillSwitch::class);
    }

    public function overrides(): HasMany
    {
        return $this->hasMany(TenantOverride::class);
    }

    public function registeredDevices(): HasMany
    {
        return $this->hasMany(RegisteredDevice::class);
    }

    public function platformInvoices(): HasMany
    {
        return $this->hasMany(PlatformInvoice::class);
    }

    public function storeProfile(): HasOne
    {
        return $this->hasOne(TenantStoreProfile::class);
    }
}

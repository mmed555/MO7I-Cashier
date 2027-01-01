<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Jobs\ExpireStripeCheckoutSessionJob;
use App\Models\PendingPlatformCheckout;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Services\Billing\Exceptions\ReservedSubdomainException;
use App\Support\TenantSubdomain;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Server-authoritative Checkout Lifecycle Service (ADR-0034 Rev 2.2.2).
 */
class CheckoutService
{
    public const ACTIVE_STATUSES = [
        'initiated',
        'awaiting_payment',
        'awaiting_async_payment',
    ];

    /**
     * @param array<string, mixed>|null $onboardingPayload
     */
    public function createOrReuseCheckout(
        SubscriptionPlan $plan,
        string $purpose,
        string $gateway,
        string $billingPeriod,
        ?Tenant $tenant = null,
        ?string $ownerEmail = null,
        ?string $storeSlug = null,
        ?array $onboardingPayload = null,
    ): PendingPlatformCheckout {
        if (! in_array($purpose, ['onboarding', 'upgrade', 'renewal'], true)) {
            throw new InvalidArgumentException("Invalid checkout purpose: {$purpose}");
        }

        if (! in_array($gateway, ['stripe', 'paymob'], true)) {
            throw new InvalidArgumentException("Invalid payment gateway: {$gateway}");
        }

        if (! in_array($billingPeriod, ['monthly', 'yearly'], true)) {
            throw new InvalidArgumentException("Invalid billing period: {$billingPeriod}");
        }

        $currency = strtoupper(trim((string) ($plan->currency ?: '')));
        $rawPrice = $billingPeriod === 'yearly' ? $plan->yearly_price : $plan->monthly_price;
        $expectedCents = CurrencyAmount::fromExactDecimalString((string) $rawPrice, $currency);

        $emailLower = $ownerEmail !== null ? strtolower(trim($ownerEmail)) : null;
        $slugLower = $storeSlug !== null ? TenantSubdomain::normalize($storeSlug) : null;

        if ($purpose === 'onboarding') {
            if ($slugLower === null || ! TenantSubdomain::isValidLabel($slugLower)) {
                throw new ReservedSubdomainException('Requested store subdomain is reserved or invalid.');
            }
            if ($emailLower === null || $emailLower === '' || $onboardingPayload === null) {
                throw new InvalidArgumentException('Onboarding checkout requires owner email, slug, and payload.');
            }
        } elseif ($tenant === null) {
            throw new InvalidArgumentException('Upgrade/renewal checkout requires an existing tenant.');
        }

        $now = CarbonImmutable::now('UTC');
        $ttlMinutes = $purpose === 'onboarding' ? 30 : (24 * 60);

        return DB::transaction(function () use (
            $plan,
            $purpose,
            $gateway,
            $billingPeriod,
            $tenant,
            $currency,
            $expectedCents,
            $emailLower,
            $slugLower,
            $onboardingPayload,
            $now,
            $ttlMinutes,
        ): PendingPlatformCheckout {
            if ($tenant !== null) {
                Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();

                // Sweep expired active checkouts deterministically by ORDER BY id.
                $expiredIds = PendingPlatformCheckout::query()
                    ->where('tenant_id', $tenant->id)
                    ->whereIn('status', self::ACTIVE_STATUSES)
                    ->where('expires_at', '<=', $now)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->pluck('id');

                if ($expiredIds->isNotEmpty()) {
                    PendingPlatformCheckout::query()
                        ->whereIn('id', $expiredIds)
                        ->update(['status' => 'expired', 'updated_at' => $now]);
                }

                $existing = PendingPlatformCheckout::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('purpose', $purpose)
                    ->whereIn('status', self::ACTIVE_STATUSES)
                    ->lockForUpdate()
                    ->first();
            } else {
                // Dual-column onboarding sweep sorted ORDER BY id to prevent cross-pair deadlocks.
                $expiredIds = PendingPlatformCheckout::query()
                    ->where('purpose', 'onboarding')
                    ->whereIn('status', self::ACTIVE_STATUSES)
                    ->where('expires_at', '<=', $now)
                    ->where(static function ($q) use ($emailLower, $slugLower): void {
                        $q->where('owner_email_lower', $emailLower)
                            ->orWhere('store_slug_lower', $slugLower);
                    })
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->pluck('id');

                if ($expiredIds->isNotEmpty()) {
                    PendingPlatformCheckout::query()
                        ->whereIn('id', $expiredIds)
                        ->update(['status' => 'expired', 'updated_at' => $now]);
                }

                $existing = PendingPlatformCheckout::query()
                    ->where('purpose', 'onboarding')
                    ->whereIn('status', self::ACTIVE_STATUSES)
                    ->where(static function ($q) use ($emailLower, $slugLower): void {
                        $q->where('owner_email_lower', $emailLower)
                            ->orWhere('store_slug_lower', $slugLower);
                    })
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->first();
            }

            if (
                $existing
                && (int) $existing->plan_id === (int) $plan->id
                && $existing->billing_period === $billingPeriod
                && $existing->gateway === $gateway
                && (int) $existing->expected_amount_cents === $expectedCents
                && $existing->expected_currency === $currency
            ) {
                return $existing; // Idempotent reuse
            }

            $oldSessionId = null;
            if ($existing) {
                $oldSessionId = $existing->gateway === 'stripe' ? $existing->gateway_checkout_id : null;
                // Mark existing cancelled FIRST so partial unique active-checkout index allows inserting the replacement.
                $existing->update([
                    'status' => 'cancelled',
                ]);
            }

            $checkout = PendingPlatformCheckout::create([
                'checkout_reference' => 'chk_'.Str::lower(Str::random(24)),
                'tenant_id' => $tenant?->id,
                'plan_id' => $plan->id,
                'purpose' => $purpose,
                'gateway' => $gateway,
                'billing_period' => $billingPeriod,
                'expected_amount_cents' => $expectedCents,
                'expected_currency' => $currency,
                'status' => 'initiated',
                'owner_email_lower' => $purpose === 'onboarding' ? $emailLower : null,
                'store_slug_lower' => $purpose === 'onboarding' ? $slugLower : null,
                'onboarding_payload' => $purpose === 'onboarding' ? $onboardingPayload : null,
                'expires_at' => $now->addMinutes($ttlMinutes),
            ]);

            if ($existing) {
                $existing->update([
                    'superseded_by_checkout_id' => $checkout->id,
                ]);

                if (is_string($oldSessionId) && $oldSessionId !== '') {
                    DB::afterCommit(static function () use ($oldSessionId): void {
                        ExpireStripeCheckoutSessionJob::dispatch($oldSessionId);
                    });
                }
            }

            return $checkout;
        });
    }
}

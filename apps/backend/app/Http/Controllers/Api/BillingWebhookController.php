<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Services\TenantProvisioningService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class BillingWebhookController extends Controller
{
    private const STRIPE_TOLERANCE_SECONDS = 300;

    public function __construct(
        private readonly TenantProvisioningService $provisioningService,
    ) {}

    /**
     * Handle incoming Stripe Webhook events.
     */
    public function handleStripe(Request $request): JsonResponse
    {
        if (! $this->verifyStripeSignature($request)) {
            return response()->json([
                'message' => 'Invalid Stripe webhook signature.',
                'code' => 'INVALID_WEBHOOK_SIGNATURE',
            ], 401);
        }

        $payload = $request->all();
        $event = $payload['type'] ?? '';

        switch ($event) {
            case 'checkout.session.completed':
                $session = $payload['data']['object'] ?? [];
                $metadata = $session['metadata'] ?? [];
                $billingPeriod = (string) ($metadata['billing_period'] ?? 'monthly');

                $tenant = $this->provisionTenantFromPayment([
                    'name' => $metadata['store_name'] ?? 'متجر جديد',
                    'slug' => $metadata['store_slug'] ?? Str::slug($metadata['store_name'] ?? ('store-'.Str::random(6))),
                    'owner_name' => $metadata['owner_name'] ?? ($session['customer_details']['name'] ?? 'مالك المتجر'),
                    'email' => $metadata['owner_email'] ?? ($session['customer_details']['email'] ?? 'store@example.com'),
                    'phone' => $metadata['owner_phone'] ?? ($session['customer_details']['phone'] ?? null),
                    'plan_id' => $metadata['plan_id'] ?? 1,
                    'stripe_customer_id' => $session['customer'] ?? null,
                    'stripe_subscription_id' => $session['subscription'] ?? null,
                    'billing_period' => $billingPeriod,
                ]);

                $now = Carbon::now();
                $periodEnd = $billingPeriod === 'yearly' ? $now->copy()->addYear() : $now->copy()->addMonth();
                $plan = $tenant->plan_id ? SubscriptionPlan::find($tenant->plan_id) : null;
                $amount = isset($session['amount_total'])
                    ? round(((float) $session['amount_total']) / 100, 2)
                    : (float) ($billingPeriod === 'yearly' ? ($plan?->yearly_price ?? $plan?->monthly_price ?? 0) : ($plan?->monthly_price ?? 0));

                $externalReference = $session['payment_intent'] ?? $session['invoice'] ?? $session['id'] ?? null;

                $this->recordInvoiceIdempotently(
                    tenant: $tenant,
                    planId: $tenant->plan_id,
                    amount: $amount,
                    currency: (string) ($session['currency'] ?? $plan?->currency ?? $tenant->currency ?? 'SAR'),
                    status: 'paid',
                    gateway: 'stripe',
                    externalReference: $externalReference !== null ? (string) $externalReference : null,
                    periodStart: $now,
                    periodEnd: $periodEnd,
                    paidAt: $now,
                );

                return response()->json([
                    'status' => 'success',
                    'message' => 'Tenant provisioned successfully',
                    'tenant_id' => $tenant->id,
                    'slug' => $tenant->slug,
                ]);

            case 'invoice.payment_succeeded':
                $invoice = $payload['data']['object'] ?? [];
                $subscriptionId = $invoice['subscription'] ?? null;

                if ($subscriptionId) {
                    $tenant = Tenant::with('plan')->where('stripe_subscription_id', $subscriptionId)->first();
                    if ($tenant) {
                        $now = Carbon::now();
                        $periodEnd = $now->copy()->addMonth();

                        $tenant->update([
                            'subscription_status' => 'active',
                            'is_active' => true,
                            'subscription_expires_at' => $periodEnd,
                            'grace_period_expires_at' => null,
                        ]);

                        $amount = isset($invoice['amount_paid'])
                            ? round(((float) $invoice['amount_paid']) / 100, 2)
                            : (isset($invoice['amount_due'])
                                ? round(((float) $invoice['amount_due']) / 100, 2)
                                : (float) ($tenant->plan?->monthly_price ?? 0));

                        $externalReference = $invoice['id'] ?? $invoice['payment_intent'] ?? null;

                        $this->recordInvoiceIdempotently(
                            tenant: $tenant,
                            planId: $tenant->plan_id,
                            amount: $amount,
                            currency: (string) ($invoice['currency'] ?? $tenant->currency ?? 'SAR'),
                            status: 'paid',
                            gateway: 'stripe',
                            externalReference: $externalReference !== null ? (string) $externalReference : null,
                            periodStart: $now,
                            periodEnd: $periodEnd,
                            paidAt: $now,
                        );
                    }
                }

                return response()->json(['status' => 'success', 'message' => 'Subscription renewed']);

            case 'invoice.payment_failed':
                $invoice = $payload['data']['object'] ?? [];
                $subscriptionId = $invoice['subscription'] ?? null;

                if ($subscriptionId) {
                    $tenant = Tenant::with('plan')->where('stripe_subscription_id', $subscriptionId)->first();
                    if ($tenant) {
                        $tenant->update([
                            'subscription_status' => 'grace_period',
                            'grace_period_expires_at' => Carbon::now()->addDays(3),
                        ]);

                        $amount = isset($invoice['amount_due'])
                            ? round(((float) $invoice['amount_due']) / 100, 2)
                            : (float) ($tenant->plan?->monthly_price ?? 0);

                        $externalReference = $invoice['id'] ?? $invoice['payment_intent'] ?? null;

                        $this->recordInvoiceIdempotently(
                            tenant: $tenant,
                            planId: $tenant->plan_id,
                            amount: $amount,
                            currency: (string) ($invoice['currency'] ?? $tenant->currency ?? 'SAR'),
                            status: 'failed',
                            gateway: 'stripe',
                            externalReference: $externalReference !== null ? (string) $externalReference : null,
                        );
                    }
                }

                return response()->json(['status' => 'success', 'message' => 'Grace period applied']);

            default:
                return response()->json(['status' => 'ignored', 'event' => $event]);
        }
    }

    /**
     * Handle incoming Paymob Webhook events.
     */
    public function handlePaymob(Request $request): JsonResponse
    {
        if (! $this->verifyPaymobHmac($request)) {
            return response()->json([
                'message' => 'Invalid Paymob HMAC signature.',
                'code' => 'INVALID_WEBHOOK_SIGNATURE',
            ], 401);
        }

        $payload = $request->all();
        $obj = $payload['obj'] ?? [];
        $isSuccess = (bool) ($obj['success'] ?? false);
        $orderId = $obj['order']['id'] ?? null;

        if ($isSuccess) {
            $metadata = $obj['order']['data'] ?? [];
            $billingPeriod = (string) ($metadata['billing_period'] ?? 'monthly');

            $tenant = $this->provisionTenantFromPayment([
                'name' => $metadata['store_name'] ?? 'متجر بيموب',
                'slug' => $metadata['store_slug'] ?? ('paymob-'.Str::random(6)),
                'owner_name' => $metadata['owner_name'] ?? 'المالك',
                'email' => $metadata['owner_email'] ?? ($obj['order']['shipping_data']['email'] ?? 'owner@example.com'),
                'phone' => $metadata['owner_phone'] ?? ($obj['order']['shipping_data']['phone_number'] ?? null),
                'plan_id' => $metadata['plan_id'] ?? 1,
                'paymob_order_id' => $orderId !== null ? (string) $orderId : null,
                'billing_period' => $billingPeriod,
            ]);

            $now = Carbon::now();
            $periodEnd = $billingPeriod === 'yearly' ? $now->copy()->addYear() : $now->copy()->addMonth();
            $plan = $tenant->plan_id ? SubscriptionPlan::find($tenant->plan_id) : null;
            $amount = isset($obj['amount_cents'])
                ? round(((float) $obj['amount_cents']) / 100, 2)
                : (float) ($plan?->monthly_price ?? 0);

            $transactionId = $obj['id'] ?? null;
            $externalReference = $transactionId !== null
                ? 'paymob_tx_'.$transactionId
                : ($orderId !== null ? 'paymob_order_'.$orderId : null);

            $this->recordInvoiceIdempotently(
                tenant: $tenant,
                planId: $tenant->plan_id,
                amount: $amount,
                currency: (string) ($obj['currency'] ?? $plan?->currency ?? $tenant->currency ?? 'SAR'),
                status: 'paid',
                gateway: 'paymob',
                externalReference: $externalReference,
                periodStart: $now,
                periodEnd: $periodEnd,
                paidAt: $now,
            );

            return response()->json(['status' => 'success', 'tenant_id' => $tenant->id]);
        }

        return response()->json(['status' => 'payment_failed'], 400);
    }

    /**
     * Delegate new tenant provisioning to TenantProvisioningService.
     */
    public function provisionTenantFromPayment(array $data): Tenant
    {
        $slug = Str::slug((string) ($data['slug'] ?? ''));

        $tenant = Tenant::where('slug', $slug)
            ->orWhere(function ($query) use ($data) {
                if (! empty($data['stripe_subscription_id'])) {
                    $query->where('stripe_subscription_id', $data['stripe_subscription_id']);
                }
            })
            ->first();

        $expiresAt = ($data['billing_period'] ?? 'monthly') === 'yearly'
            ? Carbon::now()->addYear()
            : Carbon::now()->addMonth();

        if ($tenant) {
            $tenant->update([
                'subscription_status' => 'active',
                'is_active' => true,
                'subscription_expires_at' => $expiresAt,
                'grace_period_expires_at' => null,
                'stripe_customer_id' => $data['stripe_customer_id'] ?? $tenant->stripe_customer_id,
                'stripe_subscription_id' => $data['stripe_subscription_id'] ?? $tenant->stripe_subscription_id,
                'paymob_order_id' => $data['paymob_order_id'] ?? $tenant->paymob_order_id,
            ]);

            return $tenant;
        }

        return $this->provisioningService->provision([
            'name' => $data['name'],
            'slug' => $slug !== '' ? $slug : null,
            'subdomain' => $slug !== '' ? $slug : null,
            'owner_name' => $data['owner_name'],
            'owner_email' => $data['email'],
            'owner_phone' => $data['phone'] ?? null,
            'owner_password' => $data['password'] ?? Str::random(12),
            'currency' => $data['currency'] ?? 'SAR',
            'plan_id' => $data['plan_id'] ?? 1,
            'is_active' => true,
            'subscription_status' => 'active',
            'subscription_expires_at' => $expiresAt,
            'stripe_customer_id' => $data['stripe_customer_id'] ?? null,
            'stripe_subscription_id' => $data['stripe_subscription_id'] ?? null,
            'paymob_order_id' => $data['paymob_order_id'] ?? null,
        ]);
    }

    private function verifyStripeSignature(Request $request): bool
    {
        $secret = $this->resolveSecret(
            'stripe_webhook_secret',
            config('services.stripe.webhook_secret'),
            env('STRIPE_WEBHOOK_SECRET'),
        );

        if ($secret === null || $secret === '') {
            return ! app()->isProduction();
        }

        $header = $request->header('Stripe-Signature');
        if (! is_string($header) || trim($header) === '') {
            return false;
        }

        $timestamp = null;
        $signatures = [];
        foreach (explode(',', $header) as $part) {
            $kv = explode('=', trim($part), 2);
            if (count($kv) !== 2) {
                continue;
            }
            if ($kv[0] === 't') {
                $timestamp = $kv[1];
            } elseif ($kv[0] === 'v1') {
                $signatures[] = $kv[1];
            }
        }

        if ($timestamp === null || ! ctype_digit($timestamp) || empty($signatures)) {
            return false;
        }

        if (abs(time() - (int) $timestamp) > self::STRIPE_TOLERANCE_SECONDS) {
            return false;
        }

        $signedPayload = $timestamp.'.'.$request->getContent();
        $expected = hash_hmac('sha256', $signedPayload, $secret);

        foreach ($signatures as $candidate) {
            if (hash_equals($expected, $candidate)) {
                return true;
            }
        }

        return false;
    }

    private function verifyPaymobHmac(Request $request): bool
    {
        $secret = $this->resolveSecret(
            'paymob_hmac_secret',
            config('services.paymob.hmac_secret'),
            env('PAYMOB_HMAC_SECRET'),
        );

        if ($secret === null || $secret === '') {
            return ! app()->isProduction();
        }

        $providedHmac = $request->query('hmac')
            ?? $request->header('X-Paymob-Hmac')
            ?? $request->input('hmac');

        if (! is_string($providedHmac) || trim($providedHmac) === '') {
            return false;
        }

        $provided = strtolower(trim($providedHmac));
        $payload = $request->all();
        $obj = is_array($payload['obj'] ?? null) ? $payload['obj'] : [];

        $concatenated = $this->buildPaymobConcatenatedString($obj);
        $expectedConcat512 = hash_hmac('sha512', $concatenated, $secret);
        $expectedRaw512 = hash_hmac('sha512', $request->getContent(), $secret);

        return hash_equals($expectedConcat512, $provided)
            || hash_equals($expectedRaw512, $provided);
    }

    private function buildPaymobConcatenatedString(array $obj): string
    {
        $fields = [
            $obj['amount_cents'] ?? '',
            $obj['created_at'] ?? '',
            $obj['currency'] ?? '',
            $this->formatPaymobScalar($obj['error_occured'] ?? ''),
            $this->formatPaymobScalar($obj['has_parent_transaction'] ?? ''),
            $obj['id'] ?? '',
            $obj['integration_id'] ?? '',
            $this->formatPaymobScalar($obj['is_3d_secure'] ?? ''),
            $this->formatPaymobScalar($obj['is_auth'] ?? ''),
            $this->formatPaymobScalar($obj['is_capture'] ?? ''),
            $this->formatPaymobScalar($obj['is_refunded'] ?? ''),
            $this->formatPaymobScalar($obj['is_standalone_payment'] ?? ''),
            $this->formatPaymobScalar($obj['is_voided'] ?? ''),
            $obj['order']['id'] ?? '',
            $obj['owner'] ?? '',
            $this->formatPaymobScalar($obj['pending'] ?? ''),
            $obj['source_data']['pan'] ?? '',
            $obj['source_data']['sub_type'] ?? '',
            $obj['source_data']['type'] ?? '',
            $this->formatPaymobScalar($obj['success'] ?? ''),
        ];

        return implode('', array_map(fn ($value): string => (string) $value, $fields));
    }

    private function formatPaymobScalar(mixed $value): string
    {
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        return (string) $value;
    }

    private function resolveSecret(string $settingKey, mixed $configValue, mixed $envValue): ?string
    {
        $fromSetting = SystemSetting::getDecrypted($settingKey);
        if ($fromSetting !== null && trim($fromSetting) !== '') {
            return trim($fromSetting);
        }

        if (is_string($configValue) && trim($configValue) !== '') {
            return trim($configValue);
        }

        if (is_string($envValue) && trim($envValue) !== '') {
            return trim($envValue);
        }

        return null;
    }

    private function recordInvoiceIdempotently(
        Tenant $tenant,
        ?int $planId,
        float $amount,
        string $currency,
        string $status,
        string $gateway,
        ?string $externalReference = null,
        ?Carbon $periodStart = null,
        ?Carbon $periodEnd = null,
        ?Carbon $paidAt = null,
    ): PlatformInvoice {
        if ($externalReference !== null && $externalReference !== '') {
            $existing = PlatformInvoice::where('gateway', $gateway)
                ->where('external_reference', $externalReference)
                ->first();

            if ($existing) {
                return $existing;
            }
        }

        $validPlanId = $planId && SubscriptionPlan::whereKey($planId)->exists() ? $planId : null;

        do {
            $invoiceNumber = 'INV-'.Carbon::now()->format('Ymd').'-'.strtoupper(Str::random(4));
        } while (PlatformInvoice::where('invoice_number', $invoiceNumber)->exists());

        return PlatformInvoice::create([
            'invoice_number' => $invoiceNumber,
            'tenant_id' => $tenant->id,
            'plan_id' => $validPlanId,
            'amount' => $amount,
            'currency' => strtoupper(substr($currency, 0, 10)) ?: 'SAR',
            'status' => $status,
            'gateway' => $gateway,
            'external_reference' => $externalReference,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'paid_at' => $paidAt,
        ]);
    }
}

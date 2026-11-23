<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Hash;
use App\Models\Tenant;
use App\Models\User;
use App\Models\SubscriptionPlan;
use Carbon\Carbon;

class BillingWebhookController extends Controller
{
    /**
     * Handle incoming Stripe Webhook events.
     */
    public function handleStripe(Request $request)
    {
        $payload = $request->all();
        $event = $payload['type'] ?? '';

        switch ($event) {
            case 'checkout.session.completed':
                $session = $payload['data']['object'] ?? [];
                $metadata = $session['metadata'] ?? [];
                
                $tenant = $this->provisionTenantFromPayment([
                    'name' => $metadata['store_name'] ?? 'متجر جديد',
                    'slug' => $metadata['store_slug'] ?? Str::slug($metadata['store_name'] ?? ('store-' . Str::random(6))),
                    'owner_name' => $metadata['owner_name'] ?? ($session['customer_details']['name'] ?? 'مالك المتجر'),
                    'email' => $metadata['owner_email'] ?? ($session['customer_details']['email'] ?? 'store@example.com'),
                    'phone' => $metadata['owner_phone'] ?? ($session['customer_details']['phone'] ?? null),
                    'plan_id' => $metadata['plan_id'] ?? 1,
                    'stripe_customer_id' => $session['customer'] ?? null,
                    'stripe_subscription_id' => $session['subscription'] ?? null,
                    'billing_period' => $metadata['billing_period'] ?? 'monthly',
                ]);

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
                    $tenant = Tenant::where('stripe_subscription_id', $subscriptionId)->first();
                    if ($tenant) {
                        $tenant->update([
                            'subscription_status' => 'active',
                            'is_active' => true,
                            'subscription_expires_at' => Carbon::now()->addMonth(),
                            'grace_period_expires_at' => null,
                        ]);
                    }
                }
                return response()->json(['status' => 'success', 'message' => 'Subscription renewed']);

            case 'invoice.payment_failed':
                $invoice = $payload['data']['object'] ?? [];
                $subscriptionId = $invoice['subscription'] ?? null;

                if ($subscriptionId) {
                    $tenant = Tenant::where('stripe_subscription_id', $subscriptionId)->first();
                    if ($tenant) {
                        $tenant->update([
                            'subscription_status' => 'grace_period',
                            'grace_period_expires_at' => Carbon::now()->addDays(3),
                        ]);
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
    public function handlePaymob(Request $request)
    {
        $payload = $request->all();
        $isSuccess = $payload['obj']['success'] ?? false;
        $orderId = $payload['obj']['order']['id'] ?? null;
        $extraData = $payload['obj']['order']['delivery_needed'] ?? []; // or merchant order data

        if ($isSuccess) {
            $metadata = $payload['obj']['order']['data'] ?? [];
            
            $tenant = $this->provisionTenantFromPayment([
                'name' => $metadata['store_name'] ?? 'متجر بيموب',
                'slug' => $metadata['store_slug'] ?? ('paymob-' . Str::random(6)),
                'owner_name' => $metadata['owner_name'] ?? 'المالك',
                'email' => $metadata['owner_email'] ?? ($payload['obj']['order']['shipping_data']['email'] ?? 'owner@example.com'),
                'phone' => $metadata['owner_phone'] ?? ($payload['obj']['order']['shipping_data']['phone_number'] ?? null),
                'plan_id' => $metadata['plan_id'] ?? 1,
                'paymob_order_id' => (string) $orderId,
                'billing_period' => 'monthly',
            ]);

            return response()->json(['status' => 'success', 'tenant_id' => $tenant->id]);
        }

        return response()->json(['status' => 'payment_failed'], 400);
    }

    /**
     * Helper to provision a new tenant and default admin owner user.
     */
    public function provisionTenantFromPayment(array $data): Tenant
    {
        $slug = Str::slug($data['slug']);

        // Check if tenant already exists for this slug or subscription
        $tenant = Tenant::where('slug', $slug)
            ->orWhere(function ($q) use ($data) {
                if (!empty($data['stripe_subscription_id'])) {
                    $q->where('stripe_subscription_id', $data['stripe_subscription_id']);
                }
            })->first();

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

        $tenant = Tenant::create([
            'name' => $data['name'],
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => $data['owner_name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'currency' => $data['currency'] ?? 'SAR',
            'plan_id' => $data['plan_id'] ?? 1,
            'is_active' => true,
            'subscription_status' => 'active',
            'subscription_expires_at' => $expiresAt,
            'grace_period_expires_at' => null,
            'stripe_customer_id' => $data['stripe_customer_id'] ?? null,
            'stripe_subscription_id' => $data['stripe_subscription_id'] ?? null,
            'paymob_order_id' => $data['paymob_order_id'] ?? null,
        ]);

        // Provision default admin owner user
        $existingUser = User::where('email', $data['email'])->first();
        if (!$existingUser) {
            $rawPassword = Str::random(10);
            User::create([
                'tenant_id' => $tenant->id,
                'name' => $data['owner_name'],
                'email' => $data['email'],
                'password' => Hash::make($rawPassword),
                'phone' => $data['phone'] ?? null,
                'is_active' => true,
            ]);
        }

        return $tenant;
    }
}

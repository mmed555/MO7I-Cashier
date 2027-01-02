<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class BillingWebhookSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function signStripe(string $rawBody, string $secret, ?int $timestamp = null): string
    {
        $ts = $timestamp ?? time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);
        return "t={$ts},v1={$sig}";
    }

    private function signPaymob20(array $obj, string $secret): string
    {
        $order = $obj['order'] ?? [];
        $sourceData = $obj['source_data'] ?? [];
        $fields = [
            $obj['amount_cents'] ?? null,
            $obj['created_at'] ?? null,
            $obj['currency'] ?? null,
            $obj['error_occured'] ?? null,
            $obj['has_parent_transaction'] ?? null,
            $obj['id'] ?? null,
            $obj['integration_id'] ?? null,
            $obj['is_3d_secure'] ?? null,
            $obj['is_auth'] ?? null,
            $obj['is_capture'] ?? null,
            $obj['is_refunded'] ?? null,
            $obj['is_standalone_payment'] ?? null,
            $obj['is_voided'] ?? null,
            $order['id'] ?? null,
            $obj['owner'] ?? null,
            $obj['pending'] ?? null,
            $sourceData['pan'] ?? null,
            $sourceData['sub_type'] ?? null,
            $sourceData['type'] ?? null,
            $obj['success'] ?? null,
        ];

        $out = '';
        foreach ($fields as $v) {
            $out .= is_bool($v) ? ($v ? 'true' : 'false') : (string) ($v ?? '');
        }

        return hash_hmac('sha512', $out, $secret);
    }

    public function test_empty_secrets_fail_closed_with_401(): void
    {
        Config::set('services.stripe.webhook_secret', '');
        Config::set('services.paymob.hmac_secret', '');

        $this->postJson('/api/webhooks/stripe', ['id' => 'evt_1', 'type' => 'invoice.paid'])
            ->assertStatus(401)
            ->assertJsonPath('code', 'INVALID_WEBHOOK_SIGNATURE');

        $this->postJson('/api/webhooks/paymob', ['type' => 'TRANSACTION', 'obj' => []])
            ->assertStatus(401)
            ->assertJsonPath('code', 'INVALID_WEBHOOK_SIGNATURE');
    }

    public function test_oversize_payload_rejected_with_413(): void
    {
        $huge = str_repeat('a', 262_200);
        $this->call('POST', '/api/webhooks/stripe', [], [], [], ['CONTENT_TYPE' => 'application/json'], $huge)
            ->assertStatus(413)
            ->assertJsonPath('code', 'PAYLOAD_TOO_LARGE');
    }

    public function test_stripe_checkout_completed_fulfills_once_and_replays_as_duplicate(): void
    {
        $secret = 'whsec_test_stage3_secret';
        Config::set('services.stripe.webhook_secret', $secret);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-s3',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Store S3',
            'slug' => 'store-s3',
            'subdomain' => 'store-s3',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $checkout = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_s3_stripe_001',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 10000,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $body = json_encode([
            'id' => 'evt_s3_001',
            'type' => 'checkout.session.completed',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 'cs_s3_001',
                    'invoice' => 'in_s3_001',
                    'payment_status' => 'paid',
                    'amount_total' => 10000,
                    'currency' => 'sar',
                    'metadata' => [
                        'checkout_reference' => $checkout->checkout_reference,
                    ],
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        $header = $this->signStripe($body, $secret);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $header,
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $header,
        ], $body)->assertStatus(200)->assertJsonPath('status', 'duplicate');

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $tenant->id)->count());
    }

    public function test_paymob_query_hmac_accepted_and_raw_body_fallback_rejected(): void
    {
        $secret = 'paymob_hmac_test_s3';
        Config::set('services.paymob.hmac_secret', $secret);
        Config::set('services.paymob.allowed_integration_ids', ['12345']);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-pm-s3',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Store PM S3',
            'slug' => 'store-pm-s3',
            'subdomain' => 'store-pm-s3',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_s3_pm_001',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'paymob',
            'paymob_order_id' => '998877',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 10000,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $obj = [
            'id' => 554433,
            'amount_cents' => 10000,
            'created_at' => now()->toIso8601String(),
            'currency' => 'SAR',
            'error_occured' => false,
            'has_parent_transaction' => false,
            'integration_id' => 12345,
            'is_3d_secure' => true,
            'is_auth' => false,
            'is_capture' => false,
            'is_refunded' => false,
            'is_standalone_payment' => true,
            'is_voided' => false,
            'order' => ['id' => 998877, 'data' => ['plan_id' => 999]],
            'owner' => 1,
            'pending' => false,
            'source_data' => ['pan' => '4242', 'sub_type' => 'MasterCard', 'type' => 'card'],
            'success' => true,
        ];
        $body = json_encode(['type' => 'TRANSACTION', 'obj' => $obj], JSON_THROW_ON_ERROR);

        // Raw-body SHA-512 fallback MUST be rejected
        $rawHmac = hash_hmac('sha512', $body, $secret);
        $this->call('POST', "/api/webhooks/paymob?hmac={$rawHmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_HOST' => 'cashier.muqtaren.com',
        ], $body)->assertStatus(401);

        // Valid 20-field query HMAC succeeds even on Host: cashier.muqtaren.com
        $validHmac = $this->signPaymob20($obj, $secret);
        $this->call('POST', "/api/webhooks/paymob?hmac={$validHmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_HOST' => 'cashier.muqtaren.com',
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $tenant->id)->count());
    }
}

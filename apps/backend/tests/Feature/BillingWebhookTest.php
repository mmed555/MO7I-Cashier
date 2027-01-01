<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class BillingWebhookTest extends TestCase
{
    use RefreshDatabase;

    private function signStripe(string $rawBody, string $secret, ?int $ts = null): string
    {
        $timestamp = $ts ?? time();
        $sig = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $secret);
        return "t={$timestamp},v1={$sig}";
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

    public function test_unsigned_webhooks_are_rejected_with_401(): void
    {
        Config::set('services.stripe.webhook_secret', 'whsec_test_legacy');
        Config::set('services.paymob.hmac_secret', 'paymob_hmac_legacy');

        $this->postJson('/api/webhooks/stripe', ['id' => 'evt_unauth', 'type' => 'invoice.paid'])
            ->assertStatus(401)
            ->assertJsonPath('code', 'INVALID_WEBHOOK_SIGNATURE');

        $this->postJson('/api/webhooks/paymob', ['type' => 'TRANSACTION', 'obj' => []])
            ->assertStatus(401)
            ->assertJsonPath('code', 'INVALID_WEBHOOK_SIGNATURE');
    }

    public function test_stripe_checkout_session_completed_fulfills_verified_checkout(): void
    {
        $secret = 'whsec_test_legacy_1';
        Config::set('services.stripe.webhook_secret', $secret);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-legacy',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Royal Coffee',
            'slug' => 'royal-coffee',
            'subdomain' => 'royal-coffee',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $checkout = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_legacy_stripe_1',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'stripe',
            'billing_period' => 'yearly',
            'expected_amount_cents' => 100000,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $body = json_encode([
            'id' => 'evt_legacy_1',
            'type' => 'checkout.session.completed',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 'cs_test_123',
                    'invoice' => 'in_legacy_123',
                    'payment_status' => 'paid',
                    'amount_total' => 100000,
                    'currency' => 'sar',
                    'metadata' => [
                        'checkout_reference' => $checkout->checkout_reference,
                    ],
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->signStripe($body, $secret),
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $tenant->id)->count());
    }

    public function test_stripe_invoice_payment_succeeded_renews_subscription(): void
    {
        $secret = 'whsec_test_legacy_2';
        Config::set('services.stripe.webhook_secret', $secret);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-legacy-2',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Existing Store',
            'slug' => 'existing-store',
            'owner_name' => 'Existing Owner',
            'email' => 'owner@existing.com',
            'subscription_status' => 'grace_period',
            'is_active' => true,
            'stripe_subscription_id' => 'sub_existing_999',
            'grace_period_expires_at' => Carbon::now()->addDays(2),
        ]);
        $checkout = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_legacy_renew_1',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'renewal',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 10000,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $body = json_encode([
            'id' => 'evt_legacy_2',
            'type' => 'invoice.payment_succeeded',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 'in_legacy_2',
                    'status' => 'paid',
                    'amount_paid' => 10000,
                    'currency' => 'sar',
                    'parent' => [
                        'subscription_details' => [
                            'subscription' => 'sub_existing_999',
                            'metadata' => ['checkout_reference' => $checkout->checkout_reference],
                        ],
                    ],
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->signStripe($body, $secret),
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $tenant->refresh();
        $this->assertEquals('active', $tenant->subscription_status);
        $this->assertNull($tenant->grace_period_expires_at);
        $this->assertTrue((bool) $tenant->is_active);
    }

    public function test_stripe_invoice_payment_failed_applies_grace_period(): void
    {
        $secret = 'whsec_test_legacy_3';
        Config::set('services.stripe.webhook_secret', $secret);

        $tenant = Tenant::create([
            'name' => 'Active Store',
            'slug' => 'active-store',
            'owner_name' => 'Active Owner',
            'email' => 'owner@active.com',
            'subscription_status' => 'active',
            'is_active' => true,
            'stripe_subscription_id' => 'sub_active_888',
        ]);

        $body = json_encode([
            'id' => 'evt_legacy_3',
            'type' => 'invoice.payment_failed',
            'created' => time(),
            'data' => [
                'object' => [
                    'subscription' => 'sub_active_888',
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->signStripe($body, $secret),
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $tenant->refresh();
        $this->assertEquals('grace_period', $tenant->subscription_status);
        $this->assertNotNull($tenant->grace_period_expires_at);
    }

    public function test_paymob_successful_payment_fulfills_verified_checkout(): void
    {
        $secret = 'paymob_hmac_legacy_4';
        Config::set('services.paymob.hmac_secret', $secret);
        Config::set('services.paymob.allowed_integration_ids', ['54321']);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-pm-legacy',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Paymob Store',
            'slug' => 'paymob-test-store',
            'subdomain' => 'paymob-test-store',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_legacy_pm_4',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'paymob',
            'paymob_order_id' => '98765432',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 10000,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $obj = [
            'id' => 11223344,
            'amount_cents' => 10000,
            'created_at' => now()->toIso8601String(),
            'currency' => 'SAR',
            'error_occured' => false,
            'has_parent_transaction' => false,
            'integration_id' => 54321,
            'is_3d_secure' => true,
            'is_auth' => false,
            'is_capture' => false,
            'is_refunded' => false,
            'is_standalone_payment' => true,
            'is_voided' => false,
            'order' => ['id' => 98765432],
            'owner' => 1,
            'pending' => false,
            'source_data' => ['pan' => '4242', 'sub_type' => 'Visa', 'type' => 'card'],
            'success' => true,
        ];
        $body = json_encode(['type' => 'TRANSACTION', 'obj' => $obj], JSON_THROW_ON_ERROR);
        $hmac = $this->signPaymob20($obj, $secret);

        $this->call('POST', "/api/webhooks/paymob?hmac={$hmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
        ], $body)->assertStatus(200)->assertJsonPath('status', 'success');

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $tenant->id)->count());
    }

    public function test_console_command_check_subscriptions_applies_grace_and_suspends(): void
    {
        $expiredTenant = Tenant::create([
            'name' => 'Expired Tenant',
            'slug' => 'expired-tenant',
            'owner_name' => 'Expired Owner',
            'email' => 'expired@example.com',
            'subscription_status' => 'active',
            'is_active' => true,
            'subscription_expires_at' => Carbon::now()->subHour(),
        ]);

        $graceExpiredTenant = Tenant::create([
            'name' => 'Delinquent Tenant',
            'slug' => 'delinquent-tenant',
            'owner_name' => 'Delinquent Owner',
            'email' => 'delinquent@example.com',
            'subscription_status' => 'grace_period',
            'is_active' => true,
            'grace_period_expires_at' => Carbon::now()->subDay(),
        ]);

        Artisan::call('tenants:check-subscriptions');

        $expiredTenant->refresh();
        $this->assertEquals('grace_period', $expiredTenant->subscription_status);
        $this->assertNotNull($expiredTenant->grace_period_expires_at);

        $graceExpiredTenant->refresh();
        $this->assertEquals('suspended', $graceExpiredTenant->subscription_status);
        $this->assertFalse((bool) $graceExpiredTenant->is_active);
    }
}

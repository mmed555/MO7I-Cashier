<?php

declare(strict_types=1);

namespace Tests\Feature\Billing;

use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class RefundIntegrityAndPaymobChildTest extends TestCase
{
    use RefreshDatabase;

    private function signStripe(string $rawBody, string $secret): string
    {
        $ts = time();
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

    public function test_stripe_refund_pagination_sums_only_succeeded_and_preserves_on_failed_event(): void
    {
        $secret = 'whsec_refund_test';
        Config::set('services.stripe.webhook_secret', $secret);
        Config::set('services.stripe.secret_key', 'sk_test_mock');

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-rf',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'RF Store',
            'slug' => 'rf-store',
            'subdomain' => 'rf-store',
            'is_active' => true,
            'subscription_status' => 'active',
            'subscription_expires_at' => now()->addDays(20),
        ]);
        $invoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 0,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'stripe_charge_id' => 'ch_pg_001',
        ]);

        Http::fake([
            'https://api.stripe.com/v1/refunds*' => Http::sequence()
                ->push([
                    'data' => [
                        ['id' => 're_1', 'status' => 'succeeded', 'amount' => 3000],
                        ['id' => 're_2', 'status' => 'failed', 'amount' => 5000],
                    ],
                    'has_more' => true,
                ], 200)
                ->push([
                    'data' => [
                        ['id' => 're_3', 'status' => 'succeeded', 'amount' => 2000],
                    ],
                    'has_more' => false,
                ], 200),
        ]);

        $body = json_encode([
            'id' => 'evt_rf_failed_1',
            'type' => 'refund.failed',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 're_2',
                    'charge' => 'ch_pg_001',
                    'status' => 'failed',
                    'amount' => 5000,
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->signStripe($body, $secret),
        ], $body)->assertStatus(200);

        // Must sum re_1 (3000) + re_3 (2000) = 5000, NOT overwrite with 0 from refund.failed!
        $this->assertSame(5000, (int) $invoice->fresh()->refunded_amount_cents);
        $this->assertSame('paid', $invoice->fresh()->status);
    }

    public function test_stripe_refund_page_failure_returns_503_without_mutating_db(): void
    {
        $secret = 'whsec_refund_503';
        Config::set('services.stripe.webhook_secret', $secret);
        Config::set('services.stripe.secret_key', 'sk_test_mock');

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-rf-503',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'RF Store 503',
            'slug' => 'rf-store-503',
            'subdomain' => 'rf-store-503',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $invoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 3000,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'stripe_charge_id' => 'ch_pg_503',
        ]);

        Http::fake([
            'https://api.stripe.com/v1/refunds*' => Http::sequence()
                ->push(['data' => [['id' => 're_1', 'status' => 'succeeded', 'amount' => 3000]], 'has_more' => true], 200)
                ->push(['error' => 'server_error'], 500),
        ]);

        $body = json_encode([
            'id' => 'evt_rf_503',
            'type' => 'refund.updated',
            'created' => time(),
            'data' => ['object' => ['id' => 're_2', 'charge' => 'ch_pg_503', 'status' => 'succeeded', 'amount' => 2000]],
        ], JSON_THROW_ON_ERROR);

        $this->call('POST', '/api/webhooks/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->signStripe($body, $secret),
        ], $body)->assertStatus(503)->assertJsonPath('status', 'RETRY_LATER');

        $this->assertSame(3000, (int) $invoice->fresh()->refunded_amount_cents);
    }

    public function test_paymob_child_refund_verified_via_inquiry_and_deduped(): void
    {
        $secret = 'pm_hmac_child';
        Config::set('services.paymob.hmac_secret', $secret);
        Config::set('services.paymob.api_key', 'pm_api_key_mock');
        Config::set('services.paymob.allowed_integration_ids', ['12345']);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-pm-child',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'PM Child Store',
            'slug' => 'pm-child-store',
            'subdomain' => 'pm-child-store',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $invoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 0,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'paymob',
            'paymob_order_id' => '777888',
            'paymob_transaction_id' => '111222',
        ]);

        Http::fake([
            'https://accept.paymob.com/api/auth/tokens' => Http::response(['token' => 'mock_bearer_token'], 200),
            'https://accept.paymob.com/api/acceptance/transactions/333444' => Http::response([
                'id' => 333444,
                'is_refund' => true,
                'is_capture' => false,
                'is_auth' => false,
                'success' => true,
                'pending' => false,
                'error_occured' => false,
                'order' => ['id' => 777888],
                'parent_transaction' => 111222,
                'amount_cents' => 4000,
                'currency' => 'SAR',
                'integration_id' => 12345,
            ], 200),
        ]);

        $obj = [
            'id' => 333444,
            'amount_cents' => 4000,
            'created_at' => now()->toIso8601String(),
            'currency' => 'SAR',
            'error_occured' => false,
            'has_parent_transaction' => true,
            'integration_id' => 12345,
            'is_3d_secure' => false,
            'is_auth' => false,
            'is_capture' => false,
            'is_refunded' => false,
            'is_standalone_payment' => false,
            'is_voided' => false,
            'order' => ['id' => 777888],
            'owner' => 1,
            'pending' => false,
            'source_data' => ['pan' => '4242', 'sub_type' => 'Visa', 'type' => 'card'],
            'success' => true,
        ];
        $body = json_encode(['type' => 'TRANSACTION', 'obj' => $obj], JSON_THROW_ON_ERROR);
        $hmac = $this->signPaymob20($obj, $secret);

        $this->call('POST', "/api/webhooks/paymob?hmac={$hmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
        ], $body)->assertStatus(200)->assertJsonPath('status', 'partial_refund_applied');

        // Duplicate delivery MUST return 200 duplicate without double-adding
        $this->call('POST', "/api/webhooks/paymob?hmac={$hmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
        ], $body)->assertStatus(200)->assertJsonPath('status', 'duplicate');

        $this->assertSame(4000, (int) $invoice->fresh()->refunded_amount_cents);
        $this->assertSame('paymob_refund', $invoice->fresh()->refund_source);
    }

    public function test_stripe_stale_refund_event_does_not_overwrite_newer_total(): void
    {
        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-stale-wm',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Stale WM Store',
            'slug' => 'stale-wm-store',
            'subdomain' => 'stale-wm-store',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $invoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 5000,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'stripe_charge_id' => 'ch_stale_wm',
        ]);

        // Record a newer processed refund event watermark at T
        $newerAt = \Carbon\CarbonImmutable::now('UTC');
        \App\Models\ProcessedWebhookEvent::create([
            'gateway' => 'stripe',
            'provider_event_id' => 'evt_newer_wm',
            'event_type' => 'refund.updated',
            'business_key' => 'stripe:re_newer_wm:succeeded',
            'signature_verified' => true,
            'status' => 'processed',
            'payload_sha256' => hash('sha256', '{}'),
            'provider_created_at' => $newerAt,
            'tenant_id' => $tenant->id,
            'platform_invoice_id' => $invoice->id,
            'processed_at' => $newerAt,
        ]);

        $service = app(\App\Services\Billing\BillingFulfillmentService::class);
        $result = $service->applyStripeRefundRecompute($invoice->id, 3000, $newerAt->subSeconds(60));

        $this->assertSame('stale_ignored', $result['status']);
        $this->assertSame(5000, (int) $invoice->fresh()->refunded_amount_cents);
    }

    public function test_paymob_rejected_integration_id_causes_zero_mutation(): void
    {
        $secret = 'pm_hmac_bad_int';
        Config::set('services.paymob.hmac_secret', $secret);
        Config::set('services.paymob.api_key', 'pm_api_key_mock');
        Config::set('services.paymob.allowed_integration_ids', ['12345']);

        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-pm-bad-int',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'PM Bad Int Store',
            'slug' => 'pm-bad-int-store',
            'subdomain' => 'pm-bad-int-store',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        $invoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 0,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'paymob',
            'paymob_order_id' => '888999',
            'paymob_transaction_id' => '222333',
        ]);

        Http::fake([
            'https://accept.paymob.com/api/auth/tokens' => Http::response(['token' => 'mock_bearer_token'], 200),
            'https://accept.paymob.com/api/acceptance/transactions/444555' => Http::response([
                'id' => 444555,
                'is_refund' => true,
                'is_capture' => false,
                'is_auth' => false,
                'success' => true,
                'pending' => false,
                'error_occured' => false,
                'order' => ['id' => 888999],
                'parent_transaction' => 222333,
                'amount_cents' => 4000,
                'currency' => 'SAR',
                'integration_id' => 99999, // NOT allowlisted!
            ], 200),
        ]);

        $obj = [
            'id' => 444555,
            'amount_cents' => 4000,
            'created_at' => now()->toIso8601String(),
            'currency' => 'SAR',
            'error_occured' => false,
            'has_parent_transaction' => true,
            'integration_id' => 99999,
            'is_3d_secure' => false,
            'is_auth' => false,
            'is_capture' => false,
            'is_refunded' => false,
            'is_standalone_payment' => false,
            'is_voided' => false,
            'order' => ['id' => 888999],
            'owner' => 1,
            'pending' => false,
            'source_data' => ['pan' => '4242', 'sub_type' => 'Visa', 'type' => 'card'],
            'success' => true,
        ];
        $body = json_encode(['type' => 'TRANSACTION', 'obj' => $obj], JSON_THROW_ON_ERROR);
        $hmac = $this->signPaymob20($obj, $secret);

        $this->call('POST', "/api/webhooks/paymob?hmac={$hmac}", [], [], [], [
            'CONTENT_TYPE' => 'application/json',
        ], $body)->assertStatus(200)->assertJsonPath('status', 'rejected');

        $this->assertSame(0, (int) $invoice->fresh()->refunded_amount_cents);
        $this->assertSame('paid', $invoice->fresh()->status);
    }
}

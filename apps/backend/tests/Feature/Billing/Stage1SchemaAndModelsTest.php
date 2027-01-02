<?php

declare(strict_types=1);

namespace Tests\Feature\Billing;

use App\Models\PasswordSetupToken;
use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\ProcessedWebhookEvent;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\CurrencyAmount;
use App\Services\Billing\Webhooks\PaymobWebhookVerifier;
use App\Services\Billing\Webhooks\StripeWebhookVerifier;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use Tests\TestCase;

class Stage1SchemaAndModelsTest extends TestCase
{
    use RefreshDatabase;

    public function test_stage1_tables_and_columns_exist(): void
    {
        $this->assertTrue(Schema::hasTable('pending_platform_checkouts'));
        $this->assertTrue(Schema::hasTable('processed_webhook_events'));
        $this->assertTrue(Schema::hasTable('password_setup_tokens'));

        $this->assertTrue(Schema::hasColumns('platform_invoices', [
            'pending_checkout_id',
            'amount_cents',
            'refunded_amount_cents',
            'refund_source',
            'has_open_dispute',
            'open_dispute_id',
            'stripe_payment_intent_id',
            'stripe_charge_id',
            'paymob_order_id',
            'paymob_transaction_id',
        ]));

        $this->assertTrue(Schema::hasColumns('tenants', [
            'last_paid_period_end',
            'billing_period',
            'suspended_reason',
            'last_fulfilled_checkout_at',
            'last_stripe_sub_event_at',
        ]));
    }

    public function test_models_hide_sensitive_attributes_and_cast_correctly(): void
    {
        $plan = SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => 'pro-stage1',
            'monthly_price' => 100.00,
            'yearly_price' => 1000.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Test Store',
            'slug' => 'test-store-stage1',
            'subdomain' => 'test-store-stage1',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);

        $user = User::factory()->create([
            'tenant_id' => $tenant->id,
            'email' => 'owner-stage1@example.test',
        ]);

        $checkout = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_stage1_001',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 10000,
            'expected_currency' => 'SAR',
            'status' => 'initiated',
            'onboarding_payload' => ['secret' => 'should-be-hidden'],
            'expires_at' => now()->addHour(),
        ]);

        $this->assertArrayNotHasKey('onboarding_payload', $checkout->toArray());
        $this->assertSame(10000, $checkout->expected_amount_cents);
        $this->assertSame($tenant->id, $checkout->tenant->id);
        $this->assertSame($plan->id, $checkout->plan->id);

        $token = PasswordSetupToken::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'email_lower' => strtolower($user->email),
            'token_hash' => hash('sha256', 'synthetic-token-value'),
            'expires_at' => now()->addHours(72),
        ]);

        $this->assertArrayNotHasKey('token_hash', $token->toArray());
        $this->assertSame($user->id, $token->user->id);

        $invoice = PlatformInvoice::create([
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'pending_checkout_id' => $checkout->id,
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 0,
            'currency' => 'SAR',
            'gateway' => 'stripe',
            'external_reference' => 'in_stage1_001',
            'status' => 'paid',
            'paid_at' => now(),
        ]);

        $this->assertSame($checkout->id, $invoice->pendingCheckout->id);
        $this->assertSame(10000, $invoice->amount_cents);
        $this->assertFalse($invoice->fresh()->has_open_dispute);

        $event = ProcessedWebhookEvent::create([
            'gateway' => 'stripe',
            'provider_event_id' => 'evt_stage1_001',
            'event_type' => 'invoice.paid',
            'business_key' => 'stripe:in_stage1_001:invoice_paid',
            'signature_verified' => true,
            'status' => 'processed',
            'payload_sha256' => hash('sha256', '{}'),
            'tenant_id' => $tenant->id,
            'checkout_id' => $checkout->id,
            'platform_invoice_id' => $invoice->id,
            'processed_at' => now(),
        ]);

        $this->assertSame($invoice->id, $event->invoice->id);
        $this->assertSame(1, $invoice->webhookEvents()->count());
        $this->assertSame(1, $checkout->webhookEvents()->count());
    }

    public function test_users_email_lower_unique_constraint_enforced(): void
    {
        User::factory()->create(['email' => 'CaseTest@Example.test']);

        $this->expectException(QueryException::class);
        User::factory()->create(['email' => 'casetest@example.test']);
    }

    public function test_processed_webhook_events_business_key_unique_enforced(): void
    {
        ProcessedWebhookEvent::create([
            'gateway' => 'stripe',
            'provider_event_id' => 'evt_dup_1',
            'event_type' => 'invoice.paid',
            'business_key' => 'stripe:in_dup:invoice_paid',
            'signature_verified' => true,
            'status' => 'processed',
            'payload_sha256' => hash('sha256', '{}'),
        ]);

        $this->expectException(QueryException::class);
        ProcessedWebhookEvent::create([
            'gateway' => 'stripe',
            'provider_event_id' => 'evt_dup_2',
            'event_type' => 'invoice.payment_succeeded',
            'business_key' => 'stripe:in_dup:invoice_paid',
            'signature_verified' => true,
            'status' => 'processing',
            'payload_sha256' => hash('sha256', '{}'),
        ]);
    }

    public function test_currency_amount_exact_math_and_unknown_rejection(): void
    {
        $this->assertSame(10000, CurrencyAmount::fromExactDecimalString('100.00', 'SAR'));
        $this->assertSame(1235, CurrencyAmount::fromExactDecimalString('1.235', 'KWD'));
        $this->assertSame(500, CurrencyAmount::fromExactDecimalString('500', 'JPY'));

        $this->expectException(InvalidArgumentException::class);
        CurrencyAmount::fromExactDecimalString('10.00', 'ZZZ');
    }

    public function test_verifiers_fail_closed_when_secrets_empty(): void
    {
        $stripeVerifier = new StripeWebhookVerifier();
        $paymobVerifier = new PaymobWebhookVerifier();

        $req = Request::create('/api/webhooks/stripe', 'POST', [], [], [], [], '{}');
        $this->assertFalse($stripeVerifier->verify($req, ''));
        $this->assertFalse($paymobVerifier->verify($req, ''));
    }
}

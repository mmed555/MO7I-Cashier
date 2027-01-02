<?php

declare(strict_types=1);

namespace Tests\Feature\Billing;

use App\Jobs\ExpireStripeCheckoutSessionJob;
use App\Jobs\SendOnboardingInvitationJob;
use App\Models\PasswordSetupToken;
use App\Models\PendingPlatformCheckout;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\BillingFulfillmentService;
use App\Services\Billing\CheckoutService;
use App\Services\Billing\Exceptions\ReservedSubdomainException;
use App\Services\Billing\Webhooks\NormalizedWebhookEvent;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class Stage2ServicesAndJobsTest extends TestCase
{
    use RefreshDatabase;

    private function createPlan(string $slug = 'pro-s2', float $monthly = 100.00): SubscriptionPlan
    {
        return SubscriptionPlan::create([
            'name' => 'Pro',
            'slug' => $slug,
            'monthly_price' => $monthly,
            'yearly_price' => $monthly * 10,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
    }

    private function createTenant(string $slug = 'store-s2'): Tenant
    {
        return Tenant::create([
            'name' => 'Store S2',
            'slug' => $slug,
            'subdomain' => $slug,
            'is_active' => true,
            'subscription_status' => 'active',
            'subscription_expires_at' => now()->addDays(15),
        ]);
    }

    public function test_checkout_service_reuses_identical_and_supersedes_different_plan(): void
    {
        Queue::fake();
        $service = new CheckoutService();
        $planA = $this->createPlan('plan-a', 100.00);
        $planB = $this->createPlan('plan-b', 200.00);
        $tenant = $this->createTenant('reuse-store');

        $c1 = $service->createOrReuseCheckout($planA, 'upgrade', 'stripe', 'monthly', $tenant);
        $c1->update(['gateway_checkout_id' => 'cs_old_123']);

        $c2 = $service->createOrReuseCheckout($planA, 'upgrade', 'stripe', 'monthly', $tenant);
        $this->assertSame($c1->id, $c2->id);

        $c3 = $service->createOrReuseCheckout($planB, 'upgrade', 'stripe', 'monthly', $tenant);
        $this->assertNotSame($c1->id, $c3->id);
        $this->assertSame('cancelled', $c1->fresh()->status);
        $this->assertSame($c3->id, $c1->fresh()->superseded_by_checkout_id);
        Queue::assertPushed(ExpireStripeCheckoutSessionJob::class, static fn ($job) => $job->sessionId === 'cs_old_123');
    }

    public function test_checkout_service_rejects_reserved_cashier_subdomain(): void
    {
        $service = new CheckoutService();
        $plan = $this->createPlan('res-plan', 50.00);

        $this->expectException(ReservedSubdomainException::class);
        $service->createOrReuseCheckout(
            $plan,
            'onboarding',
            'stripe',
            'monthly',
            null,
            'owner@example.test',
            'cashier',
            ['store_name' => 'Bad'],
        );
    }

    public function test_fulfillment_is_idempotent_and_rejects_amount_mismatch(): void
    {
        $checkoutService = new CheckoutService();
        $fulfillment = new BillingFulfillmentService();
        $plan = $this->createPlan('ful-plan', 100.00);
        $tenant = $this->createTenant('ful-store');
        $checkout = $checkoutService->createOrReuseCheckout($plan, 'upgrade', 'stripe', 'monthly', $tenant);

        $event = new NormalizedWebhookEvent(
            gateway: 'stripe',
            providerEventId: 'evt_ful_1',
            eventType: 'invoice.paid',
            providerObjectId: 'in_ful_1',
            businessKey: 'stripe:in_ful_1:invoice_paid',
            payloadSha256: hash('sha256', '{}'),
            providerCreatedAt: CarbonImmutable::now('UTC'),
            periodEndAt: CarbonImmutable::now('UTC')->addDays(30),
            payload: [],
        );

        $first = $fulfillment->fulfillCheckoutPayment($event, $checkout->checkout_reference, 10000, 'SAR', 'in_ful_1');
        $this->assertSame(200, $first['http_status']);
        $this->assertSame('success', $first['status']);

        $dup = $fulfillment->fulfillCheckoutPayment($event, $checkout->checkout_reference, 10000, 'SAR', 'in_ful_1');
        $this->assertSame(200, $dup['http_status']);
        $this->assertSame('duplicate', $dup['status']);

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $tenant->id)->count());

        $checkout2 = $checkoutService->createOrReuseCheckout($plan, 'upgrade', 'stripe', 'monthly', $tenant);
        $badEvent = new NormalizedWebhookEvent(
            gateway: 'stripe',
            providerEventId: 'evt_ful_bad',
            eventType: 'invoice.paid',
            providerObjectId: 'in_ful_bad',
            businessKey: 'stripe:in_ful_bad:invoice_paid',
            payloadSha256: hash('sha256', '{}'),
            providerCreatedAt: CarbonImmutable::now('UTC'),
            periodEndAt: null,
            payload: [],
        );
        $rejected = $fulfillment->fulfillCheckoutPayment($badEvent, $checkout2->checkout_reference, 100, 'SAR', 'in_ful_bad');
        $this->assertSame('rejected', $rejected['status']);
        $this->assertSame('AMOUNT_MISMATCH', $rejected['reason_code']);
    }

    public function test_refund_failed_is_blocked_on_dispute_lost_and_restores_clean_stripe_refund(): void
    {
        $fulfillment = new BillingFulfillmentService();
        $plan = $this->createPlan('ref-plan', 100.00);
        $tenant = $this->createTenant('ref-store');

        // 1. dispute_lost invoice MUST NEVER revert on late refund.failed (sum = 0)
        $disputeInvoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 10000,
            'refund_source' => 'dispute_lost',
            'currency' => 'SAR',
            'status' => 'refunded',
            'gateway' => 'stripe',
        ]);
        $tenant->update(['subscription_status' => 'suspended', 'is_active' => false, 'suspended_reason' => 'dispute_lost:dp_1']);

        $res1 = $fulfillment->applyStripeRefundRecompute($disputeInvoice->id, 0);
        $this->assertSame('blocked_dispute_lost', $res1['status']);
        $this->assertSame('refunded', $disputeInvoice->fresh()->status);
        $this->assertSame('suspended', $tenant->fresh()->subscription_status);

        // 2. stripe_refund invoice reverts & auto-restores when all 4 guards pass
        $stripeInvoice = PlatformInvoice::create([
            'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'amount' => 100.00,
            'amount_cents' => 10000,
            'refunded_amount_cents' => 10000,
            'refund_source' => 'stripe_refund',
            'has_open_dispute' => false,
            'currency' => 'SAR',
            'status' => 'refunded',
            'gateway' => 'stripe',
        ]);
        $tenant->update([
            'subscription_status' => 'suspended',
            'is_active' => false,
            'suspended_reason' => 'full_refund:'.$stripeInvoice->id,
            'subscription_expires_at' => now()->addDays(20),
        ]);

        $res2 = $fulfillment->applyStripeRefundRecompute($stripeInvoice->id, 0);
        $this->assertSame('refund_reversed_restored', $res2['status']);
        $this->assertSame('paid', $stripeInvoice->fresh()->status);
        $this->assertSame('active', $tenant->fresh()->subscription_status);
        $this->assertTrue((bool) $tenant->fresh()->is_active);
    }

    public function test_onboarding_invitation_ignores_temp_password_and_deletes_unused_tokens(): void
    {
        Mail::fake();
        $tenant = $this->createTenant('inv-store');
        $user = User::factory()->create([
            'tenant_id' => $tenant->id,
            'email' => 'inv@example.test',
            'password' => bcrypt('temp-random-12'),
        ]);

        (new SendOnboardingInvitationJob($tenant->id, $user->id))->handle();
        $this->assertSame(1, PasswordSetupToken::where('user_id', $user->id)->where('tenant_id', $tenant->id)->count());

        // Retry deletes prior unused token so only 1 active row remains
        (new SendOnboardingInvitationJob($tenant->id, $user->id))->handle();
        $this->assertSame(1, PasswordSetupToken::where('user_id', $user->id)->where('tenant_id', $tenant->id)->count());

        // Once used_at IS NOT NULL, job skips minting
        PasswordSetupToken::where('user_id', $user->id)->update(['used_at' => now()]);
        (new SendOnboardingInvitationJob($tenant->id, $user->id))->handle();
        $this->assertSame(1, PasswordSetupToken::where('user_id', $user->id)->where('tenant_id', $tenant->id)->count());
    }

    public function test_prune_billing_checkouts_only_redacts_onboarding_and_is_idempotent(): void
    {
        $plan = $this->createPlan('prune-plan', 50.00);
        $tenant = $this->createTenant('prune-store');

        $onboarding = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_prune_onb',
            'tenant_id' => null,
            'plan_id' => $plan->id,
            'purpose' => 'onboarding',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 5000,
            'expected_currency' => 'SAR',
            'status' => 'expired',
            'owner_email_lower' => 'old@example.test',
            'store_slug_lower' => 'old-store',
            'onboarding_payload' => ['name' => 'Old'],
            'expires_at' => now()->subDays(40),
            'updated_at' => now()->subDays(40),
        ]);
        \Illuminate\Support\Facades\DB::table('pending_platform_checkouts')
            ->where('id', $onboarding->id)
            ->update(['updated_at' => now()->subDays(40)]);

        $upgrade = PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_prune_upg',
            'tenant_id' => $tenant->id,
            'plan_id' => $plan->id,
            'purpose' => 'upgrade',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 5000,
            'expected_currency' => 'SAR',
            'status' => 'expired',
            'expires_at' => now()->subDays(40),
        ]);
        \Illuminate\Support\Facades\DB::table('pending_platform_checkouts')
            ->where('id', $upgrade->id)
            ->update(['updated_at' => now()->subDays(40)]);

        $this->artisan('billing:prune-checkouts')->assertSuccessful();
        $firstRedactedAt = $onboarding->fresh()->pii_redacted_at;
        $this->assertNotNull($firstRedactedAt);
        $this->assertNull($onboarding->fresh()->onboarding_payload);
        $this->assertNull($upgrade->fresh()->pii_redacted_at);

        // Double run preserves original pii_redacted_at
        $this->artisan('billing:prune-checkouts')->assertSuccessful();
        $this->assertEquals($firstRedactedAt, $onboarding->fresh()->pii_redacted_at);
    }
}

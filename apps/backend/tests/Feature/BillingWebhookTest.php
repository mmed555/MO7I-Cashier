<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Carbon\Carbon;
use Illuminate\Support\Facades\Artisan;

class BillingWebhookTest extends TestCase
{
    use RefreshDatabase;

    public function test_stripe_checkout_session_completed_provisions_tenant_and_owner_user()
    {
        $payload = [
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_123',
                    'customer' => 'cus_stripe_123',
                    'subscription' => 'sub_stripe_123',
                    'customer_details' => [
                        'name' => 'سارة أحمد',
                        'email' => 'sarah@store.sa',
                        'phone' => '+966500000000',
                    ],
                    'metadata' => [
                        'store_name' => 'متجر البن الملكي',
                        'store_slug' => 'royal-coffee',
                        'plan_id' => 2,
                        'billing_period' => 'yearly',
                    ],
                ],
            ],
        ];

        $response = $this->postJson('/api/webhooks/stripe', $payload);

        $response->assertStatus(200);
        $response->assertJson([
            'status' => 'success',
            'slug' => 'royal-coffee',
        ]);

        $this->assertDatabaseHas('tenants', [
            'slug' => 'royal-coffee',
            'email' => 'sarah@store.sa',
            'subscription_status' => 'active',
            'stripe_subscription_id' => 'sub_stripe_123',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('users', [
            'email' => 'sarah@store.sa',
            'name' => 'سارة أحمد',
        ]);
    }

    public function test_stripe_invoice_payment_succeeded_renews_subscription()
    {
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

        $payload = [
            'type' => 'invoice.payment_succeeded',
            'data' => [
                'object' => [
                    'subscription' => 'sub_existing_999',
                ],
            ],
        ];

        $response = $this->postJson('/api/webhooks/stripe', $payload);

        $response->assertStatus(200);

        $tenant->refresh();
        $this->assertEquals('active', $tenant->subscription_status);
        $this->assertNull($tenant->grace_period_expires_at);
        $this->assertTrue($tenant->is_active);
    }

    public function test_stripe_invoice_payment_failed_applies_grace_period()
    {
        $tenant = Tenant::create([
            'name' => 'Active Store',
            'slug' => 'active-store',
            'owner_name' => 'Active Owner',
            'email' => 'owner@active.com',
            'subscription_status' => 'active',
            'is_active' => true,
            'stripe_subscription_id' => 'sub_active_888',
        ]);

        $payload = [
            'type' => 'invoice.payment_failed',
            'data' => [
                'object' => [
                    'subscription' => 'sub_active_888',
                ],
            ],
        ];

        $response = $this->postJson('/api/webhooks/stripe', $payload);

        $response->assertStatus(200);

        $tenant->refresh();
        $this->assertEquals('grace_period', $tenant->subscription_status);
        $this->assertNotNull($tenant->grace_period_expires_at);
    }

    public function test_paymob_successful_payment_provisions_tenant()
    {
        $payload = [
            'obj' => [
                'success' => true,
                'order' => [
                    'id' => 98765432,
                    'data' => [
                        'store_name' => 'متجر بي موب التجريبي',
                        'store_slug' => 'paymob-test-store',
                        'owner_name' => 'محمد المصري',
                        'owner_email' => 'm@paymob-store.eg',
                        'plan_id' => 1,
                    ],
                ],
            ],
        ];

        $response = $this->postJson('/api/webhooks/paymob', $payload);

        $response->assertStatus(200);
        $this->assertDatabaseHas('tenants', [
            'slug' => 'paymob-test-store',
            'paymob_order_id' => '98765432',
            'subscription_status' => 'active',
        ]);
    }

    public function test_console_command_check_subscriptions_applies_grace_and_suspends()
    {
        // 1. Tenant expired today -> should move to grace_period
        $expiredTenant = Tenant::create([
            'name' => 'Expired Tenant',
            'slug' => 'expired-tenant',
            'owner_name' => 'Expired Owner',
            'email' => 'expired@example.com',
            'subscription_status' => 'active',
            'is_active' => true,
            'subscription_expires_at' => Carbon::now()->subHour(),
        ]);

        // 2. Tenant whose grace period expired yesterday -> should suspend
        $graceExpiredTenant = Tenant::create([
            'name' => 'Delinquent Tenant',
            'slug' => 'delinquent-tenant',
            'owner_name' => 'Delinquent Owner',
            'email' => 'delinquent@example.com',
            'subscription_status' => 'grace_period',
            'is_active' => true,
            'grace_period_expires_at' => Carbon::now()->subDay(),
        ]);

        // Run artisan command
        Artisan::call('tenants:check-subscriptions');

        $expiredTenant->refresh();
        $this->assertEquals('grace_period', $expiredTenant->subscription_status);
        $this->assertNotNull($expiredTenant->grace_period_expires_at);

        $graceExpiredTenant->refresh();
        $this->assertEquals('suspended', $graceExpiredTenant->subscription_status);
        $this->assertFalse($graceExpiredTenant->is_active);
    }
}

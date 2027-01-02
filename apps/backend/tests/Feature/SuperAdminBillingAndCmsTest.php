<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\CustomerFeedback;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SuperAdminBillingAndCmsTest extends TestCase
{
    use RefreshDatabase;

    private function asBearer(string $token, array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders(array_merge([
            'Authorization' => 'Bearer '.$token,
        ], $headers));
    }

    private function asGuest(array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders($headers);
    }

    private function createSuperAdmin(string $role = 'owner'): User
    {
        return User::create([
            'name' => 'Platform '.ucfirst($role),
            'email' => $role.'-'.uniqid().'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    private function createTenant(string $slug, array $overrides = []): Tenant
    {
        return Tenant::create(array_merge([
            'name' => 'Store '.$slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'Owner '.$slug,
            'email' => $slug.'@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'active',
            'plan_id' => 1,
        ], $overrides));
    }

    private function createTenantUser(Tenant $tenant): User
    {
        return User::create([
            'name' => 'User '.uniqid(),
            'email' => 'user-'.uniqid().'@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'platform_role' => null,
            'tenant_id' => $tenant->id,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    private function issueToken(User $user): string
    {
        return $user->createToken('TestClient', ['*'])->plainTextToken;
    }

    public function test_platform_invoices_require_owner_or_billing_role_and_support_manual_payment(): void
    {
        $supportAdmin = $this->createSuperAdmin('support');
        $billingAdmin = $this->createSuperAdmin('billing');
        $supportToken = $this->issueToken($supportAdmin);
        $billingToken = $this->issueToken($billingAdmin);

        $growthPlan = SubscriptionPlan::where('slug', 'growth')->firstOrFail();
        $tenant = $this->createTenant('manual-pay-store', [
            'is_active' => false,
            'is_demo' => true,
            'subscription_status' => 'suspended',
            'plan_id' => 1,
            'subscription_expires_at' => Carbon::now()->subDays(2),
            'grace_period_expires_at' => Carbon::now()->subDay(),
        ]);

        // Support role cannot access billing invoices
        $this->asBearer($supportToken)
            ->getJson('/api/super-admin/invoices')
            ->assertStatus(403)
            ->assertJson(['code' => 'INSUFFICIENT_PLATFORM_ROLE']);

        // Billing role creates a pending invoice
        $createRes = $this->asBearer($billingToken)
            ->postJson('/api/super-admin/invoices', [
                'tenant_id' => $tenant->id,
                'plan_id' => $growthPlan->id,
                'amount' => 249.00,
                'currency' => 'SAR',
                'status' => 'pending',
                'gateway' => 'bank_transfer',
                'notes' => 'Pending transfer',
            ])
            ->assertStatus(201);

        $invoiceId = $createRes->json('id');
        $this->assertMatchesRegularExpression('/^INV-\d{8}-[A-Z0-9]{4}$/', $createRes->json('invoice_number'));
        $this->assertNull($createRes->json('paid_at'));

        // Transition pending -> paid sets paid_at
        $updateRes = $this->asBearer($billingToken)
            ->putJson("/api/super-admin/invoices/{$invoiceId}", [
                'status' => 'paid',
            ])
            ->assertStatus(200);

        $this->assertEquals('paid', $updateRes->json('status'));
        $this->assertNotNull($updateRes->json('paid_at'));

        // Manual payment reactivates tenant, clears demo/grace, sets plan, extends subscription
        $manualRes = $this->asBearer($billingToken)
            ->postJson('/api/super-admin/invoices/manual-payment', [
                'tenant_id' => $tenant->id,
                'plan_id' => $growthPlan->id,
                'amount' => 249.00,
                'gateway' => 'bank_transfer',
                'external_reference' => 'BANK-TX-9001',
                'extend_days' => 30,
                'notes' => 'Wire received',
            ])
            ->assertStatus(201);

        $this->assertEquals('paid', $manualRes->json('status'));
        $this->assertEquals('bank_transfer', $manualRes->json('gateway'));
        $this->assertEquals($growthPlan->id, $manualRes->json('plan.id'));

        $tenant->refresh();
        $this->assertTrue($tenant->is_active);
        $this->assertFalse($tenant->is_demo);
        $this->assertEquals('active', $tenant->subscription_status);
        $this->assertNull($tenant->grace_period_expires_at);
        $this->assertEquals($growthPlan->id, $tenant->plan_id);
        $this->assertTrue($tenant->subscription_expires_at->greaterThan(Carbon::now()->addDays(28)));

        // Second manual payment stacks 30 days on top of future subscription_expires_at
        $previousExpiry = $tenant->subscription_expires_at->copy();
        $this->asBearer($billingToken)
            ->postJson('/api/super-admin/invoices/manual-payment', [
                'tenant_id' => $tenant->id,
                'amount' => 249.00,
                'gateway' => 'cash',
                'extend_days' => 30,
            ])
            ->assertStatus(201);

        $tenant->refresh();
        $this->assertTrue($tenant->subscription_expires_at->greaterThan($previousExpiry->addDays(29)));

        // Filterable & paginated index
        $listRes = $this->asBearer($billingToken)
            ->getJson("/api/super-admin/invoices?tenant_id={$tenant->id}&status=paid&gateway=cash")
            ->assertStatus(200);

        $this->assertCount(1, $listRes->json('data'));
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'platform_invoice.manual_payment_recorded',
            'tenant_id' => $tenant->id,
        ]);
    }

    public function test_stripe_and_paymob_webhooks_verify_signatures_and_record_invoices_idempotently(): void
    {
        $stripeSecret = 'whsec_test_secret_12345';
        $paymobSecret = 'paymob_hmac_secret_67890';

        SystemSetting::create([
            'setting_key' => 'stripe_webhook_secret',
            'setting_value' => Crypt::encryptString($stripeSecret),
            'group' => 'gateways',
            'is_secret' => true,
        ]);
        SystemSetting::create([
            'setting_key' => 'paymob_hmac_secret',
            'setting_value' => Crypt::encryptString($paymobSecret),
            'group' => 'gateways',
            'is_secret' => true,
        ]);

        $stripePlan = SubscriptionPlan::create([
            'name' => 'Pro Signed',
            'slug' => 'pro-signed-100',
            'monthly_price' => 249.00,
            'yearly_price' => 2490.00,
            'currency' => 'SAR',
            'is_active' => true,
        ]);
        $signedTenant = Tenant::create([
            'name' => 'متجر التوقيع',
            'slug' => 'signed-store',
            'subdomain' => 'signed-store',
            'is_active' => true,
            'subscription_status' => 'active',
            'stripe_subscription_id' => 'sub_signed_100',
        ]);
        $stripeCheckout = \App\Models\PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_signed_stripe_100',
            'tenant_id' => $signedTenant->id,
            'plan_id' => $stripePlan->id,
            'purpose' => 'upgrade',
            'gateway' => 'stripe',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 24900,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $stripePayload = [
            'id' => 'evt_signed_100',
            'type' => 'checkout.session.completed',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 'cs_signed_100',
                    'invoice' => 'pi_signed_100',
                    'payment_intent' => 'pi_signed_100',
                    'payment_status' => 'paid',
                    'amount_total' => 24900,
                    'currency' => 'sar',
                    'customer' => 'cus_signed_100',
                    'subscription' => 'sub_signed_100',
                    'metadata' => [
                        'checkout_reference' => $stripeCheckout->checkout_reference,
                    ],
                ],
            ],
        ];
        $rawStripeBody = json_encode($stripePayload, JSON_THROW_ON_ERROR);

        // Missing signature -> 401
        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], ['CONTENT_TYPE' => 'application/json'], $rawStripeBody)
            ->assertStatus(401)
            ->assertJson(['code' => 'INVALID_WEBHOOK_SIGNATURE']);

        // Invalid signature -> 401
        $nowTs = (string) time();
        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$nowTs},v1=deadbeef",
            ], $rawStripeBody)
            ->assertStatus(401)
            ->assertJson(['code' => 'INVALID_WEBHOOK_SIGNATURE']);

        // Expired timestamp -> 401
        $oldTs = (string) (time() - 600);
        $oldSig = hash_hmac('sha256', "{$oldTs}.{$rawStripeBody}", $stripeSecret);
        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$oldTs},v1={$oldSig}",
            ], $rawStripeBody)
            ->assertStatus(401)
            ->assertJson(['code' => 'INVALID_WEBHOOK_SIGNATURE']);

        // Valid signature -> 200 and creates PlatformInvoice
        $validSig = hash_hmac('sha256', "{$nowTs}.{$rawStripeBody}", $stripeSecret);
        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$nowTs},v1={$validSig}",
            ], $rawStripeBody)
            ->assertStatus(200)
            ->assertJson(['status' => 'success']);

        // Replay same event -> idempotent (still 1 invoice for pi_signed_100)
        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$nowTs},v1={$validSig}",
            ], $rawStripeBody)
            ->assertStatus(200)
            ->assertJson(['status' => 'duplicate']);

        $this->assertSame(1, PlatformInvoice::where('external_reference', 'pi_signed_100')->count());
        $this->assertDatabaseHas('platform_invoices', [
            'external_reference' => 'pi_signed_100',
            'gateway' => 'stripe',
            'status' => 'paid',
            'amount' => 249.00,
        ]);

        // Stripe invoice.payment_failed -> transitions tenant to grace_period
        $failedPayload = [
            'id' => 'evt_failed_100',
            'type' => 'invoice.payment_failed',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => 'in_failed_100',
                    'subscription' => 'sub_signed_100',
                    'amount_due' => 24900,
                    'currency' => 'sar',
                ],
            ],
        ];
        $rawFailedBody = json_encode($failedPayload, JSON_THROW_ON_ERROR);
        $failedSig = hash_hmac('sha256', "{$nowTs}.{$rawFailedBody}", $stripeSecret);

        $this->asGuest()
            ->call('POST', '/api/webhooks/stripe', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$nowTs},v1={$failedSig}",
            ], $rawFailedBody)
            ->assertStatus(200)
            ->assertJson(['status' => 'success']);

        $this->assertSame('grace_period', $signedTenant->fresh()->subscription_status);

        // Paymob HMAC verification
        $paymobObj = [
            'id' => 555001,
            'amount_cents' => 9900,
            'created_at' => '2026-11-24T12:00:00',
            'currency' => 'SAR',
            'error_occured' => false,
            'has_parent_transaction' => false,
            'integration_id' => 123,
            'is_3d_secure' => true,
            'is_auth' => false,
            'is_capture' => false,
            'is_refunded' => false,
            'is_standalone_payment' => true,
            'is_voided' => false,
            'order' => [
                'id' => 777001,
                'data' => [
                    'store_name' => 'متجر بيموب الموثق',
                    'store_slug' => 'paymob-verified-store',
                    'owner_name' => 'خالد',
                    'owner_email' => 'khaled@paymob-verified.sa',
                    'plan_id' => 1,
                ],
            ],
            'owner' => 1,
            'pending' => false,
            'source_data' => [
                'pan' => '2346',
                'sub_type' => 'MasterCard',
                'type' => 'card',
            ],
            'success' => true,
        ];
        config(['services.paymob.allowed_integration_ids' => ['123']]);
        $pmTenant = Tenant::create([
            'name' => 'متجر بيموب الموثق',
            'slug' => 'paymob-verified-store',
            'subdomain' => 'paymob-verified-store',
            'is_active' => true,
            'subscription_status' => 'active',
        ]);
        \App\Models\PendingPlatformCheckout::create([
            'checkout_reference' => 'chk_signed_pm_777001',
            'tenant_id' => $pmTenant->id,
            'plan_id' => $stripePlan->id,
            'purpose' => 'upgrade',
            'gateway' => 'paymob',
            'paymob_order_id' => '777001',
            'billing_period' => 'monthly',
            'expected_amount_cents' => 9900,
            'expected_currency' => 'SAR',
            'status' => 'awaiting_payment',
            'expires_at' => now()->addHour(),
        ]);

        $paymobPayload = ['type' => 'TRANSACTION', 'obj' => $paymobObj];

        // Bad HMAC -> 401
        $this->asGuest()
            ->postJson('/api/webhooks/paymob?hmac=invalid', $paymobPayload)
            ->assertStatus(401)
            ->assertJson(['code' => 'INVALID_WEBHOOK_SIGNATURE']);

        // Valid Paymob concatenated SHA512 HMAC -> 200 and records invoice
        $concatenated = implode('', [
            $paymobObj['amount_cents'],
            $paymobObj['created_at'],
            $paymobObj['currency'],
            'false',
            'false',
            $paymobObj['id'],
            $paymobObj['integration_id'],
            'true',
            'false',
            'false',
            'false',
            'true',
            'false',
            $paymobObj['order']['id'],
            $paymobObj['owner'],
            'false',
            $paymobObj['source_data']['pan'],
            $paymobObj['source_data']['sub_type'],
            $paymobObj['source_data']['type'],
            'true',
        ]);
        $validPaymobHmac = hash_hmac('sha512', $concatenated, $paymobSecret);

        $this->asGuest()
            ->postJson("/api/webhooks/paymob?hmac={$validPaymobHmac}", $paymobPayload)
            ->assertStatus(200)
            ->assertJson(['status' => 'success']);

        $this->assertDatabaseHas('platform_invoices', [
            'external_reference' => '777001',
            'gateway' => 'paymob',
            'status' => 'paid',
            'amount' => 99.00,
        ]);
    }

    public function test_analytics_returns_real_mrr_arr_churn_plans_and_renewal_alerts(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $token = $this->issueToken($owner);

        $starter = SubscriptionPlan::where('slug', 'starter')->firstOrFail(); // 99
        $growth = SubscriptionPlan::where('slug', 'growth')->firstOrFail(); // 249

        // Active non-demo tenant expiring in 3 days (Starter = 99)
        $expiringTenant = $this->createTenant('expiring-store', [
            'plan_id' => $starter->id,
            'subscription_plan' => $starter->slug,
            'subscription_status' => 'active',
            'subscription_expires_at' => Carbon::now()->addDays(3),
        ]);

        // Active non-demo tenant on Growth (249)
        $this->createTenant('growth-store', [
            'plan_id' => $growth->id,
            'subscription_plan' => $growth->slug,
            'subscription_status' => 'active',
            'subscription_expires_at' => Carbon::now()->addDays(25),
        ]);

        // Grace period tenant on Starter (99)
        $graceTenant = $this->createTenant('grace-store', [
            'plan_id' => $starter->id,
            'subscription_plan' => $starter->slug,
            'subscription_status' => 'grace_period',
            'subscription_expires_at' => Carbon::now()->subDay(),
            'grace_period_expires_at' => Carbon::now()->addDays(2),
        ]);

        // Demo tenant (excluded from MRR)
        $this->createTenant('demo-store', [
            'plan_id' => $growth->id,
            'is_demo' => true,
            'subscription_status' => 'trialing',
            'demo_expires_at' => Carbon::now()->addHours(12),
        ]);

        // Suspended tenant (excluded from MRR, counted in churn)
        $this->createTenant('churned-store', [
            'plan_id' => $starter->id,
            'is_active' => false,
            'subscription_status' => 'suspended',
        ]);

        $response = $this->asBearer($token)
            ->getJson('/api/super-admin/analytics')
            ->assertStatus(200);

        // MRR = 99 + 249 + 99 = 447.00; ARR = 447 * 12 = 5364.00
        $this->assertEquals(447.0, $response->json('mrr'));
        $this->assertEquals(5364.0, $response->json('arr'));
        $this->assertSame(4, $response->json('active_tenants')); // 3 billable + 1 demo
        $this->assertSame(5, $response->json('total_tenants'));
        $this->assertSame(1, $response->json('demo_tenants'));
        $this->assertSame(1, $response->json('suspended_tenants'));
        // Churn: 1 / (3 + 1) = 25%
        $this->assertEquals(25.0, $response->json('churn_rate'));

        $expiringIds = collect($response->json('expiring_renewals'))->pluck('tenant_id')->all();
        $this->assertSame([$expiringTenant->id], $expiringIds);

        $graceIds = collect($response->json('grace_period_tenants'))->pluck('tenant_id')->all();
        $this->assertSame([$graceTenant->id], $graceIds);
        $this->assertTrue($response->json('grace_period_tenants.0.in_grace_period'));
    }

    public function test_system_pages_and_sections_crud_and_tenant_feature_gating(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $ownerToken = $this->issueToken($owner);

        $sectionRes = $this->asBearer($ownerToken)
            ->postJson('/api/super-admin/page-sections', [
                'section_key' => 'operations',
                'name_ar' => 'العمليات',
                'name_en' => 'Operations',
                'color' => '#2563eb',
                'sort_order' => 1,
                'is_active' => true,
            ])
            ->assertStatus(201);

        $sectionId = $sectionRes->json('id');

        $pageRes = $this->asBearer($ownerToken)
            ->postJson('/api/super-admin/system-pages', [
                'section_id' => $sectionId,
                'page_key' => 'kds_screen',
                'name_ar' => 'شاشة المطبخ',
                'name_en' => 'Kitchen Display',
                'route_path' => '/kds',
                'status' => 'active',
                'required_feature' => 'kds',
                'actions' => [
                    ['action_key' => 'bump_order', 'name_ar' => 'إنهاء الطلب', 'name_en' => 'Bump Order'],
                ],
            ])
            ->assertStatus(201);

        $pageId = $pageRes->json('id');
        $this->assertEquals('kds', $pageRes->json('required_feature'));
        $this->assertTrue($pageRes->json('feature_allowed'));

        $starter = SubscriptionPlan::where('slug', 'starter')->firstOrFail();
        $growth = SubscriptionPlan::where('slug', 'growth')->firstOrFail();

        $starterTenant = $this->createTenant('starter-kds', ['plan_id' => $starter->id]);
        $growthTenant = $this->createTenant('growth-kds', ['plan_id' => $growth->id]);

        $starterToken = $this->issueToken($this->createTenantUser($starterTenant));
        $growthToken = $this->issueToken($this->createTenantUser($growthTenant));

        // Starter tenant does not have 'kds' feature
        $this->asBearer($starterToken)
            ->getJson('/api/system-pages?page_key=kds_screen')
            ->assertStatus(200)
            ->assertJsonPath('0.feature_allowed', false)
            ->assertJsonPath('0.required_feature', 'kds');

        // Growth tenant has 'kds' feature
        $this->asBearer($growthToken)
            ->getJson('/api/system-pages?page_key=kds_screen')
            ->assertStatus(200)
            ->assertJsonPath('0.feature_allowed', true);

        // TenantOverride grants 'kds' to starter tenant
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);
        TenantOverride::create([
            'tenant_id' => $starterTenant->id,
            'key' => 'kds',
            'value' => 'true',
            'reason' => 'Enterprise trial',
        ]);

        $this->asBearer($starterToken)
            ->getJson('/api/system-pages/manifest')
            ->assertStatus(200)
            ->assertJsonPath('tenant_id', $starterTenant->id)
            ->assertJsonPath('pages.0.feature_allowed', true);

        // Update page status cleanly without wiping actions
        $this->asBearer($ownerToken)
            ->putJson("/api/super-admin/system-pages/{$pageId}", [
                'status' => 'maintenance',
                'status_message' => 'Scheduled maintenance',
            ])
            ->assertStatus(200)
            ->assertJsonPath('status', 'maintenance')
            ->assertJsonCount(1, 'actions');
    }

    public function test_customer_feedback_tenant_isolation_votes_and_super_admin_replies(): void
    {
        $tenantA = $this->createTenant('tenant-alpha');
        $tenantB = $this->createTenant('tenant-beta');
        $userA = $this->createTenantUser($tenantA);
        $userB = $this->createTenantUser($tenantB);
        $superAdmin = $this->createSuperAdmin('support');

        $tokenA = $this->issueToken($userA);
        $tokenB = $this->issueToken($userB);
        $adminToken = $this->issueToken($superAdmin);

        // Tenant A submits feedback (including 'feature' type)
        $createA = $this->asBearer($tokenA)
            ->postJson('/api/feedbacks', [
                'type' => 'feature',
                'title' => 'دعم الطابعات الحرارية',
                'description' => 'نحتاج دعم طابعة USB إضافية.',
            ])
            ->assertStatus(201);

        $feedbackAId = $createA->json('id');
        $this->assertEquals($tenantA->id, $createA->json('tenant_id'));
        $this->assertEquals($userA->id, $createA->json('user_id'));

        // Tenant B submits feedback
        $createB = $this->asBearer($tokenB)
            ->postJson('/api/feedbacks', [
                'type' => 'bug',
                'title' => 'مشكلة في التقرير',
                'description' => 'تفاصيل المشكلة.',
            ])
            ->assertStatus(201);
        $feedbackBId = $createB->json('id');

        // Tenant A only sees Tenant A feedbacks
        $listA = $this->asBearer($tokenA)->getJson('/api/feedbacks')->assertStatus(200);
        $this->assertSame([$feedbackAId], collect($listA->json())->pluck('id')->all());

        // Tenant B cannot vote on Tenant A's feedback
        $this->asBearer($tokenB)
            ->postJson("/api/feedbacks/{$feedbackAId}/vote")
            ->assertStatus(404);

        // Tenant A votes and unvotes
        $this->asBearer($tokenA)
            ->postJson("/api/feedbacks/{$feedbackAId}/vote")
            ->assertStatus(200)
            ->assertJson(['voted' => true, 'votes_count' => 1]);

        $this->asBearer($tokenA)
            ->postJson("/api/feedbacks/{$feedbackAId}/vote")
            ->assertStatus(200)
            ->assertJson(['voted' => false, 'votes_count' => 0]);

        // SuperAdmin sees feedbacks across ALL tenants (paginated data/meta shape)
        $adminList = $this->asBearer($adminToken)
            ->getJson('/api/super-admin/feedbacks')
            ->assertStatus(200);
        $this->assertCount(2, $adminList->json('data'));

        // State machine: pending -> triaged -> in_progress
        $this->asBearer($adminToken)
            ->putJson("/api/super-admin/feedbacks/{$feedbackAId}", [
                'status' => 'triaged',
            ])
            ->assertStatus(200)
            ->assertJson(['status' => 'triaged']);

        // SuperAdmin updates status & adds two-way reply
        $replyRes = $this->asBearer($adminToken)
            ->putJson("/api/super-admin/feedbacks/{$feedbackAId}", [
                'status' => 'in_progress',
                'admin_reply' => 'تم إدراج الطلب في التحديث القادم.',
            ])
            ->assertStatus(200);

        $this->assertEquals('in_progress', $replyRes->json('status'));
        $this->assertEquals('تم إدراج الطلب في التحديث القادم.', $replyRes->json('admin_reply'));
        $this->assertNotNull($replyRes->json('replied_at'));

        // SuperAdmin deletes feedback B
        $this->asBearer($adminToken)
            ->deleteJson("/api/super-admin/feedbacks/{$feedbackBId}")
            ->assertStatus(204);

        $this->assertNull(CustomerFeedback::withoutGlobalScopes()->find($feedbackBId));
        $this->assertDatabaseHas('audit_logs', ['action' => 'feedback.updated', 'target_id' => (string) $feedbackAId]);
    }

    public function test_system_settings_groups_secret_encryption_masking_and_theme_isolation(): void
    {
        $owner = $this->createSuperAdmin('owner');
        $token = $this->issueToken($owner);

        // Save grouped settings with secret key
        $saveRes = $this->asBearer($token)
            ->postJson('/api/super-admin/settings', [
                'group' => 'gateways',
                'settings' => [
                    'stripe_webhook_secret' => 'whsec_live_secret_9876',
                    'stripe_mode' => 'live',
                ],
            ])
            ->assertStatus(200);

        $this->assertEquals('••••9876', $saveRes->json('settings.stripe_webhook_secret'));
        $this->assertEquals('live', $saveRes->json('settings.stripe_mode'));

        // DB stores encrypted value, NOT plaintext
        $rawRecord = SystemSetting::where('setting_key', 'stripe_webhook_secret')->firstOrFail();
        $this->assertTrue($rawRecord->is_secret);
        $this->assertEquals('gateways', $rawRecord->group);
        $this->assertNotEquals('whsec_live_secret_9876', $rawRecord->setting_value);
        $this->assertEquals('whsec_live_secret_9876', SystemSetting::getDecrypted('stripe_webhook_secret'));

        // Audit log does NOT leak plaintext secret
        $audit = AuditLog::where('action', 'settings.updated')->latest('id')->firstOrFail();
        $this->assertStringNotContainsString('whsec_live_secret_9876', json_encode($audit->metadata_json));

        // Saving masked placeholder back preserves existing secret
        $this->asBearer($token)
            ->postJson('/api/super-admin/settings', [
                'group' => 'gateways',
                'settings' => [
                    'stripe_webhook_secret' => '••••9876',
                    'stripe_mode' => 'test',
                ],
            ])
            ->assertStatus(200)
            ->assertJsonPath('settings.stripe_webhook_secret', '••••9876')
            ->assertJsonPath('settings.stripe_mode', 'test');

        $this->assertEquals('whsec_live_secret_9876', SystemSetting::getDecrypted('stripe_webhook_secret'));

        // Themes CRUD & activation remain isolated from gateway settings
        $themeRes = $this->asBearer($token)
            ->postJson('/api/super-admin/themes', [
                'name' => 'Royal Emerald',
                'slug' => 'royal-emerald',
                'is_default' => false,
                'properties' => ['primaryColor' => '#10b981', 'font' => 'Cairo'],
            ])
            ->assertStatus(201);

        $themeId = $themeRes->json('id');

        $this->asBearer($token)
            ->postJson('/api/super-admin/settings', ['active_theme_id' => $themeId])
            ->assertStatus(200);

        // Legacy chrome theming stub: no longer returns ThemeEngine rows (ADR 0024 / #115).
        $this->asGuest()
            ->getJson('/api/theme/active')
            ->assertStatus(200)
            ->assertJsonPath('deprecated', true)
            ->assertJsonPath('theme', null);

        // Gateway settings filter does not include branding/active_theme_id
        $gatewaysOnly = $this->asBearer($token)
            ->getJson('/api/super-admin/settings?group=gateways')
            ->assertStatus(200)
            ->json();

        $this->assertArrayHasKey('stripe_webhook_secret', $gatewaysOnly);
        $this->assertArrayNotHasKey('active_theme_id', $gatewaysOnly);
    }
}

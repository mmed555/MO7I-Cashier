<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BillingUpgradeSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function createPlan(string $slug, string $name, float $monthly, float $yearly, string $currency = 'SAR'): SubscriptionPlan
    {
        return SubscriptionPlan::create([
            'name' => $name,
            'slug' => $slug,
            'monthly_price' => $monthly,
            'yearly_price' => $yearly,
            'currency' => $currency,
            'trial_days' => 14,
            'max_products' => 500,
            'max_employees' => 10,
            'max_branches' => 2,
            'max_warehouses' => 2,
            'max_invoices' => 1000,
            'max_devices' => 5,
            'is_active' => true,
        ]);
    }

    private function createTenantAndOwner(SubscriptionPlan $plan, string $slug): array
    {
        $tenant = Tenant::create([
            'name' => 'Store ' . $slug,
            'slug' => $slug,
            'subdomain' => $slug . '-' . uniqid(),
            'currency' => 'SAR',
            'plan_id' => $plan->id,
            'subscription_plan' => $plan->slug,
            'subscription_status' => 'trialing',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $owner = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Owner ' . $slug,
            'email' => $slug . '-' . uniqid() . '@store.test',
            'password' => Hash::make('secret1234'),
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        return [$tenant, $owner];
    }

    public function test_unpaid_upgrade_from_free_plan_to_paid_enterprise_is_blocked_with_402(): void
    {
        $freePlan = $this->createPlan('starter-free-sec', 'الباقة المجانية', 0.0, 0.0);
        $enterprisePlan = $this->createPlan('enterprise-sec', 'باقة المؤسسات', 999.0, 9990.0);

        [$tenant, $owner] = $this->createTenantAndOwner($freePlan, 'free-to-ent');
        Sanctum::actingAs($owner);

        $res = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_slug' => 'enterprise-sec',
                'billing_cycle' => 'monthly',
            ]);

        $res->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        $this->assertSame($freePlan->id, (int) $tenant->fresh()->plan_id);
        $this->assertSame('starter-free-sec', $tenant->fresh()->subscription_plan);
    }

    public function test_unpaid_upgrade_between_paid_tiers_and_underpaid_invoice_are_blocked(): void
    {
        $basicPlan = $this->createPlan('basic-sec', 'الأساسية', 149.0, 1490.0);
        $proPlan = $this->createPlan('pro-sec', 'النمو', 299.0, 2990.0);

        [$tenant, $owner] = $this->createTenantAndOwner($basicPlan, 'basic-to-pro');
        Sanctum::actingAs($owner);

        // 1. Direct unpaid upgrade blocked
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_id' => $proPlan->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        // 2. Underpaid invoice (1.00 SAR for 299.00 SAR plan) MUST still be blocked
        PlatformInvoice::create([
            'invoice_number' => 'INV-UNDERPAID-001',
            'tenant_id' => $tenant->id,
            'plan_id' => $proPlan->id,
            'amount' => 1.00,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'paymob',
            'external_reference' => 'paymob_tx_underpaid_1',
            'period_start' => now()->subMinute(),
            'period_end' => now()->addMonth(),
            'paid_at' => now()->subMinute(),
        ]);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_id' => $proPlan->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        // 3. Expired paid invoice MUST still be blocked
        PlatformInvoice::create([
            'invoice_number' => 'INV-EXPIRED-001',
            'tenant_id' => $tenant->id,
            'plan_id' => $proPlan->id,
            'amount' => 299.00,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'external_reference' => 'stripe_inv_expired_1',
            'period_start' => now()->subMonths(2),
            'period_end' => now()->subMonth(),
            'paid_at' => now()->subMonths(2),
        ]);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_id' => $proPlan->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        // 4. Wrong currency invoice (EGP instead of SAR) MUST still be blocked
        PlatformInvoice::create([
            'invoice_number' => 'INV-WRONGCUR-001',
            'tenant_id' => $tenant->id,
            'plan_id' => $proPlan->id,
            'amount' => 299.00,
            'currency' => 'EGP',
            'status' => 'paid',
            'gateway' => 'paymob',
            'external_reference' => 'paymob_tx_wrongcur_1',
            'period_start' => now()->subMinute(),
            'period_end' => now()->addMonth(),
            'paid_at' => now()->subMinute(),
        ]);

        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_id' => $proPlan->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        $this->assertSame($basicPlan->id, (int) $tenant->fresh()->plan_id);
    }

    public function test_verified_paid_invoice_allows_activation_and_downgrade_to_free_is_allowed(): void
    {
        $freePlan = $this->createPlan('free-sec', 'المجانية', 0.0, 0.0);
        $proPlan = $this->createPlan('pro-paid-sec', 'باقة النمو', 299.0, 2990.0);

        [$tenant, $owner] = $this->createTenantAndOwner($freePlan, 'verified-paid');
        Sanctum::actingAs($owner);

        // Verified active paid PlatformInvoice for monthly pro-paid
        PlatformInvoice::create([
            'invoice_number' => 'INV-VALID-001',
            'tenant_id' => $tenant->id,
            'plan_id' => $proPlan->id,
            'amount' => 299.00,
            'currency' => 'SAR',
            'status' => 'paid',
            'gateway' => 'stripe',
            'external_reference' => 'stripe_inv_valid_1',
            'period_start' => now()->subMinute(),
            'period_end' => now()->addMonth(),
            'paid_at' => now()->subMinute(),
        ]);

        // Monthly invoice cannot activate yearly billing cycle (299 < 2990)
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_slug' => 'pro-paid-sec',
                'billing_cycle' => 'yearly',
            ])
            ->assertStatus(402)
            ->assertJsonPath('code', 'PAYMENT_REQUIRED');

        // Monthly billing cycle matches paid invoice -> allowed
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_slug' => 'pro-paid-sec',
                'billing_cycle' => 'monthly',
            ])
            ->assertOk()
            ->assertJsonPath('data.plan_slug', 'pro-paid-sec');

        $this->assertSame($proPlan->id, (int) $tenant->fresh()->plan_id);

        // Downgrade to free plan is permitted without payment
        $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/store/subscription/change-plan', [
                'plan_slug' => 'free-sec',
            ])
            ->assertOk()
            ->assertJsonPath('data.plan_slug', 'free-sec');

        $this->assertSame($freePlan->id, (int) $tenant->fresh()->plan_id);
    }
}

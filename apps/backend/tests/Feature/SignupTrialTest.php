<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SignupTrialTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function asBearer(string $token): self
    {
        $this->app['auth']->forgetGuards();

        return $this->flushHeaders()->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ]);
    }

    private function ensureStarterPlan(): SubscriptionPlan
    {
        $plan = SubscriptionPlan::where('slug', 'starter')->first();
        if ($plan) {
            $plan->update([
                'trial_days' => 14,
                'is_active' => true,
            ]);

            return $plan->fresh();
        }

        return SubscriptionPlan::create([
            'name' => 'Starter',
            'slug' => 'starter',
            'description' => 'باقة البداية',
            'monthly_price' => 99.00,
            'yearly_price' => 990.00,
            'currency' => 'SAR',
            'trial_days' => 14,
            'max_employees' => 5,
            'max_branches' => 1,
            'max_products' => 500,
            'is_active' => true,
            'features_json' => ['pos' => true],
        ]);
    }

    public function test_signup_trial_creates_trialing_tenant_and_token_works_on_me(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-11-27 12:00:00'));
        $this->ensureStarterPlan();

        $response = $this->postJson('/api/auth/signup-trial', [
            'owner_name' => 'أحمد محمد',
            'email' => 'ahmed-trial@example.test',
            'password' => 'SecurePass1',
            'password_confirmation' => 'SecurePass1',
            'store_name' => 'متجر التجربة',
            'plan_slug' => 'starter',
            'currency' => 'SAR',
        ]);

        $response->assertStatus(201);
        $response->assertJsonPath('status', 'success');
        $response->assertJsonPath('onboarding_required', true);
        $response->assertJsonStructure(['token', 'user', 'tenant', 'trial_ends_at']);

        $this->assertDatabaseHas('tenants', [
            'name' => 'متجر التجربة',
            'subscription_status' => 'trialing',
            'is_demo' => false,
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('users', [
            'email' => 'ahmed-trial@example.test',
            'name' => 'أحمد محمد',
            'user_type' => 'admin',
        ]);

        $tenant = Tenant::where('name', 'متجر التجربة')->first();
        $this->assertNotNull($tenant);
        $this->assertNull($tenant->onboarding_completed_at);
        $this->assertTrue(
            $tenant->subscription_expires_at?->equalTo(Carbon::parse('2026-12-11 12:00:00'))
        );

        $token = (string) $response->json('token');
        $me = $this->asBearer($token)->getJson('/api/auth/me');
        $me->assertStatus(200);
        $me->assertJsonPath('user.email', 'ahmed-trial@example.test');
    }

    public function test_signup_trial_rejects_duplicate_email_with_422(): void
    {
        $this->ensureStarterPlan();

        User::create([
            'name' => 'Existing Owner',
            'email' => 'existing@example.test',
            'password' => bcrypt('password123'),
            'user_type' => 'admin',
            'tenant_id' => null,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/auth/signup-trial', [
            'owner_name' => 'مالك جديد',
            'email' => 'existing@example.test',
            'password' => 'SecurePass1',
            'password_confirmation' => 'SecurePass1',
            'store_name' => 'متجر جديد',
            'plan_slug' => 'starter',
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('status', 'error');
    }
}
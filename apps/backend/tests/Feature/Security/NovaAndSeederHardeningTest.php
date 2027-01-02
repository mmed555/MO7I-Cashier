<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Nova\NovaChatService;
use App\Services\Nova\NovaPlanGate;
use Database\Seeders\UserAndRoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class NovaAndSeederHardeningTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private User $manager;
    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();

        $plan = SubscriptionPlan::create([
            'name' => 'Nova Limited Plan',
            'slug' => 'nova-limited-' . uniqid(),
            'monthly_price' => 99,
            'yearly_price' => 990,
            'currency' => 'SAR',
            'features_json' => [
                'ai' => true,
                'nova_monthly_requests' => 1,
            ],
            'is_active' => true,
        ]);

        $this->tenant = Tenant::create([
            'name' => 'Nova Security Store',
            'slug' => 'nova-sec-' . uniqid(),
            'currency' => 'SAR',
            'plan_id' => $plan->id,
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->manager = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Store Admin',
            'email' => 'nova-admin@example.test',
            'password' => Hash::make('StrongPass!123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->cashier = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Store Cashier',
            'email' => 'nova-cashier@example.test',
            'password' => Hash::make('StrongPass!456'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
    }

    public function test_nova_voice_command_requires_store_manager_role(): void
    {
        Sanctum::actingAs($this->cashier);

        $this->postJson('/api/nova/voice-command', [
            'command' => 'افتح شاشة المخازن',
        ])->assertStatus(403);
    }

    public function test_nova_chat_hides_raw_exception_details(): void
    {
        Sanctum::actingAs($this->manager);

        \Illuminate\Support\Facades\Http::fake([
            '*' => fn () => throw new RuntimeException('SQLSTATE[42P01]: secret internal table path /var/www/secret'),
        ]);

        config([
            'services.nova.base_url' => 'https://api.example.test/v1',
            'services.nova.api_key' => 'test-key-123456',
            'services.nova.model' => 'gpt-test',
        ]);

        $res = $this->postJson('/api/nova/chat', [
            'prompt' => 'تقرير المبيعات',
        ])->assertStatus(502)
            ->assertJsonPath('code', 'NOVA_PROVIDER_ERROR');

        $this->assertStringNotContainsString('SQLSTATE', (string) $res->getContent());
        $this->assertStringNotContainsString('/var/www/secret', (string) $res->getContent());
    }

    public function test_nova_plan_gate_blocks_concurrent_slot_overshoot(): void
    {
        /** @var NovaPlanGate $gate */
        $gate = app(NovaPlanGate::class);

        $slot = $gate->acquireChatSlot($this->tenant->id);
        $this->assertNotSame('', $slot);

        // Simulate a second concurrent request (no request attribute holding slot)
        request()->attributes->remove('_nova_quota_reserved_slots');

        try {
            $gate->assertChatAllowed($this->tenant->id);
            $this->fail('Expected concurrent Nova request to be blocked with 429 NOVA_QUOTA_EXCEEDED.');
        } catch (HttpResponseException $e) {
            $this->assertSame(429, $e->getResponse()->getStatusCode());
            $this->assertStringContainsString('NOVA_QUOTA_EXCEEDED', (string) $e->getResponse()->getContent());
        } finally {
            $gate->releaseChatSlot($this->tenant->id, $slot);
        }

        // Once released, a subsequent request is allowed again
        $gate->assertChatAllowed($this->tenant->id);
    }

    public function test_user_and_role_seeder_aborts_in_production(): void
    {
        $originalEnv = $this->app['env'];
        $this->app['env'] = 'production';

        try {
            $this->expectException(RuntimeException::class);
            (new UserAndRoleSeeder())->run();
        } finally {
            $this->app['env'] = $originalEnv;
        }
    }

    public function test_super_admin_owner_2fa_defaults_to_enabled_in_production(): void
    {
        Mail::fake();

        User::create([
            'name' => 'Owner Prod',
            'email' => 'prod-owner@example.test',
            'password' => Hash::make('StrongProdPass!99'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);

        $originalEnv = $this->app['env'];
        $this->app['env'] = 'production';

        try {
            $this->postJson('/api/auth/login', [
                'email' => 'prod-owner@example.test',
                'password' => 'StrongProdPass!99',
            ])->assertStatus(200)
                ->assertJsonPath('requires_otp', true)
                ->assertJsonMissingPath('token');
        } finally {
            $this->app['env'] = $originalEnv;
        }
    }
}

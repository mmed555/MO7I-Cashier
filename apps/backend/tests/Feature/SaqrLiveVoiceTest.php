<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\SaqrVoiceSession;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SaqrLiveVoiceTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;
    private Tenant $starterTenant;
    private User $starterUser;
    private Tenant $growthTenant;
    private User $growthUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SubscriptionPlanSeeder::class);

        $this->superAdmin = User::create([
            'name' => 'Platform Owner',
            'email' => 'owner@platform.test',
            'password' => bcrypt('password123'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'is_active' => true,
        ]);

        $starterPlan = SubscriptionPlan::where('slug', 'starter')->firstOrFail();
        $growthPlan = SubscriptionPlan::where('slug', 'growth')->firstOrFail();

        $this->starterTenant = Tenant::create([
            'name' => 'Starter Store',
            'domain' => 'starter.mo7i.test',
            'slug' => 'starter-store',
            'owner_name' => 'Starter Owner',
            'email' => 'starter@store.test',
            'phone' => '01011111111',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => $starterPlan->id,
            'subscription_plan' => 'starter',
        ]);

        $this->starterUser = User::create([
            'name' => 'Starter Admin',
            'email' => 'admin@starter.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->starterTenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->growthTenant = Tenant::create([
            'name' => 'Growth Store',
            'domain' => 'growth.mo7i.test',
            'slug' => 'growth-store',
            'owner_name' => 'Growth Owner',
            'email' => 'growth@store.test',
            'phone' => '01022222222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => $growthPlan->id,
            'subscription_plan' => 'growth',
        ]);

        $this->growthUser = User::create([
            'name' => 'Growth Admin',
            'email' => 'admin@growth.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->growthTenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);
    }

    public function test_super_admin_can_save_encrypted_voice_api_keys_and_never_exposes_raw_key(): void
    {
        $rawKey = 'sk-live-super-secret-9876';

        $save = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/settings', [
                'group' => 'nova',
                'settings' => [
                    'saqr_voice_enabled' => '1',
                    'saqr_voice_provider' => 'gpt_live',
                    'saqr_voice_dialect' => 'ar-EG',
                    'saqr_voice_max_session_seconds' => '180',
                    'saqr_voice_openai_api_key' => $rawKey,
                    'saqr_voice_openai_model' => 'gpt-4o-realtime-preview',
                    'saqr_voice_openai_voice' => 'ash',
                ],
            ]);

        $save->assertOk();
        $save->assertJsonPath('settings.saqr_voice_openai_api_key', '••••9876');

        // Confirm stored value is encrypted in DB (not plaintext)
        $stored = SystemSetting::where('setting_key', 'saqr_voice_openai_api_key')->firstOrFail();
        $this->assertTrue($stored->is_secret);
        $this->assertNotSame($rawKey, $stored->setting_value);
        $this->assertSame($rawKey, SystemSetting::getDecrypted('saqr_voice_openai_api_key'));

        // Re-sending masked placeholder must preserve original key
        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/settings', [
                'group' => 'nova',
                'settings' => [
                    'saqr_voice_openai_api_key' => '••••9876',
                    'saqr_voice_dialect' => 'ar-SA',
                ],
            ])
            ->assertOk();

        $this->assertSame($rawKey, SystemSetting::getDecrypted('saqr_voice_openai_api_key'));
    }

    public function test_starter_plan_is_blocked_with_403_while_growth_plan_mints_openai_ephemeral_session(): void
    {
        $this->configureVoiceProvider('gpt_live', [
            'saqr_voice_openai_api_key' => 'sk-test-openai-secret-1234',
            'saqr_voice_openai_model' => 'gpt-4o-realtime-preview',
            'saqr_voice_openai_voice' => 'ash',
        ]);

        Http::fake([
            'https://api.openai.com/v1/realtime/sessions' => Http::response([
                'id' => 'sess_abc123',
                'client_secret' => [
                    'value' => 'ek_ephemeral_token_xyz',
                    'expires_at' => now()->addMinute()->timestamp,
                ],
            ], 200),
        ]);

        // Starter plan (saqr_live_voice = false) -> blocked with 403
        app()->instance('current_tenant_id', $this->starterTenant->id);
        $this->actingAs($this->starterUser, 'sanctum')
            ->postJson('/api/saqr/voice/session')
            ->assertStatus(403)
            ->assertJsonPath('code', 'SAQR_VOICE_PLAN_DISABLED');

        // Growth plan (saqr_live_voice = true, 30 min) -> succeeds with ephemeral token only
        app()->instance('current_tenant_id', $this->growthTenant->id);
        $res = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/session', ['page_context' => '/admin/pos']);

        $res->assertStatus(201)
            ->assertJsonPath('data.provider', 'gpt_live')
            ->assertJsonPath('data.connection.transport', 'webrtc')
            ->assertJsonPath('data.connection.client_secret', 'ek_ephemeral_token_xyz');

        // Raw OpenAI API key must never appear anywhere in the HTTP response
        $this->assertStringNotContainsString('sk-test-openai-secret-1234', $res->getContent());

        $sessionId = (int) $res->json('data.session_id');
        $this->assertDatabaseHas('saqr_voice_sessions', [
            'id' => $sessionId,
            'tenant_id' => $this->growthTenant->id,
            'provider' => 'gpt_live',
            'status' => 'active',
        ]);

        // Finish session and confirm duration is persisted & quota updated
        $finish = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson("/api/saqr/voice/session/{$sessionId}/finish", [
                'duration_seconds' => 120,
                'status' => 'completed',
            ]);

        $finish->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.duration_seconds', 120)
            ->assertJsonPath('data.plan.used_minutes', 2)
            ->assertJsonPath('data.plan.remaining_minutes', 28);
    }

    public function test_elevenlabs_and_gemini_live_providers_mint_ephemeral_credentials(): void
    {
        app()->instance('current_tenant_id', $this->growthTenant->id);

        // 1. ElevenLabs Realtime
        $this->configureVoiceProvider('eleven_realtime', [
            'saqr_voice_elevenlabs_api_key' => 'xi-secret-eleven-9999',
            'saqr_voice_elevenlabs_agent_id' => 'agent_saqr_01',
        ]);

        Http::fake([
            'https://api.elevenlabs.io/v1/convai/conversation/get-signed-url*' => Http::response([
                'signed_url' => 'wss://api.elevenlabs.io/v1/convai/conversation?signed=ok',
            ], 200),
        ]);

        $eleven = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/session')
            ->assertStatus(201)
            ->assertJsonPath('data.connection.transport', 'eleven_ws')
            ->assertJsonPath('data.connection.signed_url', 'wss://api.elevenlabs.io/v1/convai/conversation?signed=ok');
        $this->assertStringNotContainsString('xi-secret-eleven-9999', $eleven->getContent());

        // Close active session before starting a second (MO7I-SEC-017 concurrent session cap)
        $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/session/' . $eleven->json('data.session_id') . '/finish', [
                'duration_seconds' => 10,
                'status' => 'completed',
            ])->assertOk();

        // 2. Gemini Live
        $this->configureVoiceProvider('gemini_live', [
            'saqr_voice_gemini_api_key' => 'AIzaSySecretGeminiKey9999',
            'saqr_voice_gemini_model' => 'models/gemini-2.5-flash-native-audio-preview-12-2025',
            'saqr_voice_gemini_voice' => 'Puck',
        ]);

        Http::fake([
            'https://generativelanguage.googleapis.com/v1alpha/auth_tokens*' => Http::response([
                'name' => 'auth_tokens/ephemeral_gemini_token_123',
            ], 200),
        ]);

        $gemini = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/session')
            ->assertStatus(201)
            ->assertJsonPath('data.connection.transport', 'gemini_ws')
            ->assertJsonPath('data.connection.auth_token', 'auth_tokens/ephemeral_gemini_token_123');
        $this->assertStringNotContainsString('AIzaSySecretGeminiKey9999', $gemini->getContent());
    }

    public function test_quota_exhaustion_returns_429_and_tenant_override_and_isolation_work(): void
    {
        $this->configureVoiceProvider('gpt_live', [
            'saqr_voice_openai_api_key' => 'sk-test-quota-key',
        ]);

        // Seed 30 minutes (1800s) of usage this month for Growth tenant (limit = 30 min)
        $session = SaqrVoiceSession::withoutGlobalScopes()->create([
            'tenant_id' => $this->growthTenant->id,
            'user_id' => $this->growthUser->id,
            'provider' => 'gpt_live',
            'status' => 'completed',
            'started_at' => now()->subMinutes(5),
            'ended_at' => now(),
            'duration_seconds' => 1800,
        ]);

        app()->instance('current_tenant_id', $this->growthTenant->id);

        $this->actingAs($this->growthUser, 'sanctum')
            ->getJson('/api/saqr/voice/status')
            ->assertOk()
            ->assertJsonPath('data.ready', false)
            ->assertJsonPath('data.plan.reason', 'quota_exceeded')
            ->assertJsonPath('data.plan.remaining_minutes', 0);

        $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/session')
            ->assertStatus(429)
            ->assertJsonPath('code', 'SAQR_VOICE_QUOTA_EXCEEDED');

        // SuperAdmin grants unlimited override -> tenant becomes allowed again
        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->growthTenant->id,
            'key' => 'saqr_live_voice_monthly_minutes',
            'value' => 'unlimited',
            'reason' => 'VIP trial extension',
        ]);

        $this->actingAs($this->growthUser, 'sanctum')
            ->getJson('/api/saqr/voice/status')
            ->assertOk()
            ->assertJsonPath('data.ready', true)
            ->assertJsonPath('data.plan.monthly_minutes_limit', null);

        // Tenant isolation: Starter user cannot finish Growth tenant's session
        app()->instance('current_tenant_id', $this->starterTenant->id);
        $this->actingAs($this->starterUser, 'sanctum')
            ->postJson("/api/saqr/voice/session/{$session->id}/finish", ['duration_seconds' => 10])
            ->assertStatus(404);
    }

    public function test_super_admin_can_test_voice_keys_unsaved_and_saved_and_non_super_admin_is_blocked(): void
    {
        // Non-super-admin cannot access key testing endpoint
        $this->actingAs($this->starterUser, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-voice', [
                'provider' => 'gemini_live',
                'api_key' => 'AIzaSyFakeKey',
            ])
            ->assertStatus(403);

        // 1. Gemini Live with unsaved key & model without "models/" prefix
        Http::fake([
            'https://generativelanguage.googleapis.com/v1alpha/auth_tokens*' => Http::response([
                'name' => 'auth_tokens/test_ok_token',
            ], 200),
            'https://api.openai.com/v1/realtime/sessions' => Http::response([
                'client_secret' => ['value' => 'ek_saved_test_ok'],
            ], 200),
            'https://api.elevenlabs.io/v1/convai/conversation/get-signed-url*' => Http::response([
                'signed_url' => 'wss://api.elevenlabs.io/v1/convai/conversation?signed=test',
            ], 200),
        ]);

        $geminiTest = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-voice', [
                'provider' => 'gemini_live',
                'api_key' => 'AIzaSyUnsavedSecret999',
                'model' => 'gemini-2.5-flash-native-audio-preview-12-2025',
                'voice' => 'Puck',
            ]);

        $geminiTest->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('provider', 'gemini_live')
            ->assertJsonPath('model', 'models/gemini-2.5-flash-native-audio-preview-12-2025');
        $this->assertStringNotContainsString('AIzaSyUnsavedSecret999', $geminiTest->getContent());

        // 2. OpenAI Realtime using already-saved encrypted key (when form leaves api_key blank)
        $this->configureVoiceProvider('gpt_live', [
            'saqr_voice_openai_api_key' => 'sk-saved-encrypted-key-5555',
            'saqr_voice_openai_model' => 'gpt-realtime-2.1-mini',
            'saqr_voice_openai_voice' => 'ash',
        ]);

        $openaiTest = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-voice', [
                'provider' => 'gpt_live',
                'model' => 'gpt-realtime-2.1-mini',
            ]);

        $openaiTest->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('provider', 'gpt_live')
            ->assertJsonPath('model', 'gpt-realtime-2.1-mini');
        $this->assertStringNotContainsString('sk-saved-encrypted-key-5555', $openaiTest->getContent());

        // 3. ElevenLabs Realtime with unsaved key + agent_id
        $elevenTest = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-voice', [
                'provider' => 'eleven_realtime',
                'api_key' => 'xi-unsaved-secret-777',
                'agent_id' => 'agent_saqr_test_01',
            ]);

        $elevenTest->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('provider', 'eleven_realtime')
            ->assertJsonPath('agent_id', 'agent_saqr_test_01');
        $this->assertStringNotContainsString('xi-unsaved-secret-777', $elevenTest->getContent());
    }

    public function test_super_admin_voice_key_test_reports_friendly_upstream_error(): void
    {
        Http::fake([
            'https://generativelanguage.googleapis.com/v1alpha/auth_tokens*' => Http::response([
                'error' => ['message' => 'API key not valid.'],
            ], 401),
        ]);

        $failedTest = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-voice', [
                'provider' => 'gemini_live',
                'api_key' => 'AIzaSyBadKey',
            ]);

        $failedTest->assertOk()
            ->assertJsonPath('success', false)
            ->assertJsonPath('upstream_status', 401);
        $this->assertStringContainsString('API key not valid.', (string) $failedTest->json('message'));
    }

    public function test_super_admin_can_test_text_ai_key_and_blocks_ssrf_urls(): void
    {
        // Non-super-admin blocked
        $this->actingAs($this->starterUser, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-text', [
                'base_url' => 'https://api.openai.com/v1',
                'model' => 'gpt-4o-mini',
                'api_key' => 'sk-test',
            ])
            ->assertStatus(403);

        // SSRF / non-HTTPS URLs rejected with 422
        foreach (['http://127.0.0.1:8000/v1', 'https://127.0.0.1/v1', 'https://localhost/v1', 'https://169.254.169.254/latest'] as $unsafeUrl) {
            $this->actingAs($this->superAdmin, 'sanctum')
                ->postJson('/api/super-admin/settings/nova/test-text', [
                    'base_url' => $unsafeUrl,
                    'model' => 'gpt-4o-mini',
                    'api_key' => 'sk-test-ssrf',
                ])
                ->assertStatus(422)
                ->assertJsonPath('success', false);
        }

        // Gemini OpenAI-compatible endpoint succeeds and returns reply preview
        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' => Http::response([
                'choices' => [
                    ['message' => ['content' => 'متصل']],
                ],
            ], 200),
        ]);

        $textTest = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-text', [
                'base_url' => 'https://generativelanguage.googleapis.com/v1beta/openai',
                'model' => 'gemini-2.5-flash',
                'api_key' => 'AIzaSyGeminiTextKey123',
            ]);

        $textTest->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('model', 'gemini-2.5-flash')
            ->assertJsonPath('reply_preview', 'متصل');
        $this->assertStringNotContainsString('AIzaSyGeminiTextKey123', $textTest->getContent());
    }

    public function test_super_admin_text_ai_test_explains_gemini_array_wrapped_402_error(): void
    {
        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' => Http::response([
                [
                    'error' => [
                        'code' => 402,
                        'message' => 'Your prepayment credits are depleted.',
                        'status' => 'RESOURCE_EXHAUSTED',
                    ],
                ],
            ], 402),
        ]);

        $res = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/test-text', [
                'base_url' => 'https://generativelanguage.googleapis.com/v1beta/openai',
                'model' => 'gemini-2.5-flash',
                'api_key' => 'AIzaSyDepletedPrepayKey',
            ]);

        $res->assertOk()
            ->assertJsonPath('success', false)
            ->assertJsonPath('upstream_status', 402);

        $message = (string) $res->json('message');
        $this->assertStringContainsString('Prepay', $message);
        $this->assertStringContainsString('Your prepayment credits are depleted.', $message);
    }

    public function test_direct_super_admin_can_use_live_voice_without_tenant_or_on_starter_tenant(): void
    {
        $this->configureVoiceProvider('gemini_live', [
            'saqr_voice_gemini_api_key' => 'AIzaSySuperAdminLiveKey999',
            'saqr_voice_gemini_model' => 'models/gemini-2.5-flash-native-audio-preview-12-2025',
            'saqr_voice_gemini_voice' => 'Puck',
        ]);

        Http::fake([
            'https://generativelanguage.googleapis.com/v1alpha/auth_tokens*' => Http::response([
                'name' => 'auth_tokens/ephemeral_super_admin_token',
            ], 200),
        ]);

        // Ensure no current_tenant_id is bound
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        // 1. Direct super admin without tenant_id gets ready=true status & unlimited plan
        $status = $this->actingAs($this->superAdmin, 'sanctum')
            ->getJson('/api/saqr/voice/status');

        $status->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.ready', true)
            ->assertJsonPath('data.provider', 'gemini_live')
            ->assertJsonPath('data.plan.allowed', true)
            ->assertJsonPath('data.plan.monthly_minutes_limit', null);

        // 2. Direct super admin without tenant_id can mint ephemeral session (session_id = null)
        $session = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/saqr/voice/session', ['page_context' => '/admin/nova']);

        $session->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.session_id', null)
            ->assertJsonPath('data.connection.transport', 'gemini_ws')
            ->assertJsonPath('data.connection.auth_token', 'auth_tokens/ephemeral_super_admin_token')
            ->assertJsonPath('data.connection.setup_locked', true);
        $wsUrl = (string) $session->json('data.connection.ws_url');
        $this->assertStringContainsString('access_token=auth_tokens/ephemeral_super_admin_token', $wsUrl);
        $this->assertStringNotContainsString('%2F', $wsUrl);
        $this->assertStringNotContainsString('AIzaSySuperAdminLiveKey999', $session->getContent());

        // 3. Direct super admin even while viewing a starter tenant can still test live voice
        app()->instance('current_tenant_id', $this->starterTenant->id);
        $this->actingAs($this->superAdmin, 'sanctum')
            ->getJson('/api/saqr/voice/status')
            ->assertOk()
            ->assertJsonPath('data.ready', true);

        // 4. Regular non-super-admin user with no tenant_id still receives 422 TENANT_REQUIRED
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);
        $orphanUser = User::create([
            'name' => 'Orphan Admin',
            'email' => 'orphan@store.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->actingAs($orphanUser, 'sanctum')
            ->getJson('/api/saqr/voice/status')
            ->assertStatus(422)
            ->assertJsonPath('code', 'TENANT_REQUIRED');
    }

    public function test_live_voice_tool_endpoint_returns_real_store_data_and_enforces_plan_gate(): void
    {
        app()->instance('current_tenant_id', $this->growthTenant->id);

        Product::create([
            'tenant_id' => $this->growthTenant->id,
            'name' => 'سكر أبيض الأسرة 1 كجم',
            'sku' => 'SUGAR-01',
            'price' => 38.5,
            'stock_quantity' => 2,
            'min_stock_level' => 20,
        ]);

        // 1. Growth tenant gets real low stock data
        $lowStock = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/tool', ['action' => 'low_stock']);

        $lowStock->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.action', 'low_stock')
            ->assertJsonPath('data.suggested_route', '/admin/inventory');
        $this->assertStringContainsString('سكر أبيض الأسرة', (string) $lowStock->json('data.summary'));

        // 2. Growth tenant can search product price & stock
        $search = $this->actingAs($this->growthUser, 'sanctum')
            ->postJson('/api/saqr/voice/tool', ['action' => 'search_product', 'query' => 'سكر']);

        $search->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.data.products.0.sku', 'SUGAR-01');

        // 3. Starter tenant without live voice feature is blocked with 403
        app()->instance('current_tenant_id', $this->starterTenant->id);
        $this->actingAs($this->starterUser, 'sanctum')
            ->postJson('/api/saqr/voice/tool', ['action' => 'low_stock'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'SAQR_VOICE_PLAN_DISABLED');

        // 4. Direct super admin without bound tenant can invoke live voice tool
        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);
        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/saqr/voice/tool', ['action' => 'sales_summary', 'period' => 'yesterday'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.data.period', 'yesterday');
    }

    public function test_super_admin_can_sync_prompt_and_client_tools_to_elevenlabs(): void
    {
        $this->configureVoiceProvider('eleven_realtime', [
            'saqr_voice_elevenlabs_api_key' => 'sk_test_eleven_sync_999',
            'saqr_voice_elevenlabs_agent_id' => 'agent_test_sync_01',
            'saqr_voice_system_prompt' => 'أنت صقر المساعد المصري لمتجرنا.',
        ]);

        Http::fake([
            'https://api.elevenlabs.io/v1/convai/tools' => Http::sequence()
                ->push(['tools' => []], 200)
                ->push(['id' => 'tool_query_01'], 200)
                ->push(['id' => 'tool_nav_02'], 200),
            'https://api.elevenlabs.io/v1/convai/agents/agent_test_sync_01' => Http::response([
                'agent_id' => 'agent_test_sync_01',
            ], 200),
        ]);

        $resp = $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/super-admin/settings/nova/sync-elevenlabs', [
                'agent_id' => 'agent_test_sync_01',
                'system_prompt' => 'أنت صقر المساعد المصري المخصص.',
            ]);

        $resp->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('tool_ids', ['tool_query_01', 'tool_nav_02']);

        Http::assertSent(function ($request) {
            if ($request->method() !== 'PATCH' || ! str_contains($request->url(), '/v1/convai/agents/agent_test_sync_01')) {
                return false;
            }
            $prompt = (string) data_get($request->data(), 'conversation_config.agent.prompt.prompt', '');
            $toolIds = data_get($request->data(), 'conversation_config.agent.prompt.tool_ids', []);

            return str_contains($prompt, 'أنت صقر المساعد المصري المخصص.')
                && str_contains($prompt, 'query_store_data')
                && str_contains($prompt, 'navigate_to_page')
                && $toolIds === ['tool_query_01', 'tool_nav_02'];
        });
    }

    /**
     * @param  array<string, string>  $extra
     */
    private function configureVoiceProvider(string $provider, array $extra): void
    {
        $entries = array_merge([
            'saqr_voice_enabled' => '1',
            'saqr_voice_provider' => $provider,
            'saqr_voice_dialect' => 'ar-EG',
            'saqr_voice_max_session_seconds' => '180',
        ], $extra);

        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson('/api/settings', [
                'group' => 'nova',
                'settings' => $entries,
            ])
            ->assertOk();
    }
}

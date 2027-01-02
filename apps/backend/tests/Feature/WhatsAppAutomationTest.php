<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Services\WhatsApp\WhatsAppConfigService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WhatsAppAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $admin;
    protected User $otherAdmin;
    protected User $cashier;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Cairo Retail Hub',
            'slug' => 'cairo-retail',
            'owner_name' => 'Karim',
            'email' => 'karim@hub.eg',
            'phone' => '01000000010',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Giza Supermarket',
            'slug' => 'giza-market',
            'owner_name' => 'Hassan',
            'email' => 'hassan@giza.eg',
            'phone' => '01000000020',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'key' => 'whatsapp_enabled',
            'value' => 'true',
        ]);

        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->otherTenant->id,
            'key' => 'whatsapp_enabled',
            'value' => 'true',
        ]);

        $this->admin = User::create([
            'name' => 'Cairo Admin',
            'email' => 'admin@hub.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->otherAdmin = User::create([
            'name' => 'Giza Admin',
            'email' => 'admin@giza.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->otherTenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->cashier = User::create([
            'name' => 'Cairo Cashier',
            'email' => 'cashier@hub.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_unauthenticated_requests_are_rejected(): void
    {
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/whatsapp/sessions')->assertStatus(401);
        $this->postJson('/api/whatsapp/send', [
            'phone' => '+201012345678',
            'message' => 'blocked',
        ])->assertStatus(401);
        $this->getJson('/api/whatsapp/logs')->assertStatus(401);
    }

    public function test_cashier_is_blocked_from_admin_routes_but_can_send_invoice_receipt(): void
    {
        $this->actingAs($this->cashier, 'sanctum');

        $this->getJson('/api/whatsapp/sessions')->assertStatus(403);
        $this->postJson('/api/whatsapp/campaigns', ['name' => 'x', 'message_body' => 'y'])->assertStatus(403);

        WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'POS WhatsApp',
            'status' => 'connected',
        ]);

        $invoice = SalesInvoice::create([
            'invoice_no' => 'INV-CASH-1',
            'client_name' => 'عميل كاشير',
            'client_phone' => '01012344321',
            'subtotal' => 100.00,
            'total_net' => 100.00,
            'paid_amount' => 100.00,
            'status' => 'completed',
        ]);

        $this->postJson('/api/whatsapp/send-invoice', [
            'invoice_id' => $invoice->id,
        ])->assertStatus(201);
    }

    public function test_can_create_whatsapp_session_and_generate_qr_pairing_code(): void
    {
        $response = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'خدمة العملاء والإشعارات',
            'provider' => 'baileys',
            'is_default' => true,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.session_name', 'خدمة العملاء والإشعارات')
            ->assertJsonPath('data.status', 'disconnected');

        $sessionId = $response->json('data.id');

        $qrResp = $this->postJson("/api/whatsapp/sessions/{$sessionId}/qr");
        $qrResp->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'qr_ready');

        $this->assertNotNull($qrResp->json('data.qr_code'));
        $this->assertEquals('qr_ready', WhatsAppSession::find($sessionId)->status);
    }

    public function test_can_connect_and_disconnect_session(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب الكاشير الرئيسي',
            'status' => 'qr_ready',
        ]);

        $connectResp = $this->postJson("/api/whatsapp/sessions/{$session->id}/connect", [
            'phone_number' => '+201012345678',
            'battery_level' => 88,
        ]);

        $connectResp->assertStatus(200)
            ->assertJsonPath('data.status', 'connected')
            ->assertJsonPath('data.phone_number', '+201012345678');

        $this->assertEquals('connected', $session->fresh()->status);

        $discResp = $this->postJson("/api/whatsapp/sessions/{$session->id}/disconnect");
        $discResp->assertStatus(200)
            ->assertJsonPath('data.status', 'disconnected');

        $this->assertEquals('disconnected', $session->fresh()->status);
    }

    public function test_can_create_and_render_message_template_with_variables(): void
    {
        $response = $this->postJson('/api/whatsapp/templates', [
            'name' => 'فاتورة مبيعات إلكترونية',
            'code' => 'invoice_receipt',
            'category' => 'transactional',
            'message_body' => 'مرحباً {client_name}، تم إصدار فاتورة برقم {invoice_no} بمبلغ {amount} ج.م.',
            'media_type' => 'pdf',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.code', 'invoice_receipt');

        $template = WhatsAppTemplate::where('code', 'invoice_receipt')->first();
        $this->assertNotNull($template);

        $rendered = $template->render([
            'client_name' => 'سامح علي',
            'invoice_no' => 'INV-550',
            'amount' => '450.00',
        ]);

        $this->assertEquals('مرحباً سامح علي، تم إصدار فاتورة برقم INV-550 بمبلغ 450.00 ج.م.', $rendered);
    }

    public function test_send_invoice_receipt_normalizes_phone_and_uses_template(): void
    {
        WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب نشط',
            'phone_number' => '+201000000000',
            'status' => 'connected',
        ]);

        WhatsAppTemplate::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'قالب الفاتورة',
            'code' => 'invoice_receipt',
            'category' => 'transactional',
            'message_body' => 'إيصال مخصص {client_name} #{invoice_no} ({amount})',
            'media_type' => 'pdf',
            'is_active' => true,
        ]);

        $invoice = SalesInvoice::create([
            'invoice_no' => 'INV-2026-777',
            'client_name' => 'عميل محترم',
            'client_phone' => '01012344321',
            'subtotal' => 300.00,
            'total_net' => 300.00,
            'paid_amount' => 300.00,
            'status' => 'completed',
        ]);

        $response = $this->postJson('/api/whatsapp/send-invoice', [
            'invoice_id' => $invoice->id,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.recipient_phone', '+201012344321')
            ->assertJsonPath('data.message_type', 'invoice');

        $this->assertStringContainsString('إيصال مخصص عميل محترم #INV-2026-777', (string) $response->json('data.message_body'));

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'recipient_phone' => '+201012344321',
            'message_type' => 'invoice',
            'status' => 'sent',
        ]);
    }

    public function test_send_debt_reminder_to_customer(): void
    {
        WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب نشط',
            'phone_number' => '+201000000000',
            'status' => 'connected',
        ]);

        $customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-001',
            'name' => 'طارق الزبون',
            'phone_1' => '01234567890',
            'current_balance' => 1250.00,
        ]);

        $response = $this->postJson('/api/whatsapp/send-debt-reminder', [
            'customer_id' => $customer->id,
            'amount_due' => 1250.00,
            'due_date' => '2026-12-01',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.recipient_phone', '+201234567890')
            ->assertJsonPath('data.message_type', 'reminder');

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'recipient_phone' => '+201234567890',
            'message_type' => 'reminder',
        ]);
    }

    public function test_create_and_launch_broadcast_campaign_and_block_relaunch(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب البث',
            'status' => 'connected',
        ]);

        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-002',
            'name' => 'عميل 1',
            'phone_1' => '01011112222',
        ]);
        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-003',
            'name' => 'عميل 2',
            'phone_1' => '01033334444',
        ]);

        $createResp = $this->postJson('/api/whatsapp/campaigns', [
            'name' => 'عروض الصيف الحصرية',
            'session_id' => $session->id,
            'target_segment' => 'all',
            'message_body' => 'مرحباً {client_name}، استفد بخصم 20% على جميع مشترياتك اليوم!',
        ]);

        $createResp->assertStatus(201)
            ->assertJsonPath('data.total_recipients', 2)
            ->assertJsonPath('data.status', 'draft');

        $campaignId = $createResp->json('data.id');

        $launchResp = $this->postJson("/api/whatsapp/campaigns/{$campaignId}/launch");
        $launchResp->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.sent_count', 2);

        $this->assertEquals(2, WhatsAppMessageLog::where('campaign_id', $campaignId)->count());

        // Re-launch must be blocked (idempotency).
        $this->postJson("/api/whatsapp/campaigns/{$campaignId}/launch")
            ->assertStatus(422);
    }

    public function test_campaign_launch_fails_without_connected_session_and_filters_inactive_30_days(): void
    {
        $active = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-ACT',
            'name' => 'عميل نشط',
            'phone_1' => '01055550001',
        ]);
        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-OLD',
            'name' => 'عميل خامل',
            'phone_1' => '01055550002',
        ]);

        SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'customer_id' => $active->id,
            'invoice_no' => 'INV-RECENT-1',
            'client_name' => $active->name,
            'subtotal' => 50,
            'total_net' => 50,
            'paid_amount' => 50,
            'status' => 'completed',
            'created_at' => Carbon::now()->subDays(5),
        ]);

        $createResp = $this->postJson('/api/whatsapp/campaigns', [
            'name' => 'استعادة العملاء الخاملين',
            'target_segment' => 'inactive_30_days',
            'message_body' => 'اشتقنا لك {client_name}',
        ]);

        $createResp->assertStatus(201)
            ->assertJsonPath('data.total_recipients', 1);

        $campaignId = $createResp->json('data.id');

        // Without any connected session, launching MUST fail instead of faking sent logs.
        $this->postJson("/api/whatsapp/campaigns/{$campaignId}/launch")
            ->assertStatus(422);

        $this->assertEquals(0, WhatsAppMessageLog::where('campaign_id', $campaignId)->count());
    }

    public function test_whatsapp_statistics_separates_sent_from_delivered_and_logs(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'سيرفر الإشعارات',
            'status' => 'connected',
        ]);

        WhatsAppMessageLog::create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'recipient_phone' => '01000000001',
            'message_body' => 'رسالة تجريبية',
            'status' => 'delivered',
        ]);

        WhatsAppMessageLog::create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'recipient_phone' => '01000000002',
            'message_body' => 'رسالة أخرى',
            'status' => 'sent',
        ]);

        $response = $this->getJson('/api/whatsapp/stats');
        $response->assertStatus(200)
            ->assertJsonPath('data.total_messages_sent', 2)
            ->assertJsonPath('data.sent_only_count', 1)
            ->assertJsonPath('data.delivered_count', 1)
            ->assertJsonPath('data.delivery_rate', 50)
            ->assertJsonPath('data.active_sessions_count', 1);

        $logsResp = $this->getJson('/api/whatsapp/logs');
        $logsResp->assertStatus(200)
            ->assertJsonPath('pagination.total', 2);
    }

    public function test_multi_tenancy_isolation_for_whatsapp_sessions_and_logs(): void
    {
        WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'جلسة كايرو',
            'status' => 'connected',
        ]);

        app()->instance('current_tenant_id', $this->otherTenant->id);
        WhatsAppSession::create([
            'tenant_id' => $this->otherTenant->id,
            'session_name' => 'جلسة الجيزة',
            'status' => 'connected',
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        $resp1 = $this->getJson('/api/whatsapp/sessions');
        $resp1->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.session_name', 'جلسة كايرو');

        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherAdmin, 'sanctum');

        $resp2 = $this->getJson('/api/whatsapp/sessions');
        $resp2->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.session_name', 'جلسة الجيزة');
    }

    public function test_whatsapp_plan_gate_blocks_disabled_plan_and_global_kill_switch(): void
    {
        $disabledPlan = SubscriptionPlan::create([
            'name' => 'Basic No WhatsApp',
            'monthly_price' => 0,
            'yearly_price' => 0,
            'is_active' => true,
            'features_json' => ['whatsapp' => false],
        ]);

        $restrictedTenant = Tenant::create([
            'name' => 'Restricted Shop',
            'slug' => 'restricted-shop',
            'owner_name' => 'Omar',
            'email' => 'omar@restricted.eg',
            'phone' => '01000000099',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => $disabledPlan->id,
        ]);

        $restrictedAdmin = User::create([
            'name' => 'Restricted Admin',
            'email' => 'admin@restricted.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => $restrictedTenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $restrictedTenant->id);
        $this->actingAs($restrictedAdmin, 'sanctum');

        $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'Blocked Session',
            'provider' => 'baileys',
        ])->assertStatus(403)
            ->assertJsonPath('code', 'WHATSAPP_PLAN_DISABLED');

        // Global kill switch stops even tenants with whatsapp_enabled override.
        app(WhatsAppConfigService::class)->set(WhatsAppConfigService::KEY_GLOBAL_ENABLED, false);
        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->admin, 'sanctum');

        $this->postJson('/api/whatsapp/send', [
            'phone' => '01012345678',
            'message' => 'should fail globally',
        ])->assertStatus(503)
            ->assertJsonPath('code', 'WHATSAPP_DISABLED_GLOBALLY');
    }

    public function test_whatsapp_monthly_quota_and_max_sessions_limits(): void
    {
        $limitedPlan = SubscriptionPlan::create([
            'name' => 'Starter WhatsApp',
            'monthly_price' => 100,
            'yearly_price' => 1000,
            'is_active' => true,
            'features_json' => [
                'whatsapp' => true,
                'whatsapp_monthly_messages' => 1,
                'whatsapp_max_sessions' => 1,
            ],
        ]);

        $limitedTenant = Tenant::create([
            'name' => 'Limited Shop',
            'slug' => 'limited-shop',
            'owner_name' => 'Ali',
            'email' => 'ali@limited.eg',
            'phone' => '01000000088',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => $limitedPlan->id,
        ]);

        $limitedAdmin = User::create([
            'name' => 'Limited Admin',
            'email' => 'admin@limited.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => $limitedTenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $limitedTenant->id);
        $this->actingAs($limitedAdmin, 'sanctum');

        $firstSession = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'First Session',
            'provider' => 'baileys',
        ])->assertStatus(201)->json('data.id');

        // Second session hits max_sessions limit.
        $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'Second Session',
            'provider' => 'baileys',
        ])->assertStatus(429)
            ->assertJsonPath('code', 'WHATSAPP_SESSION_LIMIT_REACHED');

        WhatsAppSession::findOrFail($firstSession)->update(['status' => 'connected']);

        $this->postJson('/api/whatsapp/send', [
            'phone' => '01012345678',
            'message' => 'first allowed message',
        ])->assertStatus(201);

        // Second message hits monthly quota.
        $this->postJson('/api/whatsapp/send', [
            'phone' => '01012345679',
            'message' => 'over quota message',
        ])->assertStatus(429)
            ->assertJsonPath('code', 'WHATSAPP_QUOTA_EXCEEDED');
    }

    public function test_seed_default_arabic_templates_is_idempotent(): void
    {
        $expectedCount = count(\App\Services\WhatsApp\WhatsAppMessageComposer::defaultTemplates());

        $first = $this->postJson('/api/whatsapp/templates/seed-defaults');
        $first->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('created_count', $expectedCount);

        $second = $this->postJson('/api/whatsapp/templates/seed-defaults');
        $second->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('created_count', 0);

        $this->assertEquals($expectedCount, WhatsAppTemplate::count());
    }

    public function test_opt_out_excludes_recipient_from_campaign_and_marketing_send(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'OptOut Test Session',
            'status' => 'connected',
        ]);

        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-OK',
            'name' => 'عميل مشترك',
            'phone_1' => '01011110001',
        ]);
        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-OPT',
            'name' => 'عميل ملغي',
            'phone_1' => '01011110002',
        ]);

        $this->postJson('/api/whatsapp/opt-outs', [
            'phone' => '01011110002',
            'reason' => 'طلب العميل',
        ])->assertStatus(201)
            ->assertJsonPath('data.phone', '+201011110002');

        $this->assertTrue(WhatsAppOptOut::isOptedOut($this->tenant->id, '+201011110002'));

        // Direct marketing send to opted-out phone is blocked.
        $this->postJson('/api/whatsapp/send', [
            'phone' => '01011110002',
            'message' => 'عرض خاص',
            'message_type' => 'marketing',
            'session_id' => $session->id,
        ])->assertStatus(422)
            ->assertJsonPath('code', 'WHATSAPP_OPTED_OUT');

        // Campaign launch skips opted-out phone.
        $campaignId = $this->postJson('/api/whatsapp/campaigns', [
            'name' => 'حملة مع استبعاد',
            'session_id' => $session->id,
            'target_segment' => 'all',
            'message_body' => 'مرحباً {client_name}',
        ])->assertStatus(201)->json('data.id');

        $this->postJson("/api/whatsapp/campaigns/{$campaignId}/launch")
            ->assertStatus(200)
            ->assertJsonPath('data.sent_count', 1);

        $this->assertDatabaseMissing('whatsapp_message_logs', [
            'campaign_id' => $campaignId,
            'recipient_phone' => '+201011110002',
        ]);
    }

    public function test_super_admin_whatsapp_overview_settings_toggle_and_central_session(): void
    {
        $superAdmin = User::create([
            'name' => 'Platform Owner',
            'email' => 'owner@platform.eg',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'is_active' => true,
        ]);

        $this->actingAs($superAdmin, 'sanctum');

        $this->getJson('/api/super-admin/whatsapp/overview')
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['config', 'totals', 'top_errors', 'tenants']]);

        $this->postJson('/api/super-admin/whatsapp/settings', [
            'global_enabled' => true,
            'wasender_personal_access_token' => 'secret-pat-value-123',
            'quiet_hours_enabled' => true,
            'quiet_hours_start' => '22:00',
            'quiet_hours_end' => '09:00',
        ])->assertStatus(200)
            ->assertJsonPath('data.quiet_hours_enabled', true)
            ->assertJsonPath('data.wasender_pat_source', 'database');

        $this->assertDatabaseMissing('system_settings', [
            'setting_key' => WhatsAppConfigService::KEY_WASENDER_PAT,
            'setting_value' => 'secret-pat-value-123',
        ]);

        $this->postJson("/api/super-admin/whatsapp/tenants/{$this->tenant->id}/toggle", [
            'enabled' => false,
            'reason' => 'اختبار الإيقاف',
        ])->assertStatus(200)
            ->assertJsonPath('data.enabled', false);

        $centralSessionId = $this->postJson('/api/super-admin/whatsapp/sessions', [
            'session_name' => 'Central OTP Session',
            'provider' => 'baileys',
            'is_default' => true,
        ])->assertStatus(201)
            ->assertJsonPath('data.tenant_id', null)
            ->json('data.id');

        $this->assertDatabaseHas('whatsapp_sessions', [
            'id' => $centralSessionId,
            'tenant_id' => null,
            'session_name' => 'Central OTP Session',
        ]);
    }
}

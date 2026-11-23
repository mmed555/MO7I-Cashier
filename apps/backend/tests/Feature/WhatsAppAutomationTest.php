<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WhatsAppAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;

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

        app()->instance('current_tenant_id', $this->tenant->id);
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

        // Generate QR code for pairing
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

        // Connect
        $connectResp = $this->postJson("/api/whatsapp/sessions/{$session->id}/connect", [
            'phone_number' => '+201012345678',
            'battery_level' => 88,
        ]);

        $connectResp->assertStatus(200)
            ->assertJsonPath('data.status', 'connected')
            ->assertJsonPath('data.phone_number', '+201012345678');

        $this->assertEquals('connected', $session->fresh()->status);

        // Disconnect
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

    public function test_send_invoice_receipt_via_whatsapp(): void
    {
        WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب نشط',
            'phone_number' => '+201000000000',
            'status' => 'connected',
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
            ->assertJsonPath('data.recipient_phone', '01012344321')
            ->assertJsonPath('data.message_type', 'invoice');

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'recipient_phone' => '01012344321',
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
            ->assertJsonPath('data.recipient_phone', '01234567890')
            ->assertJsonPath('data.message_type', 'reminder');

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'recipient_phone' => '01234567890',
            'message_type' => 'reminder',
        ]);
    }

    public function test_create_and_launch_broadcast_campaign_to_targeted_segment(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'واتساب البث',
            'status' => 'connected',
        ]);

        // Create 2 customers with phones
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

        // Create campaign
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

        // Launch campaign
        $launchResp = $this->postJson("/api/whatsapp/campaigns/{$campaignId}/launch");
        $launchResp->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.sent_count', 2);

        $this->assertEquals(2, WhatsAppMessageLog::where('campaign_id', $campaignId)->count());
    }

    public function test_whatsapp_statistics_and_logs(): void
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
            ->assertJsonPath('data.delivered_count', 2)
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

        WhatsAppSession::create([
            'tenant_id' => $this->otherTenant->id,
            'session_name' => 'جلسة الجيزة',
            'status' => 'connected',
        ]);

        // Tenant 1
        $resp1 = $this->getJson('/api/whatsapp/sessions');
        $resp1->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.session_name', 'جلسة كايرو');

        // Switch to Tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);

        $resp2 = $this->getJson('/api/whatsapp/sessions');
        $resp2->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.session_name', 'جلسة الجيزة');
    }
}

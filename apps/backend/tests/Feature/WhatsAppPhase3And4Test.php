<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\WhatsAppAutomationService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WhatsAppPhase3And4Test extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.url' => 'https://cashier.test',
            'whatsapp.meta_cloud.base_url' => 'https://graph.facebook.com',
            'whatsapp.meta_cloud.api_version' => 'v21.0',
        ]);

        $this->tenant = Tenant::create([
            'name' => 'Phase3 Store',
            'slug' => 'phase3-store',
            'owner_name' => 'Mona',
            'email' => 'mona@phase3.test',
            'phone' => '01000000111',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'key' => 'whatsapp_enabled',
            'value' => 'true',
        ]);

        $this->admin = User::create([
            'name' => 'Phase3 Admin',
            'email' => 'admin@phase3.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_inbound_webhook_persists_inbox_deduplicates_and_staff_can_reply(): void
    {
        Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'C-INBOX',
            'name' => 'أحمد علي',
            'phone_1' => '01022223333',
        ]);

        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Inbox Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('session-inbox-key'),
                'webhook_secret' => Crypt::encryptString('inbox-secret'),
            ],
        ]);

        $payload = [
            'event' => 'messages.received',
            'data' => [
                'messages' => [
                    'key' => ['id' => 'WAM-IN-1', 'remoteJid' => '201022223333@s.whatsapp.net'],
                    'pushName' => 'Ahmed',
                    'message' => ['conversation' => 'السلام عليكم، هل المنتج متوفر؟'],
                ],
            ],
        ];

        $this->postJson("/api/webhooks/wasender/{$session->id}", $payload, [
            'X-Webhook-Signature' => 'inbox-secret',
        ])->assertStatus(200);

        // Retried webhook with same message id must not duplicate row.
        $this->postJson("/api/webhooks/wasender/{$session->id}", $payload, [
            'X-Webhook-Signature' => 'inbox-secret',
        ])->assertStatus(200);

        $this->assertEquals(1, WhatsAppMessage::count());
        $conversation = WhatsAppConversation::firstOrFail();
        $this->assertEquals('+201022223333', $conversation->contact_phone);
        $this->assertEquals(1, $conversation->unread_count);

        $this->getJson("/api/whatsapp/inbox/conversations/{$conversation->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.conversation.unread_count', 0)
            ->assertJsonCount(1, 'data.messages');

        Http::fake([
            'www.wasenderapi.com/api/send-message' => Http::response([
                'success' => true,
                'data' => ['msgId' => 777111, 'status' => 'in_progress'],
            ], 200),
        ]);

        $this->postJson("/api/whatsapp/inbox/conversations/{$conversation->id}/reply", [
            'body' => 'وعليكم السلام، نعم متوفر!',
        ])->assertStatus(201)
            ->assertJsonPath('data.direction', 'outbound')
            ->assertJsonPath('data.sender_type', 'staff');

        $this->assertEquals(2, WhatsAppMessage::where('conversation_id', $conversation->id)->count());
    }

    public function test_tenant_automation_settings_and_auto_invoice_receipt(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Auto Session',
            'provider' => 'baileys',
            'status' => 'connected',
        ]);

        $invoice = SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-AUTO-1',
            'client_name' => 'سارة',
            'client_phone' => '01099990001',
            'subtotal' => 250,
            'total_net' => 250,
            'paid_amount' => 250,
            'status' => 'completed',
        ]);

        // Disabled by default -> no message sent.
        $this->assertFalse(app(WhatsAppAutomationService::class)->sendInvoiceReceiptIfEnabled($invoice));

        $this->postJson('/api/whatsapp/automation-settings', [
            'auto_invoice_receipt' => true,
            'auto_maintenance_updates' => true,
            'auto_debt_reminders' => true,
            'debt_reminder_min_balance' => 500,
        ])->assertStatus(200)
            ->assertJsonPath('data.auto_invoice_receipt', true)
            ->assertJsonPath('data.auto_maintenance_updates', true);

        $this->assertTrue(app(WhatsAppAutomationService::class)->sendInvoiceReceiptIfEnabled($invoice));
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'recipient_phone' => '+201099990001',
            'message_type' => 'invoice',
        ]);
    }

    public function test_meta_cloud_session_provision_send_and_webhook_verification(): void
    {
        Http::fake([
            'graph.facebook.com/v21.0/1090011223344/messages' => Http::response([
                'messages' => [['id' => 'wamid.HBgM2010']],
            ], 200),
            'graph.facebook.com/v21.0/1090011223344*' => Http::response([
                'id' => '1090011223344',
                'display_phone_number' => '+20 100 123 4567',
                'verified_name' => 'Phase3 Store',
                'quality_rating' => 'GREEN',
            ], 200),
        ]);

        $sessionId = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'Meta Official',
            'provider' => 'meta_cloud',
            'phone_number_id' => '1090011223344',
            'access_token' => 'meta-perm-token',
            'webhook_secret' => 'meta-verify-123',
        ])->assertStatus(201)
            ->assertJsonPath('data.provider', 'meta_cloud')
            ->assertJsonPath('data.status', 'connected')
            ->json('data.id');

        // Meta Cloud API does not use QR codes.
        $this->postJson("/api/whatsapp/sessions/{$sessionId}/qr")->assertStatus(422);

        $this->postJson('/api/whatsapp/send', [
            'phone' => '+201012345678',
            'message' => 'رسالة عبر Meta Cloud API',
            'session_id' => $sessionId,
        ])->assertStatus(201)
            ->assertJsonPath('data.external_message_id', 'wamid.HBgM2010');

        // Webhook hub verification challenge.
        $this->get("/api/webhooks/meta/{$sessionId}?hub.mode=subscribe&hub.verify_token=meta-verify-123&hub.challenge=CHALLENGE_OK")
            ->assertStatus(200)
            ->assertSee('CHALLENGE_OK');

        // Inbound Meta message -> inbox.
        $this->postJson("/api/webhooks/meta/{$sessionId}", [
            'entry' => [[
                'changes' => [[
                    'value' => [
                        'contacts' => [['wa_id' => '201055556666', 'profile' => ['name' => 'كريم']]],
                        'messages' => [[
                            'from' => '201055556666',
                            'id' => 'wamid.IN1',
                            'type' => 'text',
                            'text' => ['body' => 'مرحبا من ميتا'],
                        ]],
                    ],
                ]],
            ]],
        ])->assertStatus(200)->assertJsonPath('received', true);

        $this->assertDatabaseHas('whatsapp_messages', [
            'external_message_id' => 'wamid.IN1',
            'body' => 'مرحبا من ميتا',
        ]);
    }

    public function test_smarter_campaign_segments_filter_high_balance_and_inactive_60_days(): void
    {
        $highDebt = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'C-HD',
            'name' => 'مديونية عالية',
            'phone_1' => '01033330001',
            'current_balance' => 2500,
        ]);
        $lowDebt = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'C-LD',
            'name' => 'مديونية بسيطة',
            'phone_1' => '01033330002',
            'current_balance' => 200,
        ]);

        SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'customer_id' => $lowDebt->id,
            'invoice_no' => 'INV-REC-60',
            'client_name' => $lowDebt->name,
            'subtotal' => 100,
            'total_net' => 100,
            'paid_amount' => 100,
            'status' => 'completed',
            'created_at' => Carbon::now()->subDays(10),
        ]);

        $this->postJson('/api/whatsapp/campaigns', [
            'name' => 'تحصيل المديونيات الكبيرة',
            'target_segment' => 'high_balance',
            'message_body' => 'تذكير {client_name}',
        ])->assertStatus(201)
            ->assertJsonPath('data.total_recipients', 1);

        $this->postJson('/api/whatsapp/campaigns', [
            'name' => 'استعادة الخاملين 60 يوم',
            'target_segment' => 'inactive_60_days',
            'message_body' => 'وحشتنا {client_name}',
        ])->assertStatus(201)
            ->assertJsonPath('data.total_recipients', 1);

        $this->assertNotNull($highDebt->id);
    }

    public function test_session_disconnect_webhook_triggers_central_saas_alert(): void
    {
        $central = WhatsAppSession::withoutEvents(fn () => WhatsAppSession::withoutGlobalScopes()->create([
            'tenant_id' => null,
            'session_name' => 'Central Alerts',
            'provider' => 'baileys',
            'status' => 'connected',
            'is_default' => true,
        ]));

        $tenantSession = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Store Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'webhook_secret' => Crypt::encryptString('disc-secret'),
            ],
        ]);

        $this->postJson("/api/webhooks/wasender/{$tenantSession->id}", [
            'event' => 'session.status',
            'data' => ['status' => 'disconnected'],
        ], [
            'X-Webhook-Signature' => 'disc-secret',
        ])->assertStatus(200);

        $this->assertEquals('disconnected', $tenantSession->fresh()->status);
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'session_id' => $central->id,
            'recipient_phone' => '+201000000111',
            'message_type' => "saas_session_disconnected_{$tenantSession->id}",
        ]);
    }

    public function test_webhook_info_secret_update_and_personal_received_event(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'BYO Webhook Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'webhook_url' => "https://cashier.muqtaren.com//api/webhooks/wasender/999",
            'provider_meta' => [
                'api_key' => Crypt::encryptString('byo-key'),
                'is_byo_key' => true,
            ],
        ]);

        // Update secret via endpoint.
        $this->postJson("/api/whatsapp/sessions/{$session->id}/webhook-secret", [
            'webhook_secret' => 'new-wasender-secret',
        ])->assertStatus(200)
            ->assertJsonPath('data.has_webhook_secret', true)
            ->assertJsonPath('data.webhook_secret', 'new-wasender-secret')
            ->assertJsonPath('data.webhook_url', 'https://cashier.muqtaren.com/api/webhooks/wasender/999');

        $this->getJson("/api/whatsapp/sessions/{$session->id}/webhook-info")
            ->assertStatus(200)
            ->assertJsonPath('data.session_id', $session->id)
            ->assertJsonPath('data.signature_header', 'X-Webhook-Signature');

        // Confirm messages-personal.received is persisted into inbox.
        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages-personal.received',
            'data' => [
                'messages' => [
                    'key' => ['id' => 'WAM-PERS-1', 'remoteJid' => '201044445555@s.whatsapp.net'],
                    'pushName' => 'محمود',
                    'message' => ['conversation' => 'السلام عليكم'],
                ],
            ],
        ], [
            'X-Webhook-Signature' => 'new-wasender-secret',
        ])->assertStatus(200);

        $this->assertDatabaseHas('whatsapp_messages', [
            'external_message_id' => 'WAM-PERS-1',
            'body' => 'السلام عليكم',
        ]);
    }

    public function test_wasender_lid_resolution_message_body_and_auto_heal_on_reply(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'LID Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('session-lid-key'),
                'webhook_secret' => Crypt::encryptString('lid-secret'),
            ],
        ]);

        // 1. Incoming webhook with @lid remoteJid + cleanedSenderPn + messageBody.
        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages-personal.received',
            'data' => [
                'messages' => [
                    'key' => [
                        'id' => 'WAM-LID-1',
                        'fromMe' => false,
                        'remoteJid' => '24812546199794@lid',
                        'addressingMode' => 'lid',
                        'senderPn' => '201066667777@s.whatsapp.net',
                        'cleanedSenderPn' => '201066667777',
                        'senderLid' => '24812546199794@lid',
                    ],
                    'pushName' => 'Mmmmm',
                    'messageBody' => 'رسالة من عميل بخاصية LID',
                ],
            ],
        ], [
            'X-Webhook-Signature' => 'lid-secret',
        ])->assertStatus(200);

        // Outgoing echo (fromMe = true) must be ignored.
        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages.upsert',
            'data' => [
                'messages' => [
                    [
                        'key' => [
                            'id' => 'WAM-ECHO-1',
                            'fromMe' => true,
                            'remoteJid' => '201066667777@s.whatsapp.net',
                        ],
                        'messageBody' => 'صدى رسالة صادرة',
                    ],
                ],
            ],
        ], [
            'X-Webhook-Signature' => 'lid-secret',
        ])->assertStatus(200);

        $this->assertDatabaseHas('whatsapp_conversations', [
            'tenant_id' => $this->tenant->id,
            'contact_phone' => '+201066667777',
        ]);
        $this->assertDatabaseHas('whatsapp_messages', [
            'external_message_id' => 'WAM-LID-1',
            'body' => 'رسالة من عميل بخاصية LID',
        ]);
        $this->assertDatabaseMissing('whatsapp_messages', [
            'external_message_id' => 'WAM-ECHO-1',
        ]);

        // 2. Existing broken @lid conversation auto-heals via GET /api/pn-from-lid/{lid} on reply.
        $legacyConv = WhatsAppConversation::create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'contact_phone' => '+99112233445566',
            'contact_name' => 'Legacy LID User',
            'status' => 'open',
        ]);
        WhatsAppMessage::create([
            'tenant_id' => $this->tenant->id,
            'conversation_id' => $legacyConv->id,
            'session_id' => $session->id,
            'direction' => 'inbound',
            'sender_type' => 'customer',
            'external_message_id' => 'WAM-LEG-1',
            'body' => 'مرحبا',
            'status' => 'received',
            'meta' => ['provider' => 'wasender', 'remote_jid' => '99112233445566@lid'],
        ]);

        Http::fake([
            'www.wasenderapi.com/api/pn-from-lid/*' => Http::response([
                'success' => true,
                'data' => ['pn' => '201088889999@s.whatsapp.net'],
            ], 200),
            'www.wasenderapi.com/api/send-message' => Http::response([
                'success' => true,
                'data' => ['msgId' => 888999, 'status' => 'in_progress'],
            ], 200),
        ]);

        $this->postJson("/api/whatsapp/inbox/conversations/{$legacyConv->id}/reply", [
            'body' => 'أهلاً بك، تم الرد!',
        ])->assertStatus(201)
            ->assertJsonPath('conversation.contact_phone', '+201088889999');

        Http::assertSent(fn ($req) => $req->url() === 'https://www.wasenderapi.com/api/send-message'
            && ($req['to'] ?? null) === '+201088889999');
    }
}

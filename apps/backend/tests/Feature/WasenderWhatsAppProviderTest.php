<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WasenderWhatsAppProviderTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.url' => 'https://cashier.test',
            'whatsapp.wasender.personal_access_token' => 'pat-test-token',
            'whatsapp.wasender.base_url' => 'https://www.wasenderapi.com',
        ]);

        $this->tenant = Tenant::create([
            'name' => 'Wasender Store',
            'slug' => 'wasender-store',
            'owner_name' => 'Owner',
            'email' => 'owner@wasender.test',
            'phone' => '01000000999',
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
            'name' => 'Store Admin',
            'email' => 'admin@wasender.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_wasender_session_create_provisions_remote_and_stores_encrypted_meta(): void
    {
        Http::fake([
            'www.wasenderapi.com/api/whatsapp-sessions' => Http::response([
                'success' => true,
                'data' => [
                    'id' => 42,
                    'status' => 'disconnected',
                    'api_key' => 'session-api-key-abc',
                    'webhook_secret' => 'webhook-secret-xyz',
                ],
            ], 200),
        ]);

        $response = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'كاشير الفرع',
            'provider' => 'wasender',
            'phone_number' => '+201011122233',
            'is_default' => true,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.provider', 'wasender')
            ->assertJsonPath('data.external_session_id', '42')
            ->assertJsonPath('data.is_byo_key', false)
            ->assertJsonMissingPath('data.provider_meta');

        $session = WhatsAppSession::findOrFail($response->json('data.id'));
        $this->assertEquals('42', $session->external_session_id);
        $this->assertEquals(
            'https://cashier.test/api/webhooks/wasender/'.$session->id,
            $session->webhook_url,
        );
        $this->assertEquals('session-api-key-abc', Crypt::decryptString($session->provider_meta['api_key']));
        $this->assertEquals('webhook-secret-xyz', Crypt::decryptString($session->provider_meta['webhook_secret']));

        Http::assertSent(function ($request) {
            return $request->url() === 'https://www.wasenderapi.com/api/whatsapp-sessions'
                && $request->hasHeader('Authorization', 'Bearer pat-test-token')
                && $request['phone_number'] === '+201011122233'
                && $request['webhook_enabled'] === true;
        });
    }

    public function test_wasender_byo_session_key_verifies_status_without_pat(): void
    {
        config(['whatsapp.wasender.personal_access_token' => null]);

        Http::fake([
            'www.wasenderapi.com/api/status' => Http::response([
                'status' => 'connected',
            ], 200),
        ]);

        $response = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'جلسة جاهزة',
            'provider' => 'wasender',
            'api_key' => 'byo-session-key-123',
            'webhook_secret' => 'byo-whsec',
            'is_default' => true,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.status', 'connected')
            ->assertJsonPath('data.is_byo_key', true)
            ->assertJsonMissingPath('data.provider_meta');

        $session = WhatsAppSession::findOrFail($response->json('data.id'));
        $this->assertEquals('byo-session-key-123', Crypt::decryptString($session->provider_meta['api_key']));
    }

    public function test_wasender_requires_phone_number_or_api_key_on_create(): void
    {
        $response = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'بدون رقم',
            'provider' => 'wasender',
        ]);

        $response->assertStatus(422)->assertJsonPath('success', false);
    }

    public function test_wasender_generate_qr_connects_then_returns_qr(): void
    {
        Http::fake([
            'www.wasenderapi.com/api/whatsapp-sessions' => Http::response([
                'success' => true,
                'data' => [
                    'id' => 7,
                    'api_key' => 'key-7',
                    'webhook_secret' => 'secret-7',
                ],
            ], 200),
            'www.wasenderapi.com/api/whatsapp-sessions/7/connect' => Http::response([
                'success' => true,
                'data' => [
                    'status' => 'NEED_SCAN',
                    'qrCode' => '2@wasender-qr-payload',
                ],
            ], 200),
        ]);

        $create = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'QR Session',
            'provider' => 'wasender',
            'phone_number' => '+201055566677',
        ]);
        $sessionId = $create->json('data.id');

        $qr = $this->postJson("/api/whatsapp/sessions/{$sessionId}/qr");
        $qr->assertStatus(200)
            ->assertJsonPath('data.status', 'qr_ready')
            ->assertJsonPath('data.qr_code', '2@wasender-qr-payload');

        $this->assertEquals('qr_ready', WhatsAppSession::find($sessionId)->status);
    }

    public function test_wasender_send_uses_session_api_key_and_maps_in_progress_response(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Connected Wasender',
            'provider' => 'wasender',
            'phone_number' => '+201011122233',
            'status' => 'connected',
            'external_session_id' => '99',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('session-send-key'),
                'webhook_secret' => Crypt::encryptString('whsec'),
            ],
        ]);

        Http::fake([
            'www.wasenderapi.com/api/send-message' => Http::response([
                'success' => true,
                'data' => ['msgId' => 111334855, 'jid' => '+201099988877', 'status' => 'in_progress'],
            ], 200),
        ]);

        $response = $this->postJson('/api/whatsapp/send', [
            'phone' => '+201099988877',
            'message' => 'مرحبا من مقتصرين',
            'session_id' => $session->id,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.external_message_id', '111334855')
            ->assertJsonPath('data.status', 'sent');

        Http::assertSent(function ($request) {
            return str_ends_with($request->url(), '/api/send-message')
                && $request->hasHeader('Authorization', 'Bearer session-send-key')
                && $request['to'] === '+201099988877'
                && str_starts_with((string) $request['text'], 'مرحبا من مقتصرين')
                && str_contains((string) $request['text'], 'تم بواسطة مقترن كاشير');
        });
    }

    public function test_wasender_send_records_failed_log_on_rate_limit(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Rate Limited Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('session-send-key'),
            ],
        ]);

        Http::fake([
            'www.wasenderapi.com/api/send-message' => Http::response([
                'message' => 'You have account protection enabled. You can only send 1 message every 5 seconds.',
                'retry_after' => 0,
            ], 429),
        ]);

        $response = $this->postJson('/api/whatsapp/send', [
            'phone' => '01099988877',
            'message' => 'اختبار حد المعدل',
            'session_id' => $session->id,
        ]);

        $response->assertStatus(429)->assertJsonPath('success', false);

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'recipient_phone' => '+201099988877',
            'status' => 'failed',
        ]);
    }

    public function test_wasender_send_uses_image_url_for_image_media(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Media Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('session-media-key'),
            ],
        ]);

        Http::fake([
            'www.wasenderapi.com/api/send-message' => Http::response([
                'success' => true,
                'data' => ['msgId' => 222],
            ], 200),
        ]);

        $this->postJson('/api/whatsapp/send', [
            'phone' => '+201099988877',
            'message' => 'صورة العرض',
            'media_url' => 'https://cdn.example.com/offer.png',
            'session_id' => $session->id,
        ])->assertStatus(201);

        Http::assertSent(function ($request) {
            return $request['imageUrl'] === 'https://cdn.example.com/offer.png'
                && ! isset($request['documentUrl']);
        });
    }

    public function test_wasender_webhook_updates_session_status_with_valid_signature(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Webhook Session',
            'provider' => 'wasender',
            'status' => 'qr_ready',
            'external_session_id' => '55',
            'provider_meta' => [
                'api_key' => Crypt::encryptString('key'),
                'webhook_secret' => Crypt::encryptString('expected-secret'),
            ],
        ]);

        $bad = $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'session.status',
            'data' => ['status' => 'connected'],
        ], [
            'X-Webhook-Signature' => 'wrong',
        ]);
        $bad->assertStatus(401);

        $ok = $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'session.status',
            'data' => ['status' => 'connected', 'phone_number' => '+201011122233'],
        ], [
            'X-Webhook-Signature' => 'expected-secret',
        ]);
        $ok->assertStatus(200)->assertJsonPath('received', true);

        $session->refresh();
        $this->assertEquals('connected', $session->status);
        $this->assertEquals('+201011122233', $session->phone_number);
        $this->assertNull($session->qr_code);
    }

    public function test_wasender_webhook_updates_message_delivery_status_without_downgrades(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Delivery Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'webhook_secret' => Crypt::encryptString('del-secret'),
            ],
        ]);

        $log = WhatsAppMessageLog::create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $session->id,
            'recipient_phone' => '+201011122233',
            'message_body' => 'hi',
            'message_type' => 'custom',
            'status' => 'sent',
            'external_message_id' => 'MSG-DEL-1',
        ]);

        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages.update',
            'data' => [
                'key' => ['id' => 'MSG-DEL-1'],
                'status' => 'read',
            ],
        ], [
            'X-Webhook-Signature' => 'del-secret',
        ])->assertStatus(200);

        $this->assertEquals('read', $log->fresh()->status);

        // Out-of-order delivered event must NOT downgrade read back to delivered.
        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages.update',
            'data' => [
                'key' => ['id' => 'MSG-DEL-1'],
                'status' => 'delivered',
            ],
        ], [
            'X-Webhook-Signature' => 'del-secret',
        ])->assertStatus(200);

        $this->assertEquals('read', $log->fresh()->status);
    }

    public function test_stub_provider_still_generates_local_qr(): void
    {
        $response = $this->postJson('/api/whatsapp/sessions', [
            'session_name' => 'Stub Session',
            'provider' => 'baileys',
        ]);
        $response->assertStatus(201);

        $sessionId = $response->json('data.id');
        $qr = $this->postJson("/api/whatsapp/sessions/{$sessionId}/qr");
        $qr->assertStatus(200)->assertJsonPath('data.status', 'qr_ready');
        $this->assertNotNull($qr->json('data.qr_code'));
    }

    public function test_wasender_webhook_auto_registers_opt_out_on_arabic_stop_keyword(): void
    {
        $session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'OptOut Session',
            'provider' => 'wasender',
            'status' => 'connected',
            'provider_meta' => [
                'webhook_secret' => Crypt::encryptString('optout-secret'),
            ],
        ]);

        $this->postJson("/api/webhooks/wasender/{$session->id}", [
            'event' => 'messages.received',
            'data' => [
                'messages' => [
                    'key' => [
                        'id' => 'IN-1',
                        'remoteJid' => '201055512345@s.whatsapp.net',
                    ],
                    'message' => [
                        'conversation' => 'إيقاف',
                    ],
                ],
            ],
        ], [
            'X-Webhook-Signature' => 'optout-secret',
        ])->assertStatus(200)->assertJsonPath('received', true);

        $this->assertTrue(WhatsAppOptOut::isOptedOut($this->tenant->id, '+201055512345'));
        $this->assertDatabaseHas('whatsapp_opt_outs', [
            'tenant_id' => $this->tenant->id,
            'phone' => '+201055512345',
            'source' => 'webhook_keyword',
        ]);
    }
}

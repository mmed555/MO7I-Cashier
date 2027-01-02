<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Jobs\SendUnifiedWhatsAppJob;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Mockery;
use Tests\TestCase;

class WhatsAppResendLogsTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected Tenant $otherTenant;

    protected User $admin;

    protected WhatsAppSession $session;

    protected WhatsAppSession $otherSession;

    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow(Carbon::create(2026, 12, 31, 12, 0, 0));

        config([
            'app.url' => 'https://cashier.test',
            'queue.default' => 'database',
        ]);

        $this->tenant = Tenant::create([
            'name' => 'Resend Test Store',
            'slug' => 'resend-test-store',
            'owner_name' => 'Omar',
            'email' => 'omar@resend.test',
            'phone' => '01000000100',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
            'whatsapp_settings' => [
                'anti_ban_enabled' => true,
                'warmup_enabled' => false,
                'hourly_limit_per_session' => 5,
                'daily_limit_per_session' => 20,
                'include_branding_footer' => true,
                'include_reply_hint' => true,
            ],
        ]);

        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'key' => 'whatsapp_enabled',
            'value' => 'true',
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Other Store',
            'slug' => 'other-store-resend',
            'owner_name' => 'Sara',
            'email' => 'sara@other.test',
            'phone' => '01000000200',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->admin = User::create([
            'name' => 'Resend Admin',
            'email' => 'admin@resend.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Primary Session',
            'phone_number' => '+201000000111',
            'provider' => 'baileys',
            'status' => 'connected',
            'is_default' => true,
        ]);

        $this->otherSession = WhatsAppSession::create([
            'tenant_id' => $this->otherTenant->id,
            'session_name' => 'Other Session',
            'phone_number' => '+201000000222',
            'provider' => 'baileys',
            'status' => 'connected',
            'is_default' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        Mockery::close();
        parent::tearDown();
    }

    public function test_resend_requires_authentication_and_valid_log_ids(): void
    {
        $this->postJson('/api/whatsapp/logs/resend', ['log_ids' => [1]])->assertStatus(401);

        $this->actingAs($this->admin, 'sanctum');
        $this->postJson('/api/whatsapp/logs/resend', ['log_ids' => []])->assertStatus(422);
    }

    public function test_resend_failed_and_sent_logs_creates_new_logs_without_double_decorating(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $originalBody = "فاتورتك رقم #101 جاهزة\n— تم بواسطة مقترن كاشير";
        $failedLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201011111111',
            'recipient_name' => 'عميل تجريبي',
            'message_body' => $originalBody,
            'message_type' => 'invoice',
            'status' => 'failed',
            'error_message' => 'timeout',
        ]);

        $sentLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201022222222',
            'recipient_name' => 'عميل آخر',
            'message_body' => 'تذكير سداد مستحق',
            'message_type' => 'reminder',
            'status' => 'sent',
            'sent_at' => Carbon::now()->subDays(2),
        ]);

        $provider = Mockery::mock(WhatsAppProvider::class);
        $provider->shouldReceive('sendText')
            ->once()
            ->with(
                Mockery::on(fn ($s) => $s->id === $this->session->id),
                '+201011111111',
                $originalBody,
                null,
            )
            ->andReturn(['status' => 'sent', 'external_message_id' => 'ext-1']);

        $provider->shouldReceive('sendText')
            ->once()
            ->with(
                Mockery::on(fn ($s) => $s->id === $this->session->id),
                '+201022222222',
                'تذكير سداد مستحق',
                null,
            )
            ->andReturn(['status' => 'sent', 'external_message_id' => 'ext-2']);

        $factory = Mockery::mock(WhatsAppProviderFactory::class);
        $factory->shouldReceive('forSession')->andReturn($provider);
        $this->app->instance(WhatsAppProviderFactory::class, $factory);

        $response = $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$failedLog->id, $sentLog->id],
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.requested_count', 2)
            ->assertJsonPath('data.sent_count', 2)
            ->assertJsonPath('data.queued_count', 0)
            ->assertJsonPath('data.failed_count', 0)
            ->assertJsonPath('data.skipped_count', 0);

        $newLogId = (int) $response->json('data.results.0.new_log_id');
        $this->assertNotSame($failedLog->id, $newLogId);
        $this->assertSame('failed', $failedLog->fresh()->status);
        $this->assertSame($originalBody, WhatsAppMessageLog::withoutGlobalScopes()->find($newLogId)->message_body);
        $this->assertSame(4, WhatsAppMessageLog::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->count());
    }

    public function test_resend_queued_log_updates_existing_row_in_place(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $queuedLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201033333333',
            'recipient_name' => 'عميل مؤجل',
            'message_body' => 'رسالة مؤجلة',
            'message_type' => 'invoice',
            'status' => 'queued',
            'error_message' => 'بانتظار فتح النافذة',
            'sent_at' => null,
        ]);

        $provider = Mockery::mock(WhatsAppProvider::class);
        $provider->shouldReceive('sendText')
            ->once()
            ->andReturn(['status' => 'sent', 'external_message_id' => 'ext-queued-1']);

        $factory = Mockery::mock(WhatsAppProviderFactory::class);
        $factory->shouldReceive('forSession')->andReturn($provider);
        $this->app->instance(WhatsAppProviderFactory::class, $factory);

        $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$queuedLog->id],
        ])->assertOk()
            ->assertJsonPath('data.sent_count', 1)
            ->assertJsonPath('data.results.0.new_log_id', $queuedLog->id);

        $this->assertSame(1, WhatsAppMessageLog::withoutGlobalScopes()->where('tenant_id', $this->tenant->id)->count());
        $fresh = $queuedLog->fresh();
        $this->assertSame('sent', $fresh->status);
        $this->assertSame('ext-queued-1', $fresh->external_message_id);
        $this->assertNull($fresh->error_message);
        $this->assertNotNull($fresh->sent_at);
    }

    public function test_resend_defers_rate_limited_message_to_queue(): void
    {
        Queue::fake();
        $this->actingAs($this->admin, 'sanctum');

        for ($i = 0; $i < 5; $i++) {
            $sentAt = Carbon::now()->subMinutes(10 + $i);
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $this->tenant->id,
                'session_id' => $this->session->id,
                'recipient_phone' => "+20104444000{$i}",
                'message_body' => "sent {$i}",
                'message_type' => 'custom',
                'status' => 'sent',
                'sent_at' => $sentAt,
                'created_at' => $sentAt,
                'updated_at' => $sentAt,
            ]);
        }

        $failedLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201055555555',
            'message_body' => 'إعادة إرسال مؤجلة',
            'message_type' => 'invoice',
            'status' => 'failed',
            'error_message' => 'provider error',
        ]);

        $response = $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$failedLog->id],
        ])->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sent_count', 0)
            ->assertJsonPath('data.queued_count', 1);

        $queuedId = (int) $response->json('data.results.0.new_log_id');
        $this->assertSame('queued', WhatsAppMessageLog::withoutGlobalScopes()->find($queuedId)->status);

        Queue::assertPushed(SendUnifiedWhatsAppJob::class, function (SendUnifiedWhatsAppJob $job) use ($queuedId): bool {
            return $job->logId === $queuedId && $job->alreadyDecorated === true;
        });
    }

    public function test_resend_skips_opted_out_marketing_and_isolates_tenants(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        WhatsAppOptOut::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'phone' => '+201066666666',
            'source' => 'manual',
        ]);

        $marketingLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201066666666',
            'message_body' => 'عرض ترويجي',
            'message_type' => 'campaign',
            'status' => 'failed',
        ]);

        app()->instance('current_tenant_id', $this->otherTenant->id);
        $foreignLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->otherTenant->id,
            'session_id' => $this->otherSession->id,
            'recipient_phone' => '+201077777777',
            'message_body' => 'رسالة متجر آخر',
            'message_type' => 'invoice',
            'status' => 'failed',
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$marketingLog->id, $foreignLog->id],
        ])->assertOk()
            ->assertJsonPath('success', false)
            ->assertJsonPath('data.sent_count', 0)
            ->assertJsonPath('data.skipped_count', 2);

        $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$foreignLog->id],
        ])->assertStatus(404);

        $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$marketingLog->id],
            'session_id' => $this->otherSession->id,
        ])->assertStatus(422);
    }

    public function test_resend_returns_422_when_no_connected_session(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $this->session->update(['status' => 'disconnected']);

        $log = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201088888888',
            'message_body' => 'اختبار بدون جلسة',
            'message_type' => 'invoice',
            'status' => 'failed',
        ]);

        $this->postJson('/api/whatsapp/logs/resend', [
            'log_ids' => [$log->id],
        ])->assertStatus(422);
    }
}

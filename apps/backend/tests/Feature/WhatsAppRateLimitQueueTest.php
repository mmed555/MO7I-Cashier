<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Jobs\SendUnifiedWhatsAppJob;
use App\Jobs\SendWhatsAppCampaignMessageJob;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\WhatsAppAntiBanGuard;
use App\Services\WhatsApp\WhatsAppAutomationService;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use Carbon\Carbon;
use Illuminate\Contracts\Queue\Job as QueueJob;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Mockery;
use Tests\TestCase;

class WhatsAppRateLimitQueueTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected User $admin;

    protected WhatsAppSession $session;

    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow(Carbon::create(2026, 12, 30, 14, 0, 0));

        config([
            'app.url' => 'https://cashier.test',
            'queue.default' => 'database',
        ]);

        $this->tenant = Tenant::create([
            'name' => 'Rate Limit Store',
            'slug' => 'rate-limit-store',
            'owner_name' => 'Ali',
            'email' => 'ali@ratelimit.test',
            'phone' => '01000000999',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
            'whatsapp_settings' => [
                'anti_ban_enabled' => true,
                'warmup_enabled' => false,
                'hourly_limit_per_session' => 5,
                'daily_limit_per_session' => 10,
                'auto_invoice_receipt' => true,
                'include_branding_footer' => true,
                'include_reply_hint' => true,
            ],
        ]);

        TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'key' => 'whatsapp_enabled',
            'value' => 'true',
        ]);

        $this->admin = User::create([
            'name' => 'Rate Limit Admin',
            'email' => 'admin@ratelimit.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->session = WhatsAppSession::create([
            'tenant_id' => $this->tenant->id,
            'session_name' => 'Main Unofficial',
            'phone_number' => '+201000000111',
            'provider' => 'baileys',
            'status' => 'connected',
            'is_default' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->admin, 'sanctum');
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        Mockery::close();
        parent::tearDown();
    }

    public function test_rolling_hourly_and_daily_wait_windows_and_otp_exemption(): void
    {
        $guard = app(WhatsAppAntiBanGuard::class);
        $now = Carbon::now(); // 14:00:00

        // Seed 5 sent messages in the last hour; oldest was sent 45 minutes ago (13:15:00).
        for ($i = 0; $i < 5; $i++) {
            $sentAt = $now->copy()->subMinutes(45 - ($i * 5));
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $this->tenant->id,
                'session_id' => $this->session->id,
                'recipient_phone' => "+2010000000{$i}0",
                'message_body' => "msg {$i}",
                'message_type' => 'custom',
                'status' => 'sent',
                'sent_at' => $sentAt,
                'created_at' => $sentAt,
                'updated_at' => $sentAt,
            ]);
        }

        // Oldest expires at 14:15:00 + 20s buffer = 14:15:20 (920s from 14:00:00).
        $hourly = $guard->checkRateLimit($this->session, $this->tenant->id);
        $this->assertFalse($hourly['allowed']);
        $this->assertSame(5, $hourly['sent_last_hour']);
        $this->assertSame(5, $hourly['sent_today']);
        $this->assertSame(920, $hourly['retry_after_seconds']);
        $this->assertNotNull($hourly['next_available_at']);

        // OTP stays 100% exempt.
        $otp = $guard->checkRateLimit($this->session, $this->tenant->id, true);
        $this->assertTrue($otp['allowed']);
        $this->assertSame(0, $otp['retry_after_seconds']);
        $this->assertNull($otp['next_available_at']);

        // Add 5 more sent messages earlier today (10:00:00) to hit daily cap (10).
        for ($i = 0; $i < 5; $i++) {
            $sentAt = $now->copy()->subHours(4)->addMinutes($i);
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $this->tenant->id,
                'session_id' => $this->session->id,
                'recipient_phone' => "+2010000010{$i}0",
                'message_body' => "earlier {$i}",
                'message_type' => 'custom',
                'status' => 'delivered',
                'sent_at' => $sentAt,
                'created_at' => $sentAt,
                'updated_at' => $sentAt,
            ]);
        }

        // Daily window opens tomorrow 00:02:00 (10h 2m = 36120s from 14:00:00).
        $daily = $guard->checkRateLimit($this->session, $this->tenant->id);
        $this->assertFalse($daily['allowed']);
        $this->assertSame(10, $daily['sent_today']);
        $this->assertSame(36120, $daily['retry_after_seconds']);
        $this->assertStringContainsString('00:02:00', (string) $daily['next_available_at']);

        // Manual HTTP send still returns 429 with retry metadata.
        $this->postJson('/api/whatsapp/send', [
            'phone' => '01099998888',
            'message' => 'رسالة يدوية',
            'session_id' => $this->session->id,
        ])->assertStatus(429)
            ->assertJsonPath('code', 'WHATSAPP_RATE_LIMIT')
            ->assertJsonPath('retry_after_seconds', 36120)
            ->assertJsonStructure(['next_available_at']);
    }

    public function test_queued_and_failed_logs_are_excluded_from_usage_counts(): void
    {
        $guard = app(WhatsAppAntiBanGuard::class);
        $now = Carbon::now();

        for ($i = 0; $i < 6; $i++) {
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $this->tenant->id,
                'session_id' => $this->session->id,
                'recipient_phone' => "+20101111000{$i}",
                'message_body' => "queued {$i}",
                'message_type' => 'invoice',
                'status' => 'queued',
                'error_message' => 'بانتظار فتح نافذة الإرسال',
                'sent_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201011119999',
            'message_body' => 'failed msg',
            'message_type' => 'invoice',
            'status' => 'failed',
            'sent_at' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $limit = $guard->checkRateLimit($this->session, $this->tenant->id);
        $this->assertTrue($limit['allowed']);
        $this->assertSame(0, $limit['sent_last_hour']);
        $this->assertSame(0, $limit['sent_today']);
        $this->assertSame(0, $limit['retry_after_seconds']);
    }

    public function test_send_unified_job_defers_single_queued_log_then_updates_same_row_to_sent(): void
    {
        Queue::fake();

        $this->seedHourlySentLogs(5, Carbon::now()->subMinutes(50));

        // 1) Rate-limited first run creates a single `queued` log and dispatches continuation with logId.
        $initialJob = new SendUnifiedWhatsAppJob(
            tenantId: $this->tenant->id,
            phone: '01055556666',
            recipientName: 'محمد',
            message: 'فاتورتك جاهزة',
            messageType: 'invoice',
        );
        $asyncQueueJob = Mockery::mock(QueueJob::class);
        $asyncQueueJob->shouldNotReceive('fail');
        $initialJob->setJob($asyncQueueJob);

        $initialJob->handle(app(WhatsAppAutomationService::class));

        $this->assertSame(1, WhatsAppMessageLog::withoutGlobalScopes()->where('recipient_phone', '+201055556666')->count());
        $queuedLog = WhatsAppMessageLog::withoutGlobalScopes()->where('recipient_phone', '+201055556666')->firstOrFail();
        $this->assertSame('queued', $queuedLog->status);
        $this->assertNull($queuedLog->sent_at);
        $this->assertNotEmpty($queuedLog->error_message);
        $this->assertSame(1, substr_count((string) $queuedLog->message_body, 'مقترن كاشير'));

        Queue::assertPushed(SendUnifiedWhatsAppJob::class, function (SendUnifiedWhatsAppJob $pushed) use ($queuedLog): bool {
            return $pushed->logId === $queuedLog->id
                && $pushed->alreadyDecorated === true
                && $pushed->providerAttempts === 0
                && $pushed->delay !== null;
        });

        // 2) Second run while still rate-limited releases the job using computed retry_after_seconds.
        $retryJob = new SendUnifiedWhatsAppJob(
            tenantId: $this->tenant->id,
            phone: '+201055556666',
            recipientName: 'محمد',
            message: (string) $queuedLog->message_body,
            messageType: 'invoice',
            logId: $queuedLog->id,
            alreadyDecorated: true,
        );
        $releaseMock = Mockery::mock(QueueJob::class);
        $releaseMock->shouldReceive('release')->once()->with(620);
        $retryJob->setJob($releaseMock);
        $retryJob->handle(app(WhatsAppAutomationService::class));

        $this->assertSame(1, WhatsAppMessageLog::withoutGlobalScopes()->where('recipient_phone', '+201055556666')->count());
        $this->assertSame('queued', $queuedLog->fresh()->status);

        // 3) Advance past the rolling hour window -> same row transitions to `sent` without double decoration.
        Carbon::setTestNow(Carbon::now()->addMinutes(11));

        $finalJob = new SendUnifiedWhatsAppJob(
            tenantId: $this->tenant->id,
            phone: '+201055556666',
            recipientName: 'محمد',
            message: (string) $queuedLog->message_body,
            messageType: 'invoice',
            logId: $queuedLog->id,
            alreadyDecorated: true,
        );
        $finalMock = Mockery::mock(QueueJob::class);
        $finalMock->shouldNotReceive('release');
        $finalJob->setJob($finalMock);
        $finalJob->handle(app(WhatsAppAutomationService::class));

        $this->assertSame(1, WhatsAppMessageLog::withoutGlobalScopes()->where('recipient_phone', '+201055556666')->count());
        $sentLog = $queuedLog->fresh();
        $this->assertSame('sent', $sentLog->status);
        $this->assertNotNull($sentLog->sent_at);
        $this->assertNotNull($sentLog->external_message_id);
        $this->assertNull($sentLog->error_message);
        $this->assertSame(1, substr_count((string) $sentLog->message_body, 'مقترن كاشير'));
    }

    public function test_send_unified_job_retries_real_provider_failures_and_marks_failed_after_max_attempts(): void
    {
        Queue::fake();

        $failingProvider = Mockery::mock(WhatsAppProvider::class);
        $failingProvider->shouldReceive('sendText')
            ->andThrow(new WhatsAppProviderException('Gateway timeout', 502));

        $factory = Mockery::mock(WhatsAppProviderFactory::class);
        $factory->shouldReceive('forSession')->andReturn($failingProvider);
        $this->app->instance(WhatsAppProviderFactory::class, $factory);

        $queuedLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'recipient_phone' => '+201066667777',
            'recipient_name' => 'خالد',
            'message_body' => 'اختبار فشل المزود',
            'message_type' => 'invoice',
            'status' => 'queued',
            'sent_at' => null,
        ]);

        // Attempt 1 of 3 -> re-dispatches with providerAttempts = 1.
        $job1 = new SendUnifiedWhatsAppJob(
            tenantId: $this->tenant->id,
            phone: '+201066667777',
            recipientName: 'خالد',
            message: 'اختبار فشل المزود',
            messageType: 'invoice',
            logId: $queuedLog->id,
            providerAttempts: 0,
            alreadyDecorated: true,
        );
        $mock1 = Mockery::mock(QueueJob::class);
        $mock1->shouldNotReceive('fail');
        $job1->setJob($mock1);
        $job1->handle(app(WhatsAppAutomationService::class));

        $this->assertSame('queued', $queuedLog->fresh()->status);
        Queue::assertPushed(SendUnifiedWhatsAppJob::class, fn (SendUnifiedWhatsAppJob $j) => $j->providerAttempts === 1 && $j->logId === $queuedLog->id);

        // Attempt 3 of 3 (providerAttempts = 2) -> marks log failed and fails job without re-dispatching.
        $job3 = new SendUnifiedWhatsAppJob(
            tenantId: $this->tenant->id,
            phone: '+201066667777',
            recipientName: 'خالد',
            message: 'اختبار فشل المزود',
            messageType: 'invoice',
            logId: $queuedLog->id,
            providerAttempts: 2,
            alreadyDecorated: true,
        );
        $mock3 = Mockery::mock(QueueJob::class);
        $mock3->shouldReceive('fail')->once();
        $job3->setJob($mock3);
        $job3->handle(app(WhatsAppAutomationService::class));

        $failedLog = $queuedLog->fresh();
        $this->assertSame('failed', $failedLog->status);
        $this->assertSame('Gateway timeout', $failedLog->error_message);
        $this->assertSame(1, Queue::pushed(SendUnifiedWhatsAppJob::class)->count());
    }

    public function test_campaign_job_releases_with_computed_retry_after_without_burning_tries(): void
    {
        $this->seedHourlySentLogs(5, Carbon::now()->subMinutes(40));

        $campaign = WhatsAppCampaign::create([
            'tenant_id' => $this->tenant->id,
            'session_id' => $this->session->id,
            'name' => 'حملة مؤجلة',
            'target_segment' => 'all',
            'message_body' => 'عرض خاص',
            'status' => 'running',
            'total_recipients' => 1,
            'sent_count' => 0,
            'failed_count' => 0,
        ]);

        // Oldest message sent 40m ago -> opens in 20m + 20s = 1220s.
        $job = new SendWhatsAppCampaignMessageJob(
            campaignId: $campaign->id,
            sessionId: $this->session->id,
            tenantId: $this->tenant->id,
            recipientPhone: '+201077778888',
            recipientName: 'سارة',
            messageBody: 'عرض خاص',
        );

        $this->assertSame(0, $job->tries);

        $queueJob = Mockery::mock(QueueJob::class);
        $queueJob->shouldReceive('attempts')->andReturn(5); // Past old limit of 4.
        $queueJob->shouldReceive('release')->once()->with(1220);
        $job->setJob($queueJob);

        $job->handle(app(WhatsAppProviderFactory::class));

        $this->assertSame(0, $campaign->fresh()->failed_count);
        $this->assertSame(0, WhatsAppMessageLog::withoutGlobalScopes()->where('campaign_id', $campaign->id)->count());
    }

    public function test_automation_service_queues_invoice_receipt_instead_of_dropping_and_flush_command_sends_it(): void
    {
        Queue::fake();

        $this->seedHourlySentLogs(5, Carbon::now()->subMinutes(50));

        $invoice = SalesInvoice::create([
            'tenant_id' => $this->tenant->id,
            'invoice_no' => 'INV-RATE-1',
            'client_name' => 'أحمد',
            'client_phone' => '01088889999',
            'subtotal' => 100,
            'total_net' => 100,
            'paid_amount' => 100,
            'status' => 'completed',
        ]);

        $automation = app(WhatsAppAutomationService::class);
        $accepted = $automation->sendInvoiceReceiptIfEnabled($invoice);
        $this->assertTrue($accepted);

        $log = WhatsAppMessageLog::withoutGlobalScopes()->where('recipient_phone', '+201088889999')->firstOrFail();
        $this->assertSame('queued', $log->status);
        $this->assertSame('invoice', $log->message_type);
        $this->assertNull($log->sent_at);

        Queue::assertPushed(SendUnifiedWhatsAppJob::class, function (SendUnifiedWhatsAppJob $job) use ($log): bool {
            return $job->logId === $log->id && $job->alreadyDecorated === true;
        });

        // OTP bypasses the cap and sends immediately.
        $otpResult = $automation->dispatchAutomatedMessage(
            tenantId: $this->tenant->id,
            rawPhone: '01088880000',
            recipientName: 'أحمد',
            body: 'رمز التحقق: 445566',
            messageType: 'otp',
        );
        $this->assertSame('sent', $otpResult['outcome']);

        // Advance time past both the 1h rolling window and the 5m stale cutoff for flush command.
        Carbon::setTestNow(Carbon::now()->addMinutes(12));
        $this->artisan('whatsapp:flush-queued')->assertExitCode(0);

        $this->assertSame('sent', $log->fresh()->status);
        $this->assertNotNull($log->fresh()->sent_at);
        $this->assertNull($log->fresh()->error_message);
    }

    private function seedHourlySentLogs(int $count, Carbon $oldestTimestamp): void
    {
        for ($i = 0; $i < $count; $i++) {
            $ts = $oldestTimestamp->copy()->addMinutes($i);
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $this->tenant->id,
                'session_id' => $this->session->id,
                'recipient_phone' => "+2010999000{$i}1",
                'message_body' => "seed {$i}",
                'message_type' => 'custom',
                'status' => 'sent',
                'sent_at' => $ts,
                'created_at' => $ts,
                'updated_at' => $ts,
            ]);
        }
    }
}

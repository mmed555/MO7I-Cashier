<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Jobs\DispatchFeedbackToOrcaJob;
use App\Models\AppNotification;
use App\Models\CustomerFeedback;
use App\Models\FeedbackUpdate;
use App\Models\FeedbackWebhookEvent;
use App\Models\KillSwitch;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Feedback\SafeWebhookUrlValidator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use InvalidArgumentException;
use Tests\TestCase;

class ProductFeedbackOrcaBridgeTest extends TestCase
{
    use RefreshDatabase;

    private function createTenant(string $slug): Tenant
    {
        return Tenant::create([
            'name' => 'Store '.$slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'Owner '.$slug,
            'email' => $slug.'@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'active',
            'plan_id' => 1,
        ]);
    }

    private function createTenantUser(Tenant $tenant): User
    {
        return User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Merchant User',
            'email' => 'merchant-'.uniqid().'@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
    }

    private function createSuperAdmin(): User
    {
        return User::create([
            'name' => 'Super Admin',
            'email' => 'sa-'.uniqid().'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    private function signCallback(string $rawBody, string $secret, int $timestamp): array
    {
        $sig = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $secret);

        return [
            'Content-Type' => 'application/json',
            'Accept' => 'application/json',
            'X-MO7I-Timestamp' => (string) $timestamp,
            'X-MO7I-Signature' => 'sha256='.$sig,
        ];
    }

    public function test_safe_webhook_url_validator_blocks_ssrf_and_enforces_https_allowlist(): void
    {
        $publicValidator = new SafeWebhookUrlValidator(static fn (string $host): array => ['93.184.216.34']);
        $this->assertTrue($publicValidator->isSafe('https://hooks.orca.example/webhook'));
        $this->assertFalse($publicValidator->isSafe('http://hooks.orca.example/webhook'));
        $this->assertFalse($publicValidator->isSafe('https://user:pass@hooks.orca.example/webhook'));
        $this->assertFalse($publicValidator->isSafe('https://169.254.169.254/latest/meta-data'));
        $this->assertFalse($publicValidator->isSafe('https://127.0.0.1/hook'));
        $this->assertFalse($publicValidator->isSafe('https://localhost/hook'));
        $this->assertFalse($publicValidator->isSafe('https://evil.example/hook', 'hooks.orca.example'));
        $this->assertTrue($publicValidator->isSafe('https://hooks.orca.example/hook', '*.orca.example'));

        $privateDnsValidator = new SafeWebhookUrlValidator(static fn (string $host): array => ['10.0.0.5']);
        $this->assertFalse($privateDnsValidator->isSafe('https://internal.example/hook'));

        $metadataDnsValidator = new SafeWebhookUrlValidator(static fn (string $host): array => ['169.254.169.254']);
        $this->assertFalse($metadataDnsValidator->isSafe('https://metadata.example/hook'));

        $this->expectException(InvalidArgumentException::class);
        $privateDnsValidator->assertSafe('https://internal.example/hook');
    }

    public function test_dispatch_job_skips_when_unconfigured_and_sends_compact_pii_free_payload_when_configured(): void
    {
        $tenant = $this->createTenant('orca-dispatch');
        $user = $this->createTenantUser($tenant);

        $feedback = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'severity' => 'blocker',
            'impact_area' => 'pos',
            'title' => 'POS checkout freeze',
            'description' => 'Freeze after discount.',
            'status' => 'pending',
            'visibility' => 'private',
            'priority_score' => 2.50,
        ]);

        // Unconfigured -> skipped cleanly.
        config(['services.orca.webhook_url' => null]);
        $validator = new SafeWebhookUrlValidator(static fn (string $host): array => ['93.184.216.34']);
        (new DispatchFeedbackToOrcaJob($feedback->id, 'feedback.created', 'evt-skip-1'))->handle($validator);

        $feedback->refresh();
        $this->assertSame('skipped', $feedback->webhook_status);
        $this->assertSame(0, $feedback->webhook_attempts);

        // Configured -> sends compact PII-free payload and marks sent.
        Http::fake([
            'https://hooks.orca.example/*' => Http::response(['ok' => true], 200),
        ]);
        SystemSetting::create([
            'setting_key' => 'orca_webhook_url',
            'setting_value' => Crypt::encryptString('https://hooks.orca.example/feedback'),
            'group' => 'integrations',
            'is_secret' => true,
        ]);

        (new DispatchFeedbackToOrcaJob($feedback->id, 'feedback.created', 'evt-sent-1'))->handle($validator);

        $feedback->refresh();
        $this->assertSame('sent', $feedback->webhook_status);
        $this->assertSame(1, $feedback->webhook_attempts);
        $this->assertNotNull($feedback->webhook_last_sent_at);

        Http::assertSent(function ($request) use ($user): bool {
            $body = $request->body();
            $decoded = json_decode($body, true);

            return $request->hasHeader('X-MO7I-Event', 'feedback.created')
                && $request->hasHeader('X-MO7I-Idempotency-Key', 'evt-sent-1')
                && ! str_contains($body, $user->email)
                && ! str_contains($body, 'feedback-attachments/')
                && ! str_contains($body, 'attachment_url')
                && is_array($decoded)
                && array_key_exists('has_attachments', $decoded['feedback'] ?? []);
        });
    }

    public function test_orca_callback_enforces_fail_closed_hmac_window_replay_and_agent_restrictions(): void
    {
        $tenant = $this->createTenant('orca-cb');
        $user = $this->createTenantUser($tenant);
        $secret = 'super-secret-orca-callback-key-12345';

        $feedback = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Thermal receipt glitch',
            'description' => 'Receipt cuts Arabic text.',
            'status' => 'pending',
            'visibility' => 'private',
            'priority_score' => 1.00,
        ]);

        $raw = json_encode([
            'event_id' => 'cb-evt-1',
            'feedback_id' => $feedback->id,
            'status' => 'triaged',
            'severity' => 'major',
            'effort' => 's',
            'external_ref' => 'https://github.com/mmed555/MO7I-Cashier/issues/42',
            'update' => [
                'body' => 'Triaged by Orca agent.',
                'visibility' => 'internal_note',
            ],
        ]);

        // 1. Fail-closed 503 when secret is unconfigured.
        config(['services.orca.callback_hmac_secret' => null]);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $raw)->assertStatus(503);

        // Configure independent secret.
        config(['services.orca.callback_hmac_secret' => $secret]);

        // 2. Missing signature -> 401.
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $raw)->assertStatus(401);

        // 3. Invalid signature -> 401.
        $now = time();
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => (string) $now,
            'HTTP_X_MO7I_SIGNATURE' => 'sha256=deadbeef',
        ], $raw)->assertStatus(401);

        // 4. Expired timestamp (> 5 min) -> 401.
        $oldHeaders = $this->signCallback($raw, $secret, $now - 600);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $oldHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $oldHeaders['X-MO7I-Signature'],
        ], $raw)->assertStatus(401);

        // 4b. Future timestamp (+600s) -> 401.
        $futureHeaders = $this->signCallback($raw, $secret, $now + 600);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $futureHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $futureHeaders['X-MO7I-Signature'],
        ], $raw)->assertStatus(401);

        // 5. Payload > 64KB -> 413.
        $hugeRaw = json_encode(['pad' => str_repeat('x', 70000)]);
        $hugeHeaders = $this->signCallback($hugeRaw, $secret, $now);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $hugeHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $hugeHeaders['X-MO7I-Signature'],
        ], $hugeRaw)->assertStatus(413);

        // 6. Valid callback applies transition, forces author_type=orca_agent, no public reply notif.
        $validHeaders = $this->signCallback($raw, $secret, $now);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $validHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $validHeaders['X-MO7I-Signature'],
        ], $raw)
            ->assertStatus(200)
            ->assertJson([
                'status' => 'applied',
                'feedback_status' => 'triaged',
            ]);

        $feedback->refresh();
        $this->assertSame('triaged', $feedback->status);
        $this->assertSame(3.0, (float) $feedback->priority_score); // major(3) * reach(1) / s(1)
        $this->assertDatabaseHas('feedback_updates', [
            'feedback_id' => $feedback->id,
            'author_type' => 'orca_agent',
            'visibility' => 'internal_note',
        ]);
        $this->assertSame(0, AppNotification::where('type', 'feedback.public_reply')->count());

        // 7. Replay with same event_id returns 200 without duplicating update.
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $validHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $validHeaders['X-MO7I-Signature'],
        ], $raw)
            ->assertStatus(200)
            ->assertJson(['status' => 'duplicate_ignored']);
        $this->assertSame(1, FeedbackUpdate::where('feedback_id', $feedback->id)->count());

        // 8. Agent forbidden from changing visibility to public -> 403.
        $visRaw = json_encode([
            'event_id' => 'cb-evt-vis',
            'feedback_id' => $feedback->id,
            'visibility' => 'public',
        ]);
        $visHeaders = $this->signCallback($visRaw, $secret, $now);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $visHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $visHeaders['X-MO7I-Signature'],
        ], $visRaw)->assertStatus(403);

        // 9. Stale agent event cannot overwrite newer SuperAdmin status change -> 409.
        $feedback->update([
            'status' => 'planned',
            'status_updated_by_type' => 'super_admin',
            'status_updated_at' => now(),
        ]);
        $staleRaw = json_encode([
            'event_id' => 'cb-evt-stale',
            'feedback_id' => $feedback->id,
            'status' => 'rejected',
        ]);
        $staleHeaders = $this->signCallback($staleRaw, $secret, $now - 60);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $staleHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $staleHeaders['X-MO7I-Signature'],
        ], $staleRaw)
            ->assertStatus(409)
            ->assertJson(['code' => 'STALE_FEEDBACK_EVENT']);

        // 10. Stale agent event WITHOUT status field is ALSO rejected -> 409 (and leaves replay ledger clean).
        $staleNoStatusRaw = json_encode([
            'event_id' => 'cb-evt-stale-no-status',
            'feedback_id' => $feedback->id,
            'priority' => 'low',
            'update' => ['body' => 'Should not apply', 'visibility' => 'internal_note'],
        ]);
        $staleNoStatusHeaders = $this->signCallback($staleNoStatusRaw, $secret, $now - 60);
        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MO7I_TIMESTAMP' => $staleNoStatusHeaders['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $staleNoStatusHeaders['X-MO7I-Signature'],
        ], $staleNoStatusRaw)
            ->assertStatus(409)
            ->assertJson(['code' => 'STALE_FEEDBACK_EVENT']);
        $this->assertDatabaseMissing('feedback_webhook_events', [
            'direction' => 'inbound',
            'event_id' => 'cb-evt-stale-no-status',
        ]);
    }

    public function test_orca_callback_bypasses_global_kill_switch_and_tenant_headers(): void
    {
        $tenant = $this->createTenant('orca-ks');
        $user = $this->createTenantUser($tenant);
        $secret = 'orca-killswitch-secret-987654';
        config(['services.orca.callback_hmac_secret' => $secret]);

        KillSwitch::create([
            'scope' => 'global',
            'is_active' => true,
            'reason' => 'Emergency maintenance',
            'activated_at' => now(),
        ]);

        $feedback = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Callback during kill switch',
            'description' => 'Must still pass HMAC callback.',
            'status' => 'pending',
            'visibility' => 'private',
        ]);

        $raw = json_encode([
            'event_id' => 'cb-evt-killswitch',
            'feedback_id' => $feedback->id,
            'status' => 'triaged',
        ]);
        $headers = $this->signCallback($raw, $secret, time());

        $this->call('POST', '/api/integrations/orca/feedback-callback', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_HOST' => $tenant->subdomain.'.muqtaren.com',
            'HTTP_X_TENANT_SLUG' => $tenant->slug,
            'HTTP_X_MO7I_TIMESTAMP' => $headers['X-MO7I-Timestamp'],
            'HTTP_X_MO7I_SIGNATURE' => $headers['X-MO7I-Signature'],
        ], $raw)
            ->assertStatus(200)
            ->assertJson(['status' => 'applied', 'feedback_status' => 'triaged']);
    }

    public function test_outbound_webhook_event_updates_from_failed_to_processed_on_retry_success(): void
    {
        $tenant = $this->createTenant('orca-retry');
        $user = $this->createTenantUser($tenant);
        $feedback = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Retry event ledger test',
            'description' => '500 then 200.',
            'status' => 'pending',
            'visibility' => 'private',
        ]);

        config(['services.orca.webhook_url' => 'https://hooks.orca.example/retry']);
        $validator = new SafeWebhookUrlValidator(static fn (string $host): array => ['93.184.216.34']);

        Http::fake([
            'https://hooks.orca.example/*' => Http::sequence()
                ->push(['error' => 'upstream down'], 500)
                ->push(['ok' => true], 200),
        ]);

        $eventId = 'evt-retry-ledger-1';
        try {
            (new DispatchFeedbackToOrcaJob($feedback->id, 'feedback.created', $eventId))->handle($validator);
            $this->fail('Expected RuntimeException on HTTP 500.');
        } catch (\RuntimeException) {
            // Expected retry trigger.
        }

        $this->assertDatabaseHas('feedback_webhook_events', [
            'direction' => 'outbound',
            'event_id' => $eventId,
            'status' => 'failed',
        ]);
        $feedback->refresh();
        $this->assertStringNotContainsString('Delivery error: Delivery error:', (string) $feedback->webhook_last_error);

        (new DispatchFeedbackToOrcaJob($feedback->id, 'feedback.created', $eventId))->handle($validator);

        $this->assertSame(1, FeedbackWebhookEvent::where('direction', 'outbound')->where('event_id', $eventId)->count());
        $this->assertDatabaseHas('feedback_webhook_events', [
            'direction' => 'outbound',
            'event_id' => $eventId,
            'status' => 'processed',
        ]);
    }

    public function test_resend_webhook_endpoint_audits_and_queues_job(): void
    {
        Queue::fake();
        config(['services.orca.webhook_url' => 'https://hooks.orca.example/feedback']);

        $tenant = $this->createTenant('orca-resend');
        $user = $this->createTenantUser($tenant);
        $superAdmin = $this->createSuperAdmin();
        $tokenAdmin = $superAdmin->createToken('web')->plainTextToken;

        $feedback = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Resend test',
            'description' => 'Testing manual resend.',
            'status' => 'triaged',
            'visibility' => 'private',
            'webhook_status' => 'failed',
            'webhook_attempts' => 3,
            'webhook_last_error' => 'HTTP 500 from Orca webhook',
        ]);

        $this->withHeaders(['Authorization' => 'Bearer '.$tokenAdmin])
            ->postJson("/api/super-admin/feedbacks/{$feedback->id}/resend-webhook")
            ->assertStatus(202)
            ->assertJson([
                'webhook_status' => 'pending',
                'webhook_attempts' => 0,
                'event_type' => 'feedback.escalated',
            ]);

        Queue::assertPushed(DispatchFeedbackToOrcaJob::class, function (DispatchFeedbackToOrcaJob $job) use ($feedback): bool {
            return $job->feedbackId === $feedback->id && $job->eventType === 'feedback.escalated';
        });

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'feedback.webhook_resent',
            'target_id' => (string) $feedback->id,
        ]);
    }
}

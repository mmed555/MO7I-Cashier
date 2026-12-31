<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Tests\TestCase;

class SuperAdminOpsTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<int, string> */
    private array $existingBackupFiles = [];

    /** @var array<int, string> */
    private array $createdTempPaths = [];

    /** @var array<int, string> */
    private array $existingLogFiles = [];

    protected function setUp(): void
    {
        parent::setUp();

        Cache::forget('platform:scheduler_heartbeat');

        $backupDir = storage_path('app/private/backups');
        if (is_dir($backupDir)) {
            $this->existingBackupFiles = scandir($backupDir) ?: [];
        }

        $logsDir = storage_path('logs');
        if (is_dir($logsDir)) {
            $this->existingLogFiles = scandir($logsDir) ?: [];
        }
    }

    protected function tearDown(): void
    {
        Cache::forget('platform:scheduler_heartbeat');

        $backupDir = storage_path('app/private/backups');
        if (is_dir($backupDir)) {
            foreach (scandir($backupDir) ?: [] as $entry) {
                if ($entry === '.' || $entry === '..') {
                    continue;
                }
                if (! in_array($entry, $this->existingBackupFiles, true)) {
                    $path = $backupDir.DIRECTORY_SEPARATOR.$entry;
                    if (is_file($path)) {
                        @unlink($path);
                    }
                }
            }
        }

        $logsDir = storage_path('logs');
        if (is_dir($logsDir)) {
            foreach (scandir($logsDir) ?: [] as $entry) {
                if ($entry === '.' || $entry === '..') {
                    continue;
                }
                if (! in_array($entry, $this->existingLogFiles, true)) {
                    $path = $logsDir.DIRECTORY_SEPARATOR.$entry;
                    if (is_file($path)) {
                        @unlink($path);
                    }
                }
            }
        }

        foreach ($this->createdTempPaths as $tempPath) {
            if (is_file($tempPath)) {
                @unlink($tempPath);
            }
        }

        parent::tearDown();
    }

    private function createSuperAdmin(string $role = 'owner'): User
    {
        return User::create([
            'name' => 'Platform '.ucfirst($role),
            'email' => $role.'-'.uniqid('', true).'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    private function asSuperAdmin(string $role = 'owner'): self
    {
        $user = $this->createSuperAdmin($role);
        $token = $user->createToken('ops-test')->plainTextToken;

        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeader('Authorization', 'Bearer '.$token);
    }

    private function insertFailedJob(string $queue = 'default', ?string $payload = null, ?string $exception = null, ?string $failedAt = null): object
    {
        $uuid = (string) Str::uuid();
        $jobPayload = $payload ?? json_encode([
            'uuid' => $uuid,
            'displayName' => 'App\\Jobs\\ExampleJob',
            'job' => 'Illuminate\\Queue\\CallQueuedHandler@call',
            'maxTries' => null,
            'maxExceptions' => null,
            'failOnTimeout' => false,
            'backoff' => null,
            'timeout' => null,
            'data' => [
                'commandName' => 'App\\Jobs\\ExampleJob',
                'command' => 'O:8:"stdClass":0:{}',
            ],
        ], JSON_THROW_ON_ERROR);

        $id = DB::table('failed_jobs')->insertGetId([
            'uuid' => $uuid,
            'connection' => 'database',
            'queue' => $queue,
            'payload' => $jobPayload,
            'exception' => $exception ?? 'RuntimeException: Test failure',
            'failed_at' => $failedAt ?? now()->toDateTimeString(),
        ]);

        return (object) ['id' => $id, 'uuid' => $uuid];
    }

    public function test_ops_endpoints_require_super_admin_authentication(): void
    {
        $this->getJson('/api/super-admin/system-health')->assertStatus(401);
        $this->getJson('/api/super-admin/queue/failed-jobs')->assertStatus(401);
        $this->postJson('/api/super-admin/queue/failed-jobs/retry-all')->assertStatus(401);
        $this->deleteJson('/api/super-admin/queue/failed-jobs')->assertStatus(401);
        $this->getJson('/api/super-admin/error-logs')->assertStatus(401);
        $this->getJson('/api/super-admin/backups')->assertStatus(401);
        $this->postJson('/api/super-admin/backups')->assertStatus(401);
        $this->getJson('/api/super-admin/backups/test.sql/download')->assertStatus(401);

        $tenant = Tenant::create([
            'name' => 'Tenant One',
            'slug' => 'tenant-ops-'.uniqid('', true),
            'owner_name' => 'Owner',
            'email' => 'owner-'.uniqid('', true).'@tenant.test',
            'phone' => '0500000001',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $tenantAdmin = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Tenant Admin',
            'email' => 'admin-'.uniqid('', true).'@tenant.test',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
        $tenantToken = $tenantAdmin->createToken('tenant')->plainTextToken;

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$tenantToken)
            ->getJson('/api/super-admin/system-health')
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tenantToken)
            ->getJson('/api/super-admin/backups')
            ->assertStatus(403);
    }

    public function test_system_health_returns_real_telemetry_and_scheduler_heartbeat(): void
    {
        DB::table('jobs')->insert([
            'queue' => 'default',
            'payload' => '{"displayName":"TestJob"}',
            'attempts' => 0,
            'reserved_at' => null,
            'available_at' => time(),
            'created_at' => time(),
        ]);
        $this->insertFailedJob('emails');

        // Without heartbeat
        $res = $this->asSuperAdmin('support')->getJson('/api/super-admin/system-health');
        $res->assertStatus(200)
            ->assertJsonPath('database', 'connected')
            ->assertJsonPath('queue_connection', config('queue.default'))
            ->assertJsonPath('pending_jobs', 1)
            ->assertJsonPath('failed_jobs_count', 1)
            ->assertJsonPath('scheduler_last_heartbeat', null)
            ->assertJsonPath('scheduler_healthy', false)
            ->assertJsonPath('php_version', PHP_VERSION)
            ->assertJsonPath('laravel_version', app()->version())
            ->assertJsonPath('last_backup', null);

        $payload = $res->json();
        $this->assertIsNumeric($payload['db_latency_ms']);
        $this->assertGreaterThanOrEqual(0, $payload['db_latency_ms']);
        $this->assertGreaterThan(0, $payload['memory_used_mb']);
        $this->assertIsNumeric($payload['memory_limit_mb']);
        $this->assertGreaterThan(0, $payload['disk_total_gb']);
        $this->assertGreaterThanOrEqual($payload['disk_free_gb'], $payload['disk_total_gb']);
        $this->assertMatchesRegularExpression('/^\d+%$/', (string) $payload['disk_space']);

        // Fresh heartbeat (2 minutes ago) -> healthy
        Cache::put('platform:scheduler_heartbeat', now()->subMinutes(2)->toIso8601String(), now()->addMinutes(15));
        $healthyRes = $this->asSuperAdmin('owner')->getJson('/api/super-admin/system-health');
        $healthyRes->assertStatus(200)
            ->assertJsonPath('scheduler_healthy', true);
        $this->assertNotNull($healthyRes->json('scheduler_last_heartbeat'));

        // Stale heartbeat (8 minutes ago) -> unhealthy
        Cache::put('platform:scheduler_heartbeat', now()->subMinutes(8)->toIso8601String(), now()->addMinutes(15));
        $staleRes = $this->asSuperAdmin('owner')->getJson('/api/super-admin/system-health');
        $staleRes->assertStatus(200)
            ->assertJsonPath('scheduler_healthy', false);
    }

    public function test_queue_failed_jobs_list_redacts_secrets_and_supports_retry_retry_all_and_flush(): void
    {
        $first = $this->insertFailedJob(
            queue: 'webhooks',
            payload: '{"uuid":"u1","token":"secret_tok_999","displayName":"JobA"}',
            exception: 'RuntimeException: STRIPE_WEBHOOK_SECRET=whsec_supersecret999 Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123456',
            failedAt: now()->subMinutes(5)->toDateTimeString(),
        );
        $second = $this->insertFailedJob(
            queue: 'default',
            payload: '{"uuid":"u2","displayName":"JobB"}',
            exception: 'RuntimeException: DB_PASSWORD=myDbPassword123',
            failedAt: now()->subMinutes(1)->toDateTimeString(),
        );

        $third = $this->insertFailedJob(
            queue: 'notifications',
            payload: '{"uuid":"u3","displayName":"JobC"}',
            exception: 'RuntimeException: Transient timeout',
            failedAt: now()->toDateTimeString(),
        );

        $listRes = $this->asSuperAdmin('owner')->getJson('/api/super-admin/queue/failed-jobs');
        $listRes->assertStatus(200)->assertJsonCount(3);

        $rawBody = $listRes->getContent();
        $this->assertStringNotContainsString('secret_tok_999', (string) $rawBody);
        $this->assertStringNotContainsString('whsec_supersecret999', (string) $rawBody);
        $this->assertStringNotContainsString('myDbPassword123', (string) $rawBody);
        $this->assertStringNotContainsString('eyJhbGciOiJIUzI1NiJ9', (string) $rawBody);
        $this->assertStringContainsString('[REDACTED]', (string) $rawBody);

        // Retry single failed job by numeric id
        $this->asSuperAdmin('owner')
            ->postJson("/api/super-admin/queue/failed-jobs/{$first->id}/retry")
            ->assertStatus(200)
            ->assertJsonStructure(['message']);

        // Retry single failed job by UUID
        $this->asSuperAdmin('owner')
            ->postJson("/api/super-admin/queue/failed-jobs/{$third->uuid}/retry")
            ->assertStatus(200)
            ->assertJsonStructure(['message']);

        $this->assertDatabaseMissing('failed_jobs', ['id' => $first->id]);
        $this->assertDatabaseMissing('failed_jobs', ['id' => $third->id]);
        $this->assertDatabaseHas('failed_jobs', ['id' => $second->id]);
        $this->assertDatabaseCount('jobs', 2);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'queue.failed_job_retried',
            'target_type' => 'failed_job',
            'target_id' => $first->uuid,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'queue.failed_job_retried',
            'target_type' => 'failed_job',
            'target_id' => $third->uuid,
        ]);

        // Retry unknown job returns 404
        $this->asSuperAdmin('owner')
            ->postJson('/api/super-admin/queue/failed-jobs/999999/retry')
            ->assertStatus(404);

        // Retry all remaining failed jobs
        $this->asSuperAdmin('owner')
            ->postJson('/api/super-admin/queue/failed-jobs/retry-all')
            ->assertStatus(200)
            ->assertJsonStructure(['message']);

        $this->assertDatabaseCount('failed_jobs', 0);
        $this->assertDatabaseCount('jobs', 3);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'queue.failed_jobs_retried_all',
        ]);

        // Flush failed jobs
        $this->insertFailedJob('default');
        $this->insertFailedJob('default');
        $this->assertDatabaseCount('failed_jobs', 2);

        $this->asSuperAdmin('owner')
            ->deleteJson('/api/super-admin/queue/failed-jobs')
            ->assertStatus(200)
            ->assertJsonStructure(['message']);

        $this->assertDatabaseCount('failed_jobs', 0);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'queue.failed_jobs_flushed',
        ]);
    }

    public function test_error_logs_viewer_parses_filters_and_redacts_all_secret_patterns(): void
    {
        $logFile = storage_path('logs/laravel-9999-01-01-ops-test.log');
        $logContent = implode("\n", [
            '[2099-01-01 10:00:00] production.INFO: Payment processed {"card":"4111-1111-1111-1111","otp_code":"482910"}',
            '[2099-01-01 10:05:00] production.ERROR: Gateway auth failed Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.sigvalue99 {"STRIPE_WEBHOOK_SECRET":"whsec_live_999888777","PAYMOB_HMAC_SECRET":"hmac_paymob_secret_555","api_key":"pk_test_secret_abc","password":"UserPass99!"}',
            '#0 /app/Services/Gateway.php(42): connect("pgsql://postgres:PgSuperSecret@10.0.0.10:5432/mo7i")',
            '[2099-01-01 10:10:00] production.WARNING: Env mismatch DB_PASSWORD=DbSecretValue777 token=tok_plain_secret_888 card=5500 0000 0000 0004 otp=918273',
        ])."\n";

        file_put_contents($logFile, $logContent);

        // Fetch all logs from our test file
        $res = $this->asSuperAdmin('owner')->getJson('/api/super-admin/error-logs?limit=10');
        $res->assertStatus(200);

        $body = (string) $res->getContent();
        $forbiddenSecrets = [
            '4111-1111-1111-1111',
            '482910',
            'eyJhbGciOiJIUzI1NiJ9',
            'whsec_live_999888777',
            'hmac_paymob_secret_555',
            'pk_test_secret_abc',
            'UserPass99!',
            'PgSuperSecret',
            'DbSecretValue777',
            'tok_plain_secret_888',
            '5500 0000 0000 0004',
            '918273',
        ];

        foreach ($forbiddenSecrets as $secret) {
            $this->assertStringNotContainsString($secret, $body, "Secret leaked in error-logs response: {$secret}");
        }

        // Verify newest-first ordering on 2099 entries
        $entries = $res->json();
        $this->assertSame('2099-01-01 10:10:00', $entries[0]['timestamp']);
        $this->assertSame('WARNING', $entries[0]['level']);
        $this->assertSame('2099-01-01 10:05:00', $entries[1]['timestamp']);
        $this->assertSame('ERROR', $entries[1]['level']);
        $this->assertStringContainsString('#0 /app/Services/Gateway.php(42)', $entries[1]['context']);

        // Level filter
        $errorOnly = $this->asSuperAdmin('owner')->getJson('/api/super-admin/error-logs?level=error&search=Gateway');
        $errorOnly->assertStatus(200)->assertJsonCount(1);
        $this->assertSame('ERROR', $errorOnly->json('0.level'));

        // Search must NOT match redacted secret text
        $secretProbe = $this->asSuperAdmin('owner')->getJson('/api/super-admin/error-logs?search=PgSuperSecret');
        $secretProbe->assertStatus(200)->assertJsonCount(0);

        // Limit enforcement
        $limited = $this->asSuperAdmin('owner')->getJson('/api/super-admin/error-logs?limit=1');
        $limited->assertStatus(200)->assertJsonCount(1);
    }

    public function test_platform_backup_command_and_backup_api_endpoints_and_traversal_protection(): void
    {
        // 1. SQLite atomic backup test
        $tempSqlite = sys_get_temp_dir().'/mo7i_backup_src_'.uniqid('', true).'.sqlite';
        $this->createdTempPaths[] = $tempSqlite;
        file_put_contents($tempSqlite, 'SQLite format 3 test payload '.str_repeat('A', 64));

        config([
            'database.connections.sqlite_test_backup' => [
                'driver' => 'sqlite',
                'database' => $tempSqlite,
            ],
        ]);

        $sqliteExit = Artisan::call('platform:backup', ['--connection' => 'sqlite_test_backup']);
        $this->assertSame(0, $sqliteExit);
        $sqliteOutput = trim(Artisan::output());
        $this->assertMatchesRegularExpression('/Backup created:\s*(backup_sqlite_\S+\.sqlite)/', $sqliteOutput);
        preg_match('/Backup created:\s*(backup_sqlite_\S+\.sqlite)/', $sqliteOutput, $sqliteMatch);
        $sqliteFilename = $sqliteMatch[1];
        $sqliteBackupPath = storage_path('app/private/backups/'.$sqliteFilename);
        $this->assertFileExists($sqliteBackupPath);
        $this->assertSame(file_get_contents($tempSqlite), file_get_contents($sqliteBackupPath));
        // Ensure deterministic mtime separation from the next backup created in the same second
        touch($sqliteBackupPath, time() - 5);

        // 2. PostgreSQL backup via POST /api/super-admin/backups (uses real pg_dump against testing DB)
        $createRes = $this->asSuperAdmin('owner')->postJson('/api/super-admin/backups');
        $createRes->assertStatus(201)
            ->assertJsonStructure([
                'filename',
                'size_bytes',
                'size_human',
                'driver',
                'created_at',
                'download_url',
            ])
            ->assertJsonPath('driver', 'pgsql');

        $pgFilename = $createRes->json('filename');
        $this->assertGreaterThan(0, $createRes->json('size_bytes'));
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'backup.created',
            'target_type' => 'backup',
            'target_id' => $pgFilename,
        ]);

        // 3. List backups newest-first (owner-only)
        $this->asSuperAdmin('support')
            ->getJson('/api/super-admin/backups')
            ->assertStatus(403)
            ->assertJsonPath('code', 'INSUFFICIENT_PLATFORM_ROLE');

        $listRes = $this->asSuperAdmin('owner')->getJson('/api/super-admin/backups');
        $listRes->assertStatus(200);
        $backups = $listRes->json();
        $this->assertGreaterThanOrEqual(2, count($backups));
        $this->assertSame($pgFilename, $backups[0]['filename']);
        $this->assertSame($sqliteFilename, $backups[1]['filename']);

        // 4. SystemHealth now reflects last_backup
        $healthRes = $this->asSuperAdmin('support')->getJson('/api/super-admin/system-health');
        $healthRes->assertStatus(200);
        $this->assertNotNull($healthRes->json('last_backup'));

        // 5. Download backup & verify AuditLog
        $downloadRes = $this->asSuperAdmin('owner')
            ->get("/api/super-admin/backups/{$pgFilename}/download");
        $downloadRes->assertStatus(200);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'backup.downloaded',
            'target_type' => 'backup',
            'target_id' => $pgFilename,
        ]);

        // 6. Path traversal & invalid filenames must be rejected
        $slashTraversal = $this->asSuperAdmin('owner')
            ->getJson('/api/super-admin/backups/..%2F..%2F.env/download');
        $this->assertTrue(in_array($slashTraversal->status(), [400, 404], true));

        $this->asSuperAdmin('owner')
            ->getJson('/api/super-admin/backups/..%5C..%5C.env/download')
            ->assertStatus(400);

        $this->asSuperAdmin('owner')
            ->getJson('/api/super-admin/backups/.gitignore/download')
            ->assertStatus(400);

        $this->asSuperAdmin('owner')
            ->getJson('/api/super-admin/backups/does-not-exist.sql/download')
            ->assertStatus(404);

        // 7. Failing pg_dump process returns diagnostic failure cleanly
        Process::fake([
            '*' => Process::result(output: '', errorOutput: 'pg_dump: connection refused', exitCode: 1),
        ]);
        $failedExit = Artisan::call('platform:backup', ['--connection' => 'pgsql']);
        $this->assertSame(1, $failedExit);
    }

    public function test_console_schedule_registers_heartbeat_subscription_check_and_backup(): void
    {
        $schedule = $this->app->make(Schedule::class);
        $events = collect($schedule->events());

        $heartbeatEvent = $events->first(
            fn ($event) => str_contains((string) ($event->description ?? ''), 'platform:scheduler_heartbeat')
        );
        $this->assertNotNull($heartbeatEvent, 'Expected platform:scheduler_heartbeat scheduled event');
        $this->assertSame('* * * * *', $heartbeatEvent->expression);

        $subscriptionEvent = $events->first(
            fn ($event) => str_contains((string) ($event->command ?? ''), 'tenants:check-subscriptions')
        );
        $this->assertNotNull($subscriptionEvent, 'Expected tenants:check-subscriptions scheduled event');
        $this->assertSame('0 * * * *', $subscriptionEvent->expression);

        $backupEvent = $events->first(
            fn ($event) => str_contains((string) ($event->command ?? ''), 'platform:backup')
        );
        $this->assertNotNull($backupEvent, 'Expected platform:backup scheduled event');
        $this->assertSame('0 0 * * *', $backupEvent->expression);
    }
}

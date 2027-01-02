<?php

declare(strict_types=1);

namespace Tests\Feature\Billing;

use PDO;
use Tests\TestCase;

/**
 * Real multi-process PostgreSQL concurrency test suite (ADR-0034 Rev 2.2.2).
 *
 * Uses independent OS PHP worker processes with independent PDO connections
 * synchronized via a filesystem barrier against isolated PostgreSQL.
 */
class BillingPostgresConcurrencyTest extends TestCase
{
    private function pdo(): PDO
    {
        $host = (string) (getenv('DB_HOST') ?: '127.0.0.1');
        $port = (string) (getenv('DB_PORT') ?: '5434');
        $db = (string) (getenv('DB_DATABASE') ?: 'mo7i_stage1_test');
        $user = (string) (getenv('DB_USERNAME') ?: 'mo7i_test_user');
        $pass = (string) (getenv('DB_PASSWORD') ?: 'mo7i_test_pass_local');

        return new PDO("pgsql:host={$host};port={$port};dbname={$db}", $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        ]);
    }

    /**
     * @param array<int, string> $scripts
     * @return array<int, array{exit: int, out: string, err: string}>
     */
    private function runParallel(array $scripts): array
    {
        $barrier = sys_get_temp_dir().'/mo7i_conc_'.getmypid().'_'.uniqid('', true);
        @unlink($barrier);

        $procs = [];
        foreach ($scripts as $script) {
            $wrapped = "while (!file_exists('{$barrier}')) { usleep(1000); }\n".$script;
            $pipes = [];
            $proc = proc_open(['php', '-r', $wrapped], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            $this->assertIsResource($proc);
            $procs[] = [$proc, $pipes];
        }

        usleep(40_000);
        touch($barrier);

        $results = [];
        foreach ($procs as [$proc, $pipes]) {
            $out = (string) stream_get_contents($pipes[1]);
            $err = (string) stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            $results[] = ['exit' => proc_close($proc), 'out' => trim($out), 'err' => trim($err)];
        }

        @unlink($barrier);
        return $results;
    }

    private function dsnConfig(): string
    {
        $host = (string) (getenv('DB_HOST') ?: '127.0.0.1');
        $port = (string) (getenv('DB_PORT') ?: '5434');
        $db = (string) (getenv('DB_DATABASE') ?: 'mo7i_stage1_test');
        $user = (string) (getenv('DB_USERNAME') ?: 'mo7i_test_user');
        $pass = (string) (getenv('DB_PASSWORD') ?: 'mo7i_test_pass_local');

        return "\$pdo = new PDO('pgsql:host={$host};port={$port};dbname={$db}', '{$user}', '{$pass}', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);";
    }

    public function test_multiprocess_duplicate_webhooks_and_password_token_and_invoice_ordering(): void
    {
        $pdo = $this->pdo();
        $sha = str_repeat('b', 64);
        $tokHash = hash('sha256', 'mp_suite_tok_1');

        // Cleanup prior synthetic rows
        $pdo->exec("DELETE FROM processed_webhook_events WHERE provider_event_id IN ('evt_mp_dup_1', 'evt_mp_dup_2', 'evt_mp_ord_1', 'evt_mp_ord_2')");
        $pdo->exec("DELETE FROM password_setup_tokens WHERE token_hash = '{$tokHash}'");

        // Ensure fixture tenant & user
        $pdo->exec("INSERT INTO tenants (name, slug, subdomain, is_active, subscription_status, created_at, updated_at)
                    VALUES ('MP Suite Store', 'mp-suite-store', 'mp-suite-store', true, 'active', NOW(), NOW())
                    ON CONFLICT (slug) DO NOTHING");
        $tenantId = (int) $pdo->query("SELECT id FROM tenants WHERE slug = 'mp-suite-store'")->fetchColumn();

        $pdo->exec("INSERT INTO users (name, email, password, tenant_id, is_active, created_at, updated_at)
                    VALUES ('MP Suite User', 'mp-suite@example.test', 'temp-hash', {$tenantId}, true, NOW(), NOW())
                    ON CONFLICT DO NOTHING");
        $userId = (int) $pdo->query("SELECT id FROM users WHERE LOWER(email) = 'mp-suite@example.test'")->fetchColumn();

        $pdo->prepare('INSERT INTO password_setup_tokens (tenant_id, user_id, email_lower, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, NOW() + INTERVAL \'1 hour\', NOW())')
            ->execute([$tenantId, $userId, 'mp-suite@example.test', $tokHash]);

        $conn = $this->dsnConfig();

        // 1. Duplicate Webhooks (2 parallel processes)
        $dupResults = $this->runParallel([
            "{$conn} \$s = \$pdo->query(\"INSERT INTO processed_webhook_events (gateway, provider_event_id, event_type, business_key, signature_verified, status, payload_sha256, attempt_count, created_at, updated_at) VALUES ('stripe', 'evt_mp_dup_1', 'invoice.paid', 'stripe:in_mp_dup:invoice_paid', true, 'processing', '{$sha}', 1, NOW(), NOW()) ON CONFLICT DO NOTHING RETURNING id\"); echo \$s->fetchColumn() !== false ? 'WON' : 'DUP';",
            "{$conn} \$s = \$pdo->query(\"INSERT INTO processed_webhook_events (gateway, provider_event_id, event_type, business_key, signature_verified, status, payload_sha256, attempt_count, created_at, updated_at) VALUES ('stripe', 'evt_mp_dup_2', 'invoice.payment_succeeded', 'stripe:in_mp_dup:invoice_paid', true, 'processing', '{$sha}', 1, NOW(), NOW()) ON CONFLICT DO NOTHING RETURNING id\"); echo \$s->fetchColumn() !== false ? 'WON' : 'DUP';",
        ]);
        $wins = count(array_filter($dupResults, static fn ($r) => $r['out'] === 'WON'));
        $this->assertSame(1, $wins, 'Exactly 1 webhook worker must claim the shared business_key.');

        // 2. Password Token Consumption (2 parallel processes)
        $tokResults = $this->runParallel([
            "{$conn} \$s = \$pdo->prepare(\"UPDATE password_setup_tokens SET used_at = NOW() WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()\"); \$s->execute(['{$tokHash}']); echo \$s->rowCount();",
            "{$conn} \$s = \$pdo->prepare(\"UPDATE password_setup_tokens SET used_at = NOW() WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()\"); \$s->execute(['{$tokHash}']); echo \$s->rowCount();",
        ]);
        $tokWins = array_sum(array_map(static fn ($r) => (int) $r['out'], $tokResults));
        $this->assertSame(1, $tokWins, 'Exactly 1 worker must consume the password setup token.');

        // 3. Invoice Sequence Concurrency (4 parallel processes)
        $seqResults = $this->runParallel(array_fill(0, 4, "{$conn} echo \$pdo->query(\"SELECT nextval('platform_invoice_number_seq')\")->fetchColumn();"));
        $seqVals = array_map(static fn ($r) => (int) $r['out'], $seqResults);
        $this->assertCount(4, array_unique($seqVals), 'All 4 parallel invoice sequence numbers must be unique.');

        // 4. Universal Lock Ordering (tenants -> advisory lock, no 40P01 deadlock)
        $lockResults = $this->runParallel([
            "{$conn} \$pdo->beginTransaction(); \$pdo->query('SELECT pg_advisory_xact_lock(749999)'); \$pdo->query('SELECT id FROM tenants WHERE id = {$tenantId} FOR UPDATE'); \$pdo->commit(); echo 'OK';",
            "{$conn} \$pdo->beginTransaction(); \$pdo->query('SELECT pg_advisory_xact_lock(749999)'); \$pdo->query('SELECT id FROM tenants WHERE id = {$tenantId} FOR UPDATE'); \$pdo->commit(); echo 'OK';",
        ]);
        foreach ($lockResults as $r) {
            $this->assertSame(0, $r['exit'], $r['err']);
            $this->assertSame('OK', $r['out']);
        }

        // Cleanup
        $pdo->exec("DELETE FROM processed_webhook_events WHERE provider_event_id IN ('evt_mp_dup_1', 'evt_mp_dup_2')");
        $pdo->exec("DELETE FROM password_setup_tokens WHERE token_hash = '{$tokHash}'");
        $pdo->exec("DELETE FROM users WHERE LOWER(email) = 'mp-suite@example.test'");
        $pdo->exec("DELETE FROM tenants WHERE slug = 'mp-suite-store'");
    }
}

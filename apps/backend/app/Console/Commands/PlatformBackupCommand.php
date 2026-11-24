<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Http\Controllers\Api\SuperAdmin\ErrorLogController;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Symfony\Component\Process\ExecutableFinder;
use Throwable;

class PlatformBackupCommand extends Command
{
    protected $signature = 'platform:backup {--connection= : Database connection name to back up}';

    protected $description = 'Create a timestamped database backup in storage/app/private/backups';

    public function handle(): int
    {
        $connectionName = (string) ($this->option('connection') ?: config('database.default'));
        $connectionConfig = config("database.connections.{$connectionName}");

        if (! is_array($connectionConfig)) {
            $this->error("Database connection [{$connectionName}] is not configured.");

            return self::FAILURE;
        }

        $driver = (string) ($connectionConfig['driver'] ?? '');
        $backupDir = storage_path('app/private/backups');

        File::ensureDirectoryExists($backupDir);
        $this->ensureBackupGitignore($backupDir);

        return match ($driver) {
            'pgsql' => $this->backupPostgres($connectionConfig, $backupDir),
            'sqlite' => $this->backupSqlite($connectionConfig, $backupDir),
            default => $this->failUnsupportedDriver($driver),
        };
    }

    /**
     * @param  array<string, mixed>  $config
     */
    private function backupPostgres(array $config, string $backupDir): int
    {
        $pgDumpBinary = (new ExecutableFinder)->find('pg_dump');

        if ($pgDumpBinary === null) {
            $this->error('pg_dump binary was not found on PATH. Install postgresql-client to create PostgreSQL backups.');

            return self::FAILURE;
        }

        $database = (string) ($config['database'] ?? '');
        if ($database === '') {
            $this->error('PostgreSQL database name is not configured.');

            return self::FAILURE;
        }

        $host = (string) ($config['host'] ?? '127.0.0.1');
        $port = (string) ($config['port'] ?? '5432');
        $username = (string) ($config['username'] ?? 'postgres');
        $password = (string) ($config['password'] ?? '');

        $filename = sprintf(
            'backup_pgsql_%s_%s.sql',
            now()->format('Y-m-d_H-i-s'),
            Str::lower(Str::random(6))
        );
        $tempPath = $backupDir.DIRECTORY_SEPARATOR.$filename.'.tmp';
        $finalPath = $backupDir.DIRECTORY_SEPARATOR.$filename;

        try {
            $result = Process::env([
                'PGPASSWORD' => $password,
            ])->timeout(300)->run([
                $pgDumpBinary,
                '--host='.$host,
                '--port='.$port,
                '--username='.$username,
                '--no-password',
                '--format=plain',
                '--file='.$tempPath,
                $database,
            ]);

            if ($result->failed()) {
                if (is_file($tempPath)) {
                    @unlink($tempPath);
                }

                $diagnostic = trim($result->errorOutput() ?: $result->output());
                $this->error(
                    $diagnostic !== ''
                        ? ErrorLogController::redactSecrets($diagnostic)
                        : 'pg_dump failed with exit code '.$result->exitCode()
                );

                return self::FAILURE;
            }

            if (! is_file($tempPath)) {
                $stdout = $result->output();
                if ($stdout !== '') {
                    file_put_contents($tempPath, $stdout);
                }
            }

            if (! is_file($tempPath) || ! @rename($tempPath, $finalPath)) {
                if (is_file($tempPath)) {
                    @unlink($tempPath);
                }
                $this->error('PostgreSQL backup completed without producing an output file.');

                return self::FAILURE;
            }

            $this->info("Backup created: {$filename}");

            return self::SUCCESS;
        } catch (Throwable $exception) {
            if (is_file($tempPath)) {
                @unlink($tempPath);
            }

            $this->error('Backup failed: '.ErrorLogController::redactSecrets($exception->getMessage()));

            return self::FAILURE;
        }
    }

    /**
     * @param  array<string, mixed>  $config
     */
    private function backupSqlite(array $config, string $backupDir): int
    {
        $sourcePath = (string) ($config['database'] ?? '');

        if ($sourcePath === '' || $sourcePath === ':memory:' || ! is_file($sourcePath) || ! is_readable($sourcePath)) {
            $this->error('SQLite database file is missing, unreadable, or in-memory.');

            return self::FAILURE;
        }

        $filename = sprintf(
            'backup_sqlite_%s_%s.sqlite',
            now()->format('Y-m-d_H-i-s'),
            Str::lower(Str::random(6))
        );
        $tempPath = $backupDir.DIRECTORY_SEPARATOR.$filename.'.tmp';
        $finalPath = $backupDir.DIRECTORY_SEPARATOR.$filename;

        if (! @copy($sourcePath, $tempPath) || ! @rename($tempPath, $finalPath)) {
            if (is_file($tempPath)) {
                @unlink($tempPath);
            }

            $this->error('Failed to copy SQLite database file atomically.');

            return self::FAILURE;
        }

        $this->info("Backup created: {$filename}");

        return self::SUCCESS;
    }

    private function failUnsupportedDriver(string $driver): int
    {
        $this->error("Unsupported database driver [{$driver}] for platform:backup.");

        return self::FAILURE;
    }

    private function ensureBackupGitignore(string $backupDir): void
    {
        $gitignorePath = $backupDir.DIRECTORY_SEPARATOR.'.gitignore';
        if (! is_file($gitignorePath)) {
            @file_put_contents($gitignorePath, "*\n!.gitignore\n");
        }
    }
}

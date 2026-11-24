<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SystemHealthController extends Controller
{
    public function index(): JsonResponse
    {
        [$dbStatus, $dbLatencyMs] = $this->measureDatabase();
        [$pendingJobs, $failedJobsCount] = $this->readQueueCounts($dbStatus === 'connected');
        [$schedulerLastHeartbeat, $schedulerHealthy] = $this->readSchedulerHealth();
        [$memoryUsedMb, $memoryLimitMb, $ramFormatted] = $this->readMemoryStats();
        [$diskFreeGb, $diskTotalGb, $diskSpace] = $this->readDiskStats();

        return response()->json([
            'database' => $dbStatus,
            'db_latency_ms' => $dbLatencyMs,
            'queue_connection' => (string) config('queue.default', 'sync'),
            'pending_jobs' => $pendingJobs,
            'failed_jobs_count' => $failedJobsCount,
            'scheduler_last_heartbeat' => $schedulerLastHeartbeat,
            'scheduler_healthy' => $schedulerHealthy,
            'cpu' => $this->readCpuLoad(),
            'ram' => $ramFormatted,
            'memory_used_mb' => $memoryUsedMb,
            'memory_limit_mb' => $memoryLimitMb,
            'disk_space' => $diskSpace,
            'disk_free_gb' => $diskFreeGb,
            'disk_total_gb' => $diskTotalGb,
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'last_backup' => $this->readLastBackupTimestamp(),
        ]);
    }

    /**
     * @return array{0: string, 1: ?float}
     */
    private function measureDatabase(): array
    {
        try {
            $startedAt = microtime(true);
            DB::select('SELECT 1');
            $latencyMs = round((microtime(true) - $startedAt) * 1000, 2);

            return ['connected', $latencyMs];
        } catch (Throwable) {
            return ['disconnected', null];
        }
    }

    /**
     * @return array{0: int, 1: int}
     */
    private function readQueueCounts(bool $dbConnected): array
    {
        if (! $dbConnected) {
            return [0, 0];
        }

        $pendingJobs = 0;
        $failedJobsCount = 0;

        try {
            if (Schema::hasTable('jobs')) {
                $pendingJobs = DB::table('jobs')->count();
            }

            if (Schema::hasTable('failed_jobs')) {
                $failedJobsCount = DB::table('failed_jobs')->count();
            }
        } catch (Throwable) {
            return [0, 0];
        }

        return [$pendingJobs, $failedJobsCount];
    }

    /**
     * @return array{0: ?string, 1: bool}
     */
    private function readSchedulerHealth(): array
    {
        $rawHeartbeat = Cache::get('platform:scheduler_heartbeat');

        if ($rawHeartbeat === null || $rawHeartbeat === '') {
            return [null, false];
        }

        try {
            $heartbeatAt = Carbon::parse($rawHeartbeat);
            $isHealthy = $heartbeatAt->greaterThanOrEqualTo(now()->subMinutes(5));

            return [$heartbeatAt->toIso8601String(), $isHealthy];
        } catch (Throwable) {
            return [is_string($rawHeartbeat) ? $rawHeartbeat : null, false];
        }
    }

    /**
     * @return array{0: float, 1: float, 2: string}
     */
    private function readMemoryStats(): array
    {
        $memoryUsedMb = round(memory_get_usage(true) / (1024 * 1024), 2);
        $memoryLimitMb = $this->parseIniSizeToMb((string) ini_get('memory_limit'));

        if ($memoryLimitMb > 0.0) {
            $percentage = min(100, (int) round(($memoryUsedMb / $memoryLimitMb) * 100));

            return [$memoryUsedMb, $memoryLimitMb, $percentage.'%'];
        }

        return [$memoryUsedMb, 0.0, $memoryUsedMb.' MB / Unlimited'];
    }

    private function parseIniSizeToMb(string $rawLimit): float
    {
        $trimmed = trim($rawLimit);

        if ($trimmed === '' || $trimmed === '-1') {
            return 0.0;
        }

        $unit = strtolower(substr($trimmed, -1));
        $numericValue = (float) $trimmed;

        $bytes = match ($unit) {
            'g' => $numericValue * 1024 * 1024 * 1024,
            'm' => $numericValue * 1024 * 1024,
            'k' => $numericValue * 1024,
            default => $numericValue,
        };

        return round($bytes / (1024 * 1024), 2);
    }

    private function readCpuLoad(): string
    {
        $loadAverage = null;

        if (function_exists('sys_getloadavg')) {
            $loaded = @sys_getloadavg();
            if (is_array($loaded) && isset($loaded[0]) && is_numeric($loaded[0])) {
                $loadAverage = (float) $loaded[0];
            }
        }

        if ($loadAverage === null && is_readable('/proc/loadavg')) {
            $contents = @file_get_contents('/proc/loadavg');
            if ($contents !== false) {
                $parts = preg_split('/\s+/', trim($contents));
                if (is_array($parts) && isset($parts[0]) && is_numeric($parts[0])) {
                    $loadAverage = (float) $parts[0];
                }
            }
        }

        if ($loadAverage === null) {
            return 'N/A';
        }

        $cpuCores = $this->readCpuCoreCount();
        $percentage = min(100, max(0, (int) round(($loadAverage / $cpuCores) * 100)));

        return $percentage.'%';
    }

    private function readCpuCoreCount(): int
    {
        if (is_readable('/proc/cpuinfo')) {
            $cpuInfo = @file_get_contents('/proc/cpuinfo');
            if ($cpuInfo !== false) {
                $matches = [];
                preg_match_all('/^processor\s*:/m', $cpuInfo, $matches);
                $count = count($matches[0] ?? []);
                if ($count > 0) {
                    return $count;
                }
            }
        }

        return 1;
    }

    /**
     * @return array{0: float, 1: float, 2: string}
     */
    private function readDiskStats(): array
    {
        $path = base_path();
        $freeBytes = @disk_free_space($path);
        $totalBytes = @disk_total_space($path);

        if (! is_numeric($freeBytes) || ! is_numeric($totalBytes) || $totalBytes <= 0) {
            return [0.0, 0.0, 'N/A'];
        }

        $diskFreeGb = round(((float) $freeBytes) / (1024 ** 3), 2);
        $diskTotalGb = round(((float) $totalBytes) / (1024 ** 3), 2);
        $usedPercentage = min(100, max(0, (int) round((((float) $totalBytes - (float) $freeBytes) / (float) $totalBytes) * 100)));

        return [$diskFreeGb, $diskTotalGb, $usedPercentage.'%'];
    }

    private function readLastBackupTimestamp(): ?string
    {
        $backupDirectory = storage_path('app/private/backups');

        if (! is_dir($backupDirectory)) {
            return null;
        }

        $latestTimestamp = null;
        $entries = @scandir($backupDirectory);

        if (! is_array($entries)) {
            return null;
        }

        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..' || str_starts_with($entry, '.') || str_ends_with($entry, '.tmp')) {
                continue;
            }

            $fullPath = $backupDirectory.DIRECTORY_SEPARATOR.$entry;
            if (! is_file($fullPath)) {
                continue;
            }

            $modifiedAt = @filemtime($fullPath);
            if ($modifiedAt !== false && ($latestTimestamp === null || $modifiedAt > $latestTimestamp)) {
                $latestTimestamp = $modifiedAt;
            }
        }

        if ($latestTimestamp === null) {
            return null;
        }

        return Carbon::createFromTimestamp($latestTimestamp)->toIso8601String();
    }
}

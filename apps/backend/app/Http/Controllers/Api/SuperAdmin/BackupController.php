<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class BackupController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json($this->listBackupRecords());
    }

    public function store(Request $request): JsonResponse
    {
        $exitCode = Artisan::call('platform:backup');
        $output = trim(Artisan::output());

        if ($exitCode !== 0) {
            return response()->json([
                'message' => 'Failed to create platform backup.',
                'detail' => $output,
            ], 500);
        }

        $createdFilename = null;
        if (preg_match('/Backup created:\s*([A-Za-z0-9._-]+)/', $output, $matches) === 1) {
            $createdFilename = $matches[1];
        }

        $records = $this->listBackupRecords();
        $record = null;

        if ($createdFilename !== null) {
            foreach ($records as $item) {
                if ($item['filename'] === $createdFilename) {
                    $record = $item;
                    break;
                }
            }
        }

        $record ??= $records[0] ?? null;

        if ($record === null) {
            return response()->json([
                'message' => 'Backup command succeeded, but no backup file was found.',
            ], 500);
        }

        $this->auditLogService->record(
            action: 'backup.created',
            actor: $request->user(),
            targetType: 'backup',
            targetId: $record['filename'],
            tenantId: null,
            metadata: [
                'filename' => $record['filename'],
                'size_bytes' => $record['size_bytes'],
                'driver' => $record['driver'],
            ],
            request: $request,
        );

        return response()->json($record, 201);
    }

    public function download(Request $request, string $filename): BinaryFileResponse|JsonResponse
    {
        $decoded = rawurldecode($filename);

        if (! $this->isSafeFilename($filename) || ! $this->isSafeFilename($decoded)) {
            return response()->json([
                'message' => 'Invalid backup filename.',
            ], 400);
        }

        $safeName = basename($decoded);
        $backupDir = storage_path('app/private/backups');
        $realBackupDir = realpath($backupDir);

        if ($realBackupDir === false) {
            return response()->json([
                'message' => 'Backup file not found.',
            ], 404);
        }

        $realFile = realpath($realBackupDir.DIRECTORY_SEPARATOR.$safeName);

        if (
            $realFile === false
            || ! is_file($realFile)
            || ! str_starts_with($realFile, $realBackupDir.DIRECTORY_SEPARATOR)
        ) {
            return response()->json([
                'message' => 'Backup file not found.',
            ], 404);
        }

        $this->auditLogService->record(
            action: 'backup.downloaded',
            actor: $request->user(),
            targetType: 'backup',
            targetId: $safeName,
            tenantId: null,
            metadata: [
                'filename' => $safeName,
                'size_bytes' => filesize($realFile) ?: 0,
            ],
            request: $request,
        );

        return response()->download($realFile, $safeName);
    }

    private function isSafeFilename(string $filename): bool
    {
        if ($filename === '' || str_starts_with($filename, '.')) {
            return false;
        }

        if (
            str_contains($filename, '..')
            || str_contains($filename, '/')
            || str_contains($filename, '\\')
            || str_contains($filename, "\0")
        ) {
            return false;
        }

        if (basename($filename) !== $filename) {
            return false;
        }

        return preg_match('/^[A-Za-z0-9._-]+$/', $filename) === 1;
    }

    /**
     * @return array<int, array{filename: string, size_bytes: int, size_human: string, driver: string, created_at: string, download_url: string}>
     */
    private function listBackupRecords(): array
    {
        $backupDir = storage_path('app/private/backups');

        if (! is_dir($backupDir)) {
            return [];
        }

        $entries = @scandir($backupDir);
        if (! is_array($entries)) {
            return [];
        }

        $items = [];

        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..' || str_starts_with($entry, '.') || str_ends_with($entry, '.tmp')) {
                continue;
            }

            $fullPath = $backupDir.DIRECTORY_SEPARATOR.$entry;
            if (! is_file($fullPath)) {
                continue;
            }

            $mtime = @filemtime($fullPath) ?: 0;
            $sizeBytes = @filesize($fullPath) ?: 0;

            $items[] = [
                'filename' => $entry,
                'size_bytes' => (int) $sizeBytes,
                'size_human' => $this->formatBytes((int) $sizeBytes),
                'driver' => $this->detectDriver($entry),
                'created_at' => Carbon::createFromTimestamp($mtime)->toIso8601String(),
                'download_url' => route('super-admin.backups.download', ['filename' => $entry]),
                '_mtime' => $mtime,
            ];
        }

        usort($items, function (array $first, array $second): int {
            $mtimeCompare = $second['_mtime'] <=> $first['_mtime'];
            if ($mtimeCompare !== 0) {
                return $mtimeCompare;
            }

            return strcmp($second['filename'], $first['filename']);
        });

        return array_map(static function (array $item): array {
            unset($item['_mtime']);

            return $item;
        }, $items);
    }

    private function detectDriver(string $filename): string
    {
        if (str_contains($filename, 'pgsql') || str_ends_with($filename, '.sql') || str_ends_with($filename, '.dump')) {
            return 'pgsql';
        }

        if (str_contains($filename, 'sqlite') || str_ends_with($filename, '.sqlite') || str_ends_with($filename, '.db')) {
            return 'sqlite';
        }

        return 'unknown';
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes < 1024) {
            return $bytes.' B';
        }

        $units = ['KB', 'MB', 'GB', 'TB'];
        $value = (float) $bytes;

        foreach ($units as $unit) {
            $value /= 1024;
            if ($value < 1024 || $unit === 'TB') {
                return round($value, 2).' '.$unit;
            }
        }

        return $bytes.' B';
    }
}

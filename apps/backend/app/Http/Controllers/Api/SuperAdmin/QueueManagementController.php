<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Throwable;

class QueueManagementController extends Controller
{
    private const MAX_TEXT_LENGTH = 2000;

    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(): JsonResponse
    {
        if (! Schema::hasTable('failed_jobs')) {
            return response()->json([]);
        }

        $rows = DB::table('failed_jobs')
            ->orderByDesc('failed_at')
            ->orderByDesc('id')
            ->get();

        $records = $rows->map(function (object $row): array {
            $payload = Str::limit(
                ErrorLogController::redactSecrets((string) ($row->payload ?? '')),
                self::MAX_TEXT_LENGTH
            );
            $exception = Str::limit(
                ErrorLogController::redactSecrets((string) ($row->exception ?? '')),
                self::MAX_TEXT_LENGTH
            );

            return [
                'id' => (int) $row->id,
                'uuid' => (string) ($row->uuid ?? $row->id),
                'connection' => (string) $row->connection,
                'queue' => (string) $row->queue,
                'payload' => $payload,
                'exception' => $exception,
                'failed_at' => $this->formatFailedAt($row->failed_at ?? null),
            ];
        })->values()->all();

        return response()->json($records);
    }

    public function retry(Request $request, string $id): JsonResponse
    {
        if (! Schema::hasTable('failed_jobs')) {
            return response()->json(['message' => 'Failed job not found.'], 404);
        }

        $query = DB::table('failed_jobs');
        if (ctype_digit($id)) {
            $query->where('id', (int) $id)->orWhere('uuid', $id);
        } else {
            $query->where('uuid', $id);
        }

        $failedJob = $query->first();
        if ($failedJob === null) {
            return response()->json(['message' => 'Failed job not found.'], 404);
        }

        $uuidOrId = ! empty($failedJob->uuid) ? (string) $failedJob->uuid : (string) $failedJob->id;

        Artisan::call('queue:retry', ['id' => [$uuidOrId]]);

        $this->auditLogService->record(
            action: 'queue.failed_job_retried',
            actor: $request->user(),
            targetType: 'failed_job',
            targetId: $uuidOrId,
            tenantId: null,
            metadata: [
                'failed_job_id' => (int) $failedJob->id,
                'uuid' => $uuidOrId,
                'connection' => (string) $failedJob->connection,
                'queue' => (string) $failedJob->queue,
            ],
            request: $request,
        );

        return response()->json([
            'message' => 'Failed job queued for retry.',
        ]);
    }

    public function retryAll(Request $request): JsonResponse
    {
        $count = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;

        Artisan::call('queue:retry', ['id' => ['all']]);

        $this->auditLogService->record(
            action: 'queue.failed_jobs_retried_all',
            actor: $request->user(),
            targetType: 'failed_job',
            targetId: 'all',
            tenantId: null,
            metadata: [
                'retried_count' => $count,
            ],
            request: $request,
        );

        return response()->json([
            'message' => 'All failed jobs queued for retry.',
        ]);
    }

    public function flush(Request $request): JsonResponse
    {
        $count = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;

        Artisan::call('queue:flush');

        $this->auditLogService->record(
            action: 'queue.failed_jobs_flushed',
            actor: $request->user(),
            targetType: 'failed_job',
            targetId: 'all',
            tenantId: null,
            metadata: [
                'flushed_count' => $count,
            ],
            request: $request,
        );

        return response()->json([
            'message' => 'All failed jobs flushed.',
        ]);
    }

    private function formatFailedAt(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        try {
            return Carbon::parse($value)->toIso8601String();
        } catch (Throwable) {
            return (string) $value;
        }
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Enums\FeedbackAuthorType;
use App\Enums\FeedbackEffort;
use App\Enums\FeedbackImpactArea;
use App\Enums\FeedbackPriority;
use App\Enums\FeedbackSeverity;
use App\Enums\FeedbackStatus;
use App\Enums\FeedbackType;
use App\Enums\FeedbackUpdateVisibility;
use App\Enums\FeedbackVisibility;
use App\Enums\FeedbackWebhookStatus;
use App\Http\Resources\TenantFeedbackResource;
use App\Jobs\DispatchFeedbackToOrcaJob;
use App\Models\CustomerFeedback;
use App\Models\FeedbackAttachment;
use App\Models\FeedbackUpdate;
use App\Models\FeedbackVote;
use App\Services\AuditLogService;
use App\Services\Feedback\FeedbackAttachmentService;
use App\Services\Feedback\FeedbackContextSanitizer;
use App\Services\Feedback\FeedbackNotificationService;
use App\Services\Feedback\FeedbackPriorityCalculator;
use App\Services\Feedback\FeedbackTransitionException;
use App\Services\Feedback\FeedbackTransitionService;
use App\Services\Feedback\FeedbackValidators;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FeedbackController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly FeedbackTransitionService $transitionService,
        private readonly FeedbackPriorityCalculator $priorityCalculator,
        private readonly FeedbackNotificationService $notificationService,
        private readonly FeedbackContextSanitizer $contextSanitizer,
        private readonly FeedbackAttachmentService $attachmentService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $isSuperAdminRoute = $request->is('api/super-admin/*');

        if ($isSuperAdminRoute) {
            return $this->superAdminIndex($request);
        }

        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $tenantId = $this->resolveAuthenticatedTenantId($request);
        if (! $tenantId) {
            return response()->json([]);
        }

        $query = CustomerFeedback::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->with(['tenant:id,name', 'user:id,name', 'publicUpdates', 'attachments', 'duplicateOf:id,tenant_id,title,status,visibility']);

        if ($request->filled('status')) {
            $query->where('status', $this->normalizeStatusFilter((string) $request->query('status')));
        }

        if ($request->filled('type')) {
            $query->where('type', $this->normalizeTypeFilter((string) $request->query('type')));
        }

        $items = $query->orderByDesc('id')->get();
        $votedIds = $this->resolveVotedIds($user->id, $items->pluck('id')->all());

        $payload = $items->map(static function (CustomerFeedback $item) use ($votedIds, $request): array {
            $item->setAttribute('has_voted', isset($votedIds[(int) $item->id]));

            return (new TenantFeedbackResource($item))->toArray($request);
        })->values()->all();

        return response()->json($payload);
    }

    private function superAdminIndex(Request $request): JsonResponse
    {
        $query = CustomerFeedback::withoutGlobalScopes()
            ->with(['tenant:id,name,slug', 'user:id,name,email', 'attachments', 'duplicateOf:id,title,status,visibility'])
            ->withCount(['allUpdates', 'attachments']);

        if ($request->filled('status')) {
            $query->where('status', $this->normalizeStatusFilter((string) $request->query('status')));
        }

        if ($request->filled('type')) {
            $query->where('type', $this->normalizeTypeFilter((string) $request->query('type')));
        }

        if ($request->filled('priority')) {
            $query->where('priority', (string) $request->query('priority'));
        }

        if ($request->filled('severity')) {
            $query->where('severity', (string) $request->query('severity'));
        }

        if ($request->filled('impact_area')) {
            $query->where('impact_area', (string) $request->query('impact_area'));
        }

        if ($request->filled('visibility')) {
            $query->where('visibility', (string) $request->query('visibility'));
        }

        if ($request->filled('webhook_status')) {
            $query->where('webhook_status', (string) $request->query('webhook_status'));
        }

        if ($request->filled('tenant_id')) {
            $query->where('tenant_id', $request->integer('tenant_id'));
        }

        if ($request->filled('q')) {
            $term = mb_substr(trim((string) $request->query('q')), 0, 100);
            if ($term !== '') {
                $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term);
                $operator = DB::getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
                $query->where(static function ($sub) use ($escaped, $operator): void {
                    $sub->where('title', $operator, "%{$escaped}%")
                        ->orWhere('description', $operator, "%{$escaped}%");
                });
            }
        }

        $sort = (string) $request->query('sort', 'priority_score');
        match ($sort) {
            'newest' => $query->orderByDesc('created_at')->orderByDesc('id'),
            'tenants' => $query->orderByDesc('unique_tenants_count')->orderByDesc('priority_score')->orderByDesc('id'),
            'votes' => $query->orderByDesc('votes_count')->orderByDesc('priority_score')->orderByDesc('id'),
            default => $query->orderByDesc('priority_score')->orderByDesc('unique_tenants_count')->orderByDesc('id'),
        };

        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        // Derive tenant_id strictly from authenticated user (or verified impersonation session).
        $tenantId = $this->resolveAuthenticatedTenantId($request);
        if (! $tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to submit feedback.',
                'code' => 'TENANT_CONTEXT_REQUIRED',
            ], 422);
        }

        $validated = $request->validate([
            'type' => ['required', 'string', 'in:'.implode(',', FeedbackType::acceptedInputValues())],
            'title' => ['required', 'string', 'max:160'],
            'description' => ['required', 'string', 'max:5000'],
            'impact_area' => ['nullable', 'string', 'in:'.implode(',', FeedbackImpactArea::values())],
            'severity' => ['nullable', 'string', 'in:'.implode(',', FeedbackSeverity::values())],
            'context_json' => ['nullable'],
            'attachments' => ['nullable', 'array', 'max:'.FeedbackAttachmentService::MAX_FILES],
            'attachments.*' => ['file', 'max:5120'],
        ]);

        try {
            $sanitizedContext = $this->contextSanitizer->sanitize($request->input('context_json'));
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => 'INVALID_CONTEXT_JSON',
            ], 422);
        }

        $uploadedFiles = $request->file('attachments', []);
        if (! is_array($uploadedFiles)) {
            $uploadedFiles = $uploadedFiles !== null ? [$uploadedFiles] : [];
        }
        $uploadedFiles = array_values(array_filter($uploadedFiles));

        try {
            $storedFiles = $this->attachmentService->storeFiles($uploadedFiles, $user);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => 'INVALID_ATTACHMENT',
            ], 422);
        }

        $normalizedType = FeedbackType::normalizeLegacy((string) $validated['type']);
        $severity = $normalizedType === FeedbackType::BUG
            ? ($validated['severity'] ?? null)
            : null;
        $priorityScore = $this->priorityCalculator->format($severity, 1, null, $normalizedType);

        $webhookConfigured = DispatchFeedbackToOrcaJob::resolveWebhookUrl() !== null;

        try {
            $feedback = DB::transaction(function () use (
                $tenantId,
                $user,
                $normalizedType,
                $validated,
                $severity,
                $priorityScore,
                $sanitizedContext,
                $storedFiles,
                $webhookConfigured,
            ): CustomerFeedback {
                $created = CustomerFeedback::withoutGlobalScopes()->create([
                    'tenant_id' => $tenantId,
                    'user_id' => $user->id,
                    'type' => $normalizedType->value,
                    'title' => trim((string) $validated['title']),
                    'description' => trim((string) $validated['description']),
                    'status' => FeedbackStatus::PENDING->value,
                    'visibility' => FeedbackVisibility::PRIVATE->value,
                    'impact_area' => $validated['impact_area'] ?? FeedbackImpactArea::OTHER->value,
                    'severity' => $severity,
                    'priority' => FeedbackPriority::MEDIUM->value,
                    'effort' => null,
                    'priority_score' => $priorityScore,
                    'context_json' => $sanitizedContext,
                    'votes_count' => 0,
                    'unique_tenants_count' => 0,
                    'webhook_status' => $webhookConfigured
                        ? FeedbackWebhookStatus::PENDING->value
                        : FeedbackWebhookStatus::SKIPPED->value,
                    'webhook_attempts' => 0,
                ]);

                if ($storedFiles !== []) {
                    $this->attachmentService->persistRecords($created, $storedFiles);
                }

                return $created;
            });
        } catch (\Throwable $e) {
            $this->attachmentService->cleanupStoredFiles($storedFiles);
            throw $e;
        }

        if ($webhookConfigured) {
            DispatchFeedbackToOrcaJob::dispatch(
                $feedback->id,
                'feedback.created',
                'fb-'.Str::uuid()->toString(),
            )->afterCommit();
        }

        $this->auditLogService->record(
            action: 'feedback.created',
            actor: $user,
            targetType: 'customer_feedback',
            targetId: $feedback->id,
            tenantId: $tenantId,
            metadata: [
                'type' => $feedback->type,
                'impact_area' => $feedback->impact_area,
                'severity' => $feedback->severity,
                'attachments_count' => count($storedFiles),
            ],
            request: $request,
        );

        $fresh = $feedback->fresh(['tenant:id,name', 'user:id,name', 'publicUpdates', 'attachments', 'duplicateOf:id,tenant_id,title,status,visibility']);

        return response()->json(
            (new TenantFeedbackResource($fresh ?? $feedback))->toArray($request),
            201,
        );
    }

    public function downloadAttachment(Request $request, int $id, int $attId): StreamedResponse|JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->find($id);
        if (! $feedback || ! Gate::forUser($user)->allows('downloadAttachment', $feedback)) {
            return response()->json(['message' => 'Attachment not found.'], 404);
        }

        $attachment = FeedbackAttachment::query()
            ->where('feedback_id', $feedback->id)
            ->find($attId);

        if (! $attachment) {
            return response()->json(['message' => 'Attachment not found.'], 404);
        }

        return $this->attachmentService->serveDownload($attachment);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $isSuperAdminRoute = $request->is('api/super-admin/*');

        if ($isSuperAdminRoute) {
            $feedback = CustomerFeedback::withoutGlobalScopes()
                ->with(['tenant:id,name,slug', 'user:id,name,email', 'allUpdates.author:id,name', 'attachments', 'duplicateOf:id,title,status,visibility', 'webhookEvents'])
                ->findOrFail($id);

            return response()->json($feedback);
        }

        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()
            ->with(['tenant:id,name', 'user:id,name', 'publicUpdates', 'attachments', 'duplicateOf:id,tenant_id,title,status,visibility'])
            ->find($id);

        if (! $feedback || ! Gate::forUser($user)->allows('view', $feedback)) {
            return response()->json(['message' => 'Feedback not found.'], 404);
        }

        $voted = FeedbackVote::query()
            ->where('feedback_id', $feedback->id)
            ->where('user_id', $user->id)
            ->exists();
        $feedback->setAttribute('has_voted', $voted);

        return response()->json((new TenantFeedbackResource($feedback))->toArray($request));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);

        $validated = $request->validate([
            'status' => ['sometimes', 'string', 'in:'.implode(',', array_merge(FeedbackStatus::values(), ['reviewed', 'completed']))],
            'priority' => ['sometimes', 'string', 'in:'.implode(',', FeedbackPriority::values())],
            'effort' => ['sometimes', 'nullable', 'string', 'in:'.implode(',', FeedbackEffort::values())],
            'severity' => ['sometimes', 'nullable', 'string', 'in:'.implode(',', FeedbackSeverity::values())],
            'visibility' => ['sometimes', 'string', 'in:private,public'],
            'duplicate_of_id' => ['sometimes', 'nullable', 'integer'],
            'public_resolution_note' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'external_ref' => ['sometimes', 'nullable', FeedbackValidators::externalRefRule()],
            'admin_reply' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        $previousVisibility = '';
        $statusChanged = false;
        $reopened = false;
        $statusFrom = null;
        $statusTo = null;
        $createdReplyUpdate = null;

        try {
            $fresh = DB::transaction(function () use (
                $id,
                $user,
                $validated,
                &$previousVisibility,
                &$statusChanged,
                &$reopened,
                &$statusFrom,
                &$statusTo,
                &$createdReplyUpdate,
            ): CustomerFeedback {
                /** @var CustomerFeedback $locked */
                $locked = CustomerFeedback::withoutGlobalScopes()
                    ->whereKey($id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $previousVisibility = (string) $locked->visibility;

                if (array_key_exists('status', $validated)) {
                    $targetStatus = FeedbackStatus::normalizeLegacy((string) $validated['status']);
                    $duplicateOfId = array_key_exists('duplicate_of_id', $validated)
                        ? ($validated['duplicate_of_id'] !== null ? (int) $validated['duplicate_of_id'] : null)
                        : ($locked->duplicate_of_id !== null ? (int) $locked->duplicate_of_id : null);

                    $result = $this->transitionService->transition(
                        feedbackId: $locked->id,
                        toStatus: $targetStatus,
                        actorRole: FeedbackTransitionService::ACTOR_SUPER_ADMIN,
                        duplicateOfId: $duplicateOfId,
                    );

                    $locked = $result['feedback'];
                    $statusChanged = $result['changed'];
                    $reopened = $result['reopened'];
                    $statusFrom = $result['from'];
                    $statusTo = $result['to'];
                }

                $updates = [];

                if (array_key_exists('priority', $validated)) {
                    $updates['priority'] = $validated['priority'];
                }
                if (array_key_exists('effort', $validated)) {
                    $updates['effort'] = $validated['effort'];
                }
                if (array_key_exists('severity', $validated)) {
                    $updates['severity'] = $locked->type === FeedbackType::BUG->value
                        ? $validated['severity']
                        : null;
                }
                if (array_key_exists('visibility', $validated)) {
                    $updates['visibility'] = $validated['visibility'];
                }
                if (array_key_exists('public_resolution_note', $validated)) {
                    $updates['public_resolution_note'] = $validated['public_resolution_note'];
                }
                if (array_key_exists('external_ref', $validated)) {
                    $updates['external_ref'] = $validated['external_ref'] !== null
                        ? trim((string) $validated['external_ref'])
                        : null;
                }

                // Legacy admin_reply support: mirror into feedback_updates (public) as single source of truth.
                if (array_key_exists('admin_reply', $validated)) {
                    $replyText = $validated['admin_reply'] !== null ? trim((string) $validated['admin_reply']) : '';
                    $updates['admin_reply'] = $replyText !== '' ? $replyText : null;
                    $updates['replied_at'] = $replyText !== '' ? now() : null;

                    if ($replyText !== '') {
                        $createdReplyUpdate = FeedbackUpdate::create([
                            'feedback_id' => $locked->id,
                            'author_id' => $user->id,
                            'author_type' => FeedbackAuthorType::STAFF->value,
                            'visibility' => FeedbackUpdateVisibility::PUBLIC->value,
                            'body' => $replyText,
                            'status_from' => $statusChanged ? $statusFrom?->value : null,
                            'status_to' => $statusChanged ? $statusTo?->value : null,
                        ]);
                    }
                }

                if (
                    array_key_exists('severity', $updates)
                    || array_key_exists('effort', $updates)
                ) {
                    $nextSeverity = array_key_exists('severity', $updates) ? $updates['severity'] : $locked->severity;
                    $nextEffort = array_key_exists('effort', $updates) ? $updates['effort'] : $locked->effort;
                    $updates['priority_score'] = $this->priorityCalculator->format(
                        severity: $nextSeverity,
                        uniqueTenantsCount: (int) ($locked->unique_tenants_count ?? 0),
                        effort: $nextEffort,
                        type: (string) $locked->type,
                    );
                }

                if ($updates !== []) {
                    $locked->update($updates);
                }

                return $locked->fresh([
                    'tenant:id,name,slug',
                    'user:id,name,email',
                    'allUpdates.author:id,name',
                    'attachments',
                    'duplicateOf:id,title,status,visibility',
                ]) ?? $locked;
            });
        } catch (FeedbackTransitionException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => $e->errorCode,
            ], $e->statusCode);
        }

        if (array_key_exists('visibility', $validated) && $validated['visibility'] !== $previousVisibility) {
            $this->auditLogService->record(
                action: 'feedback.visibility_changed',
                actor: $user,
                targetType: 'customer_feedback',
                targetId: $fresh->id,
                tenantId: $fresh->tenant_id,
                metadata: [
                    'from' => $previousVisibility,
                    'to' => $validated['visibility'],
                ],
                request: $request,
            );
        }

        $this->auditLogService->record(
            action: 'feedback.updated',
            actor: $user,
            targetType: 'customer_feedback',
            targetId: $fresh->id,
            tenantId: $fresh->tenant_id,
            metadata: [
                'status' => $fresh->status,
                'priority' => $fresh->priority,
                'effort' => $fresh->effort,
                'severity' => $fresh->severity,
                'visibility' => $fresh->visibility,
                'has_reply' => $createdReplyUpdate !== null,
            ],
            request: $request,
        );

        if ($statusChanged && $statusFrom && $statusTo) {
            $this->notificationService->notifyStatusChanged($fresh, $statusFrom, $statusTo);
        }
        if ($createdReplyUpdate) {
            $this->notificationService->notifyPublicUpdate($fresh, $createdReplyUpdate);
        }
        if ($reopened) {
            if (DispatchFeedbackToOrcaJob::resolveWebhookUrl() !== null) {
                $fresh->update([
                    'webhook_status' => FeedbackWebhookStatus::PENDING->value,
                    'webhook_attempts' => 0,
                    'webhook_last_error' => null,
                ]);
                DispatchFeedbackToOrcaJob::dispatch(
                    $fresh->id,
                    'feedback.reopened',
                    'fb-'.Str::uuid()->toString(),
                )->afterCommit();
            } else {
                $fresh->update(['webhook_status' => FeedbackWebhookStatus::SKIPPED->value]);
            }
        }

        return response()->json($fresh);
    }

    public function resendWebhook(Request $request, int $id): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);

        $validated = $request->validate([
            'event_type' => ['nullable', 'string', 'in:'.implode(',', DispatchFeedbackToOrcaJob::ALLOWED_EVENTS)],
        ]);

        $eventType = (string) ($validated['event_type'] ?? 'feedback.escalated');
        $eventId = 'fb-'.Str::uuid()->toString();
        $webhookConfigured = DispatchFeedbackToOrcaJob::resolveWebhookUrl() !== null;

        if (! $webhookConfigured) {
            $feedback->update([
                'webhook_status' => FeedbackWebhookStatus::SKIPPED->value,
                'webhook_last_error' => null,
            ]);

            $this->auditLogService->record(
                action: 'feedback.webhook_resent',
                actor: $user,
                targetType: 'customer_feedback',
                targetId: $feedback->id,
                tenantId: $feedback->tenant_id,
                metadata: [
                    'event_type' => $eventType,
                    'event_id' => $eventId,
                    'result' => 'skipped_unconfigured',
                ],
                request: $request,
            );

            return response()->json([
                'feedback_id' => $feedback->id,
                'webhook_status' => FeedbackWebhookStatus::SKIPPED->value,
                'webhook_attempts' => (int) $feedback->webhook_attempts,
                'message' => 'Orca webhook URL is not configured; delivery skipped.',
            ], 200);
        }

        $feedback->update([
            'webhook_status' => FeedbackWebhookStatus::PENDING->value,
            'webhook_attempts' => 0,
            'webhook_last_error' => null,
        ]);

        DispatchFeedbackToOrcaJob::dispatch($feedback->id, $eventType, $eventId)->afterCommit();

        $this->auditLogService->record(
            action: 'feedback.webhook_resent',
            actor: $user,
            targetType: 'customer_feedback',
            targetId: $feedback->id,
            tenantId: $feedback->tenant_id,
            metadata: [
                'event_type' => $eventType,
                'event_id' => $eventId,
                'result' => 'queued',
            ],
            request: $request,
        );

        return response()->json([
            'feedback_id' => $feedback->id,
            'event_id' => $eventId,
            'event_type' => $eventType,
            'webhook_status' => FeedbackWebhookStatus::PENDING->value,
            'webhook_attempts' => (int) $feedback->webhook_attempts,
        ], 202);
    }

    public function storeUpdate(Request $request, int $id): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
            'visibility' => ['nullable', 'string', 'in:internal_note,public'],
        ]);

        $visibility = (string) ($validated['visibility'] ?? FeedbackUpdateVisibility::INTERNAL_NOTE->value);
        $body = trim((string) $validated['body']);

        $update = FeedbackUpdate::create([
            'feedback_id' => $feedback->id,
            'author_id' => $user->id,
            'author_type' => FeedbackAuthorType::STAFF->value,
            'visibility' => $visibility,
            'body' => $body,
            'status_from' => null,
            'status_to' => null,
        ]);

        if ($visibility === FeedbackUpdateVisibility::PUBLIC->value) {
            $feedback->update([
                'admin_reply' => $body,
                'replied_at' => now(),
            ]);

            $this->notificationService->notifyPublicUpdate($feedback, $update);
        }

        $this->auditLogService->record(
            action: 'feedback.updated',
            actor: $user,
            targetType: 'customer_feedback',
            targetId: $feedback->id,
            tenantId: $feedback->tenant_id,
            metadata: [
                'update_id' => $update->id,
                'update_visibility' => $visibility,
            ],
            request: $request,
        );

        return response()->json($update->load('author:id,name'), 201);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $feedback = CustomerFeedback::withoutGlobalScopes()->findOrFail($id);
        $snapshot = [
            'id' => $feedback->id,
            'tenant_id' => $feedback->tenant_id,
            'title' => $feedback->title,
        ];

        $feedback->delete();

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'feedback.deleted',
                actor: $request->user(),
                targetType: 'customer_feedback',
                targetId: $snapshot['id'],
                tenantId: $snapshot['tenant_id'],
                metadata: $snapshot,
                request: $request,
            );
        }

        return response()->json(null, 204);
    }

    public function toggleVote(Request $request, int $id): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->find($id);
        if (! $feedback || ! Gate::forUser($user)->allows('vote', $feedback)) {
            return response()->json(['message' => 'Feedback not found.'], 404);
        }

        $result = DB::transaction(function () use ($feedback, $user): array {
            /** @var CustomerFeedback $locked */
            $locked = CustomerFeedback::withoutGlobalScopes()
                ->whereKey($feedback->id)
                ->lockForUpdate()
                ->firstOrFail();

            $existingVote = FeedbackVote::query()
                ->where('feedback_id', $locked->id)
                ->where('user_id', $user->id)
                ->first();

            if ($existingVote) {
                $existingVote->delete();
                $voted = false;
            } else {
                FeedbackVote::create([
                    'feedback_id' => $locked->id,
                    'user_id' => $user->id,
                ]);
                $voted = true;
            }

            $stats = DB::table('feedback_votes')
                ->leftJoin('users', 'users.id', '=', 'feedback_votes.user_id')
                ->where('feedback_votes.feedback_id', $locked->id)
                ->selectRaw('COUNT(feedback_votes.id) as votes_count')
                ->selectRaw('COUNT(DISTINCT users.tenant_id) as unique_tenants_count')
                ->first();

            $votesCount = (int) ($stats->votes_count ?? 0);
            $uniqueTenantsCount = (int) ($stats->unique_tenants_count ?? 0);
            $priorityScore = $this->priorityCalculator->format(
                severity: $locked->severity,
                uniqueTenantsCount: $uniqueTenantsCount,
                effort: $locked->effort,
                type: (string) $locked->type,
            );

            $locked->update([
                'votes_count' => $votesCount,
                'unique_tenants_count' => $uniqueTenantsCount,
                'priority_score' => $priorityScore,
            ]);

            return [
                'feedback_id' => $locked->id,
                'voted' => $voted,
                'votes_count' => $votesCount,
                'unique_tenants_count' => $uniqueTenantsCount,
                'priority_score' => (float) $priorityScore,
            ];
        });

        return response()->json($result);
    }

    private function resolveAuthenticatedTenantId(Request $request): ?int
    {
        $impersonation = $request->attributes->get('impersonation_session');
        if ($impersonation && isset($impersonation->tenant_id)) {
            return (int) $impersonation->tenant_id;
        }

        $user = $request->user('sanctum') ?? $request->user();

        return $user?->tenant_id !== null ? (int) $user->tenant_id : null;
    }

    private function normalizeStatusFilter(string $raw): string
    {
        try {
            return FeedbackStatus::normalizeLegacy($raw)->value;
        } catch (\ValueError) {
            return $raw;
        }
    }

    private function normalizeTypeFilter(string $raw): string
    {
        try {
            return FeedbackType::normalizeLegacy($raw)->value;
        } catch (\ValueError) {
            return $raw;
        }
    }

    /**
     * @param  array<int, int|string>  $feedbackIds
     * @return array<int, true>
     */
    private function resolveVotedIds(int $userId, array $feedbackIds): array
    {
        if ($feedbackIds === []) {
            return [];
        }

        $map = [];
        $ids = FeedbackVote::query()
            ->where('user_id', $userId)
            ->whereIn('feedback_id', $feedbackIds)
            ->pluck('feedback_id')
            ->all();

        foreach ($ids as $fid) {
            $map[(int) $fid] = true;
        }

        return $map;
    }
}

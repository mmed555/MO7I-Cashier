<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Enums\FeedbackAuthorType;
use App\Enums\FeedbackEffort;
use App\Enums\FeedbackPriority;
use App\Enums\FeedbackSeverity;
use App\Enums\FeedbackStatus;
use App\Enums\FeedbackType;
use App\Enums\FeedbackUpdateVisibility;
use App\Http\Controllers\Controller;
use App\Models\CustomerFeedback;
use App\Models\FeedbackUpdate;
use App\Models\FeedbackWebhookEvent;
use App\Models\SystemSetting;
use App\Services\AuditLogService;
use App\Services\Feedback\FeedbackNotificationService;
use App\Services\Feedback\FeedbackPriorityCalculator;
use App\Services\Feedback\FeedbackTransitionException;
use App\Services\Feedback\FeedbackTransitionService;
use App\Services\Feedback\FeedbackValidators;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class OrcaFeedbackCallbackController extends Controller
{
    public const MAX_BODY_BYTES = 65536; // 64KB

    public const MAX_TIMESTAMP_DRIFT_SECONDS = 300; // ±5 min

    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly FeedbackTransitionService $transitionService,
        private readonly FeedbackPriorityCalculator $priorityCalculator,
        private readonly FeedbackNotificationService $notificationService,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $rawBody = (string) $request->getContent();
        if (strlen($rawBody) > self::MAX_BODY_BYTES) {
            return response()->json([
                'message' => 'Callback payload exceeds maximum allowed size (64KB).',
                'code' => 'PAYLOAD_TOO_LARGE',
            ], 413);
        }

        // Fail-closed: refuse callbacks if independent HMAC secret is not provisioned.
        $secret = $this->resolveCallbackSecret();
        if ($secret === null) {
            return response()->json([
                'message' => 'Orca callback secret is not configured.',
                'code' => 'CALLBACK_SECRET_NOT_CONFIGURED',
            ], 503);
        }

        $timestampHeader = trim((string) $request->header('X-MO7I-Timestamp', ''));
        $signatureHeader = trim((string) $request->header('X-MO7I-Signature', ''));

        if ($timestampHeader === '' || $signatureHeader === '' || ! ctype_digit($timestampHeader)) {
            return response()->json([
                'message' => 'Missing or invalid callback authentication headers.',
                'code' => 'INVALID_SIGNATURE',
            ], 401);
        }

        $timestampInt = (int) $timestampHeader;
        if (abs(time() - $timestampInt) > self::MAX_TIMESTAMP_DRIFT_SECONDS) {
            return response()->json([
                'message' => 'Callback timestamp is outside the allowed window.',
                'code' => 'TIMESTAMP_EXPIRED',
            ], 401);
        }

        $providedSig = str_starts_with(strtolower($signatureHeader), 'sha256=')
            ? substr($signatureHeader, 7)
            : $signatureHeader;
        $expectedSig = hash_hmac('sha256', "{$timestampHeader}.{$rawBody}", $secret);

        if (! hash_equals($expectedSig, strtolower($providedSig))) {
            return response()->json([
                'message' => 'Invalid callback signature.',
                'code' => 'INVALID_SIGNATURE',
            ], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return response()->json([
                'message' => 'Invalid JSON callback body.',
                'code' => 'INVALID_JSON',
            ], 422);
        }

        $validator = Validator::make($payload, [
            'event_id' => ['required', 'string', 'max:128'],
            'idempotency_key' => ['nullable', 'string', 'max:128'],
            'feedback_id' => ['required', 'integer', 'min:1'],
            'status' => ['sometimes', 'string', 'in:'.implode(',', FeedbackStatus::values())],
            'priority' => ['sometimes', 'string', 'in:'.implode(',', FeedbackPriority::values())],
            'effort' => ['sometimes', 'nullable', 'string', 'in:'.implode(',', FeedbackEffort::values())],
            'severity' => ['sometimes', 'nullable', 'string', 'in:'.implode(',', FeedbackSeverity::values())],
            'visibility' => ['sometimes', 'string', 'in:private,public'],
            'duplicate_of_id' => ['sometimes', 'nullable', 'integer'],
            'public_resolution_note' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'external_ref' => ['sometimes', 'nullable', FeedbackValidators::externalRefRule()],
            'update' => ['sometimes', 'array'],
            'update.body' => ['required_with:update', 'string', 'max:5000'],
            'update.visibility' => ['nullable', 'string', 'in:internal_note,public'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Invalid callback payload.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();
        $eventId = trim((string) $data['event_id']);
        $idempotencyKey = ! empty($data['idempotency_key'])
            ? trim((string) $data['idempotency_key'])
            : $eventId;
        $payloadHash = hash('sha256', $rawBody);

        // Least privilege: Orca agent may NEVER promote feedback visibility to public.
        if (array_key_exists('visibility', $data) && $data['visibility'] === 'public') {
            return response()->json([
                'message' => 'orca_agent is forbidden from setting visibility to public.',
                'code' => 'VISIBILITY_CHANGE_FORBIDDEN',
            ], 403);
        }

        // Fast-path replay check.
        $alreadyProcessed = FeedbackWebhookEvent::query()
            ->where('direction', 'inbound')
            ->where(static function ($q) use ($eventId, $idempotencyKey): void {
                $q->where('event_id', $eventId)
                    ->orWhere('idempotency_key', $idempotencyKey);
            })
            ->exists();

        if ($alreadyProcessed) {
            return response()->json([
                'status' => 'duplicate_ignored',
                'event_id' => $eventId,
            ], 200);
        }

        $feedback = CustomerFeedback::withoutGlobalScopes()->find((int) $data['feedback_id']);
        if (! $feedback) {
            return response()->json([
                'message' => 'Feedback not found.',
                'code' => 'FEEDBACK_NOT_FOUND',
            ], 404);
        }

        $eventTime = Carbon::createFromTimestamp($timestampInt);
        $statusChanged = false;
        $statusFrom = null;
        $statusTo = null;
        $createdUpdate = null;

        try {
            $result = DB::transaction(function () use (
                $feedback,
                $data,
                $eventId,
                $idempotencyKey,
                $payloadHash,
                $eventTime,
                &$statusChanged,
                &$statusFrom,
                &$statusTo,
                &$createdUpdate,
            ): CustomerFeedback {
                /** @var CustomerFeedback $locked */
                $locked = CustomerFeedback::withoutGlobalScopes()
                    ->whereKey($feedback->id)
                    ->lockForUpdate()
                    ->firstOrFail();

                // Always guard against stale orca_agent events, even when status is omitted.
                $this->transitionService->assertNotStale(
                    feedback: $locked,
                    actorRole: FeedbackTransitionService::ACTOR_ORCA_AGENT,
                    eventTimestamp: $eventTime,
                );

                // Insert replay ledger row after staleness check so rejected stale events do not poison idempotency.
                FeedbackWebhookEvent::create([
                    'direction' => 'inbound',
                    'event_id' => $eventId,
                    'idempotency_key' => $idempotencyKey,
                    'feedback_id' => $locked->id,
                    'payload_hash' => $payloadHash,
                    'status' => 'processed',
                ]);

                $feedback = $locked;

                if (array_key_exists('status', $data)) {
                    $targetStatus = FeedbackStatus::normalizeLegacy((string) $data['status']);
                    $dupId = array_key_exists('duplicate_of_id', $data)
                        ? ($data['duplicate_of_id'] !== null ? (int) $data['duplicate_of_id'] : null)
                        : ($feedback->duplicate_of_id !== null ? (int) $feedback->duplicate_of_id : null);

                    $transition = $this->transitionService->transition(
                        feedbackId: $feedback->id,
                        toStatus: $targetStatus,
                        actorRole: FeedbackTransitionService::ACTOR_ORCA_AGENT,
                        duplicateOfId: $dupId,
                        eventTimestamp: $eventTime,
                    );

                    $feedback = $transition['feedback'];
                    $statusChanged = $transition['changed'];
                    $statusFrom = $transition['from'];
                    $statusTo = $transition['to'];
                }

                $updates = [];
                if (array_key_exists('priority', $data)) {
                    $updates['priority'] = $data['priority'];
                }
                if (array_key_exists('effort', $data)) {
                    $updates['effort'] = $data['effort'];
                }
                if (array_key_exists('severity', $data)) {
                    $updates['severity'] = $feedback->type === FeedbackType::BUG->value
                        ? $data['severity']
                        : null;
                }
                if (array_key_exists('public_resolution_note', $data)) {
                    $updates['public_resolution_note'] = $data['public_resolution_note'];
                }
                if (array_key_exists('external_ref', $data)) {
                    $updates['external_ref'] = $data['external_ref'] !== null
                        ? trim((string) $data['external_ref'])
                        : null;
                }

                if (array_key_exists('severity', $updates) || array_key_exists('effort', $updates)) {
                    $nextSeverity = array_key_exists('severity', $updates) ? $updates['severity'] : $feedback->severity;
                    $nextEffort = array_key_exists('effort', $updates) ? $updates['effort'] : $feedback->effort;
                    $updates['priority_score'] = $this->priorityCalculator->format(
                        severity: $nextSeverity,
                        uniqueTenantsCount: (int) ($feedback->unique_tenants_count ?? 0),
                        effort: $nextEffort,
                        type: (string) $feedback->type,
                    );
                }

                if ($updates !== []) {
                    $feedback->update($updates);
                }

                if (isset($data['update']) && is_array($data['update'])) {
                    $updateVisibility = (string) ($data['update']['visibility'] ?? FeedbackUpdateVisibility::INTERNAL_NOTE->value);
                    $updateBody = trim((string) $data['update']['body']);

                    // Always force author_type = orca_agent on inbound callbacks.
                    $createdUpdate = FeedbackUpdate::create([
                        'feedback_id' => $feedback->id,
                        'author_id' => null,
                        'author_type' => FeedbackAuthorType::ORCA_AGENT->value,
                        'visibility' => $updateVisibility,
                        'body' => $updateBody,
                        'status_from' => $statusChanged ? $statusFrom?->value : null,
                        'status_to' => $statusChanged ? $statusTo?->value : null,
                    ]);

                    if ($updateVisibility === FeedbackUpdateVisibility::PUBLIC->value) {
                        $feedback->update([
                            'admin_reply' => $updateBody,
                            'replied_at' => now(),
                        ]);
                    }
                }

                return $feedback->fresh() ?? $feedback;
            });
        } catch (QueryException $e) {
            if ($this->isUniqueViolation($e)) {
                return response()->json([
                    'status' => 'duplicate_ignored',
                    'event_id' => $eventId,
                ], 200);
            }

            throw $e;
        } catch (FeedbackTransitionException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => $e->errorCode,
            ], $e->statusCode);
        }

        $this->auditLogService->record(
            action: 'feedback.orca_callback_applied',
            actor: null,
            targetType: 'customer_feedback',
            targetId: $result->id,
            tenantId: $result->tenant_id,
            metadata: [
                'event_id' => $eventId,
                'status_changed' => $statusChanged,
                'status' => $result->status,
                'has_update' => $createdUpdate !== null,
                'update_visibility' => $createdUpdate?->visibility,
            ],
            request: $request,
        );

        if ($statusChanged && $statusFrom && $statusTo) {
            $this->notificationService->notifyStatusChanged($result, $statusFrom, $statusTo);
        }
        if ($createdUpdate && $createdUpdate->visibility === FeedbackUpdateVisibility::PUBLIC->value) {
            $this->notificationService->notifyPublicUpdate($result, $createdUpdate);
        }

        return response()->json([
            'status' => 'applied',
            'event_id' => $eventId,
            'feedback_id' => $result->id,
            'feedback_status' => $result->status,
            'priority_score' => (float) $result->priority_score,
        ], 200);
    }

    private function resolveCallbackSecret(): ?string
    {
        $fromSettings = SystemSetting::getDecrypted('orca_callback_hmac_secret');
        if (is_string($fromSettings) && trim($fromSettings) !== '') {
            return trim($fromSettings);
        }

        $fromConfig = config('services.orca.callback_hmac_secret');
        if (is_string($fromConfig) && trim($fromConfig) !== '') {
            return trim($fromConfig);
        }

        return null;
    }

    private function isUniqueViolation(QueryException $e): bool
    {
        $sqlState = (string) ($e->errorInfo[0] ?? '');

        return $sqlState === '23505' || $sqlState === '23000' || str_contains(strtolower($e->getMessage()), 'unique');
    }
}

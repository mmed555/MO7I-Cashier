<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use App\Enums\FeedbackStatus;
use App\Models\CustomerFeedback;
use DateTimeInterface;
use Illuminate\Support\Facades\DB;

final class FeedbackTransitionService
{
    public const ACTOR_SUPER_ADMIN = 'super_admin';

    public const ACTOR_ORCA_AGENT = 'orca_agent';

    /**
     * Allowed state machine transitions.
     *
     * @var array<string, list<string>>
     */
    private const ALLOWED_TRANSITIONS = [
        'pending' => ['triaged', 'duplicate', 'rejected'],
        'triaged' => ['planned', 'in_progress', 'duplicate', 'rejected'],
        'planned' => ['in_progress', 'duplicate', 'rejected', 'triaged'],
        'in_progress' => ['shipped', 'planned', 'rejected', 'duplicate'],
        'shipped' => ['triaged'],
        'rejected' => ['triaged'],
        'duplicate' => ['triaged'],
    ];

    /**
     * Transitions restricted exclusively to human super_admin.
     *
     * @var array<string, list<string>>
     */
    private const SUPER_ADMIN_ONLY_TRANSITIONS = [
        'planned' => ['triaged'],
        'in_progress' => ['planned'],
        'shipped' => ['triaged'],
        'rejected' => ['triaged'],
        'duplicate' => ['triaged'],
    ];

    /**
     * Execute a locked, role-checked status transition inside a DB transaction.
     *
     * @param  callable(CustomerFeedback, FeedbackStatus, FeedbackStatus): void|null  $afterMutate
     * @return array{feedback: CustomerFeedback, from: FeedbackStatus, to: FeedbackStatus, changed: bool, reopened: bool}
     */
    public function transition(
        int $feedbackId,
        FeedbackStatus $toStatus,
        string $actorRole,
        ?int $duplicateOfId = null,
        ?DateTimeInterface $eventTimestamp = null,
        ?callable $afterMutate = null,
    ): array {
        return DB::transaction(function () use ($feedbackId, $toStatus, $actorRole, $duplicateOfId, $eventTimestamp, $afterMutate): array {
            /** @var CustomerFeedback $feedback */
            $feedback = CustomerFeedback::withoutGlobalScopes()
                ->whereKey($feedbackId)
                ->lockForUpdate()
                ->firstOrFail();

            $fromStatus = FeedbackStatus::normalizeLegacy((string) $feedback->status);

            $this->assertNotStale($feedback, $actorRole, $eventTimestamp);

            if ($fromStatus === $toStatus) {
                if ($toStatus === FeedbackStatus::DUPLICATE && $duplicateOfId !== null) {
                    $this->assertValidDuplicateTarget($feedback, $duplicateOfId);
                    $feedback->duplicate_of_id = $duplicateOfId;
                    $feedback->save();
                }

                return [
                    'feedback' => $feedback,
                    'from' => $fromStatus,
                    'to' => $toStatus,
                    'changed' => false,
                    'reopened' => false,
                ];
            }

            $this->assertTransitionAllowed($fromStatus, $toStatus, $actorRole);

            if ($toStatus === FeedbackStatus::DUPLICATE) {
                if ($duplicateOfId === null) {
                    throw new FeedbackTransitionException(
                        'duplicate_of_id is required when marking feedback as duplicate.',
                        422,
                        'DUPLICATE_TARGET_REQUIRED',
                    );
                }
                $this->assertValidDuplicateTarget($feedback, $duplicateOfId);
                $feedback->duplicate_of_id = $duplicateOfId;
            } elseif ($fromStatus === FeedbackStatus::DUPLICATE && $toStatus === FeedbackStatus::TRIAGED) {
                $feedback->duplicate_of_id = null;
            }

            $reopened = $fromStatus->isTerminal() && $toStatus === FeedbackStatus::TRIAGED;

            $feedback->status = $toStatus->value;
            $feedback->status_updated_at = now();
            $feedback->status_updated_by_type = $actorRole;
            $feedback->save();

            if ($afterMutate !== null) {
                $afterMutate($feedback, $fromStatus, $toStatus);
            }

            return [
                'feedback' => $feedback,
                'from' => $fromStatus,
                'to' => $toStatus,
                'changed' => true,
                'reopened' => $reopened,
            ];
        });
    }

    public function assertTransitionAllowed(FeedbackStatus $from, FeedbackStatus $to, string $actorRole): void
    {
        $allowed = self::ALLOWED_TRANSITIONS[$from->value] ?? [];
        if (! in_array($to->value, $allowed, true)) {
            throw new FeedbackTransitionException(
                "Transition from '{$from->value}' to '{$to->value}' is not allowed.",
                422,
                'INVALID_FEEDBACK_TRANSITION',
            );
        }

        $superAdminOnly = self::SUPER_ADMIN_ONLY_TRANSITIONS[$from->value] ?? [];
        if (in_array($to->value, $superAdminOnly, true) && $actorRole !== self::ACTOR_SUPER_ADMIN) {
            throw new FeedbackTransitionException(
                "Transition from '{$from->value}' to '{$to->value}' requires a human super_admin.",
                403,
                'TRANSITION_FORBIDDEN_FOR_ACTOR',
            );
        }
    }

    public function assertValidDuplicateTarget(CustomerFeedback $source, int $targetId): void
    {
        if ($targetId === (int) $source->id) {
            throw new FeedbackTransitionException(
                'A feedback item cannot be marked as a duplicate of itself.',
                422,
                'DUPLICATE_SELF_REFERENCE',
            );
        }

        $target = CustomerFeedback::withoutGlobalScopes()
            ->whereKey($targetId)
            ->lockForUpdate()
            ->first();

        if (! $target) {
            throw new FeedbackTransitionException(
                'Duplicate target feedback does not exist.',
                422,
                'DUPLICATE_TARGET_NOT_FOUND',
            );
        }

        $targetStatus = FeedbackStatus::normalizeLegacy((string) $target->status);
        if ($targetStatus === FeedbackStatus::DUPLICATE) {
            throw new FeedbackTransitionException(
                'Cannot mark feedback as duplicate of another duplicate item.',
                422,
                'DUPLICATE_TARGET_IS_DUPLICATE',
            );
        }

        // Guard against indirect cycles (A -> B -> ... -> A).
        $visited = [(int) $source->id => true];
        $cursorId = $target->duplicate_of_id !== null ? (int) $target->duplicate_of_id : null;
        $depth = 0;

        while ($cursorId !== null && $depth < 50) {
            if (isset($visited[$cursorId])) {
                throw new FeedbackTransitionException(
                    'Marking this item as duplicate would create a cycle.',
                    422,
                    'DUPLICATE_CYCLE_DETECTED',
                );
            }

            $visited[$cursorId] = true;
            $next = CustomerFeedback::withoutGlobalScopes()
                ->whereKey($cursorId)
                ->value('duplicate_of_id');

            $cursorId = $next !== null ? (int) $next : null;
            $depth++;
        }
    }

    private function assertNotStale(
        CustomerFeedback $feedback,
        string $actorRole,
        ?DateTimeInterface $eventTimestamp,
    ): void {
        if ($actorRole !== self::ACTOR_ORCA_AGENT || $eventTimestamp === null) {
            return;
        }

        if (
            $feedback->status_updated_by_type === self::ACTOR_SUPER_ADMIN
            && $feedback->status_updated_at !== null
            && $eventTimestamp->getTimestamp() < $feedback->status_updated_at->getTimestamp()
        ) {
            throw new FeedbackTransitionException(
                'Stale agent event cannot overwrite a newer SuperAdmin status change.',
                409,
                'STALE_FEEDBACK_EVENT',
            );
        }
    }
}

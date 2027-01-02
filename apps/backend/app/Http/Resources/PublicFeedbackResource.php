<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\FeedbackVisibility;
use App\Models\CustomerFeedback;
use App\Models\FeedbackUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Strict allowlist resource for unauthenticated public feedback endpoints.
 * NEVER uses toArray() to guarantee zero PII or internal metadata leakage.
 *
 * @mixin CustomerFeedback
 */
class PublicFeedbackResource extends JsonResource
{
    public function __construct(
        $resource,
        private readonly bool $hasVoted = false,
        private readonly bool $includeUpdates = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var CustomerFeedback $feedback */
        $feedback = $this->resource;

        $duplicateOfPublicId = null;
        if (
            $feedback->duplicate_of_id !== null
            && $feedback->relationLoaded('duplicateOf')
            && $feedback->duplicateOf !== null
            && $feedback->duplicateOf->visibility === FeedbackVisibility::PUBLIC->value
        ) {
            $duplicateOfPublicId = (int) $feedback->duplicateOf->id;
        }

        $payload = [
            'id' => (int) $feedback->id,
            'type' => (string) $feedback->type,
            'status' => (string) $feedback->status,
            'impact_area' => (string) ($feedback->impact_area ?? 'other'),
            'priority' => (string) ($feedback->priority ?? 'medium'),
            'priority_score' => (float) ($feedback->priority_score ?? 0),
            'title' => (string) $feedback->title,
            'description_excerpt' => mb_substr(trim((string) $feedback->description), 0, 280),
            'public_resolution_note' => $feedback->public_resolution_note !== null
                ? (string) $feedback->public_resolution_note
                : null,
            'duplicate_of_public_id' => $duplicateOfPublicId,
            'votes_count' => (int) ($feedback->votes_count ?? 0),
            'unique_tenants_count' => (int) ($feedback->unique_tenants_count ?? 0),
            'has_voted' => $this->hasVoted,
            'created_at' => $feedback->created_at?->toIso8601String(),
        ];

        if ($this->includeUpdates) {
            $updates = $feedback->relationLoaded('publicUpdates')
                ? $feedback->publicUpdates
                : $feedback->publicUpdates()->get();

            $payload['public_updates'] = $updates
                ->filter(static fn (FeedbackUpdate $u): bool => $u->visibility === 'public')
                ->values()
                ->map(static fn (FeedbackUpdate $u): array => [
                    'id' => (int) $u->id,
                    'author_type' => (string) $u->author_type,
                    'body' => (string) $u->body,
                    'status_from' => $u->status_from !== null ? (string) $u->status_from : null,
                    'status_to' => $u->status_to !== null ? (string) $u->status_to : null,
                    'created_at' => $u->created_at?->toIso8601String(),
                ])
                ->all();
        }

        return $payload;
    }
}

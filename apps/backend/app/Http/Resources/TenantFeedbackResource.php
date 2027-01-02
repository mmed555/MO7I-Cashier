<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\FeedbackVisibility;
use App\Models\CustomerFeedback;
use App\Models\FeedbackAttachment;
use App\Models\FeedbackUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Strict allowlist resource for authenticated merchant feedback routes (index/show/store).
 * Excludes internal operational fields and prevents cross-tenant duplicate target leakage.
 *
 * @mixin CustomerFeedback
 */
class TenantFeedbackResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var CustomerFeedback $feedback */
        $feedback = $this->resource;

        $duplicateOfId = null;
        $duplicateOfPayload = null;
        if (
            $feedback->duplicate_of_id !== null
            && $feedback->relationLoaded('duplicateOf')
            && $feedback->duplicateOf !== null
        ) {
            $target = $feedback->duplicateOf;
            $sameTenant = $feedback->tenant_id !== null
                && $target->tenant_id !== null
                && (int) $target->tenant_id === (int) $feedback->tenant_id;
            $isPublic = $target->visibility === FeedbackVisibility::PUBLIC->value;

            if ($sameTenant || $isPublic) {
                $duplicateOfId = (int) $target->id;
                $duplicateOfPayload = [
                    'id' => (int) $target->id,
                    'title' => (string) $target->title,
                    'status' => (string) $target->status,
                    'visibility' => (string) $target->visibility,
                ];
            }
        }

        $publicUpdates = [];
        if ($feedback->relationLoaded('publicUpdates')) {
            $publicUpdates = $feedback->publicUpdates
                ->filter(static fn (FeedbackUpdate $u): bool => $u->visibility === 'public')
                ->values()
                ->map(static fn (FeedbackUpdate $u): array => [
                    'id' => (int) $u->id,
                    'feedback_id' => (int) $u->feedback_id,
                    'author_type' => (string) $u->author_type,
                    'visibility' => 'public',
                    'body' => (string) $u->body,
                    'status_from' => $u->status_from !== null ? (string) $u->status_from : null,
                    'status_to' => $u->status_to !== null ? (string) $u->status_to : null,
                    'created_at' => $u->created_at?->toIso8601String(),
                ])
                ->all();
        }

        $attachments = [];
        if ($feedback->relationLoaded('attachments')) {
            $attachments = $feedback->attachments
                ->values()
                ->map(static fn (FeedbackAttachment $att): array => [
                    'id' => (int) $att->id,
                    'feedback_id' => (int) $att->feedback_id,
                    'original_name' => (string) $att->original_name,
                    'mime_type' => (string) $att->mime_type,
                    'size_bytes' => (int) $att->size_bytes,
                    'width' => $att->width !== null ? (int) $att->width : null,
                    'height' => $att->height !== null ? (int) $att->height : null,
                    'created_at' => $att->created_at?->toIso8601String(),
                ])
                ->all();
        }

        return [
            'id' => (int) $feedback->id,
            'tenant_id' => $feedback->tenant_id !== null ? (int) $feedback->tenant_id : null,
            'user_id' => $feedback->user_id !== null ? (int) $feedback->user_id : null,
            'type' => (string) $feedback->type,
            'title' => (string) $feedback->title,
            'description' => (string) $feedback->description,
            'status' => (string) $feedback->status,
            'visibility' => (string) ($feedback->visibility ?? FeedbackVisibility::PRIVATE->value),
            'impact_area' => (string) ($feedback->impact_area ?? 'other'),
            'severity' => $feedback->severity !== null ? (string) $feedback->severity : null,
            'priority' => (string) ($feedback->priority ?? 'medium'),
            'priority_score' => (float) ($feedback->priority_score ?? 0),
            'votes_count' => (int) ($feedback->votes_count ?? 0),
            'unique_tenants_count' => (int) ($feedback->unique_tenants_count ?? 0),
            'has_voted' => (bool) $feedback->getAttribute('has_voted'),
            'context_json' => is_array($feedback->context_json) ? $feedback->context_json : null,
            'public_resolution_note' => $feedback->public_resolution_note !== null
                ? (string) $feedback->public_resolution_note
                : null,
            'duplicate_of_id' => $duplicateOfId,
            'duplicate_of' => $duplicateOfPayload,
            'admin_reply' => $feedback->admin_reply !== null ? (string) $feedback->admin_reply : null,
            'replied_at' => $feedback->replied_at?->toIso8601String(),
            'tenant' => $feedback->relationLoaded('tenant') && $feedback->tenant !== null
                ? [
                    'id' => (int) $feedback->tenant->id,
                    'name' => (string) $feedback->tenant->name,
                ]
                : null,
            'user' => $feedback->relationLoaded('user') && $feedback->user !== null
                ? [
                    'id' => (int) $feedback->user->id,
                    'name' => (string) $feedback->user->name,
                ]
                : null,
            'public_updates' => $publicUpdates,
            'attachments' => $attachments,
            'created_at' => $feedback->created_at?->toIso8601String(),
            'updated_at' => $feedback->updated_at?->toIso8601String(),
        ];
    }
}

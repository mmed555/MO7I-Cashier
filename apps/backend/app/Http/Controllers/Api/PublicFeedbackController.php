<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Enums\FeedbackImpactArea;
use App\Enums\FeedbackStatus;
use App\Enums\FeedbackType;
use App\Enums\FeedbackVisibility;
use App\Http\Controllers\Controller;
use App\Http\Resources\PublicFeedbackResource;
use App\Models\CustomerFeedback;
use App\Models\FeedbackVote;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicFeedbackController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['nullable', 'string', 'in:'.implode(',', FeedbackType::acceptedInputValues())],
            'status' => ['nullable', 'string', 'max:200'],
            'impact_area' => ['nullable', 'string', 'in:'.implode(',', FeedbackImpactArea::values())],
            'q' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', 'string', 'in:impact,tenants,newest'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $query = CustomerFeedback::withoutGlobalScopes()
            ->where('visibility', FeedbackVisibility::PUBLIC->value)
            ->with(['duplicateOf']);

        if (! empty($validated['type'])) {
            $normalizedType = FeedbackType::normalizeLegacy((string) $validated['type'])->value;
            $query->where('type', $normalizedType);
        }

        $statuses = $this->resolveStatuses($validated['status'] ?? null);
        $query->whereIn('status', $statuses);

        if (! empty($validated['impact_area'])) {
            $query->where('impact_area', (string) $validated['impact_area']);
        }

        if (! empty($validated['q'])) {
            $term = trim((string) $validated['q']);
            if ($term !== '') {
                $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term);
                $operator = DB::getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
                $query->where(static function ($sub) use ($escaped, $operator): void {
                    $sub->where('title', $operator, "%{$escaped}%")
                        ->orWhere('description', $operator, "%{$escaped}%");
                });
            }
        }

        $sort = (string) ($validated['sort'] ?? 'impact');
        match ($sort) {
            'tenants' => $query->orderByDesc('unique_tenants_count')->orderByDesc('priority_score')->orderByDesc('id'),
            'newest' => $query->orderByDesc('created_at')->orderByDesc('id'),
            default => $query->orderByDesc('priority_score')->orderByDesc('unique_tenants_count')->orderByDesc('id'),
        };

        $perPage = (int) ($validated['per_page'] ?? 20);
        $paginator = $query->paginate($perPage);

        $votedIds = $this->resolveVotedFeedbackIds($request, $paginator->pluck('id')->all());

        $data = collect($paginator->items())
            ->map(static fn (CustomerFeedback $item): array => (new PublicFeedbackResource(
                resource: $item,
                hasVoted: isset($votedIds[(int) $item->id]),
                includeUpdates: false,
            ))->toArray($request))
            ->values()
            ->all();

        return response()->json([
            'data' => $data,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'total' => $paginator->total(),
                'per_page' => $paginator->perPage(),
            ],
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $feedback = CustomerFeedback::withoutGlobalScopes()
            ->where('visibility', FeedbackVisibility::PUBLIC->value)
            ->with(['publicUpdates', 'duplicateOf'])
            ->find($id);

        if (! $feedback) {
            return response()->json(['message' => 'Feedback not found.'], 404);
        }

        $votedIds = $this->resolveVotedFeedbackIds($request, [$feedback->id]);

        return response()->json([
            'data' => (new PublicFeedbackResource(
                resource: $feedback,
                hasVoted: isset($votedIds[(int) $feedback->id]),
                includeUpdates: true,
            ))->toArray($request),
        ]);
    }

    /**
     * @return list<string>
     */
    private function resolveStatuses(?string $rawStatus): array
    {
        $allowed = FeedbackStatus::publicDefaultValues();
        if ($rawStatus === null || trim($rawStatus) === '') {
            return $allowed;
        }

        $parsed = [];
        foreach (explode(',', $rawStatus) as $part) {
            $trimmed = strtolower(trim($part));
            if ($trimmed === '') {
                continue;
            }
            try {
                $status = FeedbackStatus::normalizeLegacy($trimmed)->value;
                if (in_array($status, $allowed, true)) {
                    $parsed[] = $status;
                }
            } catch (\ValueError) {
                // Ignore unsupported status values on public filter.
            }
        }

        return $parsed !== [] ? array_values(array_unique($parsed)) : $allowed;
    }

    /**
     * @param  array<int, int|string>  $feedbackIds
     * @return array<int, true>
     */
    private function resolveVotedFeedbackIds(Request $request, array $feedbackIds): array
    {
        $user = $request->user('sanctum') ?? $request->user();
        if (! $user || $feedbackIds === []) {
            return [];
        }

        $rows = FeedbackVote::query()
            ->where('user_id', $user->id)
            ->whereIn('feedback_id', $feedbackIds)
            ->pluck('feedback_id')
            ->all();

        $map = [];
        foreach ($rows as $fid) {
            $map[(int) $fid] = true;
        }

        return $map;
    }
}

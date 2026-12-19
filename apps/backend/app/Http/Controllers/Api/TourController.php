<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GuidedTour;
use App\Models\User;
use App\Models\UserOnboardingState;
use App\Services\GuidedTourService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TourController extends Controller
{
    public function __construct(
        private readonly GuidedTourService $tourService,
    ) {
    }

    /**
     * GET /api/tours/bootstrap
     * Returns all active tours permitted for the authenticated user along with progress and onboarding summary.
     */
    public function bootstrap(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'status' => 'success',
            'data' => $this->tourService->getBootstrapForUser($user),
        ]);
    }

    /**
     * POST /api/tours/{tourKey}/progress
     * Records a user's progress on a guided tour they are authorized to access.
     */
    public function updateProgress(Request $request, string $tourKey): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'event' => ['required', 'string', Rule::in(['started', 'step', 'completed', 'skipped', 'dismissed', 'replayed'])],
            'step_index' => ['sometimes', 'integer', 'min:0', 'max:200'],
        ]);

        $tour = GuidedTour::query()
            ->where('tour_key', $tourKey)
            ->first();

        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة الإرشادية غير موجودة.',
            ], 404);
        }

        if (! $this->tourService->userMatchesAccess($user, $tour->target_roles, $tour->required_action)) {
            return response()->json([
                'status' => 'error',
                'message' => 'غير مصرح لك بالوصول إلى هذه الجولة.',
                'code' => 'TOUR_ACCESS_DENIED',
            ], 403);
        }

        $progress = $this->tourService->recordProgress(
            $user,
            $tour,
            (string) $validated['event'],
            (int) ($validated['step_index'] ?? 0)
        );

        return response()->json([
            'status' => 'success',
            'data' => [
                'tour_key' => $progress->tour_key,
                'status' => $progress->status,
                'last_step_index' => (int) $progress->last_step_index,
                'seen_version' => (int) $progress->seen_version,
                'views_count' => (int) $progress->views_count,
                'replayed_count' => (int) $progress->replayed_count,
                'started_at' => $progress->started_at?->toIso8601String(),
                'completed_at' => $progress->completed_at?->toIso8601String(),
                'skipped_at' => $progress->skipped_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * POST /api/tours/welcome-seen
     * Marks the user's welcome tour state as seen.
     */
    public function markWelcomeSeen(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $state = UserOnboardingState::firstOrNew(['user_id' => $user->id]);
        $state->tenant_id = $user->tenant_id;
        $state->welcome_tour_seen_at = Carbon::now();
        $state->save();

        return response()->json([
            'status' => 'success',
            'data' => [
                'welcome_tour_seen_at' => $state->welcome_tour_seen_at?->toIso8601String(),
            ],
        ]);
    }
}

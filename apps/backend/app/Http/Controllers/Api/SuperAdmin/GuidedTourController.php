<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\GuidedTour;
use App\Models\GuidedTourStep;
use App\Services\GuidedTourService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GuidedTourController extends Controller
{
    private const ALLOWED_ROLES = ['admin', 'owner', 'manager', 'cashier', 'driver', 'courier', 'super_admin'];
    private const ALLOWED_PLACEMENTS = ['auto', 'top', 'bottom', 'start', 'end', 'left', 'right'];

    public function __construct(
        private readonly GuidedTourService $tourService,
    ) {
    }

    public function index(): JsonResponse
    {
        return response()->json([
            'status' => 'success',
            'data' => $this->tourService->getToursWithAnalytics(),
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $tour = GuidedTour::with('steps')->find($id);
        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة غير موجودة.',
            ], 404);
        }

        $all = collect($this->tourService->getToursWithAnalytics());
        $payload = $all->firstWhere('id', $tour->id);

        return response()->json([
            'status' => 'success',
            'data' => $payload,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateTourPayload($request);

        $tour = DB::transaction(function () use ($validated): GuidedTour {
            $tour = GuidedTour::create([
                'tour_key' => $validated['tour_key'],
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'route_pattern' => $validated['route_pattern'],
                'version' => (int) ($validated['version'] ?? 1),
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'auto_launch' => (bool) ($validated['auto_launch'] ?? false),
                'target_roles' => $validated['target_roles'] ?? ['admin', 'owner', 'manager'],
                'required_action' => $validated['required_action'] ?? null,
                'sort_order' => (int) ($validated['sort_order'] ?? 0),
            ]);

            if (! empty($validated['steps'])) {
                $this->syncSteps($tour, $validated['steps']);
            }

            return $tour->load('steps');
        });

        $payload = collect($this->tourService->getToursWithAnalytics())->firstWhere('id', $tour->id);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء الجولة الإرشادية بنجاح.',
            'data' => $payload,
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tour = GuidedTour::find($id);
        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة غير موجودة.',
            ], 404);
        }

        $validated = $this->validateTourPayload($request, $tour->id);

        DB::transaction(function () use ($tour, $validated): void {
            $tour->fill([
                'tour_key' => $validated['tour_key'] ?? $tour->tour_key,
                'title' => $validated['title'] ?? $tour->title,
                'description' => array_key_exists('description', $validated) ? $validated['description'] : $tour->description,
                'route_pattern' => $validated['route_pattern'] ?? $tour->route_pattern,
                'version' => array_key_exists('version', $validated) ? (int) $validated['version'] : $tour->version,
                'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $tour->is_active,
                'auto_launch' => array_key_exists('auto_launch', $validated) ? (bool) $validated['auto_launch'] : $tour->auto_launch,
                'target_roles' => array_key_exists('target_roles', $validated) ? $validated['target_roles'] : $tour->target_roles,
                'required_action' => array_key_exists('required_action', $validated) ? $validated['required_action'] : $tour->required_action,
                'sort_order' => array_key_exists('sort_order', $validated) ? (int) $validated['sort_order'] : $tour->sort_order,
            ]);
            $tour->save();

            if (array_key_exists('steps', $validated) && is_array($validated['steps'])) {
                $this->syncSteps($tour, $validated['steps']);
            }
        });

        $payload = collect($this->tourService->getToursWithAnalytics())->firstWhere('id', $tour->id);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث الجولة الإرشادية بنجاح.',
            'data' => $payload,
        ]);
    }

    public function toggleActive(int $id): JsonResponse
    {
        $tour = GuidedTour::find($id);
        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة غير موجودة.',
            ], 404);
        }

        $tour->is_active = ! $tour->is_active;
        $tour->save();

        $payload = collect($this->tourService->getToursWithAnalytics())->firstWhere('id', $tour->id);

        return response()->json([
            'status' => 'success',
            'message' => $tour->is_active ? 'تم تفعيل الجولة الإرشادية.' : 'تم تعطيل الجولة الإرشادية.',
            'data' => $payload,
        ]);
    }

    public function bumpVersion(int $id): JsonResponse
    {
        $tour = GuidedTour::find($id);
        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة غير موجودة.',
            ], 404);
        }

        $tour->version = (int) $tour->version + 1;
        $tour->save();

        $payload = collect($this->tourService->getToursWithAnalytics())->firstWhere('id', $tour->id);

        return response()->json([
            'status' => 'success',
            'message' => "تم رفع إصدار الجولة إلى v{$tour->version} لإعادة تنبيه المستخدمين المخولين.",
            'data' => $payload,
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        $tour = GuidedTour::find($id);
        if (! $tour) {
            return response()->json([
                'status' => 'error',
                'message' => 'الجولة غير موجودة.',
            ], 404);
        }

        $tour->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الجولة الإرشادية.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateTourPayload(Request $request, ?int $ignoreId = null): array
    {
        $isCreate = $ignoreId === null;

        return $request->validate([
            'tour_key' => [
                $isCreate ? 'required' : 'sometimes',
                'string',
                'max:100',
                'regex:/^[a-z0-9_]+$/',
                Rule::unique('guided_tours', 'tour_key')->ignore($ignoreId),
            ],
            'title' => [$isCreate ? 'required' : 'sometimes', 'string', 'min:2', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
            'route_pattern' => [$isCreate ? 'required' : 'sometimes', 'string', 'max:191'],
            'version' => ['sometimes', 'integer', 'min:1', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
            'auto_launch' => ['sometimes', 'boolean'],
            'target_roles' => ['sometimes', 'array'],
            'target_roles.*' => ['string', Rule::in(self::ALLOWED_ROLES)],
            'required_action' => ['nullable', 'string', 'max:100'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
            'steps' => ['sometimes', 'array'],
            'steps.*.step_key' => ['required_with:steps', 'string', 'max:100'],
            'steps.*.step_order' => ['sometimes', 'integer', 'min:1', 'max:999'],
            'steps.*.title' => ['required_with:steps', 'string', 'min:2', 'max:255'],
            'steps.*.description' => ['required_with:steps', 'string', 'min:2', 'max:2000'],
            'steps.*.why_it_matters' => ['nullable', 'string', 'max:1000'],
            'steps.*.action_hint' => ['nullable', 'string', 'max:500'],
            'steps.*.target_selector' => ['required_with:steps', 'string', 'max:150'],
            'steps.*.placement' => ['sometimes', 'string', Rule::in(self::ALLOWED_PLACEMENTS)],
            'steps.*.is_interactive' => ['sometimes', 'boolean'],
            'steps.*.required_action' => ['nullable', 'string', 'max:100'],
            'steps.*.mobile_container_hint' => ['nullable', 'string', 'max:64'],
            'steps.*.audio_url' => ['nullable', 'string', 'max:255'],
        ]);
    }

    /**
     * @param list<array<string, mixed>> $steps
     */
    private function syncSteps(GuidedTour $tour, array $steps): void
    {
        $tour->steps()->delete();

        foreach (array_values($steps) as $idx => $step) {
            GuidedTourStep::create([
                'guided_tour_id' => $tour->id,
                'step_key' => trim((string) $step['step_key']),
                'step_order' => (int) ($step['step_order'] ?? ($idx + 1)),
                'title' => trim((string) $step['title']),
                'description' => trim((string) $step['description']),
                'why_it_matters' => isset($step['why_it_matters']) && trim((string) $step['why_it_matters']) !== ''
                    ? trim((string) $step['why_it_matters'])
                    : null,
                'action_hint' => isset($step['action_hint']) && trim((string) $step['action_hint']) !== ''
                    ? trim((string) $step['action_hint'])
                    : null,
                'target_selector' => trim((string) $step['target_selector']),
                'placement' => (string) ($step['placement'] ?? 'auto'),
                'is_interactive' => (bool) ($step['is_interactive'] ?? false),
                'required_action' => isset($step['required_action']) && trim((string) $step['required_action']) !== ''
                    ? trim((string) $step['required_action'])
                    : null,
                'mobile_container_hint' => isset($step['mobile_container_hint']) && trim((string) $step['mobile_container_hint']) !== ''
                    ? trim((string) $step['mobile_container_hint'])
                    : null,
                'audio_url' => isset($step['audio_url']) && trim((string) $step['audio_url']) !== ''
                    ? trim((string) $step['audio_url'])
                    : null,
            ]);
        }
    }
}

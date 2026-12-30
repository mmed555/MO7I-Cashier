<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkShift;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkShiftController extends Controller
{
    /**
     * List shift templates for the current tenant with assigned employee counts.
     */
    public function index(Request $request): JsonResponse
    {
        $query = WorkShift::withCount('employees')->orderByDesc('is_active')->orderBy('start_time')->orderBy('id');

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        if ($request->filled('search')) {
            $search = (string) $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name_ar', 'like', "%{$search}%")
                  ->orWhere('name_en', 'like', "%{$search}%");
            });
        }

        $shifts = $query->get();

        return response()->json([
            'success' => true,
            'data' => $shifts,
            'stats' => [
                'total_count' => $shifts->count(),
                'active_count' => $shifts->where('is_active', true)->count(),
                'overnight_count' => $shifts->where('is_overnight', true)->count(),
                'assigned_employees_count' => (int) $shifts->sum('employees_count'),
            ],
        ]);
    }

    /**
     * Create a new work shift template.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name_ar' => 'required|string|max:120',
            'name_en' => 'nullable|string|max:120',
            'start_time' => 'required|date_format:H:i',
            'end_time' => 'required|date_format:H:i',
            'grace_minutes' => 'nullable|integer|min:0|max:180',
            'overtime_after_hours' => 'nullable|numeric|min:1|max:24',
            'is_overnight' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        $isOvernight = array_key_exists('is_overnight', $validated) && $validated['is_overnight'] !== null
            ? (bool) $validated['is_overnight']
            : ($validated['end_time'] <= $validated['start_time']);

        $shift = WorkShift::create([
            'name_ar' => trim($validated['name_ar']),
            'name_en' => !empty($validated['name_en']) ? trim($validated['name_en']) : null,
            'start_time' => $validated['start_time'],
            'end_time' => $validated['end_time'],
            'grace_minutes' => (int) ($validated['grace_minutes'] ?? 15),
            'overtime_after_hours' => round((float) ($validated['overtime_after_hours'] ?? 8.0), 2),
            'is_overnight' => $isOvernight,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $shift->loadCount('employees');

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء قالب الوردية بنجاح',
            'data' => $shift,
        ], 201);
    }

    /**
     * Update an existing work shift template.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $shift = WorkShift::findOrFail($id);

        $validated = $request->validate([
            'name_ar' => 'sometimes|required|string|max:120',
            'name_en' => 'nullable|string|max:120',
            'start_time' => 'sometimes|required|date_format:H:i',
            'end_time' => 'sometimes|required|date_format:H:i',
            'grace_minutes' => 'nullable|integer|min:0|max:180',
            'overtime_after_hours' => 'nullable|numeric|min:1|max:24',
            'is_overnight' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        if (array_key_exists('name_ar', $validated)) {
            $shift->name_ar = trim((string) $validated['name_ar']);
        }
        if (array_key_exists('name_en', $validated)) {
            $shift->name_en = !empty($validated['name_en']) ? trim((string) $validated['name_en']) : null;
        }
        if (array_key_exists('start_time', $validated)) {
            $shift->start_time = (string) $validated['start_time'];
        }
        if (array_key_exists('end_time', $validated)) {
            $shift->end_time = (string) $validated['end_time'];
        }
        if (array_key_exists('grace_minutes', $validated) && $validated['grace_minutes'] !== null) {
            $shift->grace_minutes = (int) $validated['grace_minutes'];
        }
        if (array_key_exists('overtime_after_hours', $validated) && $validated['overtime_after_hours'] !== null) {
            $shift->overtime_after_hours = round((float) $validated['overtime_after_hours'], 2);
        }
        if (array_key_exists('is_overnight', $validated) && $validated['is_overnight'] !== null) {
            $shift->is_overnight = (bool) $validated['is_overnight'];
        } elseif (array_key_exists('start_time', $validated) || array_key_exists('end_time', $validated)) {
            $shift->is_overnight = $shift->end_time <= $shift->start_time;
        }
        if (array_key_exists('is_active', $validated) && $validated['is_active'] !== null) {
            $shift->is_active = (bool) $validated['is_active'];
        }

        $shift->save();
        $shift->loadCount('employees');

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث قالب الوردية بنجاح',
            'data' => $shift,
        ]);
    }

    /**
     * Delete a work shift template (assigned employees are detached via nullOnDelete).
     */
    public function destroy(int $id): JsonResponse
    {
        $shift = WorkShift::withCount('employees')->findOrFail($id);
        $detachedCount = (int) ($shift->employees_count ?? 0);
        $shift->delete();

        return response()->json([
            'success' => true,
            'message' => $detachedCount > 0
                ? "تم حذف قالب الوردية وفك ارتباطه عن {$detachedCount} موظف"
                : 'تم حذف قالب الوردية بنجاح',
        ]);
    }
}

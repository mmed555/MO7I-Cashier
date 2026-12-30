<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\EmployeeLeave;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class EmployeeLeaveController extends Controller
{
    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : ($request->user()?->tenant_id ?? null);

        return $tenantId ? (int) $tenantId : null;
    }

    private function employeeRule(?int $tenantId): \Illuminate\Validation\Rules\Exists
    {
        return Rule::exists('employees', 'id')->where(function ($q) use ($tenantId) {
            if ($tenantId) {
                $q->where('tenant_id', $tenantId);
            }
            $q->whereNull('deleted_at');
        });
    }

    private function leaveTypeLabelAr(string $type): string
    {
        return match ($type) {
            'annual' => 'سنوية',
            'sick' => 'مرضية',
            'unpaid' => 'بدون راتب',
            'emergency' => 'طارئة',
            default => $type,
        };
    }

    /**
     * List employee leave requests with filters and PostgreSQL-safe server stats.
     */
    public function index(Request $request): JsonResponse
    {
        $query = EmployeeLeave::with([
            'employee:id,name,code,department,job_title',
            'approver:id,name',
        ])->latest('start_date')->latest('id');

        if ($request->filled('employee_id')) {
            $query->where('employee_id', (int) $request->employee_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('leave_type')) {
            $query->where('leave_type', $request->leave_type);
        }

        if ($request->filled('from_date')) {
            $query->whereDate('end_date', '>=', $request->from_date);
        }

        if ($request->filled('to_date')) {
            $query->whereDate('start_date', '<=', $request->to_date);
        }

        if ($request->filled('search')) {
            $search = (string) $request->search;
            $query->whereHas('employee', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%");
            });
        }

        $statsQuery = (clone $query)->reorder();
        $stats = [
            'pending_count' => (clone $statsQuery)->where('status', 'pending')->count(),
            'approved_count' => (clone $statsQuery)->where('status', 'approved')->count(),
            'rejected_count' => (clone $statsQuery)->where('status', 'rejected')->count(),
            'total_days_approved' => (int) (clone $statsQuery)->where('status', 'approved')->sum('days_count'),
            'unpaid_days_approved' => (int) (clone $statsQuery)
                ->where('status', 'approved')
                ->where('leave_type', 'unpaid')
                ->sum('days_count'),
        ];

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $leaves = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $leaves,
            'stats' => $stats,
        ]);
    }

    /**
     * Create a new employee leave request (rejects overlapping active/pending requests).
     */
    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'employee_id' => ['required', 'integer', $this->employeeRule($tenantId)],
            'leave_type' => 'required|in:annual,sick,unpaid,emergency',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'notes' => 'nullable|string|max:1000',
        ]);

        $start = Carbon::parse($validated['start_date'])->startOfDay();
        $end = Carbon::parse($validated['end_date'])->startOfDay();
        $daysCount = (int) $start->diffInDays($end) + 1;

        $hasOverlap = EmployeeLeave::where('employee_id', $validated['employee_id'])
            ->whereIn('status', ['pending', 'approved'])
            ->whereDate('start_date', '<=', $end->toDateString())
            ->whereDate('end_date', '>=', $start->toDateString())
            ->exists();

        if ($hasOverlap) {
            return response()->json([
                'success' => false,
                'message' => 'يوجد طلب إجازة معلق أو معتمد يتداخل مع هذه الفترة لنفس الموظف.',
            ], 422);
        }

        $leave = EmployeeLeave::create([
            'employee_id' => (int) $validated['employee_id'],
            'leave_type' => $validated['leave_type'],
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'days_count' => $daysCount,
            'status' => 'pending',
            'notes' => $validated['notes'] ?? null,
        ]);

        $leave->load(['employee:id,name,code,department,job_title', 'approver:id,name']);

        return response()->json([
            'success' => true,
            'message' => "تم تسجيل طلب الإجازة ({$daysCount} يوم) بنجاح وهو بانتظار الاعتماد",
            'data' => $leave,
        ], 201);
    }

    /**
     * Approve a leave request and mark attendance dates as excused (without overwriting clocked-in records).
     */
    public function approve(int $id, Request $request): JsonResponse
    {
        $leave = EmployeeLeave::findOrFail($id);

        if ($leave->status === 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'هذا الطلب معتمد بالفعل مسبقاً',
            ], 422);
        }

        $userId = auth()->id();
        $typeLabel = $this->leaveTypeLabelAr((string) $leave->leave_type);

        DB::transaction(function () use ($leave, $userId, $typeLabel) {
            $leave->status = 'approved';
            $leave->approved_by = $userId;
            $leave->approved_at = now();
            $leave->save();

            $period = CarbonPeriod::create(
                Carbon::parse($leave->start_date)->startOfDay(),
                Carbon::parse($leave->end_date)->startOfDay()
            );

            foreach ($period as $day) {
                $dateStr = $day->toDateString();
                $existingLog = AttendanceLog::where('employee_id', $leave->employee_id)
                    ->whereDate('date', $dateStr)
                    ->first();

                if ($existingLog && $existingLog->clock_in !== null) {
                    continue;
                }

                AttendanceLog::updateOrCreate(
                    [
                        'employee_id' => $leave->employee_id,
                        'date' => $dateStr,
                    ],
                    [
                        'work_hours' => 0,
                        'late_minutes' => 0,
                        'overtime_minutes' => 0,
                        'status' => 'excused',
                        'notes' => "إجازة معتمدة ({$typeLabel})" . ($leave->notes ? " — {$leave->notes}" : ''),
                    ]
                );
            }
        });

        $leave->load(['employee:id,name,code,department,job_title', 'approver:id,name']);

        $extraNote = $leave->leave_type === 'unpaid'
            ? ' وسيتم خصمها تلقائياً في مسير الرواتب.'
            : '.';

        return response()->json([
            'success' => true,
            'message' => "تم اعتماد الإجازة وتحديث أيامها في الحضور كـ (معذور){$extraNote}",
            'data' => $leave,
        ]);
    }

    /**
     * Reject a leave request.
     */
    public function reject(int $id, Request $request): JsonResponse
    {
        $leave = EmployeeLeave::findOrFail($id);

        if ($leave->status === 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن رفض إجازة معتمدة مسبقاً',
            ], 422);
        }

        $validated = $request->validate([
            'notes' => 'nullable|string|max:1000',
        ]);

        $leave->status = 'rejected';
        $leave->approved_by = auth()->id();
        $leave->approved_at = now();
        if (!empty($validated['notes'])) {
            $leave->notes = trim(($leave->notes ? $leave->notes . "\n" : '') . 'سبب الرفض: ' . $validated['notes']);
        }
        $leave->save();

        $leave->load(['employee:id,name,code,department,job_title', 'approver:id,name']);

        return response()->json([
            'success' => true,
            'message' => 'تم رفض طلب الإجازة',
            'data' => $leave,
        ]);
    }

    /**
     * Delete a pending or rejected leave request.
     */
    public function destroy(int $id): JsonResponse
    {
        $leave = EmployeeLeave::findOrFail($id);

        if ($leave->status === 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف إجازة معتمدة بعد تسجيلها في الحضور.',
            ], 422);
        }

        $leave->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف طلب الإجازة بنجاح',
        ]);
    }
}

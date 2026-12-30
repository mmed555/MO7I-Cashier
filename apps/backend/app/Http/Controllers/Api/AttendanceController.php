<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AttendanceController extends Controller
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

    private function calculateWorkAndOvertime(Carbon $clockIn, Carbon $clockOut, float $overtimeAfterHours = 8.0): array
    {
        $out = $clockOut->copy();
        if ($out->lessThan($clockIn)) {
            // Support overnight shifts crossing midnight
            $out->addDay();
        }
        $totalMinutes = max(0, (int) $clockIn->diffInMinutes($out, false));
        $workHours = round($totalMinutes / 60, 2);
        $threshold = $overtimeAfterHours > 0 ? $overtimeAfterHours : 8.0;
        $overtimeMinutes = $workHours > $threshold ? (int) round(($workHours - $threshold) * 60) : 0;

        return [$workHours, $overtimeMinutes];
    }

    /**
     * List attendance logs with filters and server-side stats
     */
    public function index(Request $request): JsonResponse
    {
        $query = AttendanceLog::with(['employee:id,name,code,job_title,department,work_shift_id', 'employee.workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight'])
            ->latest('date')
            ->latest('id');

        if ($request->filled('employee_id')) {
            $query->where('employee_id', $request->employee_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('date')) {
            $query->whereDate('date', $request->date);
        }

        if ($request->filled('from_date')) {
            $query->whereDate('date', '>=', $request->from_date);
        }

        if ($request->filled('to_date')) {
            $query->whereDate('date', '<=', $request->to_date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->whereHas('employee', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%");
            });
        }

        $statsQuery = (clone $query)->reorder();
        $stats = [
            'total_records' => (clone $statsQuery)->count(),
            'present_count' => (clone $statsQuery)->whereIn('status', ['present', 'late'])->count(),
            'late_count' => (clone $statsQuery)->where('status', 'late')->count(),
            'absent_count' => (clone $statsQuery)->where('status', 'absent')->count(),
            'half_day_count' => (clone $statsQuery)->where('status', 'half_day')->count(),
            'excused_count' => (clone $statsQuery)->where('status', 'excused')->count(),
            'total_work_hours' => (float) round((clone $statsQuery)->sum('work_hours'), 2),
            'total_late_minutes' => (int) (clone $statsQuery)->sum('late_minutes'),
            'total_overtime_minutes' => (int) (clone $statsQuery)->sum('overtime_minutes'),
        ];

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $logs = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $logs,
            'stats' => $stats,
        ]);
    }

    /**
     * Clock In attendance
     */
    public function clockIn(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $validated = $request->validate([
            'employee_id' => ['required', 'integer', $this->employeeRule($tenantId)],
            'date' => 'nullable|date',
            'clock_in' => 'nullable|date',
            'shift_start' => 'nullable|date_format:H:i',
            'notes' => 'nullable|string',
        ]);

        $employee = Employee::with('workShift')->findOrFail($validated['employee_id']);
        $shift = $employee->workShift;
        $date = !empty($validated['date']) ? Carbon::parse($validated['date'])->toDateString() : now()->toDateString();
        $clockIn = !empty($validated['clock_in']) ? Carbon::parse($validated['clock_in']) : now();

        $shiftStartTime = $validated['shift_start'] ?? ($shift?->start_time ?: '09:00');
        $graceMinutes = $shift ? (int) $shift->grace_minutes : 15;
        $overtimeAfterHours = $shift ? (float) $shift->overtime_after_hours : 8.0;
        $expectedShiftStart = Carbon::parse($date . ' ' . $shiftStartTime);

        $lateMinutes = 0;
        if ($clockIn->greaterThan($expectedShiftStart)) {
            $lateMinutes = (int) $expectedShiftStart->diffInMinutes($clockIn, false);
        }

        $status = $lateMinutes > $graceMinutes ? 'late' : 'present';

        $log = AttendanceLog::firstOrNew([
            'employee_id' => $employee->id,
            'date' => $date,
        ]);

        $log->clock_in = $clockIn;
        $log->late_minutes = max(0, $lateMinutes);
        $log->status = $status;

        if ($log->clock_out) {
            [$workHours, $overtimeMinutes] = $this->calculateWorkAndOvertime($clockIn, Carbon::parse($log->clock_out), $overtimeAfterHours);
            $log->work_hours = $workHours;
            $log->overtime_minutes = $overtimeMinutes;
        }

        if (!empty($validated['notes'])) {
            $log->notes = $validated['notes'];
        }
        $log->save();
        $log->load(['employee:id,name,code,job_title,department,work_shift_id', 'employee.workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight']);

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل الحضور بنجاح' . ($lateMinutes > 0 ? " (تأخير {$lateMinutes} دقيقة)" : ''),
            'data' => $log,
        ], 200);
    }

    /**
     * Clock Out attendance
     */
    public function clockOut(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $validated = $request->validate([
            'employee_id' => ['required', 'integer', $this->employeeRule($tenantId)],
            'date' => 'nullable|date',
            'clock_out' => 'nullable|date',
            'notes' => 'nullable|string',
        ]);

        $employee = Employee::with('workShift')->findOrFail($validated['employee_id']);
        $overtimeAfterHours = $employee->workShift ? (float) $employee->workShift->overtime_after_hours : 8.0;
        $date = !empty($validated['date']) ? Carbon::parse($validated['date'])->toDateString() : now()->toDateString();
        $clockOut = !empty($validated['clock_out']) ? Carbon::parse($validated['clock_out']) : now();

        $log = AttendanceLog::where('employee_id', $employee->id)
            ->whereDate('date', $date)
            ->first();

        if (!$log) {
            $log = new AttendanceLog([
                'employee_id' => $employee->id,
                'date' => $date,
                'status' => 'present',
            ]);
        }

        $log->clock_out = $clockOut;

        if ($log->clock_in) {
            [$workHours, $overtimeMinutes] = $this->calculateWorkAndOvertime(Carbon::parse($log->clock_in), $clockOut, $overtimeAfterHours);
            $log->work_hours = $workHours;
            $log->overtime_minutes = $overtimeMinutes;
        }

        if (!empty($validated['notes'])) {
            $log->notes = $validated['notes'];
        }

        $log->save();
        $log->load(['employee:id,name,code,job_title,department,work_shift_id', 'employee.workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight']);

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل الانصراف بنجاح. ساعات العمل: ' . ($log->work_hours ?? 0) . ' ساعة',
            'data' => $log,
        ]);
    }

    /**
     * Manual attendance entry or adjustment
     */
    public function storeManual(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $validated = $request->validate([
            'employee_id' => ['required', 'integer', $this->employeeRule($tenantId)],
            'date' => 'required|date',
            'clock_in' => 'nullable|date',
            'clock_out' => 'nullable|date',
            'work_hours' => 'nullable|numeric|min:0',
            'late_minutes' => 'nullable|integer|min:0',
            'overtime_minutes' => 'nullable|integer|min:0',
            'status' => 'required|in:present,late,absent,excused,half_day',
            'notes' => 'nullable|string',
        ]);

        $employee = Employee::with('workShift')->findOrFail($validated['employee_id']);
        $overtimeAfterHours = $employee->workShift ? (float) $employee->workShift->overtime_after_hours : 8.0;

        $clockIn = !empty($validated['clock_in']) ? Carbon::parse($validated['clock_in']) : null;
        $clockOut = !empty($validated['clock_out']) ? Carbon::parse($validated['clock_out']) : null;

        $workHours = array_key_exists('work_hours', $validated) && $validated['work_hours'] !== null
            ? (float) $validated['work_hours']
            : null;
        $overtimeMinutes = array_key_exists('overtime_minutes', $validated) && $validated['overtime_minutes'] !== null
            ? (int) $validated['overtime_minutes']
            : null;

        if ($clockIn && $clockOut && ($workHours === null || $overtimeMinutes === null)) {
            [$calcHours, $calcOvertime] = $this->calculateWorkAndOvertime($clockIn, $clockOut, $overtimeAfterHours);
            if ($workHours === null) {
                $workHours = $calcHours;
            }
            if ($overtimeMinutes === null) {
                $overtimeMinutes = $calcOvertime;
            }
        }

        $log = AttendanceLog::updateOrCreate(
            [
                'employee_id' => $validated['employee_id'],
                'date' => Carbon::parse($validated['date'])->toDateString(),
            ],
            [
                'clock_in' => $clockIn,
                'clock_out' => $clockOut,
                'work_hours' => $workHours ?? 0,
                'late_minutes' => $validated['late_minutes'] ?? 0,
                'overtime_minutes' => $overtimeMinutes ?? 0,
                'status' => $validated['status'],
                'notes' => $validated['notes'] ?? null,
            ]
        );

        $log->load('employee:id,name,code,job_title,department');

        return response()->json([
            'success' => true,
            'message' => 'تم حفظ سجل الحضور يدوياً بنجاح',
            'data' => $log,
        ]);
    }

    /**
     * Attendance monthly summary
     */
    public function summary(Request $request): JsonResponse
    {
        $month = (int) $request->input('month', now()->month);
        $year = (int) $request->input('year', now()->year);

        $query = AttendanceLog::with('employee:id,name,code,department')
            ->whereYear('date', $year)
            ->whereMonth('date', $month);

        if ($request->filled('employee_id')) {
            $query->where('employee_id', $request->employee_id);
        }

        $logs = $query->get();

        $stats = [
            'total_records' => $logs->count(),
            'present_count' => $logs->whereIn('status', ['present', 'late'])->count(),
            'late_count' => $logs->where('status', 'late')->count(),
            'absent_count' => $logs->where('status', 'absent')->count(),
            'half_day_count' => $logs->where('status', 'half_day')->count(),
            'excused_count' => $logs->where('status', 'excused')->count(),
            'total_late_minutes' => (int) $logs->sum('late_minutes'),
            'total_overtime_minutes' => (int) $logs->sum('overtime_minutes'),
            'total_work_hours' => (float) round($logs->sum('work_hours'), 2),
        ];

        return response()->json([
            'success' => true,
            'data' => [
                'month' => $month,
                'year' => $year,
                'stats' => $stats,
            ],
        ]);
    }
}

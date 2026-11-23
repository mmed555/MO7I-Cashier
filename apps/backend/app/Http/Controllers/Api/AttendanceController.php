<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\Employee;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    /**
     * List attendance logs with filters
     */
    public function index(Request $request): JsonResponse
    {
        $query = AttendanceLog::with(['employee:id,name,code,job_title,department'])->latest('date')->latest('id');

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

        $perPage = (int) $request->input('per_page', 25);
        $logs = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $logs,
        ]);
    }

    /**
     * Clock In attendance
     */
    public function clockIn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'employee_id' => 'required|exists:employees,id',
            'date' => 'nullable|date',
            'clock_in' => 'nullable|date',
            'shift_start' => 'nullable|date_format:H:i',
            'notes' => 'nullable|string',
        ]);

        $employee = Employee::findOrFail($validated['employee_id']);
        $date = !empty($validated['date']) ? Carbon::parse($validated['date'])->toDateString() : now()->toDateString();
        $clockIn = !empty($validated['clock_in']) ? Carbon::parse($validated['clock_in']) : now();

        $shiftStartTime = $validated['shift_start'] ?? '09:00';
        $expectedShiftStart = Carbon::parse($date . ' ' . $shiftStartTime);

        $lateMinutes = 0;
        if ($clockIn->greaterThan($expectedShiftStart)) {
            $lateMinutes = (int) $expectedShiftStart->diffInMinutes($clockIn);
        }

        $status = $lateMinutes > 15 ? 'late' : 'present';

        $log = AttendanceLog::firstOrNew([
            'employee_id' => $employee->id,
            'date' => $date,
        ]);

        $log->clock_in = $clockIn;
        $log->late_minutes = $lateMinutes;
        $log->status = $status;
        if (!empty($validated['notes'])) {
            $log->notes = $validated['notes'];
        }
        $log->save();
        $log->load('employee:id,name,code,job_title,department');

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
        $validated = $request->validate([
            'employee_id' => 'required|exists:employees,id',
            'date' => 'nullable|date',
            'clock_out' => 'nullable|date',
            'notes' => 'nullable|string',
        ]);

        $employee = Employee::findOrFail($validated['employee_id']);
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

        // Calculate work hours if clock_in exists
        if ($log->clock_in) {
            $clockIn = Carbon::parse($log->clock_in);
            $totalMinutes = (int) $clockIn->diffInMinutes($clockOut);
            $workHours = round($totalMinutes / 60, 2);
            $log->work_hours = $workHours;

            // Overtime beyond 8 hours
            if ($workHours > 8.0) {
                $log->overtime_minutes = (int) round(($workHours - 8.0) * 60);
            } else {
                $log->overtime_minutes = 0;
            }
        }

        if (!empty($validated['notes'])) {
            $log->notes = $validated['notes'];
        }

        $log->save();
        $log->load('employee:id,name,code,job_title,department');

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل الانصراف بنجاح. ساعات العمل: ' . $log->work_hours . ' ساعة',
            'data' => $log,
        ]);
    }

    /**
     * Manual attendance entry or adjustment
     */
    public function storeManual(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'employee_id' => 'required|exists:employees,id',
            'date' => 'required|date',
            'clock_in' => 'nullable|date',
            'clock_out' => 'nullable|date',
            'work_hours' => 'nullable|numeric|min:0',
            'late_minutes' => 'nullable|integer|min:0',
            'overtime_minutes' => 'nullable|integer|min:0',
            'status' => 'required|in:present,late,absent,excused,half_day',
            'notes' => 'nullable|string',
        ]);

        $log = AttendanceLog::updateOrCreate(
            [
                'employee_id' => $validated['employee_id'],
                'date' => $validated['date'],
            ],
            [
                'clock_in' => !empty($validated['clock_in']) ? Carbon::parse($validated['clock_in']) : null,
                'clock_out' => !empty($validated['clock_out']) ? Carbon::parse($validated['clock_out']) : null,
                'work_hours' => $validated['work_hours'] ?? 0,
                'late_minutes' => $validated['late_minutes'] ?? 0,
                'overtime_minutes' => $validated['overtime_minutes'] ?? 0,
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

        $logs = AttendanceLog::with('employee:id,name,code,department')
            ->whereYear('date', $year)
            ->whereMonth('date', $month)
            ->get();

        $stats = [
            'total_records' => $logs->count(),
            'present_count' => $logs->whereIn('status', ['present', 'late'])->count(),
            'late_count' => $logs->where('status', 'late')->count(),
            'absent_count' => $logs->where('status', 'absent')->count(),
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

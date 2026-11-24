<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\PayrollRecord;
use App\Services\QuotaGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class EmployeeController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {
    }

    /**
     * List employees with filtering and pagination
     */
    public function index(Request $request): JsonResponse
    {
        $query = Employee::with(['role', 'user'])->latest('id');

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('department')) {
            $query->where('department', $request->department);
        }

        if ($request->filled('role_id')) {
            $query->where('role_id', $request->role_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('national_id', 'like', "%{$search}%")
                  ->orWhere('username', 'like', "%{$search}%")
                  ->orWhere('job_title', 'like', "%{$search}%");
            });
        }

        if ($request->boolean('all')) {
            $employees = $query->get();
            return response()->json([
                'success' => true,
                'data' => $employees,
            ]);
        }

        $perPage = (int) $request->input('per_page', 20);
        $employees = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $employees,
        ]);
    }

    /**
     * Store new employee
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'code' => 'nullable|string|max:50',
            'username' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:255',
            'national_id' => 'nullable|string|size:14',
            'hire_date' => 'nullable|date',
            'base_salary' => 'required|numeric|min:0',
            'role_id' => 'nullable|exists:roles,id',
            'user_id' => 'nullable|exists:users,id',
            'pin_code' => 'nullable|string|min:4|max:6',
            'password' => 'nullable|string|min:6',
            'status' => 'nullable|in:active,suspended,vacation',
            'department' => 'nullable|string|max:100',
            'job_title' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);
        $this->quotaGuard->ensureWithinLimit($tenantId, 'employees');

        // Auto-generate employee code if missing
        if (empty($validated['code'])) {
            $count = Employee::count() + 1;
            $validated['code'] = 'EMP-' . str_pad((string)$count, 4, '0', STR_PAD_LEFT);
        }

        $data = [
            'name' => $validated['name'],
            'code' => $validated['code'],
            'username' => $validated['username'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'address' => $validated['address'] ?? null,
            'national_id' => $validated['national_id'] ?? null,
            'hire_date' => $validated['hire_date'] ?? now()->toDateString(),
            'base_salary' => $validated['base_salary'],
            'role_id' => $validated['role_id'] ?? null,
            'user_id' => $validated['user_id'] ?? null,
            'status' => $validated['status'] ?? 'active',
            'department' => $validated['department'] ?? null,
            'job_title' => $validated['job_title'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ];

        if (!empty($validated['pin_code'])) {
            $data['pin_code_hash'] = Hash::make($validated['pin_code']);
        }

        if (!empty($validated['password'])) {
            $data['password_hash'] = Hash::make($validated['password']);
        }

        $employee = Employee::create($data);
        $employee->load(['role', 'user']);

        return response()->json([
            'success' => true,
            'message' => 'تم إضافة الموظف بنجاح',
            'data' => $employee,
        ], 201);
    }

    /**
     * Show employee profile with details
     */
    public function show(int $id): JsonResponse
    {
        $employee = Employee::with([
            'role',
            'user',
            'attendanceLogs' => fn($q) => $q->latest('date')->limit(15),
            'advances' => fn($q) => $q->latest('id')->limit(15),
            'payrolls' => fn($q) => $q->latest('id')->limit(15),
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $employee,
        ]);
    }

    /**
     * Update employee record
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $employee = Employee::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'code' => 'nullable|string|max:50',
            'username' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:255',
            'national_id' => 'nullable|string|size:14',
            'hire_date' => 'nullable|date',
            'base_salary' => 'sometimes|required|numeric|min:0',
            'role_id' => 'nullable|exists:roles,id',
            'user_id' => 'nullable|exists:users,id',
            'pin_code' => 'nullable|string|min:4|max:6',
            'password' => 'nullable|string|min:6',
            'status' => 'nullable|in:active,suspended,vacation',
            'department' => 'nullable|string|max:100',
            'job_title' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        if (isset($validated['name'])) $employee->name = $validated['name'];
        if (array_key_exists('code', $validated)) $employee->code = $validated['code'];
        if (array_key_exists('username', $validated)) $employee->username = $validated['username'];
        if (array_key_exists('phone', $validated)) $employee->phone = $validated['phone'];
        if (array_key_exists('address', $validated)) $employee->address = $validated['address'];
        if (array_key_exists('national_id', $validated)) $employee->national_id = $validated['national_id'];
        if (array_key_exists('hire_date', $validated)) $employee->hire_date = $validated['hire_date'];
        if (isset($validated['base_salary'])) $employee->base_salary = $validated['base_salary'];
        if (array_key_exists('role_id', $validated)) $employee->role_id = $validated['role_id'];
        if (array_key_exists('user_id', $validated)) $employee->user_id = $validated['user_id'];
        if (isset($validated['status'])) $employee->status = $validated['status'];
        if (array_key_exists('department', $validated)) $employee->department = $validated['department'];
        if (array_key_exists('job_title', $validated)) $employee->job_title = $validated['job_title'];
        if (array_key_exists('notes', $validated)) $employee->notes = $validated['notes'];

        if (!empty($validated['pin_code'])) {
            $employee->pin_code_hash = Hash::make($validated['pin_code']);
        }

        if (!empty($validated['password'])) {
            $employee->password_hash = Hash::make($validated['password']);
        }

        $employee->save();
        $employee->load(['role', 'user']);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الموظف بنجاح',
            'data' => $employee,
        ]);
    }

    /**
     * Soft delete employee
     */
    public function destroy(int $id): JsonResponse
    {
        $employee = Employee::findOrFail($id);
        $employee->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الموظف بنجاح',
        ]);
    }

    /**
     * Verify fast POS 4-6 digit PIN code for cashier switch
     */
    public function verifyPin(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pin_code' => 'required|string|min:4|max:6',
            'code' => 'nullable|string',
            'employee_id' => 'nullable|integer',
        ]);

        $query = Employee::where('status', 'active')->whereNotNull('pin_code_hash');

        if (!empty($validated['employee_id'])) {
            $query->where('id', $validated['employee_id']);
        } elseif (!empty($validated['code'])) {
            $query->where('code', $validated['code']);
        }

        $candidates = $query->with('role')->get();
        $matched = null;

        foreach ($candidates as $candidate) {
            if ($candidate->verifyPin($validated['pin_code'])) {
                $matched = $candidate;
                break;
            }
        }

        if (!$matched) {
            return response()->json([
                'success' => false,
                'message' => 'رمز الـ PIN غير صحيح أو الموظف غير نشط',
            ], 401);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم التحقق من الـ PIN بنجاح',
            'data' => [
                'employee' => $matched,
                'verified_at' => now(),
            ],
        ]);
    }

    /**
     * Employee Account Statement (كشف حساب الموظف)
     */
    public function statement(int $id, Request $request): JsonResponse
    {
        $employee = Employee::with(['role'])->findOrFail($id);

        $fromYear = $request->input('year');
        $fromMonth = $request->input('month');

        // Payroll history
        $payrollQuery = PayrollRecord::where('employee_id', $employee->id)->latest('year')->latest('month');
        if ($fromYear) {
            $payrollQuery->where('year', $fromYear);
        }
        if ($fromMonth) {
            $payrollQuery->where('month', $fromMonth);
        }
        $payrolls = $payrollQuery->get();

        // Advances history
        $advances = EmployeeAdvance::with('safe')->where('employee_id', $employee->id)->latest('id')->get();

        // Attendance stats
        $attendanceQuery = AttendanceLog::where('employee_id', $employee->id);
        if ($fromYear && $fromMonth) {
            $attendanceQuery->whereYear('date', $fromYear)->whereMonth('date', $fromMonth);
        }
        $totalDaysPresent = (clone $attendanceQuery)->whereIn('status', ['present', 'late'])->count();
        $totalLateMinutes = (clone $attendanceQuery)->sum('late_minutes');
        $totalWorkHours = (clone $attendanceQuery)->sum('work_hours');
        $totalOvertimeMinutes = (clone $attendanceQuery)->sum('overtime_minutes');

        // Financial totals
        $totalSalariesPaid = (float) $payrolls->where('payment_status', 'paid')->sum('net_salary');
        $totalAllowances = (float) $payrolls->sum('allowances');
        $totalOvertimePaid = (float) $payrolls->sum('overtime_amount');
        $totalLatePenalties = (float) $payrolls->sum('late_penalties');
        $totalOtherDeductions = (float) $payrolls->sum('deductions');
        $totalAdvancesDeducted = (float) $payrolls->sum('advances_deducted');

        $totalAdvancesDisbursed = (float) $advances->whereIn('status', ['disbursed', 'deducted'])->sum('amount');
        $outstandingAdvances = (float) $advances->where('status', 'disbursed')->sum('amount');

        return response()->json([
            'success' => true,
            'data' => [
                'employee' => $employee,
                'summary' => [
                    'base_salary' => (float) $employee->base_salary,
                    'total_salaries_paid' => $totalSalariesPaid,
                    'total_allowances' => $totalAllowances,
                    'total_overtime_paid' => $totalOvertimePaid,
                    'total_late_penalties' => $totalLatePenalties,
                    'total_other_deductions' => $totalOtherDeductions,
                    'total_advances_disbursed' => $totalAdvancesDisbursed,
                    'total_advances_deducted' => $totalAdvancesDeducted,
                    'outstanding_advances' => $outstandingAdvances,
                    'attendance' => [
                        'days_present' => $totalDaysPresent,
                        'total_work_hours' => (float) $totalWorkHours,
                        'late_minutes' => (int) $totalLateMinutes,
                        'overtime_minutes' => (int) $totalOvertimeMinutes,
                    ],
                ],
                'payrolls' => $payrolls,
                'advances' => $advances,
            ],
        ]);
    }
}

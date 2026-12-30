<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\PayrollRecord;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\QuotaGuardService;
use App\Support\CurrencyHelper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class EmployeeController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
        private readonly AuditLogService $auditLogService,
    ) {
    }

    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : ($request->user()?->tenant_id ?? null);

        return $tenantId ? (int) $tenantId : null;
    }

    private function roleRule(?int $tenantId): \Illuminate\Validation\Rules\Exists
    {
        return Rule::exists('roles', 'id')->where(function ($q) use ($tenantId) {
            if ($tenantId) {
                $q->where('tenant_id', $tenantId)->orWhereNull('tenant_id');
            }
        });
    }

    private function userRule(?int $tenantId): \Illuminate\Validation\Rules\Exists
    {
        return Rule::exists('users', 'id')->where(function ($q) use ($tenantId) {
            if ($tenantId) {
                $q->where('tenant_id', $tenantId);
            }
        });
    }

    private function workShiftRule(?int $tenantId): \Illuminate\Validation\Rules\Exists
    {
        return Rule::exists('work_shifts', 'id')->where(function ($q) use ($tenantId) {
            if ($tenantId) {
                $q->where('tenant_id', $tenantId);
            }
        });
    }

    private function nationalIdRule(?int $tenantId): array
    {
        $currency = strtoupper((string) CurrencyHelper::resolveCode($tenantId));
        if ($currency === 'EGP') {
            return ['nullable', 'string', 'size:14'];
        }
        return ['nullable', 'string', 'min:6', 'max:25'];
    }

    private function generateNextCode(?int $tenantId): string
    {
        $codes = Employee::withTrashed()
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->where('code', 'like', 'EMP-%')
            ->pluck('code');

        $max = 0;
        foreach ($codes as $code) {
            if (preg_match('/^EMP-(\d+)$/', (string) $code, $m)) {
                $num = (int) $m[1];
                if ($num > $max) {
                    $max = $num;
                }
            }
        }

        return 'EMP-' . str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    private function deriveUserTypeFromRole(?int $roleId): string
    {
        if (!$roleId) {
            return 'cashier';
        }
        $role = Role::find($roleId);
        $nameEn = strtolower((string) ($role?->name_en ?? ''));
        $nameAr = (string) ($role?->name_ar ?? '');

        if (str_contains($nameEn, 'admin') || str_contains($nameAr, 'مدير المتجر')) {
            return 'admin';
        }
        if (str_contains($nameEn, 'supervisor') || str_contains($nameEn, 'manager') || str_contains($nameAr, 'مشرف')) {
            return 'manager';
        }
        if (str_contains($nameEn, 'accountant') || str_contains($nameAr, 'محاسب')) {
            return 'accountant';
        }
        if (str_contains($nameEn, 'driver') || str_contains($nameEn, 'courier') || str_contains($nameAr, 'مندوب')) {
            return 'driver';
        }

        return 'cashier';
    }

    private function roleRank(string $userType): int
    {
        return match (strtolower($userType)) {
            'super_admin' => 5,
            'owner' => 4,
            'admin', 'tenant_admin' => 3,
            'manager', 'accountant' => 2,
            default => 1,
        };
    }

    private function revokeUserTokens(User $user, ?User $actor): int
    {
        $actorToken = $actor?->currentAccessToken();
        $actorTokenId = $actorToken instanceof PersonalAccessToken ? $actorToken->id : null;

        $query = $user->tokens();
        if ($actor && (int) $actor->id === (int) $user->id && $actorTokenId !== null) {
            $query->where('id', '!=', $actorTokenId);
        }

        return $query->delete();
    }

    /**
     * Keep a linked login User's role_id and user_type in sync with the Employee's RBAC role.
     * Prevents downgrading super_admin/owner or the sole active admin of a tenant.
     * Revokes Sanctum tokens on privilege downgrade only and records an audit entry.
     */
    private function syncLinkedUserRoleAndType(
        int $userId,
        ?int $roleId,
        ?int $tenantId,
        ?User $actor = null,
        ?Request $request = null,
    ): void {
        $user = User::query()
            ->where('id', $userId)
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->first();

        if (!$user) {
            return;
        }

        $beforeRoleId = $user->role_id;
        $beforeUserType = strtolower((string) ($user->user_type ?? ''));
        $updates = ['role_id' => $roleId];

        if ($roleId !== null) {
            $derivedType = $this->deriveUserTypeFromRole($roleId);

            if (!in_array($beforeUserType, ['super_admin', 'owner'], true)) {
                $isAdminType = in_array($beforeUserType, ['admin', 'tenant_admin'], true);
                $isDowngradingAdmin = $isAdminType && !in_array($derivedType, ['admin', 'tenant_admin'], true);

                if ($isDowngradingAdmin) {
                    $otherActiveAdmins = User::query()
                        ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                        ->where('id', '!=', $user->id)
                        ->where('is_active', true)
                        ->whereIn('user_type', ['admin', 'owner', 'tenant_admin'])
                        ->count();

                    if ($otherActiveAdmins > 0) {
                        $updates['user_type'] = $derivedType;
                    }
                } else {
                    $updates['user_type'] = $derivedType;
                }
            }
        }

        $user->update($updates);

        $afterRoleId = $user->role_id;
        $afterUserType = strtolower((string) ($user->user_type ?? ''));

        if ($beforeRoleId !== $afterRoleId || $beforeUserType !== $afterUserType) {
            $isDowngrade = $this->roleRank($afterUserType) < $this->roleRank($beforeUserType);
            $tokensRevoked = $isDowngrade ? $this->revokeUserTokens($user, $actor) : 0;

            $this->auditLogService->record(
                action: $isDowngrade ? 'rbac.user_demoted' : 'rbac.user_role_changed',
                actor: $actor,
                targetType: 'user',
                targetId: $user->id,
                tenantId: $tenantId,
                metadata: [
                    'before_role_id' => $beforeRoleId,
                    'after_role_id' => $afterRoleId,
                    'before_user_type' => $beforeUserType,
                    'after_user_type' => $afterUserType,
                    'tokens_revoked' => $tokensRevoked,
                ],
                request: $request,
            );
        }
    }

    /**
     * List employees with filtering, server-side KPIs, and pagination
     */
    public function index(Request $request): JsonResponse
    {
        $query = Employee::with(['role', 'workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight', 'user:id,name,email,user_type,role_id,is_active'])->latest('id');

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

        $statsBase = Employee::query();
        $stats = [
            'total_count' => (clone $statsBase)->count(),
            'active_count' => (clone $statsBase)->where('status', 'active')->count(),
            'vacation_count' => (clone $statsBase)->where('status', 'vacation')->count(),
            'suspended_count' => (clone $statsBase)->where('status', 'suspended')->count(),
            'total_monthly_salaries' => (float) round((clone $statsBase)->where('status', 'active')->sum('base_salary'), 2),
            'without_role_count' => (clone $statsBase)->whereNull('role_id')->count(),
            'linked_users_count' => (clone $statsBase)->whereNotNull('user_id')->count(),
        ];

        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);
        $employees = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $employees,
            'stats' => $stats,
        ]);
    }

    /**
     * List tenant users available to link to an employee profile
     */
    public function userOptions(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $users = User::query()
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->select(['id', 'name', 'email', 'user_type', 'role_id', 'is_active'])
            ->orderBy('name')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $users,
        ]);
    }

    /**
     * Store new employee (optionally creating a linked login User and syncing role_id)
     */
    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'code' => 'nullable|string|max:50',
            'username' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:255',
            'national_id' => $this->nationalIdRule($tenantId),
            'hire_date' => 'nullable|date',
            'base_salary' => 'required|numeric|min:0',
            'role_id' => ['nullable', 'integer', $this->roleRule($tenantId)],
            'work_shift_id' => ['nullable', 'integer', $this->workShiftRule($tenantId)],
            'user_id' => ['nullable', 'integer', $this->userRule($tenantId)],
            'pin_code' => 'nullable|string|min:4|max:6',
            'password' => 'nullable|string|min:6',
            'status' => 'nullable|in:active,suspended,vacation',
            'department' => 'nullable|string|max:100',
            'job_title' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
            'create_user_account' => 'nullable|boolean',
            'email' => ['nullable', 'email', 'max:191', 'required_if:create_user_account,true', 'unique:users,email'],
            'user_password' => 'nullable|string|min:6|required_if:create_user_account,true',
        ]);

        $this->quotaGuard->ensureWithinLimit($tenantId, 'employees');

        if (empty($validated['code'])) {
            $validated['code'] = $this->generateNextCode($tenantId);
        }

        $employee = DB::transaction(function () use ($validated, $tenantId, $request) {
            $userId = $validated['user_id'] ?? null;

            if ($request->boolean('create_user_account') && empty($userId)) {
                $user = User::create([
                    'tenant_id' => $tenantId,
                    'role_id' => $validated['role_id'] ?? null,
                    'name' => $validated['name'],
                    'email' => $validated['email'],
                    'password' => Hash::make($validated['user_password']),
                    'user_type' => $this->deriveUserTypeFromRole($validated['role_id'] ?? null),
                    'is_active' => ($validated['status'] ?? 'active') === 'active',
                ]);
                $userId = $user->id;
            } elseif ($userId && !empty($validated['role_id'])) {
                $this->syncLinkedUserRoleAndType((int) $userId, (int) $validated['role_id'], $tenantId, $request->user(), $request);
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
                'work_shift_id' => $validated['work_shift_id'] ?? null,
                'user_id' => $userId,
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

            return Employee::create($data);
        });

        $employee->load(['role', 'workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight', 'user:id,name,email,user_type,role_id,is_active']);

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
            'workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight',
            'user:id,name,email,user_type,role_id,is_active',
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
     * Update employee record and sync role_id to linked User when present
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $employee = Employee::findOrFail($id);
        $tenantId = $this->resolveTenantId($request);
        $beforeStatus = (string) ($employee->status ?? '');

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'code' => 'nullable|string|max:50',
            'username' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'address' => 'nullable|string|max:255',
            'national_id' => $this->nationalIdRule($tenantId),
            'hire_date' => 'nullable|date',
            'base_salary' => 'sometimes|required|numeric|min:0',
            'role_id' => ['nullable', 'integer', $this->roleRule($tenantId)],
            'work_shift_id' => ['nullable', 'integer', $this->workShiftRule($tenantId)],
            'user_id' => ['nullable', 'integer', $this->userRule($tenantId)],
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
        if (array_key_exists('work_shift_id', $validated)) $employee->work_shift_id = $validated['work_shift_id'];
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

        // Keep linked login User's role_id and user_type in sync with Employee's RBAC role
        if ($employee->user_id && (array_key_exists('role_id', $validated) || array_key_exists('user_id', $validated))) {
            $this->syncLinkedUserRoleAndType(
                (int) $employee->user_id,
                $employee->role_id !== null ? (int) $employee->role_id : null,
                $tenantId,
                $request->user(),
                $request,
            );
        }

        // Revoke Sanctum tokens and audit when a linked employee is suspended
        if ($employee->user_id && $beforeStatus !== 'suspended' && $employee->status === 'suspended') {
            $linkedUser = User::query()
                ->where('id', $employee->user_id)
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first();

            if ($linkedUser) {
                $tokensRevoked = $this->revokeUserTokens($linkedUser, $request->user());
                $this->auditLogService->record(
                    action: 'rbac.user_suspended',
                    actor: $request->user(),
                    targetType: 'user',
                    targetId: $linkedUser->id,
                    tenantId: $tenantId,
                    metadata: [
                        'employee_id' => $employee->id,
                        'before_status' => $beforeStatus,
                        'after_status' => $employee->status,
                        'tokens_revoked' => $tokensRevoked,
                    ],
                    request: $request,
                );
            }
        }

        $employee->load(['role', 'workShift:id,name_ar,start_time,end_time,grace_minutes,overtime_after_hours,is_overnight', 'user:id,name,email,user_type,role_id,is_active']);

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
        $advances = EmployeeAdvance::with('safe:id,name_ar,name_en,code')->where('employee_id', $employee->id)->latest('id')->get();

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

        $totalAdvancesDisbursed = (float) $advances->whereIn('status', ['disbursed', 'partially_deducted', 'deducted'])->sum('amount');
        $outstandingAdvances = (float) $advances->whereIn('status', ['disbursed', 'partially_deducted'])->sum(fn ($adv) => (float) ($adv->remaining_amount ?? $adv->amount));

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

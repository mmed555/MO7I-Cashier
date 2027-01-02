<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\ChartOfAccount;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\EmployeeAdvanceDeduction;
use App\Models\EmployeeLeave;
use App\Models\PayrollRecord;
use App\Models\Safe;
use App\Services\AccountingService;
use App\Services\TreasuryService;
use Carbon\Carbon;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class PayrollController extends Controller
{
    protected TreasuryService $treasuryService;
    protected AccountingService $accountingService;

    public function __construct(TreasuryService $treasuryService, AccountingService $accountingService)
    {
        $this->treasuryService = $treasuryService;
        $this->accountingService = $accountingService;
    }

    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : ($request->user()?->tenant_id ?? null);

        return $tenantId ? (int) $tenantId : null;
    }

    /**
     * List payroll records with filters and PostgreSQL-safe server stats
     */
    public function index(Request $request): JsonResponse
    {
        $query = PayrollRecord::with(['employee:id,name,code,department,job_title,base_salary', 'safe:id,name_ar,name_en,code', 'paidBy:id,name'])
            ->latest('year')
            ->latest('month')
            ->latest('id');

        if ($request->filled('month')) {
            $query->where('month', (int) $request->month);
        }

        if ($request->filled('year')) {
            $query->where('year', (int) $request->year);
        }

        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }

        if ($request->filled('employee_id')) {
            $query->where('employee_id', $request->employee_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('payroll_number', 'like', "%{$search}%")
                  ->orWhereHas('employee', function ($empQ) use ($search) {
                      $empQ->where('name', 'like', "%{$search}%")
                           ->orWhere('code', 'like', "%{$search}%");
                  });
            });
        }

        // PostgreSQL requires removing ORDER BY before ungrouped aggregate queries
        $statsQuery = (clone $query)->reorder();
        $stats = [
            'total_net_payroll' => (float) round((clone $statsQuery)->sum('net_salary'), 2),
            'total_advances_deducted' => (float) round((clone $statsQuery)->sum('advances_deducted'), 2),
            'total_deductions' => (float) round((clone $statsQuery)->sum('deductions'), 2),
            'total_allowances' => (float) round((clone $statsQuery)->sum('allowances'), 2),
            'paid_count' => (clone $statsQuery)->where('payment_status', 'paid')->count(),
            'approved_count' => (clone $statsQuery)->where('payment_status', 'approved')->count(),
            'draft_count' => (clone $statsQuery)->where('payment_status', 'draft')->count(),
            'pending_count' => (clone $statsQuery)->whereIn('payment_status', ['draft', 'approved'])->count(),
        ];

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $records = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $records,
            'stats' => $stats,
        ]);
    }

    /**
     * Generate Monthly Payroll for employees (preserves existing manual adjustments on regenerate)
     */
    public function generate(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'month' => 'required|integer|min:1|max:12',
            'year' => 'required|integer|min:2020|max:2050',
            'employee_ids' => 'nullable|array',
            'employee_ids.*' => [
                'integer',
                Rule::exists('employees', 'id')->where(function ($q) use ($tenantId) {
                    if ($tenantId) {
                        $q->where('tenant_id', $tenantId);
                    }
                    $q->whereNull('deleted_at');
                }),
            ],
            'custom_adjustments' => 'nullable|array',
        ]);

        $month = (int) $validated['month'];
        $year = (int) $validated['year'];
        $deductionMonth = sprintf('%04d-%02d', $year, $month);

        $query = Employee::where('status', 'active');
        if (!empty($validated['employee_ids'])) {
            $query->whereIn('id', $validated['employee_ids']);
        }
        $employees = $query->get();

        if ($employees->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد موظفون نشطون لإصدار مسير الرواتب لهم',
            ], 422);
        }

        $generatedRecords = [];

        DB::transaction(function () use ($employees, $month, $year, $deductionMonth, $validated, &$generatedRecords) {
            foreach ($employees as $employee) {
                $existing = PayrollRecord::where('employee_id', $employee->id)
                    ->where('month', $month)
                    ->where('year', $year)
                    ->first();

                if ($existing && $existing->payment_status === 'paid') {
                    $generatedRecords[] = $existing->load(['employee', 'safe:id,name_ar,name_en,code', 'paidBy:id,name']);
                    continue;
                }

                $baseSalary = (float) $employee->base_salary;

                $attendanceLogs = AttendanceLog::where('employee_id', $employee->id)
                    ->whereYear('date', $year)
                    ->whereMonth('date', $month)
                    ->get();

                $totalLateMinutes = (int) $attendanceLogs->sum('late_minutes');
                $totalOvertimeMinutes = (int) $attendanceLogs->sum('overtime_minutes');

                // Standard work calculation: 240 hours per month
                $hourlyRate = $baseSalary > 0 ? round($baseSalary / 240, 2) : 0;
                $minuteRate = $hourlyRate > 0 ? ($hourlyRate / 60) : 0;

                $latePenalties = round($totalLateMinutes * $minuteRate, 2);
                $overtimeAmount = round(($totalOvertimeMinutes / 60) * $hourlyRate * 1.5, 2);

                // Approved unpaid leave days overlapping the payroll month deduct at daily rate (base_salary / 30)
                $monthStart = Carbon::createFromDate($year, $month, 1)->startOfDay();
                $monthEnd = $monthStart->copy()->endOfMonth()->startOfDay();
                $unpaidLeaveDays = 0;
                if (Schema::hasTable('employee_leaves')) {
                    $unpaidLeaves = EmployeeLeave::where('employee_id', $employee->id)
                        ->where('leave_type', 'unpaid')
                        ->where('status', 'approved')
                        ->whereDate('start_date', '<=', $monthEnd->toDateString())
                        ->whereDate('end_date', '>=', $monthStart->toDateString())
                        ->get();

                    foreach ($unpaidLeaves as $leave) {
                        $ls = Carbon::parse($leave->start_date)->startOfDay();
                        $le = Carbon::parse($leave->end_date)->startOfDay();
                        $overlapStart = $ls->greaterThan($monthStart) ? $ls : $monthStart;
                        $overlapEnd = $le->lessThan($monthEnd) ? $le : $monthEnd;
                        if ($overlapEnd->greaterThanOrEqualTo($overlapStart)) {
                            $unpaidLeaveDays += (int) $overlapStart->diffInDays($overlapEnd) + 1;
                        }
                    }
                }
                $dailyRate = $baseSalary > 0 ? ($baseSalary / 30) : 0;
                $unpaidLeaveDeduction = round($unpaidLeaveDays * $dailyRate, 2);

                // Preserve existing manual adjustments unless explicitly provided in request
                $empAdjustments = $validated['custom_adjustments'][$employee->id] ?? null;
                $allowances = is_array($empAdjustments) && array_key_exists('allowances', $empAdjustments)
                    ? round((float) $empAdjustments['allowances'], 2)
                    : (float) ($existing?->allowances ?? 0);
                $deductions = is_array($empAdjustments) && array_key_exists('deductions', $empAdjustments)
                    ? round((float) $empAdjustments['deductions'], 2)
                    : (float) ($existing?->deductions ?? 0);

                // Cap deducted advances to gross payable so net & double-entry GL stay balanced
                $grossPayable = max(0, round($baseSalary + $allowances + $overtimeAmount - $latePenalties - $unpaidLeaveDeduction - $deductions, 2));
                $rawAdvances = (float) EmployeeAdvance::where('employee_id', $employee->id)
                    ->whereIn('status', ['disbursed', 'partially_deducted'])
                    ->where('deduction_month', '<=', $deductionMonth)
                    ->sum('remaining_amount');
                $advancesDeducted = round(min($rawAdvances, $grossPayable), 2);
                $netSalary = max(0, round($grossPayable - $advancesDeducted, 2));

                $payrollNumber = $existing?->payroll_number ?? ('PAY-' . $year . str_pad((string)$month, 2, '0', STR_PAD_LEFT) . '-' . str_pad((string)$employee->id, 4, '0', STR_PAD_LEFT));

                $payload = [
                    'payroll_number' => $payrollNumber,
                    'base_salary' => $baseSalary,
                    'allowances' => $allowances,
                    'overtime_amount' => $overtimeAmount,
                    'deductions' => $deductions,
                    'late_penalties' => $latePenalties,
                    'advances_deducted' => $advancesDeducted,
                    'net_salary' => $netSalary,
                    'payment_status' => $existing?->payment_status ?? 'draft',
                ];
                if (Schema::hasColumn('payroll_records', 'unpaid_leave_days')) {
                    $payload['unpaid_leave_days'] = $unpaidLeaveDays;
                    $payload['unpaid_leave_deduction'] = $unpaidLeaveDeduction;
                }

                $record = PayrollRecord::updateOrCreate(
                    [
                        'employee_id' => $employee->id,
                        'month' => $month,
                        'year' => $year,
                    ],
                    $payload
                );

                $record->load(['employee', 'safe:id,name_ar,name_en,code', 'paidBy:id,name']);
                $generatedRecords[] = $record;
            }
        });

        return response()->json([
            'success' => true,
            'message' => "تم احتساب وتوليد مسير الرواتب لشهر {$month}/{$year} لعدد " . count($generatedRecords) . " موظف بنجاح",
            'data' => $generatedRecords,
        ]);
    }

    /**
     * Show single payroll record
     */
    public function show(int $id): JsonResponse
    {
        $record = PayrollRecord::with(['employee:id,name,code,department,job_title,phone,national_id', 'safe:id,name_ar,name_en,code', 'paidBy:id,name'])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $record,
        ]);
    }

    /**
     * Update allowances/deductions/notes on draft or approved payroll record
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'allowances' => 'sometimes|numeric|min:0',
            'deductions' => 'sometimes|numeric|min:0',
            'overtime_amount' => 'sometimes|numeric|min:0',
            'late_penalties' => 'sometimes|numeric|min:0',
            'notes' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($validated, $id) {
            $record = PayrollRecord::lockForUpdate()->findOrFail($id);

            if ($record->payment_status === 'paid') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن تعديل مسير راتب تم صرفه بالفعل',
                ], 422);
            }

            if (array_key_exists('allowances', $validated)) $record->allowances = round((float) $validated['allowances'], 2);
            if (array_key_exists('deductions', $validated)) $record->deductions = round((float) $validated['deductions'], 2);
            if (array_key_exists('overtime_amount', $validated)) $record->overtime_amount = round((float) $validated['overtime_amount'], 2);
            if (array_key_exists('late_penalties', $validated)) $record->late_penalties = round((float) $validated['late_penalties'], 2);
            if (array_key_exists('notes', $validated)) $record->notes = $validated['notes'];

            $deductionMonth = sprintf('%04d-%02d', $record->year, $record->month);
            $unpaidLeaveDeduction = (float) ($record->unpaid_leave_deduction ?? 0);
            $grossPayable = max(0, round(
                (float) $record->base_salary + (float) $record->allowances + (float) $record->overtime_amount
                - (float) $record->late_penalties - $unpaidLeaveDeduction - (float) $record->deductions,
                2
            ));
            $rawAdvances = (float) EmployeeAdvance::where('employee_id', $record->employee_id)
                ->whereIn('status', ['disbursed', 'partially_deducted'])
                ->where('deduction_month', '<=', $deductionMonth)
                ->lockForUpdate()
                ->pluck('remaining_amount')
                ->sum();

            $record->advances_deducted = round(min($rawAdvances, $grossPayable), 2);
            $record->net_salary = max(0, round($grossPayable - (float) $record->advances_deducted, 2));
            $record->save();
            $record->load(['employee:id,name,code,department,job_title,base_salary', 'safe:id,name_ar,name_en,code', 'paidBy:id,name']);

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث بنود المسير وإعادة احتساب الصافي بنجاح',
                'data' => $record,
            ]);
        });
    }

    /**
     * Delete a draft payroll record
     */
    public function destroy(int $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $record = PayrollRecord::lockForUpdate()->findOrFail($id);

            if ($record->payment_status !== 'draft') {
                return response()->json([
                    'success' => false,
                    'message' => 'يمكن حذف مسيرات الرواتب التي في حالة مسودة فقط',
                ], 422);
            }

            $record->delete();

            return response()->json([
                'success' => true,
                'message' => 'تم حذف مسودة مسير الراتب بنجاح',
            ]);
        });
    }

    /**
     * Bulk approve draft payroll records for a month/year (or specific IDs)
     */
    public function approveBulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'month' => 'nullable|integer|min:1|max:12',
            'year' => 'nullable|integer|min:2020|max:2050',
            'ids' => 'nullable|array',
            'ids.*' => 'integer',
        ]);

        if (empty($validated['ids']) && (empty($validated['month']) || empty($validated['year']))) {
            return response()->json([
                'success' => false,
                'message' => 'يرجى تحديد الشهر والسنة أو السجلات المراد اعتمادها',
            ], 422);
        }

        $count = DB::transaction(function () use ($validated) {
            $query = PayrollRecord::where('payment_status', 'draft')->orderBy('id')->lockForUpdate();
            if (!empty($validated['ids'])) {
                $query->whereIn('id', $validated['ids']);
            } else {
                $query->where('month', (int) $validated['month'])->where('year', (int) $validated['year']);
            }

            $ids = $query->pluck('id')->all();
            if ($ids === []) {
                return 0;
            }

            return PayrollRecord::whereIn('id', $ids)
                ->where('payment_status', 'draft')
                ->update(['payment_status' => 'approved', 'updated_at' => now()]);
        });

        return response()->json([
            'success' => true,
            'message' => "تم اعتماد {$count} مسير راتب بنجاح",
            'approved_count' => $count,
        ]);
    }

    /**
     * Approve payroll record
     */
    public function approve(int $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $record = PayrollRecord::lockForUpdate()->findOrFail($id);

            if ($record->payment_status === 'paid') {
                return response()->json([
                    'success' => false,
                    'message' => 'هذا المسير تم صرفه بالفعل مسبقاً',
                ], 422);
            }

            $updated = PayrollRecord::where('id', $record->id)
                ->where('payment_status', '!=', 'paid')
                ->update(['payment_status' => 'approved', 'updated_at' => now()]);

            if ($updated !== 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'تم تغيير حالة المسير بالفعل من طلب آخر',
                ], 422);
            }

            $record->refresh();

            return response()->json([
                'success' => true,
                'message' => 'تم اعتماد مسير الراتب بنجاح وجاهز للصرف',
                'data' => $record,
            ]);
        });
    }

    /**
     * Pay payroll record from safe
     */
    public function pay(int $id, Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $validated = $request->validate([
            'safe_id' => [
                'required',
                'integer',
                Rule::exists('safes', 'id')->where(function ($q) use ($tenantId) {
                    if ($tenantId) {
                        $q->where('tenant_id', $tenantId);
                    }
                }),
            ],
            'notes' => 'nullable|string',
        ]);

        $userId = auth()->id();

        try {
            return DB::transaction(function () use ($id, $validated, $userId) {
                $record = PayrollRecord::with(['employee'])
                    ->lockForUpdate()
                    ->findOrFail($id);

                if ($record->payment_status === 'paid') {
                    return response()->json([
                        'success' => false,
                        'message' => 'تم صرف هذا الراتب مسبقاً',
                    ], 422);
                }

                $safe = Safe::lockForUpdate()->findOrFail($validated['safe_id']);
                $employee = $record->employee;
                $netSalary = (float) $record->net_salary;
                $deductionMonth = sprintf('%04d-%02d', $record->year, $record->month);

                $updatePayload = [
                    'payment_status' => 'paid',
                    'safe_id' => $safe->id,
                    'paid_at' => now(),
                    'paid_by' => $userId,
                    'updated_at' => now(),
                ];
                if (!empty($validated['notes'])) {
                    $updatePayload['notes'] = $validated['notes'];
                }

                $claimed = PayrollRecord::where('id', $record->id)
                    ->where('payment_status', '!=', 'paid')
                    ->update($updatePayload);

                if ($claimed !== 1) {
                    return response()->json([
                        'success' => false,
                        'message' => 'تم صرف هذا الراتب مسبقاً',
                    ], 422);
                }

                if ($netSalary > 0) {
                    $this->treasuryService->recordTransaction(
                        safeId: $safe->id,
                        type: 'credit',
                        transactionType: 'payroll_payout',
                        amount: $netSalary,
                        description: "صرف مسير راتب الموظف: {$employee->name} لشهر {$record->month}/{$record->year} (رقم المسير: {$record->payroll_number})",
                        meta: [
                            'entity_type' => 'Employee',
                            'entity_id' => $employee->id,
                            'entity_name' => $employee->name,
                            'source_document_type' => 'PayrollRecord',
                            'source_document_id' => $record->id,
                            'source_document_number' => $record->payroll_number,
                            'created_by' => $userId,
                        ]
                    );
                }

                $this->postPayrollJournalEntry($record, $safe, $employee, $userId);
                $this->settleAdvancesForRecord($record, $deductionMonth);

                $record->refresh();
                $record->load(['employee', 'safe:id,name_ar,name_en,code', 'paidBy:id,name']);

                $sym = \App\Support\CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);
                $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';

                return response()->json([
                    'success' => true,
                    'message' => "تم صرف راتب الموظف ({$employee->name}) بقيمة صافية ({$record->net_salary} {$sym}) من خزينة ({$safeLabel}) بنجاح",
                    'data' => $record,
                ]);
            });
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'تعذر صرف الراتب: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Bulk pay approved payroll records from one safe with a single balanced journal entry.
     */
    public function payBulk(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $validated = $request->validate([
            'payroll_ids' => 'required|array|min:1',
            'payroll_ids.*' => 'integer',
            'safe_id' => [
                'required',
                'integer',
                Rule::exists('safes', 'id')->where(function ($q) use ($tenantId) {
                    if ($tenantId) {
                        $q->where('tenant_id', $tenantId);
                    }
                }),
            ],
            'notes' => 'nullable|string|max:1000',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['payroll_ids'])));
        sort($ids);
        $userId = auth()->id();
        $batchRef = 'PAYBATCH-' . now()->format('YmdHis');

        try {
            return DB::transaction(function () use ($ids, $validated, $userId, $batchRef) {
                $records = PayrollRecord::with('employee')
                    ->whereIn('id', $ids)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                if ($records->count() !== count($ids)) {
                    return response()->json([
                        'success' => false,
                        'message' => 'بعض مسيرات الرواتب المحددة غير موجودة أو خارج نطاق المتجر.',
                    ], 422);
                }

                $notApproved = $records->filter(fn ($r) => $r->payment_status !== 'approved');
                if ($notApproved->isNotEmpty()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'يمكن الصرف الجماعي للمسيرات المعتمدة (approved) فقط. يرجى اعتماد المسيرات أولاً.',
                    ], 422);
                }

                $safe = Safe::lockForUpdate()->findOrFail($validated['safe_id']);
                $totalNet = round((float) $records->sum('net_salary'), 2);
                $totalAdvances = round((float) $records->sum('advances_deducted'), 2);

                if ($totalNet > 0 && !$safe->allow_overdraft && (float) $safe->current_balance < $totalNet) {
                    return response()->json([
                        'success' => false,
                        'message' => "رصيد الخزينة غير كافٍ للصرف الجماعي (المطلوب: {$totalNet}، المتاح: {$safe->current_balance}).",
                    ], 422);
                }

                $claimed = PayrollRecord::whereIn('id', $ids)
                    ->where('payment_status', 'approved')
                    ->update([
                        'payment_status' => 'paid',
                        'safe_id' => $safe->id,
                        'paid_at' => now(),
                        'paid_by' => $userId,
                        'updated_at' => now(),
                    ]);

                if ($claimed !== count($ids)) {
                    throw new Exception('تم صرف أحد مسيرات الرواتب المحددة بالفعل من طلب متزامن.');
                }

                if ($totalNet > 0) {
                    $this->treasuryService->recordTransaction(
                        safeId: $safe->id,
                        type: 'credit',
                        transactionType: 'payroll_payout',
                        amount: $totalNet,
                        description: "صرف جماعي لمسيرات رواتب عدد ({$records->count()}) موظف (دفعة: {$batchRef})",
                        meta: [
                            'entity_type' => 'PayrollBatch',
                            'source_document_type' => 'PayrollBatch',
                            'source_document_number' => $batchRef,
                            'created_by' => $userId,
                        ]
                    );
                }

                $this->postBulkPayrollJournalEntry($records, $safe, $totalNet, $totalAdvances, $batchRef, $userId);

                foreach ($records as $record) {
                    $deductionMonth = sprintf('%04d-%02d', $record->year, $record->month);
                    $this->settleAdvancesForRecord($record, $deductionMonth);

                    if (!empty($validated['notes'])) {
                        $record->notes = trim(($record->notes ? $record->notes . "\n" : '') . $validated['notes']);
                        $record->save();
                    }
                }

                $sym = \App\Support\CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);

                return response()->json([
                    'success' => true,
                    'message' => "تم الصرف الجماعي لعدد ({$records->count()}) موظف بإجمالي صافي ({$totalNet} {$sym}) بنجاح (مرجع: {$batchRef})",
                    'data' => [
                        'batch_number' => $batchRef,
                        'count' => $records->count(),
                        'total_net' => $totalNet,
                        'total_advances_deducted' => $totalAdvances,
                    ],
                ]);
            });
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'تعذر الصرف الجماعي: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Deduct advance balances (supporting partial deduction & carryover across months).
     */
    protected function settleAdvancesForRecord(PayrollRecord $record, string $deductionMonth): void
    {
        $remainingToDeduct = round((float) $record->advances_deducted, 2);
        if ($remainingToDeduct <= 0) {
            return;
        }

        $hasDeductionsTable = Schema::hasTable('employee_advance_deductions');
        $advances = EmployeeAdvance::where('employee_id', $record->employee_id)
            ->whereIn('status', ['disbursed', 'partially_deducted'])
            ->where('deduction_month', '<=', $deductionMonth)
            ->orderBy('deduction_month')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($advances as $adv) {
            if ($remainingToDeduct <= 0.001) {
                break;
            }

            $advRemaining = round((float) ($adv->remaining_amount ?? $adv->amount), 2);
            if ($advRemaining <= 0) {
                continue;
            }

            $applied = round(min($advRemaining, $remainingToDeduct), 2);
            $newDeducted = round((float) ($adv->deducted_amount ?? 0) + $applied, 2);
            $newRemaining = max(0, round((float) $adv->amount - $newDeducted, 2));

            $adv->deducted_amount = $newDeducted;
            $adv->remaining_amount = $newRemaining;

            if ($newRemaining <= 0.001) {
                $adv->remaining_amount = 0;
                $adv->status = 'deducted';
                $adv->deducted_at = now();
            } else {
                $adv->status = 'partially_deducted';
            }
            $adv->save();

            if ($hasDeductionsTable) {
                EmployeeAdvanceDeduction::create([
                    'advance_id' => $adv->id,
                    'payroll_record_id' => $record->id,
                    'amount' => $applied,
                    'deducted_at' => now(),
                ]);
            }

            $remainingToDeduct = max(0, round($remainingToDeduct - $applied, 2));
        }
    }

    /**
     * Post a single balanced double-entry journal entry for a bulk payroll payout batch.
     *
     * @param  \Illuminate\Support\Collection<int, PayrollRecord>  $records
     */
    protected function postBulkPayrollJournalEntry($records, Safe $safe, float $totalNet, float $totalAdvances, string $batchRef, ?int $userId): void
    {
        try {
            $tenantId = $safe->tenant_id ?? (app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null);
            $salaryExpenseAccount = ChartOfAccount::where('code', '5202')
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first()
                ?? ChartOfAccount::firstOrCreate(
                    ['code' => '5203', 'tenant_id' => $tenantId],
                    [
                        'name_ar' => 'رواتب وأجور ومكافآت الموظفين',
                        'name_en' => 'Salaries & Wages Expense',
                        'type' => 'expense',
                        'nature' => 'debit',
                        'level' => 2,
                        'is_leaf' => true,
                        'is_system' => true,
                        'current_balance' => 0.00,
                        'is_active' => true,
                    ]
                );

            $safeAccount = ChartOfAccount::where('code', '1111')
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first()
                ?? ChartOfAccount::where('type', 'asset')->where('is_leaf', true)
                    ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                    ->first();

            $advancesAccount = ChartOfAccount::firstOrCreate(
                ['code' => '1140', 'tenant_id' => $tenantId],
                [
                    'name_ar' => 'سلف وعهد الموظفين',
                    'name_en' => 'Employee Advances',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'level' => 2,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            $grossTotal = round($totalNet + $totalAdvances, 2);
            $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';
            $lines = [];

            if ($grossTotal > 0 && $salaryExpenseAccount) {
                $lines[] = [
                    'account_id' => $salaryExpenseAccount->id,
                    'debit' => $grossTotal,
                    'credit' => 0.00,
                    'description' => "استحقاق رواتب جماعية عدد ({$records->count()}) موظف - دفعة {$batchRef}",
                ];
            }

            if ($totalNet > 0 && $safeAccount) {
                $lines[] = [
                    'account_id' => $safeAccount->id,
                    'debit' => 0.00,
                    'credit' => $totalNet,
                    'description' => "صرف صافي رواتب جماعية من خزينة {$safeLabel}",
                ];
            }

            if ($totalAdvances > 0 && $advancesAccount) {
                $lines[] = [
                    'account_id' => $advancesAccount->id,
                    'debit' => 0.00,
                    'credit' => $totalAdvances,
                    'description' => "تسوية سلف موظفين مخصومة ضمن دفعة {$batchRef}",
                ];
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => now()->toDateString(),
                    'type' => 'automated',
                    'source_document_type' => 'PayrollBatch',
                    'source_document_id' => null,
                    'source_document_number' => $batchRef,
                    'notes' => "قيد صرف رواتب جماعي ({$records->count()} موظف) - مرجع {$batchRef}",
                    'lines' => $lines,
                ], $userId);
            }
        } catch (Exception $e) {
            logger()->warning('Bulk payroll journal entry skipped or failed: ' . $e->getMessage());
        }
    }

    /**
     * Post balanced double-entry journal entry for payroll payout (uses canonical 5202, fallback 5203)
     */
    protected function postPayrollJournalEntry(PayrollRecord $record, Safe $safe, Employee $employee, ?int $userId): void
    {
        try {
            $tenantId = $safe->tenant_id ?? (app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null);

            $salaryExpenseAccount = ChartOfAccount::where('code', '5202')
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first()
                ?? ChartOfAccount::firstOrCreate(
                    ['code' => '5203', 'tenant_id' => $tenantId],
                    [
                        'name_ar' => 'رواتب وأجور ومكافآت الموظفين',
                        'name_en' => 'Salaries & Wages Expense',
                        'type' => 'expense',
                        'nature' => 'debit',
                        'level' => 2,
                        'is_leaf' => true,
                        'is_system' => true,
                        'current_balance' => 0.00,
                        'is_active' => true,
                    ]
                );

            $safeAccount = ChartOfAccount::where('code', '1111')
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first()
                ?? ChartOfAccount::where('type', 'asset')->where('is_leaf', true)
                    ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                    ->first();

            $advancesAccount = ChartOfAccount::firstOrCreate(
                ['code' => '1140', 'tenant_id' => $tenantId],
                [
                    'name_ar' => 'سلف وعهد الموظفين',
                    'name_en' => 'Employee Advances',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'level' => 2,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            $netSalary = round((float) $record->net_salary, 2);
            $advancesDeducted = round((float) $record->advances_deducted, 2);
            $grossPayable = round($netSalary + $advancesDeducted, 2);

            $lines = [];
            $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';

            if ($grossPayable > 0 && $salaryExpenseAccount) {
                $lines[] = [
                    'account_id' => $salaryExpenseAccount->id,
                    'debit' => $grossPayable,
                    'credit' => 0.00,
                    'description' => "استحقاق راتب {$employee->name} لشهر {$record->month}/{$record->year}",
                ];
            }

            if ($netSalary > 0 && $safeAccount) {
                $lines[] = [
                    'account_id' => $safeAccount->id,
                    'debit' => 0.00,
                    'credit' => $netSalary,
                    'description' => "صرف صافي راتب من خزينة {$safeLabel}",
                ];
            }

            if ($advancesDeducted > 0 && $advancesAccount) {
                $lines[] = [
                    'account_id' => $advancesAccount->id,
                    'debit' => 0.00,
                    'credit' => $advancesDeducted,
                    'description' => "تسوية سلفة سابقة مخصومة من راتب {$employee->name}",
                ];
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => now()->toDateString(),
                    'type' => 'automated',
                    'source_document_type' => 'PayrollRecord',
                    'source_document_id' => $record->id,
                    'source_document_number' => $record->payroll_number,
                    'notes' => "قيد صرف مسير رواتب الموظف {$employee->name} لشهر {$record->month}/{$record->year}",
                    'lines' => $lines,
                ], $userId);
            }
        } catch (Exception $e) {
            logger()->warning('Payroll double-entry journal entry skipped or failed: ' . $e->getMessage());
        }
    }
}

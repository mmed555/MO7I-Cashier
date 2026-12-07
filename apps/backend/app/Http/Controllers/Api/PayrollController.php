<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\ChartOfAccount;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\PayrollRecord;
use App\Models\Safe;
use App\Services\AccountingService;
use App\Services\TreasuryService;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PayrollController extends Controller
{
    protected TreasuryService $treasuryService;
    protected AccountingService $accountingService;

    public function __construct(TreasuryService $treasuryService, AccountingService $accountingService)
    {
        $this->treasuryService = $treasuryService;
        $this->accountingService = $accountingService;
    }

    /**
     * List payroll records with filters
     */
    public function index(Request $request): JsonResponse
    {
        $query = PayrollRecord::with(['employee:id,name,code,department,job_title,base_salary', 'safe:id,name', 'paidBy:id,name'])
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

        $perPage = (int) $request->input('per_page', 25);
        $records = $query->paginate($perPage);

        // Stats summary for the filtered query
        $stats = [
            'total_net_payroll' => (float) round((clone $query)->sum('net_salary'), 2),
            'total_advances_deducted' => (float) round((clone $query)->sum('advances_deducted'), 2),
            'paid_count' => (clone $query)->where('payment_status', 'paid')->count(),
            'pending_count' => (clone $query)->whereIn('payment_status', ['draft', 'approved'])->count(),
        ];

        return response()->json([
            'success' => true,
            'data' => $records,
            'stats' => $stats,
        ]);
    }

    /**
     * Generate Monthly Payroll for employees
     */
    public function generate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'month' => 'required|integer|min:1|max:12',
            'year' => 'required|integer|min:2020|max:2050',
            'employee_ids' => 'nullable|array',
            'employee_ids.*' => 'integer|exists:employees,id',
            'custom_adjustments' => 'nullable|array', // keyed by employee_id: ['allowances' => x, 'deductions' => y]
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
                // Check if already paid
                $existing = PayrollRecord::where('employee_id', $employee->id)
                    ->where('month', $month)
                    ->where('year', $year)
                    ->first();

                if ($existing && $existing->payment_status === 'paid') {
                    $generatedRecords[] = $existing;
                    continue; // Do not overwrite paid payroll
                }

                $baseSalary = (float) $employee->base_salary;

                // 1. Attendance aggregation for this month & year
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

                // 2. Advances deduction for this month
                $advancesDeducted = (float) EmployeeAdvance::where('employee_id', $employee->id)
                    ->where('status', 'disbursed')
                    ->where('deduction_month', $deductionMonth)
                    ->sum('amount');

                // 3. Custom allowances and deductions if provided
                $empAdjustments = $validated['custom_adjustments'][$employee->id] ?? [];
                $allowances = round((float) ($empAdjustments['allowances'] ?? 0), 2);
                $deductions = round((float) ($empAdjustments['deductions'] ?? 0), 2);

                // 4. Net salary calculation
                // net = base + allowances + overtime - late_penalties - deductions - advances
                $netSalary = max(0, round($baseSalary + $allowances + $overtimeAmount - $latePenalties - $deductions - $advancesDeducted, 2));

                $payrollNumber = $existing?->payroll_number ?? ('PAY-' . $year . str_pad((string)$month, 2, '0', STR_PAD_LEFT) . '-' . str_pad((string)$employee->id, 4, '0', STR_PAD_LEFT));

                $record = PayrollRecord::updateOrCreate(
                    [
                        'employee_id' => $employee->id,
                        'month' => $month,
                        'year' => $year,
                    ],
                    [
                        'payroll_number' => $payrollNumber,
                        'base_salary' => $baseSalary,
                        'allowances' => $allowances,
                        'overtime_amount' => $overtimeAmount,
                        'deductions' => $deductions,
                        'late_penalties' => $latePenalties,
                        'advances_deducted' => $advancesDeducted,
                        'net_salary' => $netSalary,
                        'payment_status' => $existing?->payment_status ?? 'draft',
                    ]
                );

                $record->load(['employee', 'safe', 'paidBy']);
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
        $record = PayrollRecord::with(['employee:id,name,code,department,job_title,phone,national_id', 'safe:id,name', 'paidBy:id,name'])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $record,
        ]);
    }

    /**
     * Approve payroll record
     */
    public function approve(int $id): JsonResponse
    {
        $record = PayrollRecord::findOrFail($id);

        if ($record->payment_status === 'paid') {
            return response()->json([
                'success' => false,
                'message' => 'هذا المسير تم صرفه بالفعل مسبقاً',
            ], 422);
        }

        $record->payment_status = 'approved';
        $record->save();

        return response()->json([
            'success' => true,
            'message' => 'تم اعتماد مسير الراتب بنجاح وجاهز للصرف',
            'data' => $record,
        ]);
    }

    /**
     * Pay payroll record from safe
     */
    public function pay(int $id, Request $request): JsonResponse
    {
        $record = PayrollRecord::with(['employee'])->findOrFail($id);

        if ($record->payment_status === 'paid') {
            return response()->json([
                'success' => false,
                'message' => 'تم صرف هذا الراتب مسبقاً',
            ], 422);
        }

        $validated = $request->validate([
            'safe_id' => 'required|exists:safes,id',
            'notes' => 'nullable|string',
        ]);

        $safe = Safe::findOrFail($validated['safe_id']);
        $employee = $record->employee;
        $netSalary = (float) $record->net_salary;
        $userId = auth()->id();
        $deductionMonth = sprintf('%04d-%02d', $record->year, $record->month);

        try {
            DB::transaction(function () use ($record, $safe, $employee, $netSalary, $userId, $deductionMonth, $validated) {
                // 1. Deduct net salary from safe via TreasuryService if net salary > 0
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

                // 2. Book double-entry general ledger
                $this->postPayrollJournalEntry($record, $safe, $employee, $userId);

                // 3. Mark deducted advances as 'deducted'
                if ($record->advances_deducted > 0) {
                    EmployeeAdvance::where('employee_id', $employee->id)
                        ->where('status', 'disbursed')
                        ->where('deduction_month', $deductionMonth)
                        ->update([
                            'status' => 'deducted',
                            'deducted_at' => now(),
                        ]);
                }

                // 4. Update payroll record status
                $record->payment_status = 'paid';
                $record->safe_id = $safe->id;
                $record->paid_at = now();
                $record->paid_by = $userId;
                if (!empty($validated['notes'])) {
                    $record->notes = $validated['notes'];
                }
                $record->save();
            });

            $record->refresh();
            $record->load(['employee', 'safe', 'paidBy']);

            $sym = \App\Support\CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);
            $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';

            return response()->json([
                'success' => true,
                'message' => "تم صرف راتب الموظف ({$employee->name}) بقيمة صافية ({$record->net_salary} {$sym}) من خزينة ({$safeLabel}) بنجاح",
                'data' => $record,
            ]);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'تعذر صرف الراتب: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Post double-entry journal entry for payroll payout
     */
    protected function postPayrollJournalEntry(PayrollRecord $record, Safe $safe, Employee $employee, ?int $userId): void
    {
        try {
            $salaryExpenseAccount = ChartOfAccount::firstOrCreate(
                ['code' => '5203'],
                [
                    'name_ar' => 'رواتب وأجور ومكافآت الموظفين',
                    'name_en' => 'Salaries & Wages Expense',
                    'type' => 'expense',
                    'nature' => 'debit',
                    'level' => 3,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            $safeAccount = ChartOfAccount::where('code', '1111')->first()
                ?? ChartOfAccount::where('type', 'asset')->where('is_leaf', true)->first();

            $advancesAccount = ChartOfAccount::firstOrCreate(
                ['code' => '1140'],
                [
                    'name_ar' => 'سلف وعهد الموظفين (Employee Advances)',
                    'name_en' => 'Employee Advances & Receivables',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'level' => 3,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            $grossPayable = (float) $record->base_salary + (float) $record->allowances + (float) $record->overtime_amount - (float) $record->late_penalties - (float) $record->deductions;
            $netSalary = (float) $record->net_salary;
            $advancesDeducted = (float) $record->advances_deducted;

            $lines = [];

            // Debit: Salaries expense for gross amount
            if ($grossPayable > 0 && $salaryExpenseAccount) {
                $lines[] = [
                    'account_id' => $salaryExpenseAccount->id,
                    'debit' => $grossPayable,
                    'credit' => 0.00,
                    'description' => "استحقاق راتب {$employee->name} لشهر {$record->month}/{$record->year}",
                ];
            }

            // Credit: Safe cash for net salary paid out
            if ($netSalary > 0 && $safeAccount) {
                $lines[] = [
                    'account_id' => $safeAccount->id,
                    'debit' => 0.00,
                    'credit' => $netSalary,
                    'description' => "صرف صافي راتب من خزينة {$safe->name}",
                ];
            }

            // Credit: Employee advances for advance deduction payoff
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

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChartOfAccount;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Safe;
use App\Services\AccountingService;
use App\Services\TreasuryService;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class EmployeeAdvanceController extends Controller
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

    private function generateAdvanceNumber(?int $tenantId): string
    {
        $prefix = 'ADV-' . date('Ym') . '-';
        $numbers = EmployeeAdvance::query()
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->where('advance_number', 'like', $prefix . '%')
            ->pluck('advance_number');

        $max = 0;
        foreach ($numbers as $num) {
            if (preg_match('/^' . preg_quote($prefix, '/') . '(\d+)$/', (string) $num, $m)) {
                $val = (int) $m[1];
                if ($val > $max) {
                    $max = $val;
                }
            }
        }

        return $prefix . str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    /**
     * List employee advances with filters and server-side stats
     */
    public function index(Request $request): JsonResponse
    {
        $query = EmployeeAdvance::with(['employee:id,name,code,department,job_title', 'safe:id,name_ar,name_en,code', 'disbursedBy:id,name'])
            ->latest('id');

        if ($request->filled('employee_id')) {
            $query->where('employee_id', $request->employee_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('deduction_month')) {
            $query->where('deduction_month', $request->deduction_month);
        }

        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('advance_number', 'like', "%{$search}%")
                  ->orWhereHas('employee', function ($empQ) use ($search) {
                      $empQ->where('name', 'like', "%{$search}%")
                           ->orWhere('code', 'like', "%{$search}%");
                  });
            });
        }

        $statsQuery = (clone $query)->reorder();
        $stats = [
            'pending_count' => (clone $statsQuery)->where('status', 'pending')->count(),
            'approved_count' => (clone $statsQuery)->where('status', 'approved')->count(),
            'disbursed_count' => (clone $statsQuery)->where('status', 'disbursed')->count(),
            'partially_deducted_count' => (clone $statsQuery)->where('status', 'partially_deducted')->count(),
            'deducted_count' => (clone $statsQuery)->where('status', 'deducted')->count(),
            'rejected_count' => (clone $statsQuery)->where('status', 'rejected')->count(),
            'pending_amount' => (float) round((clone $statsQuery)->whereIn('status', ['pending', 'approved'])->sum('amount'), 2),
            'outstanding_amount' => (float) round((clone $statsQuery)->whereIn('status', ['disbursed', 'partially_deducted'])->sum('remaining_amount'), 2),
            'deducted_amount' => (float) round((clone $statsQuery)->whereIn('status', ['partially_deducted', 'deducted'])->sum('deducted_amount'), 2),
        ];

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $advances = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $advances,
            'stats' => $stats,
        ]);
    }

    /**
     * Request and optionally disburse an advance
     */
    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        $validated = $request->validate([
            'employee_id' => [
                'required',
                'integer',
                Rule::exists('employees', 'id')->where(function ($q) use ($tenantId) {
                    if ($tenantId) {
                        $q->where('tenant_id', $tenantId);
                    }
                    $q->whereNull('deleted_at');
                }),
            ],
            'safe_id' => [
                'nullable',
                'required_if:auto_disburse,true,1',
                'integer',
                Rule::exists('safes', 'id')->where(function ($q) use ($tenantId) {
                    if ($tenantId) {
                        $q->where('tenant_id', $tenantId);
                    }
                }),
            ],
            'amount' => 'required|numeric|min:1',
            'deduction_month' => ['required', 'string', 'regex:/^\d{4}-\d{2}$/'],
            'request_date' => 'nullable|date',
            'notes' => 'nullable|string',
            'auto_disburse' => 'nullable|boolean',
        ]);

        $employee = Employee::findOrFail($validated['employee_id']);
        $amount = round((float) $validated['amount'], 2);

        return DB::transaction(function () use ($validated, $employee, $amount, $tenantId, $request) {
            $safe = !empty($validated['safe_id'])
                ? Safe::lockForUpdate()->findOrFail($validated['safe_id'])
                : null;
            $advanceNumber = $this->generateAdvanceNumber($tenantId);

            $advance = EmployeeAdvance::create([
                'employee_id' => $employee->id,
                'safe_id' => $safe?->id,
                'advance_number' => $advanceNumber,
                'amount' => $amount,
                'deducted_amount' => 0,
                'remaining_amount' => $amount,
                'deduction_month' => $validated['deduction_month'],
                'status' => 'pending',
                'request_date' => $validated['request_date'] ?? now()->toDateString(),
                'notes' => $validated['notes'] ?? null,
            ]);

            if ($request->boolean('auto_disburse') && $safe) {
                $this->executeDisbursement($advance, $safe, $employee);
            }

            $advance->load(['employee:id,name,code,department,job_title', 'safe:id,name_ar,name_en,code', 'disbursedBy:id,name']);

            return response()->json([
                'success' => true,
                'message' => $advance->status === 'disbursed'
                    ? 'تم تسجيل وصرف السلفة وخصمها من الخزينة بنجاح'
                    : 'تم تسجيل طلب السلفة بنجاح وهو قيد الموافقة',
                'data' => $advance,
            ], 201);
        });
    }

    /**
     * Approve a pending advance before cash disbursement
     */
    public function approve(int $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $advance = EmployeeAdvance::with(['employee:id,name,code,department,job_title', 'safe:id,name_ar,name_en,code'])
                ->lockForUpdate()
                ->findOrFail($id);

            if ($advance->status !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن اعتماد سلفة إلا إذا كانت قيد الانتظار',
                ], 422);
            }

            $updated = EmployeeAdvance::where('id', $advance->id)
                ->where('status', 'pending')
                ->update(['status' => 'approved', 'updated_at' => now()]);

            if ($updated !== 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'تم تغيير حالة السلفة بالفعل من طلب آخر',
                ], 422);
            }

            $advance->refresh();

            return response()->json([
                'success' => true,
                'message' => 'تمت الموافقة على طلب السلفة بنجاح وجاهزة للصرف',
                'data' => $advance,
            ]);
        });
    }

    /**
     * Disburse an approved/pending advance from cash safe
     */
    public function disburse(int $id, Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if ($request->filled('safe_id')) {
            $request->validate([
                'safe_id' => [
                    'integer',
                    Rule::exists('safes', 'id')->where(function ($q) use ($tenantId) {
                        if ($tenantId) {
                            $q->where('tenant_id', $tenantId);
                        }
                    }),
                ],
            ]);
        }

        try {
            $result = DB::transaction(function () use ($id, $request) {
                $advance = EmployeeAdvance::with(['employee', 'safe'])
                    ->lockForUpdate()
                    ->findOrFail($id);

                if (in_array($advance->status, ['disbursed', 'partially_deducted', 'deducted'], true)) {
                    return response()->json([
                        'success' => false,
                        'message' => 'هذه السلفة تم صرفها بالفعل مسبقاً',
                    ], 422);
                }

                if ($advance->status === 'rejected') {
                    return response()->json([
                        'success' => false,
                        'message' => 'لا يمكن صرف سلفة تم رفضها',
                    ], 422);
                }

                $safeId = $request->input('safe_id', $advance->safe_id);
                if (!$safeId) {
                    return response()->json([
                        'success' => false,
                        'message' => 'يرجى تحديد الخزينة المراد صرف السلفة منها',
                    ], 422);
                }

                $safe = Safe::lockForUpdate()->findOrFail($safeId);
                $this->executeDisbursement($advance, $safe, $advance->employee);

                $advance->refresh();
                $advance->load(['employee:id,name,code,department,job_title', 'safe:id,name_ar,name_en,code', 'disbursedBy:id,name']);

                $sym = \App\Support\CurrencyHelper::symbol($safe->currency_code ?: $safe->tenant_id);
                $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';

                return response()->json([
                    'success' => true,
                    'message' => "تم صرف السلفة بقيمة {$advance->amount} {$sym} وخصمها من خزينة ({$safeLabel}) بنجاح",
                    'data' => $advance,
                ]);
            });

            return $result;
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'تعذر صرف السلفة: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Reject an advance request
     */
    public function reject(int $id, Request $request): JsonResponse
    {
        return DB::transaction(function () use ($id, $request) {
            $advance = EmployeeAdvance::lockForUpdate()->findOrFail($id);

            if (in_array($advance->status, ['disbursed', 'partially_deducted', 'deducted'], true)) {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن رفض سلفة تم صرفها من الخزينة بالفعل',
                ], 422);
            }

            if ($advance->status === 'rejected') {
                return response()->json([
                    'success' => false,
                    'message' => 'تم رفض طلب السلفة بالفعل مسبقاً',
                ], 422);
            }

            $notes = $advance->notes;
            if ($request->filled('notes')) {
                $notes = trim(($notes ? $notes . ' | ' : '') . 'سبب الرفض: ' . $request->notes);
            }

            $updated = EmployeeAdvance::where('id', $advance->id)
                ->whereIn('status', ['pending', 'approved'])
                ->update([
                    'status' => 'rejected',
                    'notes' => $notes,
                    'updated_at' => now(),
                ]);

            if ($updated !== 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'تم تغيير حالة السلفة بالفعل من طلب آخر',
                ], 422);
            }

            $advance->refresh();
            $advance->load(['employee:id,name,code,department,job_title', 'safe:id,name_ar,name_en,code', 'disbursedBy:id,name']);

            return response()->json([
                'success' => true,
                'message' => 'تم رفض طلب السلفة بنجاح',
                'data' => $advance,
            ]);
        });
    }

    /**
     * Internal disbursement execution: atomic status claim, deduct safe and book double entry
     */
    protected function executeDisbursement(EmployeeAdvance $advance, Safe $safe, Employee $employee): void
    {
        $userId = auth()->id();

        $claimed = EmployeeAdvance::where('id', $advance->id)
            ->whereIn('status', ['pending', 'approved'])
            ->update([
                'status' => 'disbursed',
                'safe_id' => $safe->id,
                'disbursed_at' => now(),
                'disbursed_by' => $userId,
                'updated_at' => now(),
            ]);

        if ($claimed !== 1) {
            throw new Exception('هذه السلفة تم صرفها أو تغيير حالتها بالفعل مسبقاً.');
        }

        $this->treasuryService->recordTransaction(
            safeId: $safe->id,
            type: 'credit',
            transactionType: 'employee_advance',
            amount: (float) $advance->amount,
            description: "صرف سلفة نقدية للموظف: {$employee->name} (سند رقم: {$advance->advance_number})",
            meta: [
                'entity_type' => 'Employee',
                'entity_id' => $employee->id,
                'entity_name' => $employee->name,
                'source_document_type' => 'EmployeeAdvance',
                'source_document_id' => $advance->id,
                'source_document_number' => $advance->advance_number,
                'created_by' => $userId,
            ]
        );

        $this->postAdvanceJournalEntry($advance, $safe, $employee, $userId);

        $advance->refresh();
    }

    /**
     * Post balanced double entry: Debit Employee Advances (1140), Credit Safe Cash (1111)
     */
    protected function postAdvanceJournalEntry(EmployeeAdvance $advance, Safe $safe, Employee $employee, ?int $userId): void
    {
        try {
            $tenantId = $safe->tenant_id ?? (app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null);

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

            $safeAccount = ChartOfAccount::where('code', '1111')
                ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                ->first()
                ?? ChartOfAccount::where('type', 'asset')->where('is_leaf', true)
                    ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                    ->first();

            if ($advancesAccount && $safeAccount) {
                $safeLabel = $safe->name_ar ?? $safe->name ?? 'الخزينة';
                $this->accountingService->postEntry([
                    'entry_date' => now()->toDateString(),
                    'type' => 'automated',
                    'source_document_type' => 'EmployeeAdvance',
                    'source_document_id' => $advance->id,
                    'source_document_number' => $advance->advance_number,
                    'notes' => "قيد صرف سلفة نقدية للموظف {$employee->name} - سند رقم {$advance->advance_number}",
                    'lines' => [
                        [
                            'account_id' => $advancesAccount->id,
                            'debit' => (float) $advance->amount,
                            'credit' => 0.00,
                            'description' => "سلفة للموظف {$employee->name}",
                        ],
                        [
                            'account_id' => $safeAccount->id,
                            'debit' => 0.00,
                            'credit' => (float) $advance->amount,
                            'description' => "صرف من خزينة {$safeLabel}",
                        ],
                    ],
                ], $userId);
            }
        } catch (Exception $e) {
            logger()->warning('Advance double-entry journal entry skipped or failed: ' . $e->getMessage());
        }
    }
}

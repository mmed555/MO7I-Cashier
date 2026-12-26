<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CashierShift;
use App\Models\DigitalService;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Services\DigitalServiceAccountingService;
use App\Services\EnsureTenantDefaultsService;
use App\Services\TreasuryService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DigitalServiceController extends Controller
{
    public function __construct(
        protected TreasuryService $treasuryService,
        protected DigitalServiceAccountingService $digitalAccountingService,
    ) {
    }

    protected function resolveTenantId(): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null;
    }
    /**
     * List digital services catalog with wallet relations and category filters.
     */
    public function index(Request $request): JsonResponse
    {
        $query = DigitalService::with(['wallet.supplier:id,code,name'])
            ->orderBy('is_active', 'desc')
            ->orderBy('category', 'asc')
            ->orderBy('name', 'asc');

        if ($request->filled('category') && $request->get('category') !== 'all') {
            $query->where('category', $request->get('category'));
        }

        if ($request->filled('wallet_id')) {
            $query->where('wallet_id', $request->get('wallet_id'));
        }

        if ($request->filled('provider_name')) {
            $query->where('provider_name', 'like', "%{$request->get('provider_name')}%");
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        if ($request->filled('search')) {
            $search = $request->get('search');
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('provider_name', 'like', "%{$search}%");
            });
        }

        $services = $query->get();

        return response()->json([
            'success' => true,
            'data' => $services,
            'count' => $services->count(),
        ]);
    }

    /**
     * Create a new digital service.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'wallet_id' => 'required|exists:digital_wallets,id',
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'category' => 'required|string|max:50',
            'service_mode' => 'nullable|in:bill_payment,recharge_card,airtime,wallet_transfer,wallet_receive',
            'provider_name' => 'required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
            'allow_variable_fee' => 'nullable|boolean',
            'min_amount' => 'nullable|numeric|min:0',
            'max_amount' => 'nullable|numeric|min:0',
            'fixed_amounts' => 'nullable|array',
            'requires_inquiry' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'instructions' => 'nullable|string',
        ]);

        $serviceMode = $validated['service_mode'] ?? ($validated['category'] === 'utility_bill' ? 'bill_payment' : 'airtime');
        $allowVariableFee = array_key_exists('allow_variable_fee', $validated) && $validated['allow_variable_fee'] !== null
            ? (bool) $validated['allow_variable_fee']
            : ($serviceMode === 'bill_payment');

        $service = DigitalService::create([
            'wallet_id' => $validated['wallet_id'],
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'category' => $validated['category'],
            'service_mode' => $serviceMode,
            'provider_name' => $validated['provider_name'],
            'commission_type' => $validated['commission_type'] ?? 'percentage',
            'commission_rate' => $validated['commission_rate'] ?? 2.00,
            'customer_fee' => $validated['customer_fee'] ?? 0.00,
            'allow_variable_fee' => $allowVariableFee,
            'min_amount' => $validated['min_amount'] ?? 5.00,
            'max_amount' => $validated['max_amount'] ?? 10000.00,
            'fixed_amounts' => $validated['fixed_amounts'] ?? null,
            'requires_inquiry' => $validated['requires_inquiry'] ?? false,
            'is_active' => $validated['is_active'] ?? true,
            'instructions' => $validated['instructions'] ?? null,
        ]);

        $service->load('wallet.supplier:id,code,name');

        return response()->json([
            'success' => true,
            'message' => 'تمت إضافة الخدمة الرقمية بنجاح إلى الكتالوج',
            'data' => $service,
        ], 201);
    }

    /**
     * Show single digital service.
     */
    public function show($id): JsonResponse
    {
        $service = DigitalService::with('wallet.supplier:id,code,name')->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $service,
        ]);
    }

    /**
     * Update digital service.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $service = DigitalService::findOrFail($id);

        $validated = $request->validate([
            'wallet_id' => 'sometimes|required|exists:digital_wallets,id',
            'name' => 'sometimes|required|string|max:255',
            'code' => 'nullable|string|max:50',
            'category' => 'sometimes|required|string|max:50',
            'service_mode' => 'nullable|in:bill_payment,recharge_card,airtime,wallet_transfer,wallet_receive',
            'provider_name' => 'sometimes|required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
            'allow_variable_fee' => 'nullable|boolean',
            'min_amount' => 'nullable|numeric|min:0',
            'max_amount' => 'nullable|numeric|min:0',
            'fixed_amounts' => 'nullable|array',
            'requires_inquiry' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'instructions' => 'nullable|string',
        ]);

        $service->update($validated);
        $service->load('wallet.supplier:id,code,name');

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الخدمة الرقمية بنجاح',
            'data' => $service,
        ]);
    }

    /**
     * Delete digital service.
     */
    public function destroy($id): JsonResponse
    {
        $service = DigitalService::findOrFail($id);
        $service->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الخدمة الرقمية بنجاح',
        ]);
    }

    /**
     * Execute a digital service transaction atomically with treasury & accounting entries.
     */
    public function executeTransaction(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_id' => 'required|exists:digital_services,id',
            'customer_identifier' => 'required|string|max:100',
            'amount' => 'required|numeric|min:1',
            'customer_fee' => 'nullable|numeric|min:0',
            'safe_id' => 'nullable|integer|exists:safes,id',
            'customer_name' => 'nullable|string|max:255',
            'shift_id' => 'nullable|exists:cashier_shifts,id',
            'notes' => 'nullable|string',
        ]);

        try {
            $result = DB::transaction(function () use ($validated) {
                EnsureTenantDefaultsService::ensureForCurrentTenant();

                $service = DigitalService::findOrFail($validated['service_id']);
                if (!$service->is_active) {
                    throw new \InvalidArgumentException("الخدمة ({$service->name}) موقفة حالياً ولا يمكن تنفيذها.");
                }

                $wallet = $service->wallet_id
                    ? DigitalWallet::whereKey($service->wallet_id)->lockForUpdate()->first()
                    : null;

                if (!$wallet || !$wallet->is_active) {
                    throw new \InvalidArgumentException('محفظة المشغل المرتبطة بهذه الخدمة غير مفعلة أو غير متوفرة');
                }

                $amount = round((float) $validated['amount'], 2);

                if ($amount < (float) $service->min_amount) {
                    throw new \InvalidArgumentException("الحد الأدنى للشحن لهذه الخدمة هو {$service->min_amount}");
                }

                if ($amount > (float) $service->max_amount) {
                    throw new \InvalidArgumentException("الحد الأقصى للشحن لهذه الخدمة هو {$service->max_amount}");
                }

                $direction = ($service->service_mode === 'wallet_receive') ? 'in' : 'out';

                if ($direction === 'out' && !$wallet->hasSufficientBalance($amount)) {
                    throw new \InvalidArgumentException("رصيد المحفظة ({$wallet->name}) غير كافٍ لإتمام المعاملة. الرصيد الحالي: {$wallet->current_balance} {$wallet->currency}");
                }

                $allowsVariableFee = (bool) $service->allow_variable_fee || $service->service_mode === 'bill_payment';
                $customerFee = ($allowsVariableFee && array_key_exists('customer_fee', $validated) && $validated['customer_fee'] !== null)
                    ? round((float) $validated['customer_fee'], 2)
                    : round((float) $service->customer_fee, 2);

                if ($direction === 'in' && $customerFee > $amount) {
                    throw new \InvalidArgumentException('رسوم الخدمة لا يمكن أن تتجاوز مبلغ العملية.');
                }

                $cashAmount = $direction === 'in'
                    ? round(max(0.0, $amount - $customerFee), 2)
                    : round($amount + $customerFee, 2);
                $commissionEarned = round($service->calculateCommission($amount) + $customerFee, 2);

                $explicitSafeId = !empty($validated['safe_id']) ? (int) $validated['safe_id'] : null;
                $safe = $this->digitalAccountingService->resolveDefaultSafe($explicitSafeId);
                if ($explicitSafeId && !$safe) {
                    throw new \InvalidArgumentException('الخزينة المحددة غير متاحة.');
                }

                if ($direction === 'in') {
                    $wallet->topUpBalance($amount);
                } else {
                    $wallet->deductBalance($amount);
                }

                $shiftId = $validated['shift_id'] ?? CashierShift::where('status', 'active')
                    ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
                    ->latest('id')
                    ->value('id');

                $ref = 'DIG-' . strtoupper(Str::random(10));
                $externalRef = 'OP-' . rand(10000000, 99999999);
                $tenantId = $this->resolveTenantId() ?? ($wallet->tenant_id ? (int) $wallet->tenant_id : null);

                $transaction = DigitalServiceTransaction::create([
                    'tenant_id' => $tenantId,
                    'service_id' => $service->id,
                    'wallet_id' => $wallet->id,
                    'direction' => $direction,
                    'safe_id' => $safe?->id,
                    'shift_id' => $shiftId,
                    'cashier_id' => auth()->id() ?? null,
                    'transaction_ref' => $ref,
                    'customer_identifier' => $validated['customer_identifier'],
                    'customer_name' => $validated['customer_name'] ?? null,
                    'service_amount' => $amount,
                    'customer_fee' => $customerFee,
                    'customer_charged' => $cashAmount,
                    'commission_earned' => $commissionEarned,
                    'status' => 'completed',
                    'external_ref' => $externalRef,
                    'notes' => $validated['notes'] ?? null,
                ]);

                if ($safe && $cashAmount > 0) {
                    $this->treasuryService->recordTransaction(
                        $safe->id,
                        $direction === 'in' ? 'credit' : 'debit',
                        $direction === 'in' ? 'digital_wallet_receive' : 'digital_service_sale',
                        $cashAmount,
                        $direction === 'in'
                            ? "صرف نقدي مقابل [{$service->name}] رقم [{$validated['customer_identifier']}] مرجع [{$ref}]"
                            : "تحصيل نقدي لخدمة [{$service->name}] رقم [{$validated['customer_identifier']}] مرجع [{$ref}]",
                        [
                            'source_document_type' => 'DigitalServiceTransaction',
                            'source_document_id' => $transaction->id,
                            'source_document_number' => $ref,
                            'shift_id' => $shiftId,
                            'created_by' => auth()->id(),
                        ]
                    );
                }

                $this->digitalAccountingService->postTransactionEntry(
                    $transaction,
                    $wallet,
                    $safe,
                    $tenantId,
                    $direction,
                    $amount,
                    $customerFee,
                    $cashAmount,
                    auth()->id(),
                );

                $transaction->load(['service', 'wallet', 'safe:id,name_ar,type', 'salesInvoice:id,invoice_no']);

                return [
                    'transaction' => $transaction,
                    'wallet_remaining_balance' => (float) $wallet->fresh()->current_balance,
                ];
            });
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => "تم تنفيذ عملية الشحن بنجاح لرقم ({$result['transaction']->customer_identifier})",
            'data' => $result['transaction'],
            'wallet_remaining_balance' => $result['wallet_remaining_balance'],
        ], 201);
    }

    /**
     * List transactions history with filters.
     */
    public function listTransactions(Request $request): JsonResponse
    {
        $query = DigitalServiceTransaction::with(['service', 'wallet', 'safe:id,name_ar,type', 'cashier:id,name', 'salesInvoice:id,invoice_no'])
            ->orderBy('created_at', 'desc');

        if ($request->filled('status')) {
            $query->where('status', $request->get('status'));
        }

        if ($request->filled('direction')) {
            $query->where('direction', $request->get('direction'));
        }

        if ($request->filled('wallet_id')) {
            $query->where('wallet_id', $request->get('wallet_id'));
        }

        if ($request->filled('service_id')) {
            $query->where('service_id', $request->get('service_id'));
        }

        if ($request->filled('customer_identifier')) {
            $query->where('customer_identifier', 'like', "%{$request->get('customer_identifier')}%");
        }

        if ($request->filled('date')) {
            $query->whereDate('created_at', $request->get('date'));
        }

        $transactions = $query->paginate($request->get('per_page', 25));

        return response()->json([
            'success' => true,
            'data' => $transactions->items(),
            'pagination' => [
                'total' => $transactions->total(),
                'current_page' => $transactions->currentPage(),
                'last_page' => $transactions->lastPage(),
                'per_page' => $transactions->perPage(),
            ],
        ]);
    }
}

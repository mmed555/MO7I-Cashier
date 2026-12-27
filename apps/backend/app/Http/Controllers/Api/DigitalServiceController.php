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

    protected function normalizeCardPresets(?array $raw): ?array
    {
        if (empty($raw)) {
            return null;
        }

        $normalized = [];
        foreach ($raw as $index => $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $customerPrice = round((float) ($entry['customer_price'] ?? 0), 2);
            $walletCost = round((float) ($entry['wallet_cost'] ?? 0), 2);
            if ($customerPrice <= 0 || $walletCost <= 0) {
                throw new \InvalidArgumentException('في فئات الكروت (صف ' . ($index + 1) . ')، يجب إدخال سعر بيع وتكلفة ماكينة أكبر من صفر.');
            }
            if ($customerPrice < $walletCost) {
                throw new \InvalidArgumentException('في فئات الكروت (صف ' . ($index + 1) . ')، سعر البيع للعميل لا يمكن أن يكون أقل من المخصوم من الماكينة.');
            }
            $label = trim((string) ($entry['label'] ?? ''));
            if ($label === '') {
                $label = 'كرت ' . rtrim(rtrim(number_format($customerPrice, 2, '.', ''), '0'), '.');
            }
            $normalized[] = [
                'label' => $label,
                'customer_price' => $customerPrice,
                'wallet_cost' => $walletCost,
                'profit' => round($customerPrice - $walletCost, 2),
            ];
        }

        return empty($normalized) ? null : $normalized;
    }

    /**
     * Create a new digital service.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'wallet_id' => 'nullable|exists:digital_wallets,id',
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'category' => 'required|string|max:50',
            'service_mode' => 'nullable|in:bill_payment,recharge_card,airtime,wallet_transfer,wallet_receive',
            'fee_mode' => 'nullable|in:exclusive,inclusive',
            'provider_name' => 'required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
            'allow_variable_fee' => 'nullable|boolean',
            'min_amount' => 'nullable|numeric|min:0',
            'max_amount' => 'nullable|numeric|min:0',
            'fixed_amounts' => 'nullable|array',
            'card_presets' => 'nullable|array',
            'card_presets.*.label' => 'nullable|string|max:120',
            'card_presets.*.customer_price' => 'required_with:card_presets|numeric|min:0.01',
            'card_presets.*.wallet_cost' => 'required_with:card_presets|numeric|min:0.01',
            'requires_inquiry' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'instructions' => 'nullable|string',
        ]);

        try {
            $cardPresets = $this->normalizeCardPresets($validated['card_presets'] ?? null);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        $serviceMode = $validated['service_mode'] ?? ($validated['category'] === 'utility_bill' ? 'bill_payment' : 'airtime');
        $feeMode = $validated['fee_mode'] ?? ($serviceMode === 'recharge_card' ? 'inclusive' : 'exclusive');
        $allowVariableFee = array_key_exists('allow_variable_fee', $validated) && $validated['allow_variable_fee'] !== null
            ? (bool) $validated['allow_variable_fee']
            : ($serviceMode === 'bill_payment');
        $fixedAmounts = $validated['fixed_amounts'] ?? null;
        if ($cardPresets && empty($fixedAmounts)) {
            $fixedAmounts = array_values(array_unique(array_map(fn ($p) => $p['customer_price'], $cardPresets)));
        }

        $service = DigitalService::create([
            'wallet_id' => $validated['wallet_id'] ?? null,
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'category' => $validated['category'],
            'service_mode' => $serviceMode,
            'fee_mode' => $feeMode,
            'provider_name' => $validated['provider_name'],
            'commission_type' => $validated['commission_type'] ?? 'fixed',
            'commission_rate' => $validated['commission_rate'] ?? 0.00,
            'customer_fee' => $validated['customer_fee'] ?? 0.00,
            'allow_variable_fee' => $allowVariableFee,
            'min_amount' => $validated['min_amount'] ?? 5.00,
            'max_amount' => $validated['max_amount'] ?? 10000.00,
            'fixed_amounts' => $fixedAmounts,
            'card_presets' => $cardPresets,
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
            'wallet_id' => 'nullable|exists:digital_wallets,id',
            'name' => 'sometimes|required|string|max:255',
            'code' => 'nullable|string|max:50',
            'category' => 'sometimes|required|string|max:50',
            'service_mode' => 'nullable|in:bill_payment,recharge_card,airtime,wallet_transfer,wallet_receive',
            'fee_mode' => 'nullable|in:exclusive,inclusive',
            'provider_name' => 'sometimes|required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
            'allow_variable_fee' => 'nullable|boolean',
            'min_amount' => 'nullable|numeric|min:0',
            'max_amount' => 'nullable|numeric|min:0',
            'fixed_amounts' => 'nullable|array',
            'card_presets' => 'nullable|array',
            'card_presets.*.label' => 'nullable|string|max:120',
            'card_presets.*.customer_price' => 'required_with:card_presets|numeric|min:0.01',
            'card_presets.*.wallet_cost' => 'required_with:card_presets|numeric|min:0.01',
            'requires_inquiry' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'instructions' => 'nullable|string',
        ]);

        if (array_key_exists('card_presets', $validated)) {
            try {
                $cardPresets = $this->normalizeCardPresets($validated['card_presets']);
            } catch (\InvalidArgumentException $e) {
                return response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                ], 422);
            }
            $validated['card_presets'] = $cardPresets;
            if ($cardPresets && empty($validated['fixed_amounts'])) {
                $validated['fixed_amounts'] = array_values(array_unique(array_map(fn ($p) => $p['customer_price'], $cardPresets)));
            } elseif (!$cardPresets && !array_key_exists('fixed_amounts', $validated)) {
                $validated['fixed_amounts'] = null;
            }
        }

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
        if (DigitalServiceTransaction::where('service_id', $service->id)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف خدمة لها معاملات سابقة. يمكنك إيقاف تفعيلها بدلاً من الحذف للحفاظ على السجلات.',
            ], 422);
        }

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
            'wallet_id' => 'nullable|integer|exists:digital_wallets,id',
            'customer_identifier' => 'nullable|string|max:100',
            'amount' => 'required|numeric|min:0.01',
            'customer_paid' => 'nullable|numeric|min:0.01',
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

                $targetWalletId = !empty($validated['wallet_id'])
                    ? (int) $validated['wallet_id']
                    : ($service->wallet_id ? (int) $service->wallet_id : null);

                $wallet = $targetWalletId
                    ? DigitalWallet::whereKey($targetWalletId)->lockForUpdate()->first()
                    : null;

                if (!$wallet || !$wallet->is_active) {
                    throw new \InvalidArgumentException('يرجى اختيار ماكينة دفع / محفظة مفعلة لتنفيذ هذه الخدمة.');
                }

                $amount = round((float) $validated['amount'], 2);
                $direction = ($service->service_mode === 'wallet_receive') ? 'in' : 'out';

                if (array_key_exists('customer_paid', $validated) && $validated['customer_paid'] !== null && $direction === 'out') {
                    $cashAmount = round((float) $validated['customer_paid'], 2);
                    if ($cashAmount < $amount) {
                        throw new \InvalidArgumentException('المبلغ المدفوع من العميل لا يمكن أن يكون أقل من المبلغ المخصوم من الماكينة.');
                    }
                    $customerFee = round($cashAmount - $amount, 2);
                } else {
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
                }

                $matchesPreset = false;
                if (is_array($service->card_presets) && !empty($service->card_presets)) {
                    foreach ($service->card_presets as $preset) {
                        if (
                            abs((float) ($preset['wallet_cost'] ?? 0) - $amount) < 0.01 &&
                            abs((float) ($preset['customer_price'] ?? 0) - $cashAmount) < 0.01
                        ) {
                            $matchesPreset = true;
                            break;
                        }
                    }
                }

                if (!$matchesPreset) {
                    if ($amount < (float) $service->min_amount) {
                        throw new \InvalidArgumentException("الحد الأدنى للمخصوم من الماكينة لهذه الخدمة هو {$service->min_amount}");
                    }

                    if ($amount > (float) $service->max_amount) {
                        throw new \InvalidArgumentException("الحد الأقصى للمخصوم من الماكينة لهذه الخدمة هو {$service->max_amount}");
                    }
                }

                if ($direction === 'out' && !$wallet->hasSufficientBalance($amount)) {
                    throw new \InvalidArgumentException("رصيد المحفظة ({$wallet->name}) غير كافٍ لإتمام المعاملة. الرصيد الحالي: {$wallet->current_balance} {$wallet->currency}");
                }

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
                $customerIdentifier = trim((string) ($validated['customer_identifier'] ?? ''));

                $transaction = DigitalServiceTransaction::create([
                    'tenant_id' => $tenantId,
                    'service_id' => $service->id,
                    'wallet_id' => $wallet->id,
                    'direction' => $direction,
                    'safe_id' => $safe?->id,
                    'shift_id' => $shiftId,
                    'cashier_id' => auth()->id() ?? null,
                    'transaction_ref' => $ref,
                    'customer_identifier' => $customerIdentifier,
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
                    $idPart = $customerIdentifier !== '' ? " رقم [{$customerIdentifier}]" : '';
                    $this->treasuryService->recordTransaction(
                        $safe->id,
                        $direction === 'in' ? 'credit' : 'debit',
                        $direction === 'in' ? 'digital_wallet_receive' : 'digital_service_sale',
                        $cashAmount,
                        $direction === 'in'
                            ? "صرف نقدي مقابل [{$service->name}]{$idPart} مرجع [{$ref}]"
                            : "تحصيل نقدي لخدمة [{$service->name}]{$idPart} مرجع [{$ref}]",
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

        $msgId = trim((string) ($result['transaction']->customer_identifier ?? ''));
        return response()->json([
            'success' => true,
            'message' => $msgId !== ''
                ? "تم تنفيذ عملية الشحن بنجاح لرقم ({$msgId})"
                : 'تم تنفيذ العملية بنجاح',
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

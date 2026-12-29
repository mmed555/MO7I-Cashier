<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CashierShift;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\CustomerCollection;
use App\Models\CustomerMonthlyPayment;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletDeduction;
use App\Models\DigitalWalletTopup;
use App\Models\Safe;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Services\AccountingService;
use App\Services\DigitalServiceAccountingService;
use App\Services\DigitalWalletPlanService;
use App\Services\EnsureTenantDefaultsService;
use App\Services\TreasuryService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class DigitalWalletController extends Controller
{
    public function __construct(
        protected TreasuryService $treasuryService,
        protected AccountingService $accountingService,
        protected DigitalServiceAccountingService $digitalAccountingService,
        protected DigitalWalletPlanService $planService,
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
     * List all digital wallets with supplier and counts.
     */
    public function index(Request $request): JsonResponse
    {
        $query = DigitalWallet::with('supplier:id,code,name,phone,current_balance')
            ->withCount(['services', 'transactions', 'topups'])
            ->orderBy('is_active', 'desc')
            ->orderBy('name', 'asc');

        if ($request->filled('provider_code')) {
            $query->where('provider_code', $request->get('provider_code'));
        }

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', (int) $request->get('supplier_id'));
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        $wallets = $this->planService->enrichWallets($query->get());

        return response()->json([
            'success' => true,
            'data' => $wallets,
        ]);
    }

    /**
     * Create a new digital wallet.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'provider_code' => 'required|string|max:50',
            'wallet_type' => 'nullable|in:machine,ewallet',
            'plan_type' => 'nullable|in:owned,installment,target',
            'installment_mode' => 'nullable|in:rent,ownership',
            'installment_frequency' => 'nullable|in:daily,monthly',
            'installment_amount' => 'nullable|numeric|min:0',
            'installment_start_date' => 'nullable|date',
            'installment_total_count' => 'nullable|integer|min:1',
            'installments_paid_count' => 'nullable|integer|min:0',
            'monthly_target_amount' => 'nullable|numeric|min:0',
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'current_balance' => 'nullable|numeric',
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'receive_fee_type' => 'nullable|in:percentage,fixed',
            'receive_fee_rate' => 'nullable|numeric|min:0',
            'send_fee_type' => 'nullable|in:percentage,fixed',
            'send_fee_rate' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $tenantId = $this->resolveTenantId();
        $tenantCurrency = $tenantId ? Tenant::whereKey($tenantId)->value('currency') : null;
        $currency = strtoupper((string) ($validated['currency'] ?? $tenantCurrency ?? 'SAR'));
        $walletType = $validated['wallet_type'] ?? 'machine';
        $planFields = $this->normalizePlanFields($walletType, $validated);

        $wallet = DigitalWallet::create(array_merge([
            'supplier_id' => $validated['supplier_id'] ?? null,
            'name' => $validated['name'],
            'provider_code' => $validated['provider_code'],
            'wallet_type' => $walletType,
            'current_balance' => $validated['current_balance'] ?? 0.00,
            'currency' => $currency,
            'account_number' => $validated['account_number'] ?? null,
            'alert_threshold' => $validated['alert_threshold'] ?? 500.00,
            'receive_fee_type' => $validated['receive_fee_type'] ?? 'percentage',
            'receive_fee_rate' => $validated['receive_fee_rate'] ?? 0.00,
            'send_fee_type' => $validated['send_fee_type'] ?? 'percentage',
            'send_fee_rate' => $validated['send_fee_rate'] ?? 0.00,
            'is_active' => $validated['is_active'] ?? true,
            'notes' => $validated['notes'] ?? null,
        ], $planFields));

        $wallet->load('supplier:id,code,name,phone,current_balance');
        $this->planService->enrichWallets(collect([$wallet]));

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء المحفظة الإلكترونية بنجاح',
            'data' => $wallet,
        ], 201);
    }

    /**
     * Show wallet details, recent transactions, top-up invoices, and deductions.
     */
    public function show($id): JsonResponse
    {
        $wallet = DigitalWallet::with([
            'supplier:id,code,name,phone,current_balance',
            'services',
            'transactions' => function ($q) {
                $q->with('service')->latest()->limit(20);
            },
            'topups' => function ($q) {
                $q->with(['supplier:id,code,name', 'safe:id,name_ar'])->latest('id')->limit(20);
            },
            'deductions' => function ($q) {
                $q->with('creator:id,name')->latest('deducted_at')->latest('id')->limit(30);
            },
        ])->findOrFail($id);

        $this->planService->enrichWallets(collect([$wallet]));

        return response()->json([
            'success' => true,
            'data' => $wallet,
        ]);
    }

    /**
     * Update wallet.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $wallet = DigitalWallet::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'provider_code' => 'sometimes|required|string|max:50',
            'wallet_type' => 'nullable|in:machine,ewallet',
            'plan_type' => 'nullable|in:owned,installment,target',
            'installment_mode' => 'nullable|in:rent,ownership',
            'installment_frequency' => 'nullable|in:daily,monthly',
            'installment_amount' => 'nullable|numeric|min:0',
            'installment_start_date' => 'nullable|date',
            'installment_total_count' => 'nullable|integer|min:1',
            'installments_paid_count' => 'nullable|integer|min:0',
            'monthly_target_amount' => 'nullable|numeric|min:0',
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'receive_fee_type' => 'nullable|in:percentage,fixed',
            'receive_fee_rate' => 'nullable|numeric|min:0',
            'send_fee_type' => 'nullable|in:percentage,fixed',
            'send_fee_rate' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $effectiveWalletType = $validated['wallet_type'] ?? ($wallet->wallet_type ?? 'machine');
        $planInput = array_merge([
            'plan_type' => $wallet->plan_type ?? 'owned',
            'installment_mode' => $wallet->installment_mode,
            'installment_frequency' => $wallet->installment_frequency,
            'installment_amount' => $wallet->installment_amount,
            'installment_start_date' => $wallet->installment_start_date?->format('Y-m-d'),
            'installment_total_count' => $wallet->installment_total_count,
            'installments_paid_count' => $wallet->installments_paid_count,
            'monthly_target_amount' => $wallet->monthly_target_amount,
        ], $validated);

        $shouldNormalizePlan = $request->hasAny([
            'wallet_type',
            'plan_type',
            'installment_mode',
            'installment_frequency',
            'installment_amount',
            'installment_start_date',
            'installment_total_count',
            'installments_paid_count',
            'monthly_target_amount',
        ]);

        if ($shouldNormalizePlan) {
            $validated = array_merge($validated, $this->normalizePlanFields($effectiveWalletType, $planInput));
        }

        $wallet->update($validated);
        $wallet->load('supplier:id,code,name,phone,current_balance');
        $this->planService->enrichWallets(collect([$wallet]));

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات المحفظة بنجاح',
            'data' => $wallet,
        ]);
    }

    /**
     * Top-up wallet balance with formal supplier recharge invoice, safe deduction & accounting entry.
     */
    public function topUp(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => 'required|numeric|min:1',
            'commission_discount' => 'nullable|numeric|min:0',
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'safe_id' => 'nullable|integer|exists:safes,id',
            'invoice_date' => 'nullable|date',
            'invoice_number' => 'nullable|string|max:64',
            'payment_method' => 'nullable|string|in:cash,bank_transfer,card,check,credit',
            'paid_amount' => 'nullable|numeric|min:0',
            'reference_number' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $amount = round((float) $validated['amount'], 2);
        $commissionDiscount = round((float) ($validated['commission_discount'] ?? 0.00), 2);
        if ($commissionDiscount > $amount) {
            return response()->json([
                'success' => false,
                'message' => 'خصم/عمولة الشراء لا يمكن أن يتجاوز مبلغ الشحن.',
            ], 422);
        }

        $netCost = round(max(0.0, $amount - $commissionDiscount), 2);
        $paymentMethod = (string) ($validated['payment_method'] ?? 'cash');

        if ($request->has('paid_amount') && $validated['paid_amount'] !== null) {
            $requestedPaid = round((float) $validated['paid_amount'], 2);
            if ($requestedPaid > $netCost + 0.001) {
                return response()->json([
                    'success' => false,
                    'message' => 'المبلغ المدفوع لا يمكن أن يتجاوز صافي تكلفة الفاتورة.',
                ], 422);
            }
            $paidAmount = round(min($netCost, max(0.0, $requestedPaid)), 2);
        } elseif ($paymentMethod === 'credit') {
            $paidAmount = 0.00;
        } else {
            $paidAmount = $netCost;
        }

        $remainingAmount = round(max(0.0, $netCost - $paidAmount), 2);
        if ($netCost <= 0 || $paidAmount >= $netCost) {
            $paymentStatus = 'paid';
        } elseif ($paidAmount > 0) {
            $paymentStatus = 'partial';
        } else {
            $paymentStatus = 'credit';
        }

        try {
            $result = DB::transaction(function () use (
                $request,
                $validated,
                $id,
                $amount,
                $commissionDiscount,
                $netCost,
                $paidAmount,
                $remainingAmount,
                $paymentStatus,
                $paymentMethod
            ) {
                EnsureTenantDefaultsService::ensureForCurrentTenant();

                $wallet = DigitalWallet::whereKey($id)->lockForUpdate()->firstOrFail();
                $tenantId = $this->resolveTenantId() ?? ($wallet->tenant_id ? (int) $wallet->tenant_id : null);

                $supplierId = $validated['supplier_id'] ?? $wallet->supplier_id;
                $supplier = $supplierId ? Supplier::whereKey($supplierId)->lockForUpdate()->first() : null;

                // Require a safe whenever a cash/bank payment is explicitly requested with supplier/method context
                $hasExplicitPaymentContext = $request->filled('safe_id')
                    || $request->filled('payment_method')
                    || $request->filled('supplier_id')
                    || $request->filled('paid_amount');

                if ($remainingAmount > 0 && !$supplier) {
                    throw new \InvalidArgumentException('يجب اختيار المورد عند تسجيل فاتورة شحن آجلة أو مسددة جزئياً.');
                }

                $safe = null;
                if ($paidAmount > 0 && !empty($validated['safe_id'])) {
                    $safe = Safe::whereKey($validated['safe_id'])->lockForUpdate()->firstOrFail();
                } elseif ($paidAmount > 0 && $hasExplicitPaymentContext) {
                    throw new \InvalidArgumentException('يجب تحديد الخزينة التي تم السداد منها عند تسجيل دفعة مسددة.');
                }

                $invoiceDate = $validated['invoice_date'] ?? date('Y-m-d');
                $invoiceNumber = $validated['invoice_number'] ?? null;
                if (empty($invoiceNumber)) {
                    $todayPrefix = 'WTU-' . date('Ymd');
                    $latestNumber = DigitalWalletTopup::withoutGlobalScopes()
                        ->where('invoice_number', 'like', "{$todayPrefix}-%")
                        ->lockForUpdate()
                        ->orderByDesc('invoice_number')
                        ->value('invoice_number');
                    $nextSeq = 1;
                    if ($latestNumber && preg_match('/-(\d+)$/', (string) $latestNumber, $m)) {
                        $nextSeq = ((int) $m[1]) + 1;
                    }
                    do {
                        $candidate = $todayPrefix . '-' . str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);
                        $exists = DigitalWalletTopup::withoutGlobalScopes()->where('invoice_number', $candidate)->exists();
                        $nextSeq++;
                    } while ($exists);
                    $invoiceNumber = $candidate;
                }

                $topup = DigitalWalletTopup::create([
                    'tenant_id' => $tenantId,
                    'invoice_number' => $invoiceNumber,
                    'wallet_id' => $wallet->id,
                    'supplier_id' => $supplier?->id,
                    'safe_id' => $safe?->id,
                    'invoice_date' => $invoiceDate,
                    'amount' => $amount,
                    'commission_discount' => $commissionDiscount,
                    'net_cost' => $netCost,
                    'paid_amount' => $paidAmount,
                    'remaining_amount' => $remainingAmount,
                    'payment_status' => $paymentStatus,
                    'payment_method' => $paymentMethod,
                    'reference_number' => $validated['reference_number'] ?? null,
                    'notes' => $validated['notes'] ?? null,
                    'created_by' => auth()->id(),
                ]);

                if ($safe && $paidAmount > 0) {
                    $this->treasuryService->recordTransaction(
                        $safe->id,
                        'credit',
                        'digital_wallet_topup',
                        $paidAmount,
                        "تغذية وشحن محفظة [{$wallet->name}] فاتورة [{$invoiceNumber}]",
                        [
                            'source_document_type' => 'DigitalWalletTopup',
                            'source_document_id' => $topup->id,
                            'source_document_number' => $invoiceNumber,
                            'entity_type' => $supplier ? 'supplier' : null,
                            'entity_id' => $supplier?->id,
                            'entity_name' => $supplier?->name,
                            'created_by' => auth()->id(),
                        ]
                    );
                }

                if ($supplier && $remainingAmount > 0) {
                    $supplier->increment('current_balance', $remainingAmount);
                }

                $wallet->topUpBalance($amount);

                $this->postTopupJournalEntry(
                    $topup,
                    $wallet,
                    $safe,
                    $tenantId,
                    $amount,
                    $commissionDiscount,
                    $paidAmount,
                    $remainingAmount
                );

                return [
                    'wallet' => $wallet->fresh('supplier:id,code,name,phone,current_balance'),
                    'topup' => $topup->fresh(['wallet:id,name,provider_code,currency', 'supplier:id,code,name,current_balance', 'safe:id,name_ar', 'creator:id,name']),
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
            'message' => "تم تسجيل فاتورة شحن المحفظة بمبلغ {$amount} {$result['wallet']->currency}",
            'data' => $result['wallet'],
            'topup' => $result['topup'],
        ]);
    }

    /**
     * Direct e-wallet transfer / receive operation treating the wallet as a two-way safe.
     * direction = 'in'  -> receive into wallet (wallet +amount, safe -cashOut, customer -credit, profit +fee)
     * direction = 'out' -> send from wallet (wallet -amount, safe +(amount + fee), profit +fee)
     */
    public function transfer(Request $request, $id): JsonResponse
    {
        $tenantIdForValidation = $this->resolveTenantId();
        $validated = $request->validate([
            'direction' => 'required|in:in,out',
            'amount' => 'required|numeric|min:1',
            'customer_fee' => 'nullable|numeric|min:0',
            'customer_identifier' => 'nullable|string|max:100',
            'customer_name' => 'nullable|string|max:255',
            'customer_id' => [
                'nullable',
                'integer',
                Rule::exists('customers', 'id')->where(
                    fn ($query) => $tenantIdForValidation !== null
                        ? $query->where('tenant_id', $tenantIdForValidation)
                        : $query
                ),
            ],
            'cash_out_amount' => 'nullable|numeric|min:0',
            'safe_id' => 'nullable|integer|exists:safes,id',
            'shift_id' => 'nullable|exists:cashier_shifts,id',
            'notes' => 'nullable|string',
        ]);

        try {
            $result = DB::transaction(function () use ($request, $validated, $id) {
                EnsureTenantDefaultsService::ensureForCurrentTenant();

                $wallet = DigitalWallet::whereKey($id)->lockForUpdate()->firstOrFail();
                if (!$wallet->is_active) {
                    throw new \InvalidArgumentException("المحفظة ({$wallet->name}) غير مفعلة حالياً.");
                }

                $tenantId = $this->resolveTenantId() ?? ($wallet->tenant_id ? (int) $wallet->tenant_id : null);
                $direction = (string) $validated['direction'];
                $amount = round((float) $validated['amount'], 2);

                $customerFee = array_key_exists('customer_fee', $validated) && $validated['customer_fee'] !== null
                    ? round((float) $validated['customer_fee'], 2)
                    : $wallet->calculateDirectionFee($direction, $amount);

                if ($direction === 'in' && $customerFee > $amount) {
                    throw new \InvalidArgumentException('رسوم الاستقبال لا يمكن أن تتجاوز قيمة المبلغ المستلم.');
                }

                if ($direction === 'out' && !$wallet->hasSufficientBalance($amount)) {
                    throw new \InvalidArgumentException("رصيد المحفظة ({$wallet->name}) غير كافٍ لإتمام التحويل. الرصيد الحالي: {$wallet->current_balance} {$wallet->currency}");
                }

                $netAmount = $direction === 'in'
                    ? round(max(0.0, $amount - $customerFee), 2)
                    : round($amount + $customerFee, 2);

                $cashAmount = $netAmount;
                $customerCreditAmount = 0.0;
                $customer = null;
                $customerCollection = null;

                if ($direction === 'in' && !empty($validated['customer_id'])) {
                    $customer = Customer::whereKey((int) $validated['customer_id'])
                        ->when($tenantId !== null, fn ($q) => $q->where('tenant_id', $tenantId))
                        ->lockForUpdate()
                        ->first();

                    if (!$customer) {
                        throw new \InvalidArgumentException('العميل المحدد غير متاح ضمن هذا المتجر.');
                    }

                    // Respect explicit 0; default to full net amount only when omitted or null.
                    if (array_key_exists('cash_out_amount', $validated) && $validated['cash_out_amount'] !== null) {
                        $requestedCashOut = round((float) $validated['cash_out_amount'], 2);
                        if ($requestedCashOut > $netAmount + 0.0001) {
                            throw new \InvalidArgumentException(
                                "المبلغ المصروف كاش ({$requestedCashOut}) لا يمكن أن يتجاوز صافي قيمة العملية بعد الرسوم ({$netAmount})."
                            );
                        }
                        $cashAmount = round(min($netAmount, max(0.0, $requestedCashOut)), 2);
                    } else {
                        $cashAmount = $netAmount;
                    }

                    $customerCreditAmount = round(max(0.0, $netAmount - $cashAmount), 2);
                }

                $explicitSafeId = !empty($validated['safe_id']) ? (int) $validated['safe_id'] : null;
                $safe = null;
                if ($explicitSafeId !== null) {
                    $safe = $this->digitalAccountingService->resolveDefaultSafe($explicitSafeId);
                    if (!$safe) {
                        throw new \InvalidArgumentException('الخزينة المحددة غير متاحة.');
                    }
                } elseif ($cashAmount > 0) {
                    $safe = $this->digitalAccountingService->resolveDefaultSafe(null);
                }

                $effectiveSafe = $cashAmount > 0 ? $safe : null;

                $shiftId = $validated['shift_id'] ?? CashierShift::where('status', 'active')
                    ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
                    ->latest('id')
                    ->value('id');

                $ref = 'WAL-' . strtoupper(Str::random(10));
                $externalRef = 'OP-' . rand(10000000, 99999999);
                $customerIdentifier = trim((string) ($validated['customer_identifier'] ?? ''));
                if ($customerIdentifier === '' && $customer) {
                    $customerIdentifier = (string) ($customer->phone_1 ?? $customer->phone_2 ?? '');
                }
                $customerName = isset($validated['customer_name']) && trim((string) $validated['customer_name']) !== ''
                    ? trim((string) $validated['customer_name'])
                    : ($customer?->name ?? null);

                if ($direction === 'in') {
                    $wallet->topUpBalance($amount);
                } else {
                    $wallet->deductBalance($amount);
                }

                $transaction = DigitalServiceTransaction::create([
                    'tenant_id' => $tenantId,
                    'service_id' => null,
                    'wallet_id' => $wallet->id,
                    'direction' => $direction,
                    'safe_id' => $effectiveSafe?->id,
                    'customer_id' => $customer?->id,
                    'shift_id' => $shiftId,
                    'cashier_id' => auth()->id() ?? null,
                    'transaction_ref' => $ref,
                    'customer_identifier' => $customerIdentifier,
                    'customer_name' => $customerName,
                    'service_amount' => $amount,
                    'customer_fee' => $customerFee,
                    'customer_charged' => $cashAmount,
                    'customer_credit_amount' => $customerCreditAmount,
                    'commission_earned' => $customerFee,
                    'status' => 'completed',
                    'external_ref' => $externalRef,
                    'notes' => $validated['notes'] ?? null,
                ]);

                if ($effectiveSafe && $cashAmount > 0) {
                    $partyPart = $customerIdentifier !== ''
                        ? ($direction === 'in' ? " من {$customerIdentifier}" : " إلى {$customerIdentifier}")
                        : '';
                    $this->treasuryService->recordTransaction(
                        $effectiveSafe->id,
                        $direction === 'in' ? 'credit' : 'debit',
                        $direction === 'in' ? 'digital_wallet_receive' : 'digital_wallet_send',
                        $cashAmount,
                        $direction === 'in'
                            ? "صرف نقدي لاستقبال محفظة [{$wallet->name}]{$partyPart} مرجع [{$ref}]"
                            : "تحصيل نقدي لتحويل محفظة [{$wallet->name}]{$partyPart} مرجع [{$ref}]",
                        [
                            'source_document_type' => 'DigitalServiceTransaction',
                            'source_document_id' => $transaction->id,
                            'source_document_number' => $ref,
                            'shift_id' => $shiftId,
                            'created_by' => auth()->id(),
                        ]
                    );
                }

                if ($customer && $customerCreditAmount > 0) {
                    $customer->current_balance = round((float) $customer->current_balance - $customerCreditAmount, 2);
                    if ($customer->current_balance <= 0 && $customer->credit_status === 'overdue') {
                        $customer->credit_status = 'active';
                    }
                    $customer->save();

                    $now = Carbon::now();
                    $monthlyTracker = CustomerMonthlyPayment::where('customer_id', $customer->id)
                        ->where('year', $now->year)
                        ->where('month', $now->month)
                        ->lockForUpdate()
                        ->first();

                    if ($monthlyTracker) {
                        $monthlyTracker->paid_amount = round((float) $monthlyTracker->paid_amount + $customerCreditAmount, 2);
                        $monthlyTracker->payment_status = $monthlyTracker->paid_amount >= (float) $monthlyTracker->due_amount
                            ? 'paid'
                            : 'partially_paid';
                        $monthlyTracker->save();
                    }

                    $collectionNotes = "إيداع من استقبال محفظة [{$wallet->name}] مرجع [{$ref}]";
                    if (!empty($validated['notes'])) {
                        $collectionNotes .= ' - ' . trim((string) $validated['notes']);
                    }

                    $customerCollection = CustomerCollection::create([
                        'tenant_id' => $tenantId,
                        'receipt_number' => $this->nextCustomerCollectionReceiptNumber(),
                        'customer_id' => $customer->id,
                        'amount' => $customerCreditAmount,
                        'payment_method' => 'wallet',
                        'safe_id' => null,
                        'notes' => $collectionNotes,
                        'collected_by' => auth()->id(),
                    ]);
                }

                $this->digitalAccountingService->postTransactionEntry(
                    $transaction,
                    $wallet,
                    $effectiveSafe,
                    $tenantId,
                    $direction,
                    $amount,
                    $customerFee,
                    $cashAmount,
                    auth()->id(),
                    $customerCreditAmount,
                );

                return [
                    'wallet' => $wallet->fresh('supplier:id,code,name,phone,current_balance'),
                    'transaction' => $transaction->fresh([
                        'wallet',
                        'safe:id,name_ar,type',
                        'cashier:id,name',
                        'customer:id,name,phone_1,phone_2,current_balance',
                    ]),
                    'customer_collection' => $customerCollection?->fresh(),
                    'customer' => $customer?->fresh(),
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

        $directionLabel = $validated['direction'] === 'in' ? 'سحب / استقبال' : 'إيداع / تحويل';

        return response()->json([
            'success' => true,
            'message' => "تم تسجيل عملية {$directionLabel} بنجاح عبر محفظة ({$result['wallet']->name})",
            'data' => $result['transaction'],
            'wallet' => $result['wallet'],
            'wallet_remaining_balance' => (float) $result['wallet']->current_balance,
            'customer_collection' => $result['customer_collection'],
            'customer' => $result['customer'] ? [
                'id' => $result['customer']->id,
                'name' => $result['customer']->name,
                'phone' => $result['customer']->phone,
                'current_balance' => (float) $result['customer']->current_balance,
            ] : null,
        ], 201);
    }

    /**
     * Generate a collision-safe receipt number across all tenants.
     */
    protected function nextCustomerCollectionReceiptNumber(): string
    {
        $todayPrefix = 'REC-' . date('Ymd');
        $latestNumber = CustomerCollection::withoutGlobalScopes()
            ->where('receipt_number', 'like', "{$todayPrefix}-%")
            ->lockForUpdate()
            ->orderByDesc('receipt_number')
            ->value('receipt_number');

        $nextSeq = 1;
        if ($latestNumber && preg_match('/-(\d+)$/', (string) $latestNumber, $m)) {
            $nextSeq = ((int) $m[1]) + 1;
        }

        do {
            $candidate = $todayPrefix . '-' . str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);
            $exists = CustomerCollection::withoutGlobalScopes()
                ->where('receipt_number', $candidate)
                ->exists();
            $nextSeq++;
        } while ($exists);

        return $candidate;
    }

    /**
     * List wallet top-up invoices.
     */
    public function listTopups(Request $request): JsonResponse
    {
        $query = DigitalWalletTopup::with([
            'wallet:id,name,provider_code,currency',
            'supplier:id,code,name,phone,current_balance',
            'safe:id,name_ar,type',
            'creator:id,name',
        ])->latest('invoice_date')->latest('id');

        if ($request->filled('wallet_id')) {
            $query->where('wallet_id', (int) $request->get('wallet_id'));
        }

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', (int) $request->get('supplier_id'));
        }

        if ($request->filled('payment_status') && $request->get('payment_status') !== 'all') {
            $query->where('payment_status', $request->get('payment_status'));
        }

        if ($request->filled('from_date')) {
            $query->whereDate('invoice_date', '>=', $request->get('from_date'));
        }

        if ($request->filled('to_date')) {
            $query->whereDate('invoice_date', '<=', $request->get('to_date'));
        }

        if ($request->filled('search')) {
            $search = $request->get('search');
            $query->where(function ($q) use ($search) {
                $q->where('invoice_number', 'like', "%{$search}%")
                    ->orWhere('reference_number', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($sq) => $sq->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('wallet', fn ($wq) => $wq->where('name', 'like', "%{$search}%"));
            });
        }

        $topups = $query->paginate((int) $request->get('per_page', 25));

        return response()->json([
            'success' => true,
            'data' => $topups->items(),
            'pagination' => [
                'total' => $topups->total(),
                'current_page' => $topups->currentPage(),
                'last_page' => $topups->lastPage(),
                'per_page' => $topups->perPage(),
            ],
        ]);
    }

    /**
     * Delete wallet.
     */
    public function destroy($id): JsonResponse
    {
        $wallet = DigitalWallet::findOrFail($id);
        if (abs((float) $wallet->current_balance) > 0.001) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف محفظة / ماكينة تحتوي على رصيد حالي. يمكنك إيقاف تفعيلها بدلاً من الحذف.',
            ], 422);
        }
        if ($wallet->transactions()->exists() || $wallet->topups()->exists() || $wallet->services()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف محفظة / ماكينة مرتبطة بخدمات أو فواتير شحن أو معاملات سابقة. يمكنك إيقاف تفعيلها بدلاً من الحذف.',
            ], 422);
        }

        $wallet->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف المحفظة الرقمية بنجاح',
        ]);
    }

    /**
     * Overall wallets & digital transactions statistics.
     */
    public function stats(): JsonResponse
    {
        $wallets = DigitalWallet::all();
        $totalBalance = $wallets->sum('current_balance');
        $lowBalanceCount = $wallets->filter(fn ($w) => (float) $w->current_balance <= (float) $w->alert_threshold)->count();

        $todayTransactions = DigitalServiceTransaction::whereDate('created_at', Carbon::today())
            ->where('status', 'completed')
            ->get();

        $todayCollected = $todayTransactions
            ->filter(fn ($tx) => ($tx->direction ?? 'out') !== 'in')
            ->sum('customer_charged');
        $todayInTotal = $todayTransactions
            ->filter(fn ($tx) => ($tx->direction ?? 'out') === 'in')
            ->sum('service_amount');
        $todayOutTotal = $todayTransactions
            ->filter(fn ($tx) => ($tx->direction ?? 'out') !== 'in')
            ->sum('service_amount');
        $todayCommission = $todayTransactions->sum('commission_earned');
        $todayCount = $todayTransactions->count();

        return response()->json([
            'success' => true,
            'data' => [
                'total_wallets_count' => $wallets->count(),
                'total_balance' => round($totalBalance, 2),
                'low_balance_wallets_count' => $lowBalanceCount,
                'today_transactions_count' => $todayCount,
                'today_total_collected' => round($todayCollected, 2),
                'today_in_total' => round($todayInTotal, 2),
                'today_out_total' => round($todayOutTotal, 2),
                'today_commission_earned' => round($todayCommission, 2),
            ],
        ]);
    }

    /**
     * List deduction history (installments and monthly target penalties) for a machine wallet.
     */
    public function listDeductions($id): JsonResponse
    {
        $wallet = DigitalWallet::findOrFail($id);
        $deductions = DigitalWalletDeduction::where('wallet_id', $wallet->id)
            ->with('creator:id,name')
            ->latest('deducted_at')
            ->latest('id')
            ->limit(100)
            ->get();

        return response()->json([
            'success' => true,
            'data' => $deductions,
        ]);
    }

    /**
     * Manually record a machine installment deduction or monthly target shortfall penalty.
     * Amount = 0 is allowed for target_penalty to waive/close a pending monthly review.
     * Negative wallet balance is intentionally permitted.
     */
    public function recordDeduction(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'deduction_type' => 'required|in:installment,target_penalty',
            'period_key' => 'nullable|string|max:20',
            'amount' => 'required|numeric|min:0',
            'deducted_at' => 'nullable|date',
            'notes' => 'nullable|string',
        ]);

        $deductionType = (string) $validated['deduction_type'];
        $amount = round((float) $validated['amount'], 2);

        if ($deductionType === 'installment' && $amount <= 0) {
            return response()->json([
                'success' => false,
                'message' => 'قيمة القسط يجب أن تكون أكبر من صفر.',
            ], 422);
        }

        $periodKey = trim((string) ($validated['period_key'] ?? ''));
        if ($periodKey === '') {
            if ($deductionType === 'target_penalty') {
                $periodKey = Carbon::now()->subMonthNoOverflow()->format('Y-m');
            } else {
                $wallet = DigitalWallet::findOrFail($id);
                $periodKey = ($wallet->installment_frequency ?? 'monthly') === 'daily'
                    ? Carbon::today()->format('Y-m-d')
                    : Carbon::today()->format('Y-m');
            }
        }

        $deductedAt = !empty($validated['deducted_at'])
            ? Carbon::parse($validated['deducted_at'])
            : Carbon::today();

        try {
            $result = $this->planService->applyDeduction(
                walletId: (int) $id,
                deductionType: $deductionType,
                periodKey: $periodKey,
                amount: $amount,
                source: 'manual',
                notes: $validated['notes'] ?? null,
                userId: auth()->id(),
                deductedAt: $deductedAt,
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        $wallet = $result['wallet'];
        $wallet->load('supplier:id,code,name,phone,current_balance');
        $this->planService->enrichWallets(collect([$wallet]));

        $message = $deductionType === 'target_penalty'
            ? ($amount > 0
                ? "تم خصم غرامة التارجت ({$amount}) لفترة {$periodKey} بنجاح."
                : "تم إغلاق مراجعة التارجت لفترة {$periodKey} بدون غرامة.")
            : ($result['converted_to_owned']
                ? 'تم خصم القسط الأخير وتحويل الماكينة تلقائياً إلى ملكي!'
                : "تم خصم القسط ({$amount}) لفترة {$periodKey} بنجاح.");

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $result['deduction'],
            'wallet' => $wallet,
            'converted_to_owned' => $result['converted_to_owned'],
        ], 201);
    }

    /**
     * Normalize mutually exclusive machine plan fields.
     * E-wallets are always forced to 'owned' (no installments or targets).
     */
    protected function normalizePlanFields(string $walletType, array $input): array
    {
        if ($walletType !== 'machine') {
            return [
                'plan_type' => 'owned',
                'installment_mode' => null,
                'installment_frequency' => null,
                'installment_amount' => null,
                'installment_start_date' => null,
                'installment_total_count' => null,
                'installments_paid_count' => 0,
                'monthly_target_amount' => null,
            ];
        }

        $planType = (string) ($input['plan_type'] ?? 'owned');
        if ($planType === 'installment') {
            $mode = (string) ($input['installment_mode'] ?? 'rent');
            return [
                'plan_type' => 'installment',
                'installment_mode' => in_array($mode, ['rent', 'ownership'], true) ? $mode : 'rent',
                'installment_frequency' => ($input['installment_frequency'] ?? 'monthly') === 'daily' ? 'daily' : 'monthly',
                'installment_amount' => isset($input['installment_amount']) && $input['installment_amount'] !== ''
                    ? round((float) $input['installment_amount'], 2)
                    : 0.00,
                'installment_start_date' => !empty($input['installment_start_date'])
                    ? Carbon::parse($input['installment_start_date'])->format('Y-m-d')
                    : Carbon::today()->format('Y-m-d'),
                'installment_total_count' => $mode === 'ownership' && !empty($input['installment_total_count'])
                    ? (int) $input['installment_total_count']
                    : null,
                'installments_paid_count' => isset($input['installments_paid_count'])
                    ? max(0, (int) $input['installments_paid_count'])
                    : 0,
                'monthly_target_amount' => null,
            ];
        }

        if ($planType === 'target') {
            return [
                'plan_type' => 'target',
                'installment_mode' => null,
                'installment_frequency' => null,
                'installment_amount' => null,
                'installment_start_date' => null,
                'installment_total_count' => null,
                'installments_paid_count' => 0,
                'monthly_target_amount' => isset($input['monthly_target_amount']) && $input['monthly_target_amount'] !== ''
                    ? round((float) $input['monthly_target_amount'], 2)
                    : 0.00,
            ];
        }

        return [
            'plan_type' => 'owned',
            'installment_mode' => null,
            'installment_frequency' => null,
            'installment_amount' => null,
            'installment_start_date' => null,
            'installment_total_count' => null,
            'installments_paid_count' => 0,
            'monthly_target_amount' => null,
        ];
    }

    protected function postTopupJournalEntry(
        DigitalWalletTopup $topup,
        DigitalWallet $wallet,
        ?Safe $safe,
        ?int $tenantId,
        float $amount,
        float $commissionDiscount,
        float $paidAmount,
        float $remainingAmount,
    ): void {
        try {
            if (!$tenantId || $amount <= 0 || ($paidAmount <= 0 && $remainingAmount <= 0)) {
                return;
            }

            $walletAssetAccount = ChartOfAccount::firstOrCreate(
                ['tenant_id' => $tenantId, 'code' => '1125'],
                [
                    'name_ar' => 'أرصدة محافظ الخدمات الرقمية',
                    'name_en' => 'Digital Service Wallets',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'parent_id' => ChartOfAccount::where('code', '1000')->value('id'),
                    'level' => 2,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0,
                    'is_active' => true,
                ]
            );

            $lines = [
                [
                    'account_id' => $walletAssetAccount->id,
                    'debit' => round($amount, 2),
                    'credit' => 0,
                    'description' => "شحن رصيد محفظة [{$wallet->name}] فاتورة [{$topup->invoice_number}]",
                ],
            ];

            if ($paidAmount > 0 && $safe) {
                $safeCode = match ($safe->type) {
                    'pos_drawer' => '1112',
                    'bank_account', 'digital_wallet' => '1120',
                    default => '1111',
                };
                $safeAccount = ChartOfAccount::where('code', $safeCode)->first()
                    ?? ChartOfAccount::where('code', '1111')->first();
                if (!$safeAccount) {
                    return;
                }
                $lines[] = [
                    'account_id' => $safeAccount->id,
                    'debit' => 0,
                    'credit' => round($paidAmount, 2),
                    'description' => "سداد تغذية محفظة [{$wallet->name}] من {$safe->name_ar}",
                ];
            }

            if ($remainingAmount > 0) {
                $apAccount = ChartOfAccount::where('code', '2110')->first();
                if (!$apAccount) {
                    return;
                }
                $lines[] = [
                    'account_id' => $apAccount->id,
                    'debit' => 0,
                    'credit' => round($remainingAmount, 2),
                    'description' => "مستحق لمورد عن شحن محفظة [{$wallet->name}] فاتورة [{$topup->invoice_number}]",
                ];
            }

            if ($commissionDiscount > 0) {
                $revAccount = ChartOfAccount::firstOrCreate(
                    ['tenant_id' => $tenantId, 'code' => '4105'],
                    [
                        'name_ar' => 'إيراد عمولات الخدمات الرقمية',
                        'name_en' => 'Digital Services Commission Revenue',
                        'type' => 'revenue',
                        'nature' => 'credit',
                        'parent_id' => ChartOfAccount::where('code', '4000')->value('id'),
                        'level' => 2,
                        'is_leaf' => true,
                        'is_system' => true,
                        'current_balance' => 0,
                        'is_active' => true,
                    ]
                );
                $lines[] = [
                    'account_id' => $revAccount->id,
                    'debit' => 0,
                    'credit' => round($commissionDiscount, 2),
                    'description' => "خصم/عمولة شراء رصيد محفظة [{$wallet->name}]",
                ];
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => $topup->invoice_date?->format('Y-m-d') ?? date('Y-m-d'),
                    'type' => 'automated',
                    'source_document_type' => 'DigitalWalletTopup',
                    'source_document_id' => $topup->id,
                    'source_document_number' => $topup->invoice_number,
                    'notes' => "قيد فاتورة شحن محفظة [{$topup->invoice_number}]",
                    'lines' => $lines,
                ], auth()->id());
            }
        } catch (\Throwable $e) {
            Log::warning("Digital wallet topup accounting skipped for {$topup->invoice_number}: " . $e->getMessage());
        }
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChartOfAccount;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\DigitalWalletTopup;
use App\Models\Safe;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Services\AccountingService;
use App\Services\EnsureTenantDefaultsService;
use App\Services\TreasuryService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DigitalWalletController extends Controller
{
    public function __construct(
        protected TreasuryService $treasuryService,
        protected AccountingService $accountingService,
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

        $wallets = $query->get();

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
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'current_balance' => 'nullable|numeric|min:0',
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $tenantId = $this->resolveTenantId();
        $tenantCurrency = $tenantId ? Tenant::whereKey($tenantId)->value('currency') : null;
        $currency = strtoupper((string) ($validated['currency'] ?? $tenantCurrency ?? 'SAR'));

        $wallet = DigitalWallet::create([
            'supplier_id' => $validated['supplier_id'] ?? null,
            'name' => $validated['name'],
            'provider_code' => $validated['provider_code'],
            'current_balance' => $validated['current_balance'] ?? 0.00,
            'currency' => $currency,
            'account_number' => $validated['account_number'] ?? null,
            'alert_threshold' => $validated['alert_threshold'] ?? 500.00,
            'is_active' => $validated['is_active'] ?? true,
            'notes' => $validated['notes'] ?? null,
        ]);

        $wallet->load('supplier:id,code,name,phone,current_balance');

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء المحفظة الإلكترونية بنجاح',
            'data' => $wallet,
        ], 201);
    }

    /**
     * Show wallet details, recent transactions and top-up invoices.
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
        ])->findOrFail($id);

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
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $wallet->update($validated);
        $wallet->load('supplier:id,code,name,phone,current_balance');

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
            $paidAmount = round(min($netCost, (float) $validated['paid_amount']), 2);
        } elseif ($paymentMethod === 'credit') {
            $paidAmount = 0.00;
        } else {
            $paidAmount = $netCost;
        }

        $remainingAmount = round(max(0.0, $netCost - $paidAmount), 2);
        if ($paidAmount >= $netCost && $netCost > 0) {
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
                    $countToday = DigitalWalletTopup::where('invoice_number', 'like', "{$todayPrefix}%")->count() + 1;
                    $invoiceNumber = $todayPrefix . '-' . str_pad((string) $countToday, 4, '0', STR_PAD_LEFT);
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

        $todayCollected = $todayTransactions->sum('customer_charged');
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
                'today_commission_earned' => round($todayCommission, 2),
            ],
        ]);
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

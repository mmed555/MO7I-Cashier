<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CashVoucher;
use App\Models\Customer;
use App\Models\CustomerCollection;
use App\Models\CustomerMonthlyPayment;
use App\Models\LinkedCustomerLog;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesReturnsInvoice;
use App\Services\TreasuryService;
use App\Support\CurrencyHelper;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class CustomerController extends Controller
{
    /**
     * Get Customers List with KPIs and Filters
     */
    public function index(Request $request)
    {
        $isLight = $request->boolean('light');

        $query = $isLight
            ? Customer::query()
                ->select([
                    'id',
                    'tenant_id',
                    'code',
                    'name',
                    'phone_1',
                    'address',
                    'current_balance',
                    'credit_limit',
                    'loyalty_points',
                    'discount_percentage',
                    'credit_status',
                ])
            : Customer::with(['parent', 'subAccounts']);

        // Search Filter
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(phone_1, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(phone_2, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(code, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(national_id, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        // Balance Filter
        if ($request->filled('balance_type')) {
            if ($request->balance_type === 'debit') {
                $query->where('current_balance', '>', 0);
            } elseif ($request->balance_type === 'credit') {
                $query->where('current_balance', '<', 0);
            } elseif ($request->balance_type === 'zero') {
                $query->where('current_balance', '=', 0);
            }
        }

        // Credit Status Filter
        if ($request->filled('credit_status') && $request->credit_status !== 'all') {
            $query->where('credit_status', $request->credit_status);
        }

        // Payment Day Filter
        if ($request->filled('payment_day') && $request->payment_day !== 'all') {
            $query->where('monthly_payment_day', intval($request->payment_day));
        }

        // Sorting (allowlisted, deterministic tie-breaker for stable pagination)
        $sort = (string) $request->get('sort', 'newest');
        match ($sort) {
            'highest_debt', 'balance_desc' => $query->orderBy('current_balance', 'desc')->orderBy('id', 'desc'),
            'lowest_balance', 'balance_asc' => $query->orderBy('current_balance', 'asc')->orderBy('id', 'desc'),
            'name_asc' => $query->orderBy('name', 'asc')->orderBy('id', 'desc'),
            'oldest' => $query->orderBy('id', 'asc'),
            default => $query->orderBy('id', 'desc'),
        };

        $perPage = min(max((int) $request->get('per_page', $isLight ? 100 : 15), 1), 200);
        $customers = $query->paginate($perPage);

        if ($isLight) {
            return response()->json([
                'status' => 'success',
                'data' => $customers,
            ]);
        }

        // KPIs calculation
        $totalCustomers = Customer::count();
        $totalDebit = (float) Customer::where('current_balance', '>', 0)->sum('current_balance');
        $totalCredit = (float) abs(Customer::where('current_balance', '<', 0)->sum('current_balance'));
        $todayDay = Carbon::now()->day;
        $dueTodayCount = Customer::where('monthly_payment_day', $todayDay)->where('current_balance', '>', 0)->count();
        $overdueCount = Customer::where('credit_status', 'overdue')->orWhere(function($q) use ($todayDay) {
            $q->where('monthly_payment_day', '<', $todayDay)->where('current_balance', '>', 0);
        })->count();

        return response()->json([
            'status' => 'success',
            'data' => $customers,
            'kpis' => [
                'total_customers' => $totalCustomers,
                'total_debit' => $totalDebit,
                'total_credit' => $totalCredit,
                'due_today_count' => $dueTodayCount,
                'overdue_count' => $overdueCount,
            ]
        ]);
    }

    /**
     * Store a newly created Customer
     */
    public function store(Request $request)
    {
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);

        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to create customers.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        // Ensure BelongsToTenant / TenantScope see the resolved tenant even when
        // IdentifyTenant only fell back via Sanctum user without binding earlier.
        app()->instance('current_tenant_id', $tenantId);
        config(['tenant.current_id' => $tenantId]);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'phone_1' => 'required|string|max:50',
            'phone_2' => 'nullable|string|max:50',
            'national_id' => 'nullable|string|max:20',
            'address' => 'nullable|string',
            'opening_balance' => 'nullable|numeric|min:0',
            'balance_type' => 'nullable|in:debit,credit',
            'credit_limit' => 'nullable|numeric|min:0',
            'monthly_payment_day' => 'nullable|integer|between:1,31',
            'discount_percentage' => 'nullable|numeric|min:0|max:100',
            'promo_code' => 'nullable|string|max:50',
            'parent_id' => [
                'nullable',
                Rule::exists('customers', 'id')->where(fn ($query) => $query->where('tenant_id', $tenantId)),
            ],
            'notes' => 'nullable|string',
            'code' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('customers', 'code')->where(fn ($query) => $query->where('tenant_id', $tenantId)),
            ],
        ]);

        // Auto-generate a tenant-scoped customer code if not provided.
        // Global unique(code) historically caused cross-tenant 500s (C-0001 collision).
        $code = $validated['code'] ?? null;
        if (empty($code)) {
            $code = $this->nextCustomerCodeForTenant($tenantId);
        }

        $openingBal = (float) ($validated['opening_balance'] ?? 0);
        $balType = $validated['balance_type'] ?? 'debit';
        $currentBal = $balType === 'credit' ? -$openingBal : $openingBal;

        $customer = Customer::create([
            'tenant_id' => $tenantId,
            'code' => $code,
            'name' => $validated['name'],
            'phone_1' => $validated['phone_1'],
            'phone_2' => $validated['phone_2'] ?? null,
            'national_id' => $validated['national_id'] ?? null,
            'address' => $validated['address'] ?? null,
            'opening_balance' => $openingBal,
            'balance_type' => $balType,
            'current_balance' => $currentBal,
            'credit_limit' => (float) ($validated['credit_limit'] ?? 0),
            'credit_status' => 'active',
            'monthly_payment_day' => $validated['monthly_payment_day'] ?? null,
            'discount_percentage' => (float) ($validated['discount_percentage'] ?? 0),
            'promo_code' => $validated['promo_code'] ?? null,
            'parent_id' => $validated['parent_id'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => true,
        ]);

        try {
            if (! empty($customer->phone_1)) {
                app(\App\Services\NotificationDispatcher::class)->emit('welcome_coupon', [
                    'tenant_id' => $tenantId,
                    'vars' => [
                        'client_name' => (string) ($customer->name ?: 'عميلنا العزيز'),
                    ],
                    'href' => '/admin/customers',
                    'dedupe_key' => "welcome_coupon:{$customer->id}",
                    'whatsapp_phone' => (string) $customer->phone_1,
                    'whatsapp_name' => (string) $customer->name,
                ]);
            }
        } catch (\Throwable) {
            // Never fail customer creation due to notification errors.
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم إضافة العميل بنجاح',
            'data' => $customer
        ], 201);
    }

    /**
     * Next auto-generated customer code unique within the tenant.
     */
    private function nextCustomerCodeForTenant(int $tenantId): string
    {
        $seq = Customer::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->count() + 1;

        do {
            $code = 'C-' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            $exists = Customer::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('code', $code)
                ->exists();
            $seq++;
        } while ($exists);

        return $code;
    }

    /**
     * Show single Customer Details & Top Picks
     */
    public function show($id)
    {
        $customer = Customer::with(['parent', 'subAccounts', 'collections' => function($q) {
            $q->latest()->limit(5);
        }])->findOrFail($id);

        // Calculate Customer Analytics
        $totalPurchases = (float) SalesInvoice::where('customer_id', $id)->where('status', '!=', 'voided')->sum('total_net');
        $invoicesCount = SalesInvoice::where('customer_id', $id)->where('status', '!=', 'voided')->count();
        $totalCollections = (float) CustomerCollection::where('customer_id', $id)->sum('amount');
        $lastInvoice = SalesInvoice::where('customer_id', $id)->latest()->first();

        return response()->json([
            'status' => 'success',
            'data' => $customer,
            'stats' => [
                'total_purchases' => $totalPurchases,
                'invoices_count' => $invoicesCount,
                'total_collections' => $totalCollections,
                'last_purchase_date' => $lastInvoice ? $lastInvoice->created_at->toISOString() : null,
            ]
        ]);
    }

    /**
     * Update Customer
     */
    public function update(Request $request, $id)
    {
        $customer = Customer::findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'phone_1' => 'required|string|max:50',
            'phone_2' => 'nullable|string|max:50',
            'national_id' => 'nullable|string|max:20',
            'address' => 'nullable|string',
            'opening_balance' => 'nullable|numeric|min:0',
            'balance_type' => 'nullable|in:debit,credit',
            'credit_limit' => 'nullable|numeric|min:0',
            'credit_status' => 'nullable|in:active,overdue,blacklisted',
            'monthly_payment_day' => 'nullable|integer|between:1,31',
            'discount_percentage' => 'nullable|numeric|min:0|max:100',
            'promo_code' => 'nullable|string|max:50',
            'parent_id' => [
                'nullable',
                Rule::exists('customers', 'id')->where(fn ($query) => $query->where('tenant_id', $customer->tenant_id)),
            ],
            'notes' => 'nullable|string',
        ]);

        $hasOpeningUpdate = array_key_exists('opening_balance', $validated) || array_key_exists('balance_type', $validated);
        $sensitiveFields = ['opening_balance', 'balance_type', 'credit_limit', 'credit_status', 'discount_percentage', 'monthly_payment_day'];
        $touchesSensitiveFields = false;
        foreach ($sensitiveFields as $field) {
            if (array_key_exists($field, $validated)) {
                $touchesSensitiveFields = true;
                break;
            }
        }

        if ($touchesSensitiveFields) {
            $user = $request->user();
            $role = $user?->role;
            $userType = strtolower((string) ($user?->user_type ?? ''));
            $isPrivilegedUserType = in_array($userType, ['admin', 'tenant_admin', 'owner', 'manager', 'store_manager'], true);
            $hasCreditPermission = $isPrivilegedUserType || ($role && (
                $role->hasActionPermission('customers_manage_credit')
                || $role->hasActionPermission('customers_manage')
                || (is_null($role->tenant_id) && in_array($role->name_en, ['Super Admin', 'Store Admin', 'Store Manager'], true))
            ));
            if (! $hasCreditPermission && ! ($user?->is_super_admin ?? false)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'غير مصرح لك بتعديل الرصيد أو الحد الائتماني أو نسبة الخصم للعميل',
                ], 403);
            }
        }

        if ($hasOpeningUpdate) {
            DB::transaction(function () use (&$customer, $validated) {
                $customer = Customer::whereKey($customer->id)->lockForUpdate()->firstOrFail();

                $oldType = $customer->balance_type ?: 'debit';
                $oldOpening = (float) $customer->opening_balance;
                $oldSigned = $oldType === 'credit' ? -$oldOpening : $oldOpening;

                $newOpening = array_key_exists('opening_balance', $validated) && $validated['opening_balance'] !== null
                    ? round((float) $validated['opening_balance'], 2)
                    : $oldOpening;
                $newType = array_key_exists('balance_type', $validated) && $validated['balance_type'] !== null
                    ? (string) $validated['balance_type']
                    : $oldType;
                $newSigned = $newType === 'credit' ? -$newOpening : $newOpening;

                $delta = round($newSigned - $oldSigned, 2);

                $validated['opening_balance'] = $newOpening;
                $validated['balance_type'] = $newType;
                $validated['current_balance'] = round((float) $customer->current_balance + $delta, 2);

                $customer->update($validated);
            });
        } else {
            $customer->update($validated);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات العميل بنجاح',
            'data' => $customer->fresh()
        ]);
    }

    /**
     * Delete / Deactivate Customer
     */
    public function destroy($id)
    {
        $customer = Customer::findOrFail($id);

        if (abs($customer->current_balance) > 0.01) {
            $sym = CurrencyHelper::symbol($customer->tenant_id);
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف عميل لديه رصيد مالي مستحق (' . number_format($customer->current_balance, 2) . ' ' . $sym . ')'
            ], 422);
        }

        $customer->update(['is_active' => false]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تعطيل حساب العميل بنجاح'
        ]);
    }

    /**
     * Record Collection / Settlement (تحصيل وتنزيل من الحساب)
     */
    public function collect(Request $request, $id)
    {
        $customer = Customer::findOrFail($id);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'payment_method' => 'nullable|in:cash,visa,wallet,cheque',
            'safe_id' => 'nullable|integer',
            'notes' => 'nullable|string',
        ]);

        $amount = (float) $validated['amount'];
        $paymentMethod = $validated['payment_method'] ?? 'cash';
        $isWalletPayment = $paymentMethod === 'wallet';

        if ($isWalletPayment) {
            return response()->json([
                'status' => 'error',
                'message' => 'التحصيل عبر المحفظة غير متاح مباشرة بدون خصم فعلي من رصيد المحفظة',
            ], 422);
        }
        $receiptNumber = 'REC-' . date('Ymd') . '-' . str_pad(CustomerCollection::count() + 1, 4, '0', STR_PAD_LEFT);

        DB::beginTransaction();
        try {
            // 1. Create collection record
            $collection = CustomerCollection::create([
                'receipt_number' => $receiptNumber,
                'customer_id' => $customer->id,
                'amount' => $amount,
                'payment_method' => $paymentMethod,
                'safe_id' => $isWalletPayment
                    ? ($validated['safe_id'] ?? null)
                    : ($validated['safe_id'] ?? optional(\App\Models\Safe::first())->id),
                'notes' => $validated['notes'] ?? null,
                'collected_by' => auth()->id(),
            ]);

            // 2. Adjust customer balance (decreasing debt)
            $customer->current_balance -= $amount;
            
            // Check if overdue status can be cleared
            if ($customer->current_balance <= 0 && $customer->credit_status === 'overdue') {
                $customer->credit_status = 'active';
            }
            $customer->save();

            // 3. Update monthly payment tracker if exists
            $now = Carbon::now();
            $monthlyTracker = CustomerMonthlyPayment::where('customer_id', $customer->id)
                ->where('year', $now->year)
                ->where('month', $now->month)
                ->first();

            if ($monthlyTracker) {
                $monthlyTracker->paid_amount += $amount;
                if ($monthlyTracker->paid_amount >= $monthlyTracker->due_amount) {
                    $monthlyTracker->payment_status = 'paid';
                } else {
                    $monthlyTracker->payment_status = 'partially_paid';
                }
                $monthlyTracker->save();
            }

            // 4. Record deposit in Treasury Safe (skip for wallet transfers — not physical cash)
            if (!$isWalletPayment) {
                try {
                    $safe = null;
                    if (!empty($validated['safe_id'])) {
                        $safe = \App\Models\Safe::find($validated['safe_id']);
                    }
                    if (!$safe) {
                        $safe = \App\Models\Safe::where('type', 'main_safe')->where('status', 'active')->first()
                            ?? \App\Models\Safe::where('status', 'active')->first();
                    }

                    if ($safe) {
                        $treasuryService = app(\App\Services\TreasuryService::class);
                        $treasuryService->recordTransaction(
                            $safe->id,
                            'debit',
                            'receipt_voucher',
                            $amount,
                            "تحصيل دفعة نقدية من حساب العميل [{$customer->name}] - إيصال: {$collection->receipt_number}",
                            [
                                'source_document_type' => 'CustomerCollection',
                                'source_document_id' => $collection->id,
                                'source_document_number' => $collection->receipt_number,
                                'entity_type' => 'customer',
                                'entity_id' => $customer->id,
                                'entity_name' => $customer->name,
                                'created_by' => auth()->id(),
                            ]
                        );
                    }
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::error("Treasury recording failed for collection {$collection->receipt_number}: " . $e->getMessage());
                    throw $e;
                }
            }

            DB::commit();

            try {
                app(\App\Services\NotificationDispatcher::class)->emit('customer_payment_received', [
                    'tenant_id' => $customer->tenant_id ? (int) $customer->tenant_id : null,
                    'vars' => [
                        'client_name' => (string) ($customer->name ?: 'عميل'),
                        'amount' => number_format((float) $amount, 2),
                        'remaining_amount' => number_format((float) ($customer->current_balance ?? 0), 2),
                    ],
                    'href' => '/admin/customers',
                    'dedupe_key' => "customer_payment:{$collection->id}",
                    'whatsapp_phone' => $customer->phone_1 ?: null,
                    'whatsapp_name' => $customer->name ?: null,
                ]);
            } catch (\Throwable) {
                // Never fail a completed collection due to notification errors.
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم تسجيل إيصال التحصيل وتحديث رصيد العميل بنجاح',
                'data' => [
                    'collection' => $collection,
                    'new_balance' => $customer->current_balance,
                ]
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'status' => 'error',
                'message' => 'فشلت عملية التحصيل: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Pay out / refund a customer's credit balance (صرف رصيد دائن للعميل)
     */
    public function payout(Request $request, $id, TreasuryService $treasuryService)
    {
        $tenantId = app()->bound('current_tenant_id') && app('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'safe_id' => [
                'nullable',
                'integer',
                Rule::exists('safes', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'payment_method' => 'nullable|in:cash,cheque,bank_transfer,electronic_wallet',
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('safe_voucher_categories', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'shift_id' => [
                'nullable',
                'integer',
                Rule::exists('cashier_shifts', 'id')->where(fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q),
            ],
            'notes' => 'nullable|string|max:1000',
        ]);

        try {
            $result = DB::transaction(function () use ($id, $validated, $treasuryService) {
                $customer = Customer::whereKey($id)->lockForUpdate()->firstOrFail();
                $availableCredit = round(max(0.0, -((float) $customer->current_balance)), 2);
                $amount = round((float) $validated['amount'], 2);
                $sym = CurrencyHelper::symbol($customer->tenant_id);

                if ($availableCredit <= 0.00) {
                    throw new InvalidArgumentException('لا يوجد رصيد دائن متاح للصرف لهذا العميل.');
                }

                if ($amount > $availableCredit + 0.001) {
                    throw new InvalidArgumentException(
                        'المبلغ المطلوب صرفه (' . number_format($amount, 2) . " {$sym}) يتجاوز الرصيد الدائن المتاح للعميل (" . number_format($availableCredit, 2) . " {$sym})."
                    );
                }

                $safe = null;
                if (!empty($validated['safe_id'])) {
                    $safe = Safe::whereKey((int) $validated['safe_id'])
                        ->where('tenant_id', $customer->tenant_id)
                        ->lockForUpdate()
                        ->first();
                } else {
                    $safe = Safe::where('tenant_id', $customer->tenant_id)
                        ->where('type', 'main_safe')
                        ->where('status', 'active')
                        ->lockForUpdate()
                        ->first()
                        ?? Safe::where('tenant_id', $customer->tenant_id)
                            ->where('status', 'active')
                            ->lockForUpdate()
                            ->first();
                }

                if (!$safe) {
                    throw new InvalidArgumentException('لا توجد خزينة نشطة لصرف المبلغ منها.');
                }

                // Single source of truth: creates CashVoucher, deducts safe (with overdraft guard),
                // updates customer.current_balance ONCE, and posts balanced JE (DR 1130 / CR safe).
                $voucher = $treasuryService->createVoucher([
                    'type' => 'payment',
                    'safe_id' => $safe->id,
                    'amount' => $amount,
                    'person_name' => $customer->name,
                    'payment_method' => $validated['payment_method'] ?? 'cash',
                    'category_id' => $validated['category_id'] ?? null,
                    'customer_id' => $customer->id,
                    'shift_id' => $validated['shift_id'] ?? null,
                    'notes' => !empty($validated['notes'])
                        ? $validated['notes']
                        : "صرف رصيد دائن للعميل [{$customer->name}]",
                ], auth()->id());

                $freshCustomer = $customer->fresh();

                return [
                    'voucher' => $voucher->load(['safe', 'customer']),
                    'new_balance' => (float) $freshCustomer->current_balance,
                ];
            });

            return response()->json([
                'status' => 'success',
                'success' => true,
                'message' => 'تم صرف الرصيد الدائن للعميل وإصدار سند الصرف بنجاح',
                'data' => $result,
            ]);
        } catch (ModelNotFoundException $e) {
            throw $e;
        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Get Detailed Customer Statement (كشف حساب العميل التفصيلي)
     */
    public function statement(Request $request, $id)
    {
        $customer = Customer::with('parent')->findOrFail($id);

        $startDate = $request->filled('start_date') ? Carbon::parse($request->start_date)->startOfDay() : null;
        $endDate = $request->filled('end_date') ? Carbon::parse($request->end_date)->endOfDay() : null;
        $typeFilter = $request->get('type', 'all');

        $entries = collect();

        // 1. Opening Balance Entry
        $openingDebit = $customer->balance_type === 'debit' ? (float) $customer->opening_balance : 0;
        $openingCredit = $customer->balance_type === 'credit' ? (float) $customer->opening_balance : 0;

        if ($openingDebit > 0 || $openingCredit > 0) {
            $entries->push([
                'id' => 'opening',
                'date' => $customer->created_at->format('Y-m-d H:i'),
                'raw_date' => $customer->created_at,
                'doc_no' => '-',
                'type' => 'رصيد افتتاحي',
                'type_key' => 'opening',
                'description' => 'رصيد مرحل عند فتح حساب العميل',
                'debit' => $openingDebit,
                'credit' => $openingCredit,
                'user' => 'النظام',
            ]);
        }

        // 2. Sales Invoices (Debit = increases customer debt)
        $invoicesQuery = SalesInvoice::with('cashier:id,name')
            ->where('customer_id', $id)
            ->where('status', '!=', 'voided');
        if ($startDate) $invoicesQuery->where('created_at', '>=', $startDate);
        if ($endDate) $invoicesQuery->where('created_at', '<=', $endDate);

        $invoices = $invoicesQuery->get();
        foreach ($invoices as $inv) {
            $entries->push([
                'id' => 'inv-' . $inv->id,
                'date' => $inv->created_at->format('Y-m-d H:i'),
                'raw_date' => $inv->created_at,
                'doc_no' => $inv->invoice_no,
                'type' => 'فاتورة مبيعات',
                'type_key' => 'invoice',
                'description' => 'مشتريات فاتورة ' . ($inv->payment_method === 'credit' ? 'آجل' : 'كاشير'),
                'debit' => (float) $inv->total_net,
                'credit' => 0.00,
                'user' => $inv->cashier ? $inv->cashier->name : 'كاشير',
            ]);
        }

        // 3. Sales Returns (Credit = decreases customer debt)
        $returnsQuery = SalesReturnsInvoice::with('cashier:id,name')
            ->where(function ($q) use ($id) {
                $q->where('customer_id', $id)
                  ->orWhereHas('originalInvoice', fn ($sub) => $sub->where('customer_id', $id));
            });
        if ($startDate) $returnsQuery->where('created_at', '>=', $startDate);
        if ($endDate) $returnsQuery->where('created_at', '<=', $endDate);

        $returns = $returnsQuery->get();
        foreach ($returns as $ret) {
            $entries->push([
                'id' => 'ret-' . $ret->id,
                'date' => $ret->created_at->format('Y-m-d H:i'),
                'raw_date' => $ret->created_at,
                'doc_no' => $ret->return_no,
                'type' => 'مرتجع مبيعات',
                'type_key' => 'return',
                'description' => 'مرتجع بضاعة إلى المحل' . ($ret->reason ? ' - ' . $ret->reason : ''),
                'debit' => 0.00,
                'credit' => (float) $ret->net_refund,
                'user' => $ret->cashier ? $ret->cashier->name : 'كاشير',
            ]);
        }

        // 4. Collections / Payments (Credit = decreases customer debt)
        $collectionsQuery = CustomerCollection::where('customer_id', $id);
        if ($startDate) $collectionsQuery->where('created_at', '>=', $startDate);
        if ($endDate) $collectionsQuery->where('created_at', '<=', $endDate);

        $collections = $collectionsQuery->get();
        foreach ($collections as $col) {
            $entries->push([
                'id' => 'col-' . $col->id,
                'date' => $col->created_at->format('Y-m-d H:i'),
                'raw_date' => $col->created_at,
                'doc_no' => $col->receipt_number,
                'type' => 'إيصال تحصيل',
                'type_key' => 'collection',
                'description' => 'سداد نقدي/دفعة من العميل (' . $col->payment_method . ')' . ($col->notes ? ' - ' . $col->notes : ''),
                'debit' => 0.00,
                'credit' => (float) $col->amount,
                'user' => $col->collector ? $col->collector->name : 'المحاسب',
            ]);
        }

        // 5. Payment Vouchers / Customer Cash Payouts (Debit = reduces customer credit / increases balance)
        $payoutsQuery = CashVoucher::with('creator:id,name')
            ->where('customer_id', $id)
            ->where('type', 'payment')
            ->where('is_voided', false)
            ->where('status', '!=', 'voided');
        if ($startDate) $payoutsQuery->where('created_at', '>=', $startDate);
        if ($endDate) $payoutsQuery->where('created_at', '<=', $endDate);

        $payouts = $payoutsQuery->get();
        foreach ($payouts as $voucher) {
            $entries->push([
                'id' => 'vch-' . $voucher->id,
                'date' => $voucher->created_at->format('Y-m-d H:i'),
                'raw_date' => $voucher->created_at,
                'doc_no' => $voucher->voucher_number,
                'type' => 'سند صرف للعميل',
                'type_key' => 'payout',
                'description' => 'صرف نقدي للعميل (' . $voucher->payment_method . ')' . ($voucher->notes ? ' - ' . $voucher->notes : ''),
                'debit' => (float) $voucher->amount,
                'credit' => 0.00,
                'user' => $voucher->creator ? $voucher->creator->name : 'المحاسب',
            ]);
        }

        // Sort by raw date ascending
        $sortedEntries = $entries->sortBy('raw_date')->values();

        // Calculate Running Balance
        $runningBalance = 0.00;
        $totalDebit = 0.00;
        $totalCredit = 0.00;

        $ledger = $sortedEntries->map(function ($item) use (&$runningBalance, &$totalDebit, &$totalCredit) {
            $runningBalance += ($item['debit'] - $item['credit']);
            $totalDebit += $item['debit'];
            $totalCredit += $item['credit'];

            $item['running_balance'] = $runningBalance;
            return $item;
        });

        // Filter by type if requested
        if ($typeFilter !== 'all') {
            $ledger = $ledger->where('type_key', $typeFilter)->values();
        }

        return response()->json([
            'status' => 'success',
            'customer' => $customer,
            'summary' => [
                'opening_balance' => (float) $customer->opening_balance,
                'total_debit' => $totalDebit,
                'total_credit' => $totalCredit,
                'current_balance' => (float) $customer->current_balance,
            ],
            'ledger' => $ledger,
        ]);
    }

    /**
     * Monthly Payments Dashboard
     */
    public function monthlyPayments(Request $request)
    {
        $today = Carbon::now();
        $todayDay = $today->day;

        // 1. Due Today: Customers having monthly_payment_day == today & current_balance > 0
        $dueToday = Customer::where('monthly_payment_day', $todayDay)
            ->where('current_balance', '>', 0)
            ->get();

        // 2. Overdue: Payment day passed in current month or marked overdue
        $overdue = Customer::where(function($q) use ($todayDay) {
                $q->where('credit_status', 'overdue')
                  ->orWhere(function($sub) use ($todayDay) {
                      $sub->where('monthly_payment_day', '<', $todayDay)
                          ->where('current_balance', '>', 0);
                  });
            })
            ->get();

        // 3. All Active Debtors for monthly forecasting
        $allMonthly = Customer::where('current_balance', '>', 0)
            ->orderBy('monthly_payment_day', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => [
                'today_day' => $todayDay,
                'today_date' => $today->toDateString(),
                'due_today' => $dueToday,
                'overdue' => $overdue,
                'all_monthly' => $allMonthly,
                'totals' => [
                    'due_today_amount' => (float) $dueToday->sum('current_balance'),
                    'overdue_amount' => (float) $overdue->sum('current_balance'),
                    'all_monthly_amount' => (float) $allMonthly->sum('current_balance'),
                ]
            ]
        ]);
    }

    /**
     * Postpone Customer Payment
     */
    public function postponePayment(Request $request, $id)
    {
        $customer = Customer::findOrFail($id);

        $validated = $request->validate([
            'postponed_to' => 'required|date|after:today',
            'reason' => 'required|string',
        ]);

        $newDate = Carbon::parse($validated['postponed_to']);
        $customer->monthly_payment_day = $newDate->day;
        $customer->save();

        return response()->json([
            'status' => 'success',
            'message' => 'تم تأجيل موعد السداد بنجاح إلى تاريخ ' . $validated['postponed_to'],
            'data' => $customer
        ]);
    }

    /**
     * Dormant Customers Analytics (30 / 60 / 90 days)
     */
    public function dormantAnalytics(Request $request)
    {
        $days = intval($request->get('days', 30));
        $cutoffDate = Carbon::now()->subDays($days);

        // Find customers whose last completed invoice was before cutoff date or have no invoices at all
        $dormantCustomers = Customer::whereDoesntHave('salesInvoices', function($q) use ($cutoffDate) {
            $q->where('created_at', '>=', $cutoffDate)->where('status', 'completed');
        })
        ->withCount('salesInvoices')
        ->get();

        return response()->json([
            'status' => 'success',
            'days' => $days,
            'count' => $dormantCustomers->count(),
            'data' => $dormantCustomers
        ]);
    }
}

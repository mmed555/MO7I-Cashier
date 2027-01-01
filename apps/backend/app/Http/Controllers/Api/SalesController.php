<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\DigitalService;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\CashierShift;
use App\Models\SuspendedInvoice;
use App\Models\SalesReturnsInvoice;
use App\Models\SalesReturnItem;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SupervisorOverride;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\AccountingService;
use App\Services\EnsureTenantDefaultsService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\QuotaGuardService;
use App\Services\TreasuryService;
use App\Support\VatCalculator;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SalesController extends Controller
{
    protected TreasuryService $treasuryService;
    protected QuotaGuardService $quotaGuard;
    protected AccountingService $accountingService;
    protected InventoryLedgerService $inventoryLedger;

    public function __construct(
        TreasuryService $treasuryService,
        QuotaGuardService $quotaGuard,
        AccountingService $accountingService,
        InventoryLedgerService $inventoryLedger
    ) {
        $this->treasuryService = $treasuryService;
        $this->quotaGuard = $quotaGuard;
        $this->accountingService = $accountingService;
        $this->inventoryLedger = $inventoryLedger;
    }

    /**
     * Get active shift (or auto-create when not passive).
     */
    public function currentShift(Request $request)
    {
        $user = auth()->user();
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($user?->tenant_id ? (int) $user->tenant_id : null);

        $shift = CashierShift::query()
            ->where('status', 'active')
            ->when($user?->id, fn ($query) => $query->where('user_id', $user->id))
            ->latest('id')
            ->first();

        $passive = filter_var($request->query('passive', false), FILTER_VALIDATE_BOOLEAN);

        if (!$shift && $passive) {
            return response()->json([
                'status' => 'success',
                'data' => [
                    'shift' => null,
                    'tenant_shift_number' => null,
                    'summary' => [
                        'invoices_count' => 0,
                        'total_sales' => 0,
                        'total_cash' => 0,
                        'total_card' => 0,
                        'total_credit' => 0,
                        'total_refunds' => 0,
                        'current_drawer_cash' => 0,
                    ],
                ],
            ]);
        }

        if (!$shift) {
            $cashierName = $user?->name ?: 'كاشير';
            $shift = CashierShift::create([
                'tenant_id' => $tenantId,
                'shift_number' => sprintf(
                    'SHIFT-%s-%s-%s',
                    $tenantId ?: 'x',
                    date('YmdHis'),
                    $user?->id ?: '0'
                ),
                'user_id' => $user?->id,
                'cashier_name' => $cashierName,
                'branch_name' => 'الفرع الرئيسي',
                'opening_balance' => 0.00,
                'status' => 'active',
                'opened_at' => now(),
            ]);
        }

        $shift->loadMissing('cashier');

        $tenantShiftNumber = (int) CashierShift::query()
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->where('id', '<=', $shift->id)
            ->count();
        $shift->setAttribute('tenant_shift_number', $tenantShiftNumber);

        // Calculate shift summary with SQL aggregates (PostgreSQL & SQLite safe)
        $invoiceStats = SalesInvoice::query()
            ->where('shift_id', $shift->id)
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'voided');
            })
            ->selectRaw('COUNT(*) as invoices_count')
            ->selectRaw('COALESCE(SUM(total_net), 0) as total_sales')
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN (CASE WHEN paid_amount < total_net THEN paid_amount ELSE total_net END) ELSE 0 END), 0) as total_cash")
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_method IN ('card', 'visa', 'mastercard', 'instapay', 'bank_transfer') THEN (CASE WHEN paid_amount < total_net THEN paid_amount ELSE total_net END) ELSE 0 END), 0) as total_card")
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_method IN ('wallet', 'vodafone_cash') THEN (CASE WHEN paid_amount < total_net THEN paid_amount ELSE total_net END) ELSE 0 END), 0) as total_wallet")
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_method IN ('mixed', 'split') THEN (CASE WHEN paid_amount < total_net THEN paid_amount ELSE total_net END) ELSE 0 END), 0) as total_split")
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_method = 'credit' OR remaining_amount > 0 THEN remaining_amount ELSE 0 END), 0) as total_credit")
            ->first();

        $totalRefunds = (float) SalesReturnsInvoice::query()
            ->where('shift_id', $shift->id)
            ->where('refund_method', 'cash')
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'voided');
            })
            ->sum('net_refund');

        $totalCash = round((float) ($invoiceStats->total_cash ?? 0), 2);
        $totalCard = round((float) ($invoiceStats->total_card ?? 0), 2);
        $totalWallet = round((float) ($invoiceStats->total_wallet ?? 0), 2);
        $totalSplit = round((float) ($invoiceStats->total_split ?? 0), 2);
        $totalCredit = round((float) ($invoiceStats->total_credit ?? 0), 2);
        $totalSales = round((float) ($invoiceStats->total_sales ?? 0), 2);
        $invoicesCount = (int) ($invoiceStats->invoices_count ?? 0);
        $totalRefunds = round($totalRefunds, 2);

        return response()->json([
            'status' => 'success',
            'data' => [
                'shift' => $shift,
                'tenant_shift_number' => $tenantShiftNumber,
                'summary' => [
                    'invoices_count' => $invoicesCount,
                    'total_sales' => $totalSales,
                    'total_cash' => $totalCash,
                    'total_card' => $totalCard,
                    'total_wallet' => $totalWallet,
                    'total_split' => $totalSplit,
                    'total_credit' => $totalCredit,
                    'total_refunds' => $totalRefunds,
                    'current_drawer_cash' => round((float) $shift->opening_balance + $totalCash - $totalRefunds, 2),
                ]
            ]
        ]);
    }

    /**
     * List sales invoices.
     */
    public function index(Request $request)
    {
        $query = SalesInvoice::with(['items', 'cashier:id,name'])->latest();

        if ($request->filled('shift_id') && ctype_digit((string) $request->shift_id)) {
            $query->where('shift_id', (int) $request->shift_id);
        }
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', (string) $request->status);
        }
        if ($request->filled('invoice_type') && $request->invoice_type !== 'all') {
            $query->where('invoice_type', (string) $request->invoice_type);
        }
        if ($request->filled('payment_method') && $request->payment_method !== 'all') {
            $pm = (string) $request->payment_method;
            if ($pm === 'wallet') {
                $query->whereIn('payment_method', ['wallet', 'vodafone_cash', 'instapay']);
            } elseif ($pm === 'mixed' || $pm === 'split') {
                $query->whereIn('payment_method', ['mixed', 'split']);
            } elseif ($pm === 'card') {
                $query->whereIn('payment_method', ['card', 'visa', 'mastercard']);
            } else {
                $query->where('payment_method', $pm);
            }
        }
        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(COALESCE(invoice_no, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(client_name, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(client_phone, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        $perPage = min(200, max(1, (int) $request->input('per_page', 25)));
        $invoices = $query->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data' => $invoices
        ]);
    }

    /**
     * Store a new sales invoice (Quick POS or Standard).
     */
    public function store(Request $request)
    {
        if ($denied = $this->ensurePosSalesAuthorized($request)) {
            return $denied;
        }

        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : $request->user()?->tenant_id;

        $walletExistsRule = Rule::exists('digital_wallets', 'id');
        if ($tenantId) {
            $walletExistsRule = $walletExistsRule->where('tenant_id', (int) $tenantId);
        }

        $request->validate([
            'items' => 'required|array|min:1',
            'items.*.item_type' => 'nullable|string|in:product,digital_service',
            'items.*.digital_service_id' => 'nullable|integer',
            'items.*.digital_wallet_id' => ['nullable', 'integer', $walletExistsRule],
            'items.*.customer_identifier' => 'nullable|string|max:120',
            'items.*.service_amount' => 'nullable|numeric|min:0|max:999999999',
            'items.*.customer_paid' => 'nullable|numeric|min:0|max:999999999',
            'items.*.service_fee' => 'nullable|numeric|min:0|max:999999999',
            'items.*.quantity' => 'nullable|numeric|gt:0|max:999999999',
            'items.*.unit_price' => 'nullable|numeric|gte:0|max:999999999',
            'items.*.cost_price' => 'nullable|numeric|gte:0|max:999999999',
            'items.*.discount_amount' => 'nullable|numeric|gte:0|max:999999999',
            'items.*.conversion_factor' => 'nullable|numeric|gt:0|max:999999',
            'payment_method' => 'required|string|in:cash,card,visa,mastercard,credit,mixed,split,wallet,vodafone_cash,instapay,bank_transfer',
            'paid_amount' => 'nullable|numeric|min:0|max:999999999',
            'cash_amount' => 'nullable|numeric|min:0|max:999999999',
            'card_amount' => 'nullable|numeric|min:0|max:999999999',
            'invoice_type' => 'nullable|string|max:50',
            'discount_amount' => 'nullable|numeric|min:0|max:999999999',
            'delivery_fee' => 'nullable|numeric|min:0|max:999999999',
            'customer_id' => 'nullable|integer',
        ]);

        $this->quotaGuard->ensureWithinLimit($tenantId ? (int) $tenantId : null, 'monthly_invoices');

        try {
            return DB::transaction(function () use ($request, $tenantId) {
                EnsureTenantDefaultsService::ensureForCurrentTenant();

                $shift = CashierShift::where('status', 'active')
                    ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
                    ->latest('id')
                    ->first();
                if (!$shift && !auth()->id()) {
                    $shift = CashierShift::where('status', 'active')->latest('id')->first();
                }
                $invoiceNo = 'INV-' . date('Ymd') . '-' . strtoupper(Str::random(5));

                $productIds = collect($request->items)
                    ->filter(fn ($item) => (($item['item_type'] ?? 'product') !== 'digital_service') && empty($item['digital_service_id']))
                    ->pluck('product_id')
                    ->filter()
                    ->map(fn ($id) => (int) $id)
                    ->unique()
                    ->values();
                $productsMap = $productIds->isNotEmpty()
                    ? Product::with('units')->whereIn('id', $productIds)->get()->keyBy('id')
                    : collect();

                $subtotal = 0.0;
                $productSubtotal = 0.0;
                $digitalServicesSubtotal = 0.0;
                $digitalWalletOutTotal = 0.0;
                $totalCost = 0.0;
                $productCostTotal = 0.0;
                $totalProfit = 0.0;
                $normalizedItems = [];
                $lockedWallets = [];
                $priceOverrideAuthorized = false;
                $discountOverrideAuthorized = false;

                foreach ($request->items as $item) {
                    $isDigitalService = (($item['item_type'] ?? null) === 'digital_service') || !empty($item['digital_service_id']);

                    if ($isDigitalService) {
                        $serviceId = (int) ($item['digital_service_id'] ?? 0);
                        $customerIdentifier = trim((string) ($item['customer_identifier'] ?? ''));

                        if ($serviceId <= 0) {
                            throw new \InvalidArgumentException('يرجى تحديد الخدمة الرقمية المطلوبة.');
                        }

                        $service = DigitalService::findOrFail($serviceId);
                        if (!$service->is_active) {
                            throw new \InvalidArgumentException("الخدمة ({$service->name}) موقفة حالياً ولا يمكن بيعها.");
                        }
                        $targetWalletId = !empty($item['digital_wallet_id'])
                            ? (int) $item['digital_wallet_id']
                            : ($service->wallet_id ? (int) $service->wallet_id : 0);
                        if ($targetWalletId <= 0) {
                            throw new \InvalidArgumentException("يرجى اختيار ماكينة الدفع / المحفظة لتنفيذ خدمة ({$service->name}).");
                        }

                        if (!isset($lockedWallets[$targetWalletId])) {
                            $lockedWallets[$targetWalletId] = DigitalWallet::whereKey($targetWalletId)->lockForUpdate()->first();
                        }
                        $wallet = $lockedWallets[$targetWalletId];

                        if (!$wallet || !$wallet->is_active) {
                            throw new \InvalidArgumentException('محفظة المشغل المرتبطة بهذه الخدمة غير مفعلة أو غير متوفرة');
                        }

                        $serviceAmount = isset($item['service_amount']) && $item['service_amount'] !== null
                            ? round((float) $item['service_amount'], 2)
                            : 0.0;
                        $allowsVariableFee = (bool) $service->allow_variable_fee || $service->service_mode === 'bill_payment';

                        if (isset($item['customer_paid']) && $item['customer_paid'] !== null) {
                            $price = round((float) $item['customer_paid'], 2);
                            if ($serviceAmount <= 0) {
                                $serviceAmount = $price;
                            }
                            if ($price < $serviceAmount) {
                                throw new \InvalidArgumentException('المبلغ المدفوع من العميل لا يمكن أن يكون أقل من المخصوم من الماكينة.');
                            }
                            $customerFee = round($price - $serviceAmount, 2);
                        } else {
                            $customerFee = ($allowsVariableFee && isset($item['service_fee']) && $item['service_fee'] !== null)
                                ? round(max(0.0, (float) $item['service_fee']), 2)
                                : round((float) $service->customer_fee, 2);
                            if ($serviceAmount <= 0) {
                                $serviceAmount = round(max(0.0, (float) ($item['unit_price'] ?? 0) - $customerFee), 2);
                            }
                            $price = round($serviceAmount + $customerFee, 2);
                        }

                        $matchesPreset = false;
                        if (is_array($service->card_presets) && !empty($service->card_presets)) {
                            foreach ($service->card_presets as $preset) {
                                if (
                                    abs((float) ($preset['wallet_cost'] ?? 0) - $serviceAmount) < 0.01 &&
                                    abs((float) ($preset['customer_price'] ?? 0) - $price) < 0.01
                                ) {
                                    $matchesPreset = true;
                                    break;
                                }
                            }
                        }

                        if (!$matchesPreset) {
                            if ($serviceAmount < (float) $service->min_amount) {
                                throw new \InvalidArgumentException("الحد الأدنى للمخصوم من الماكينة لخدمة ({$service->name}) هو {$service->min_amount}");
                            }

                            if ($serviceAmount > (float) $service->max_amount) {
                                throw new \InvalidArgumentException("الحد الأقصى للمخصوم من الماكينة لخدمة ({$service->name}) هو {$service->max_amount}");
                            }

                            if (!$allowsVariableFee && $customerFee < round((float) $service->customer_fee, 2) - 0.001) {
                                if (!$priceOverrideAuthorized) {
                                    $denied = $this->authorizeSensitiveAction(
                                        $request,
                                        ['change_sale_price', 'apply_custom_discount'],
                                        $tenantId ? (int) $tenantId : null,
                                        'تخفيض رسوم الخدمة الرقمية عن السعر المحدد يتطلب صلاحية أو موافقة المشرف.',
                                        'change_sale_price'
                                    );
                                    if ($denied) {
                                        throw new HttpResponseException($denied);
                                    }
                                    $priceOverrideAuthorized = true;
                                }
                            }
                        }

                        if (!$wallet->hasSufficientBalance($serviceAmount)) {
                            throw new \InvalidArgumentException("رصيد المحفظة ({$wallet->name}) غير كافٍ لإتمام المعاملة. الرصيد الحالي: {$wallet->current_balance}");
                        }

                        $wallet->current_balance = round((float) $wallet->current_balance - $serviceAmount, 2);
                        $wallet->save();

                        $qty = 1.0;
                        $lineDiscount = min($price, max(0.0, round((float) ($item['discount_amount'] ?? 0), 2)));
                        if ($lineDiscount > 0.001) {
                            if (!$discountOverrideAuthorized) {
                                $denied = $this->authorizeSensitiveAction(
                                    $request,
                                    ['apply_custom_discount'],
                                    $tenantId ? (int) $tenantId : null,
                                    'تطبيق خصم على الخدمات الرقمية يتطلب صلاحية أو موافقة المشرف.',
                                    'apply_custom_discount'
                                );
                                if ($denied) {
                                    throw new HttpResponseException($denied);
                                }
                                $discountOverrideAuthorized = true;
                            }
                            if (($price - $lineDiscount) < ($serviceAmount - 0.001)) {
                                throw new \InvalidArgumentException('لا يمكن أن يقل صافي الخدمة الرقمية بعد الخصم عن المبلغ المخصوم من المحفظة.');
                            }
                        }
                        $lineTotal = max(0.0, round($price - $lineDiscount, 2));
                        $providerCommission = (float) $service->calculateCommission($serviceAmount);
                        $commissionEarned = round($providerCommission + $customerFee, 2);
                        $cost = round(max(0.0, $serviceAmount - $providerCommission), 2);
                        $lineCost = $cost;
                        $lineProfit = round($lineTotal - $lineCost, 2);

                        $subtotal += $lineTotal;
                        $digitalServicesSubtotal += $lineTotal;
                        $digitalWalletOutTotal += $serviceAmount;
                        $totalCost += $lineCost;
                        $totalProfit += $lineProfit;

                        $normalizedItems[] = [
                            'item_type' => 'digital_service',
                            'raw' => $item,
                            'product' => null,
                            'product_unit_id' => null,
                            'digital_service' => $service,
                            'digital_wallet' => $wallet,
                            'customer_identifier' => $customerIdentifier,
                            'customer_name' => $item['customer_name'] ?? null,
                            'service_amount' => $serviceAmount,
                            'service_fee' => $customerFee,
                            'commission_earned' => $commissionEarned,
                            'qty' => $qty,
                            'base_qty' => 1.0,
                            'conversion_factor' => 1.0,
                            'price' => $price,
                            'cost' => $cost,
                            'discount_amount' => $lineDiscount,
                            'line_total' => $lineTotal,
                            'line_profit' => $lineProfit,
                        ];
                        continue;
                    }

                    $qty = (float) ($item['quantity'] ?? 1);
                    if ($qty <= 0) {
                        throw new \InvalidArgumentException('كمية الصنف يجب أن تكون أكبر من صفر.');
                    }
                    $product = isset($item['product_id']) ? $productsMap->get((int) $item['product_id']) : null;
                    if (isset($item['product_id']) && $item['product_id'] !== null && $item['product_id'] !== '' && !$product) {
                        throw new \InvalidArgumentException('أحد الأصناف المرسلة غير موجود أو لا ينتمي لهذا المتجر.');
                    }

                    $matchedUnit = null;
                    if ($product) {
                        if (!empty($item['product_unit_id'])) {
                            $matchedUnit = $product->units->firstWhere('id', (int) $item['product_unit_id']);
                        } elseif (!empty($item['unit_name'])) {
                            $matchedUnit = $product->units->firstWhere('name', (string) $item['unit_name']);
                        }
                    }

                    $catalogPrice = $this->resolveCatalogUnitPrice($product, $matchedUnit);
                    $hasRequestedPrice = isset($item['unit_price']) && $item['unit_price'] !== null && $item['unit_price'] !== '';
                    $requestedPrice = $hasRequestedPrice ? max(0.0, round((float) $item['unit_price'], 2)) : null;

                    if ($product) {
                        if ($requestedPrice !== null && abs($requestedPrice - $catalogPrice) > 0.01) {
                            if (!$priceOverrideAuthorized) {
                                $denied = $this->authorizeSensitiveAction(
                                    $request,
                                    ['change_sale_price'],
                                    $tenantId ? (int) $tenantId : null,
                                    'تغيير سعر بيع الصنف عن سعر الكتالوج يتطلب صلاحية أو موافقة المشرف.',
                                    'change_sale_price'
                                );
                                if ($denied) {
                                    throw new HttpResponseException($denied);
                                }
                                $priceOverrideAuthorized = true;
                            }
                            $price = $requestedPrice;
                        } else {
                            $price = $catalogPrice;
                        }
                    } else {
                        // Ad-hoc line without catalog product_id requires price override privilege
                        if (!$priceOverrideAuthorized) {
                            $denied = $this->authorizeSensitiveAction(
                                $request,
                                ['change_sale_price'],
                                $tenantId ? (int) $tenantId : null,
                                'إضافة صنف بسعر يدوي خارج الكتالوج يتطلب صلاحية أو موافقة المشرف.',
                                'change_sale_price'
                            );
                            if ($denied) {
                                throw new HttpResponseException($denied);
                            }
                            $priceOverrideAuthorized = true;
                        }
                        $price = $requestedPrice ?? 0.0;
                    }

                    $baseUnitModel = $product?->units?->firstWhere('unit_type', 'base') ?? $product?->units?->first();
                    $defaultBaseCost = $baseUnitModel && (float) $baseUnitModel->purchase_price > 0
                        ? ((float) $baseUnitModel->purchase_price / max(0.0001, (float) $baseUnitModel->factor))
                        : (float) ($product?->purchase_price ?? $product?->cost_price ?? 0.0);

                    $cost = $defaultBaseCost > 0
                        ? $defaultBaseCost
                        : (array_key_exists('cost_price', $item) && $item['cost_price'] !== null ? max(0.0, (float) $item['cost_price']) : 0.0);

                    $lineGross = round($qty * $price, 2);
                    $lineDiscount = min($lineGross, max(0.0, round((float) ($item['discount_amount'] ?? 0), 2)));
                    if ($lineDiscount > 0.001 && !$discountOverrideAuthorized) {
                        $denied = $this->authorizeSensitiveAction(
                            $request,
                            ['apply_custom_discount'],
                            $tenantId ? (int) $tenantId : null,
                            'تطبيق خصم يدوي مخصص على الصنف يتطلب صلاحية أو موافقة المشرف.',
                            'apply_custom_discount'
                        );
                        if ($denied) {
                            throw new HttpResponseException($denied);
                        }
                        $discountOverrideAuthorized = true;
                    }
                    $lineTotal = max(0.0, round($lineGross - $lineDiscount, 2));
                    // Conversion factor MUST come strictly from DB ProductUnit (ignore client conversion_factor)
                    $conversionFactor = $matchedUnit && (float) ($matchedUnit->factor ?? 0) > 0
                        ? round((float) $matchedUnit->factor, 4)
                        : 1.0;
                    $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $conversionFactor);
                    $lineCost = round($baseQty * $cost, 2);
                    $lineProfit = round($lineTotal - $lineCost, 2);

                    $subtotal += $lineTotal;
                    $productSubtotal += $lineTotal;
                    $totalCost += $lineCost;
                    $productCostTotal += $lineCost;
                    $totalProfit += $lineProfit;

                    $normalizedItems[] = [
                        'item_type' => 'product',
                        'raw' => array_merge($item, [
                            'unit_name' => $item['unit_name'] ?? $matchedUnit?->name ?? $product?->unit ?? 'قطعة',
                        ]),
                        'product' => $product,
                        'product_unit_id' => $matchedUnit?->id,
                        'qty' => $qty,
                        'base_qty' => $baseQty,
                        'conversion_factor' => $conversionFactor,
                        'price' => $price,
                        'cost' => $cost,
                        'discount_amount' => $lineDiscount,
                        'line_total' => $lineTotal,
                        'line_profit' => $lineProfit,
                    ];
                }

                $discount = min($subtotal, max(0.0, round((float) ($request->discount_amount ?? 0), 2)));
                if ($discount > 0.001 && !$discountOverrideAuthorized) {
                    $denied = $this->authorizeSensitiveAction(
                        $request,
                        ['apply_custom_discount'],
                        $tenantId ? (int) $tenantId : null,
                        'تطبيق خصم يدوي مخصص على الفاتورة يتطلب صلاحية أو موافقة المشرف.',
                        'apply_custom_discount'
                    );
                    if ($denied) {
                        throw new HttpResponseException($denied);
                    }
                    $discountOverrideAuthorized = true;
                }
                $deliveryFee = max(0.0, (float) ($request->delivery_fee ?? 0));
                $productDiscount = min($productSubtotal, $discount);
                $remainingDiscount = max(0.0, $discount - $productSubtotal);
                if ($remainingDiscount > 0.001 && ($digitalServicesSubtotal - $remainingDiscount) < ($digitalWalletOutTotal - 0.001)) {
                    throw new \InvalidArgumentException('لا يمكن تطبيق خصم يقلل صافي الخدمات الرقمية عن المبلغ المخصوم من المحفظة.');
                }
                $taxableBase = max(0.0, (float) $productSubtotal - $productDiscount);

                $tenant = $tenantId ? Tenant::find($tenantId) : null;
                $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
                $vatDefaults = VatCalculator::defaultsForCurrency($currency);
                $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
                $vatMode = in_array($tenant?->vat_mode, ['inclusive', 'exclusive'], true)
                    ? (string) $tenant->vat_mode
                    : $vatDefaults['vat_mode'];

                $breakdown = VatCalculator::breakdown($taxableBase, $vatRate, $vatMode);
                $tax = $breakdown['tax'];
                $digitalNet = max(0.0, round($digitalServicesSubtotal - $remainingDiscount, 2));
                $totalNet = round($breakdown['gross'] + $digitalNet + $deliveryFee, 2);

                $isSplitMethod = in_array($request->payment_method, ['split', 'mixed'], true);
                $splitCashRequested = $request->filled('cash_amount') ? round((float) $request->cash_amount, 2) : 0.0;
                $splitCardRequested = $request->filled('card_amount') ? round((float) $request->card_amount, 2) : 0.0;

                if ($request->has('paid_amount') && $request->paid_amount !== null) {
                    $paid = (float) $request->paid_amount;
                } elseif ($isSplitMethod && ($request->filled('cash_amount') || $request->filled('card_amount'))) {
                    $paid = round($splitCashRequested + $splitCardRequested, 2);
                } else {
                    $paid = $request->payment_method === 'credit' ? 0.0 : $totalNet;
                }
                $remaining = max(0.0, round($totalNet - $paid, 2));
                $change = max(0.0, round($paid - $totalNet, 2));

                $customer = null;
                if ($request->filled('customer_id')) {
                    $customer = Customer::whereKey((int) $request->customer_id)->lockForUpdate()->first();
                    if (!$customer) {
                        throw new \InvalidArgumentException('العميل المحدد غير موجود أو لا ينتمي لهذا المتجر.');
                    }
                }

                if ($request->payment_method === 'credit' && !$customer) {
                    throw new \InvalidArgumentException('البيع الآجل يتطلب تحديد عميل مسجل.');
                }

                if ($remaining > 0.01 && !$customer) {
                    throw new \InvalidArgumentException('لا يمكن تسجيل مبلغ متبقٍ آجل بدون تحديد عميل مسجل.');
                }

                if ($customer && ($remaining > 0.001 || $request->payment_method === 'credit')) {
                    if (
                        $customer->is_active === false
                        || strtolower((string) ($customer->credit_status ?? '')) === 'blacklisted'
                        || (bool) ($customer->blacklisted ?? false)
                    ) {
                        throw new \InvalidArgumentException('لا يمكن إتمام بيع آجل لعميل محظور أو غير نشط.');
                    }

                    $creditLimit = (float) ($customer->credit_limit ?? 0);
                    if ($remaining > 0.001 && $creditLimit > 0) {
                        $projectedBalance = round((float) ($customer->current_balance ?? 0) + $remaining, 2);
                        if ($projectedBalance > $creditLimit + 0.001) {
                            $denied = $this->authorizeSensitiveAction(
                                $request,
                                ['override_credit_limit'],
                                $tenantId ? (int) $tenantId : null,
                                'تجاوز العميل الحد الائتماني المسموح به. يتطلب موافقة المشرف.',
                                'override_credit_limit'
                            );
                            if ($denied) {
                                throw new HttpResponseException($denied);
                            }
                        }
                    }
                }

                $clientName = $request->customer_name
                    ?? $request->client_name
                    ?? $customer?->name
                    ?? 'عميل نقدي يومي';
                $clientPhone = $request->client_phone
                    ?? $request->customer_phone
                    ?? $customer?->phone_1;

                // Net profit after invoice-level discount
                $totalProfit = round(($breakdown['net'] + $digitalNet) - $totalCost, 2);

                $invoice = SalesInvoice::create([
                    'tenant_id' => $tenantId,
                    'invoice_no' => $invoiceNo,
                    'invoice_type' => $request->invoice_type ?? 'pos_quick',
                    'status' => 'completed',
                    'source' => $request->source ?? 'POS',
                    'payment_method' => $request->payment_method,
                    'shift_id' => $shift ? $shift->id : null,
                    'cashier_id' => auth()->id(),
                    'customer_id' => $customer?->id,
                    'client_name' => $clientName,
                    'client_phone' => $clientPhone,
                    'branch_name' => $request->branch_name ?? 'الفرع الرئيسي',
                    'warehouse_name' => $request->warehouse_name ?? 'المخزن الرئيسي',
                    'subtotal' => round($subtotal, 2),
                    'discount_amount' => round($discount, 2),
                    'tax_amount' => round($tax, 2),
                    'delivery_fee' => round($deliveryFee, 2),
                    'total_net' => $totalNet,
                    'paid_amount' => round(min($paid, $totalNet), 2),
                    'remaining_amount' => $remaining,
                    'change_amount' => $change,
                    'total_cost' => round($totalCost, 2),
                    'total_profit' => $totalProfit,
                    'notes' => $request->notes,
                ]);

                if ($customer && $remaining > 0) {
                    $customer->increment('current_balance', $remaining);
                }

                DB::afterCommit(static function () use ($invoice): void {
                    try {
                        app(\App\Services\WhatsApp\WhatsAppAutomationService::class)->sendInvoiceReceiptIfEnabled($invoice);
                    } catch (\Throwable) {
                        // Never fail a completed POS sale due to WhatsApp notification errors.
                    }
                    try {
                        app(\App\Services\NotificationDispatcher::class)->emit('sale_completed', [
                            'tenant_id' => $invoice->tenant_id ? (int) $invoice->tenant_id : null,
                            'vars' => [
                                'client_name' => (string) ($invoice->client_name ?: 'عميل نقدي'),
                                'invoice_no' => (string) ($invoice->invoice_no ?: $invoice->id),
                                'amount' => number_format((float) ($invoice->total_net ?? 0), 2),
                            ],
                            'href' => '/admin/sales/invoices',
                            'dedupe_key' => "sale_done:{$invoice->id}",
                            'force_channels' => ['whatsapp' => false],
                        ]);
                    } catch (\Throwable) {
                        // Never fail a completed POS sale due to notification errors.
                    }
                });

                $warehouse = $this->resolveSaleWarehouse($request);

                foreach ($normalizedItems as $entry) {
                    if ($entry['item_type'] === 'digital_service') {
                        $service = $entry['digital_service'];
                        $wallet = $entry['digital_wallet'];

                        $invoiceItem = SalesInvoiceItem::create([
                            'tenant_id' => $tenantId,
                            'invoice_id' => $invoice->id,
                            'product_id' => null,
                            'item_type' => 'digital_service',
                            'digital_service_id' => $service->id,
                            'product_unit_id' => null,
                            'product_name' => $service->name,
                            'sku' => $service->code,
                            'barcode' => $service->code,
                            'customer_identifier' => $entry['customer_identifier'],
                            'service_amount' => $entry['service_amount'],
                            'service_fee' => $entry['service_fee'],
                            'unit_name' => 'خدمة',
                            'conversion_factor' => 1.0,
                            'base_quantity' => 1.0,
                            'quantity' => 1.0,
                            'unit_price' => $entry['price'],
                            'cost_price' => $entry['cost'],
                            'discount_amount' => $entry['discount_amount'],
                            'total_price' => $entry['line_total'],
                            'profit_amount' => $entry['line_profit'],
                        ]);

                        $digitalTx = DigitalServiceTransaction::create([
                            'tenant_id' => $tenantId,
                            'service_id' => $service->id,
                            'wallet_id' => $wallet->id,
                            'direction' => 'out',
                            'shift_id' => $shift?->id,
                            'cashier_id' => auth()->id(),
                            'sales_invoice_id' => $invoice->id,
                            'sales_invoice_item_id' => $invoiceItem->id,
                            'transaction_ref' => 'DIG-' . strtoupper(Str::random(10)),
                            'customer_identifier' => $entry['customer_identifier'],
                            'customer_name' => $entry['customer_name'] ?? $clientName,
                            'service_amount' => $entry['service_amount'],
                            'customer_fee' => $entry['service_fee'],
                            'customer_charged' => $entry['line_total'],
                            'commission_earned' => $entry['commission_earned'],
                            'status' => 'completed',
                            'external_ref' => 'OP-' . rand(10000000, 99999999),
                            'notes' => "فاتورة كاشير [{$invoice->invoice_no}]",
                        ]);

                        $invoiceItem->digital_service_transaction_id = $digitalTx->id;
                        $invoiceItem->save();
                        continue;
                    }

                    $item = $entry['raw'];
                    $product = $entry['product'];
                    $productId = $product?->id ? (int) $product->id : null;

                    SalesInvoiceItem::create([
                        'tenant_id' => $tenantId,
                        'invoice_id' => $invoice->id,
                        'product_id' => $productId,
                        'item_type' => 'product',
                        'product_unit_id' => $entry['product_unit_id'],
                        'product_name' => $item['product_name'] ?? $product?->name ?? 'منتج عام',
                        'sku' => $item['sku'] ?? $product?->sku,
                        'barcode' => $item['barcode'] ?? $product?->barcode,
                        'unit_name' => $item['unit_name'] ?? $product?->unit ?? 'قطعة',
                        'conversion_factor' => $entry['conversion_factor'],
                        'base_quantity' => $entry['base_qty'],
                        'quantity' => $entry['qty'],
                        'unit_price' => $entry['price'],
                        'cost_price' => $entry['cost'],
                        'discount_amount' => $entry['discount_amount'],
                        'total_price' => $entry['line_total'],
                        'profit_amount' => $entry['line_profit'],
                    ]);

                    $this->decrementStockForSaleItem(
                        productId: $productId,
                        quantity: $entry['base_qty'],
                        warehouse: $warehouse,
                        invoice: $invoice,
                    );
                }

            // Record in Treasury Safe if paid > 0
            $effectiveCollected = min($paid, $totalNet);
            $splitCardCollected = $isSplitMethod
                ? round(min($splitCardRequested, $effectiveCollected), 2)
                : 0.0;
            $splitCashCollected = $isSplitMethod
                ? round(max(0.0, $effectiveCollected - $splitCardCollected), 2)
                : 0.0;

            if ($effectiveCollected > 0) {
                try {
                    $txMeta = [
                        'shift_id' => $shift?->id,
                        'source_document_type' => 'SalesInvoice',
                        'source_document_id' => $invoice->id,
                        'source_document_number' => $invoice->invoice_no,
                        'entity_type' => 'customer',
                        'entity_id' => $customer?->id,
                        'entity_name' => $invoice->client_name,
                        'created_by' => auth()->id(),
                    ];

                    if ($isSplitMethod && ($splitCashCollected > 0 || $splitCardCollected > 0)) {
                        if ($splitCashCollected > 0) {
                            $cashSafe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                                ?? Safe::where('status', 'active')->first();
                            if ($cashSafe) {
                                $this->treasuryService->recordTransaction(
                                    $cashSafe->id,
                                    'debit',
                                    'sales_cash',
                                    (float) $splitCashCollected,
                                    "تحصيل نقدي (دفع مقسم) فاتورة [{$invoice->invoice_no}] - العميل: {$invoice->client_name}",
                                    $txMeta
                                );
                            }
                        }
                        if ($splitCardCollected > 0) {
                            $cardSafe = Safe::where('type', 'bank_account')->where('status', 'active')->first();
                            if ($cardSafe) {
                                $this->treasuryService->recordTransaction(
                                    $cardSafe->id,
                                    'debit',
                                    'sales_card',
                                    (float) $splitCardCollected,
                                    "تحصيل شبكة (دفع مقسم) فاتورة [{$invoice->invoice_no}] - العميل: {$invoice->client_name}",
                                    $txMeta
                                );
                            } else {
                                Log::info("Treasury safe posting skipped for split card payment on invoice {$invoice->invoice_no}: no active bank_account safe configured.", [
                                    'invoice_id' => $invoice->id,
                                    'tenant_id' => $tenantId,
                                    'amount' => (float) $splitCardCollected,
                                ]);
                            }
                        }
                    } else {
                        $paymentMethod = (string) $request->payment_method;
                        $isCardMethod = in_array($paymentMethod, ['card', 'visa', 'mastercard', 'bank_transfer'], true);
                        $isWalletMethod = in_array($paymentMethod, ['wallet', 'instapay', 'vodafone_cash'], true);
                        $isNonCashMethod = $isCardMethod || $isWalletMethod;

                        $safe = null;
                        if ($request->filled('safe_id')) {
                            $safe = Safe::find($request->safe_id);
                        }
                        if (!$safe) {
                            if ($isCardMethod) {
                                $safe = Safe::where('type', 'bank_account')->where('status', 'active')->first();
                            } elseif ($isWalletMethod) {
                                $safe = Safe::where('type', 'digital_wallet')->where('status', 'active')->first();
                            } else {
                                $safe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                                    ?? Safe::where('status', 'active')->first();
                            }
                        }

                        if ($safe) {
                            $txType = $isNonCashMethod ? 'sales_card' : 'sales_cash';
                            $this->treasuryService->recordTransaction(
                                $safe->id,
                                'debit',
                                $txType,
                                (float) $effectiveCollected,
                                "تحصيل مبيعات فاتورة [{$invoice->invoice_no}] - العميل: {$invoice->client_name}",
                                $txMeta
                            );
                        } elseif ($isNonCashMethod) {
                            Log::info("Treasury safe posting skipped for non-cash invoice {$invoice->invoice_no}: no active matching safe configured for payment method '{$paymentMethod}'.", [
                                'invoice_id' => $invoice->id,
                                'tenant_id' => $tenantId,
                                'payment_method' => $paymentMethod,
                                'amount' => (float) $effectiveCollected,
                            ]);
                        }
                    }
                } catch (\Throwable $e) {
                    Log::error("Treasury recording failed for invoice {$invoice->invoice_no}: " . $e->getMessage(), [
                        'invoice_id' => $invoice->id,
                        'tenant_id' => $tenantId,
                    ]);
                    throw $e;
                }
            }

            // Auto-post balanced double-entry journal entry
            $splitBreakdown = $isSplitMethod
                ? ['cash' => $splitCashCollected, 'card' => $splitCardCollected]
                : null;
            $this->postSaleJournalEntry(
                $invoice,
                $tenantId ? (int) $tenantId : null,
                (float) $effectiveCollected,
                (float) $remaining,
                (float) $tax,
                (float) $productCostTotal,
                $splitBreakdown,
                round($breakdown['net'] + $deliveryFee, 2),
                (float) $digitalNet,
                (float) $digitalWalletOutTotal
            );

            return response()->json([
                'status' => 'success',
                'message' => 'تم حفظ واعتماد الفاتورة بنجاح وتحديث أرصدة الخزينة',
                'data' => $invoice->load('items')
            ], 201);
            });
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Show single invoice by numeric ID or invoice_no.
     */
    public function show($id)
    {
        $query = SalesInvoice::with(['items', 'returns.items', 'cashier:id,name']);
        $idStr = trim((string) $id);
        $invoice = (ctype_digit($idStr) && strlen($idStr) <= 18)
            ? $query->findOrFail((int) $idStr)
            : $query->where('invoice_no', $idStr)->firstOrFail();

        return response()->json([
            'status' => 'success',
            'data' => $invoice
        ]);
    }

    /**
     * Void / Cancel Invoice.
     */
    public function voidInvoice(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $invoice = SalesInvoice::with('items')->lockForUpdate()->findOrFail($id);

            if ($invoice->status === 'voided') {
                return response()->json([
                    'status' => 'success',
                    'message' => 'الفاتورة ملغاة مسبقاً',
                    'data' => $invoice,
                ]);
            }

            $tenantId = $invoice->tenant_id
                ? (int) $invoice->tenant_id
                : (app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null);

            $denied = $this->authorizeSensitiveAction(
                $request,
                ['void_invoice_after_save', 'void_invoice', 'edit_completed_invoice'],
                $tenantId,
                'غير مصرح لك بإلغاء فاتورة مبيعات معتمدة. يتطلب موافقة المشرف.',
                'void_invoice_after_save'
            );
            if ($denied) {
                return $denied;
            }

            $warehouse = $this->resolveSaleWarehouse($request);

            foreach ($invoice->items as $item) {
                if ($item->item_type === 'digital_service' && $item->digital_service_transaction_id) {
                    $digitalTx = DigitalServiceTransaction::whereKey($item->digital_service_transaction_id)
                        ->lockForUpdate()
                        ->first();
                    if ($digitalTx && $digitalTx->status !== 'refunded') {
                        $wallet = DigitalWallet::whereKey($digitalTx->wallet_id)->lockForUpdate()->first();
                        if ($wallet) {
                            $wallet->current_balance = round((float) $wallet->current_balance + (float) $digitalTx->service_amount, 2);
                            $wallet->save();
                        }
                        $digitalTx->update([
                            'status' => 'refunded',
                            'notes' => trim(($digitalTx->notes ? $digitalTx->notes . ' | ' : '') . "استرداد لإلغاء الفاتورة [{$invoice->invoice_no}]"),
                        ]);
                    }
                    continue;
                }

                if (!$item->product_id) {
                    continue;
                }
                $unreturnedQty = max(0.0, (float) $item->quantity - (float) ($item->returned_quantity ?? 0));
                $factor = (float) ($item->conversion_factor ?? 0) > 0
                    ? round((float) $item->conversion_factor, 4)
                    : 1.0;
                $restoreBaseQty = $this->inventoryLedger->calculateBaseQuantity($unreturnedQty, $factor);
                if ($restoreBaseQty > 0) {
                    $this->incrementStockForAdjustment(
                        productId: (int) $item->product_id,
                        quantity: $restoreBaseQty,
                        warehouse: $warehouse,
                        tenantId: $invoice->tenant_id ? (int) $invoice->tenant_id : null,
                        referenceType: 'sales_invoice_void',
                        referenceId: (int) $invoice->id,
                        notes: "استرداد مخزون إلغاء فاتورة [{$invoice->invoice_no}]",
                    );
                }
            }

            if ($invoice->customer_id && (float) $invoice->remaining_amount > 0) {
                $alreadyCreditedReturns = (float) SalesReturnsInvoice::query()
                    ->where('original_invoice_id', $invoice->id)
                    ->where('refund_method', 'client_credit')
                    ->where(function ($q) {
                        $q->whereNull('status')->orWhere('status', '!=', 'voided');
                    })
                    ->sum('net_refund');
                $balanceToReverse = max(0.0, round((float) $invoice->remaining_amount - $alreadyCreditedReturns, 2));
                if ($balanceToReverse > 0) {
                    $customer = Customer::whereKey($invoice->customer_id)->lockForUpdate()->first();
                    if ($customer) {
                        // Preserve signed customer balance (do not clamp negative customer credits to 0)
                        $customer->current_balance = round((float) $customer->current_balance - $balanceToReverse, 2);
                        $customer->save();
                    }
                }
            }

            // Reverse treasury safe inflows recorded for this invoice (net of actual SafeTransaction credit payouts for its non-voided returns)
            $nonVoidedReturnIds = SalesReturnsInvoice::query()
                ->where('original_invoice_id', $invoice->id)
                ->where(function ($q) {
                    $q->whereNull('status')->orWhere('status', '!=', 'voided');
                })
                ->pluck('id');

            $alreadyPaidOutReturns = $nonVoidedReturnIds->isNotEmpty()
                ? (float) SafeTransaction::query()
                    ->where('source_document_type', 'SalesReturnsInvoice')
                    ->whereIn('source_document_id', $nonVoidedReturnIds)
                    ->where('type', 'credit')
                    ->where('is_reversal', false)
                    ->sum('amount')
                : 0.0;

            $origSafeTxs = SafeTransaction::query()
                ->where('source_document_type', 'SalesInvoice')
                ->where('source_document_id', $invoice->id)
                ->where('is_reversal', false)
                ->lockForUpdate()
                ->orderBy('id')
                ->get();

            $remainingReturnOffset = round(max(0.0, $alreadyPaidOutReturns), 2);
            foreach ($origSafeTxs as $origTx) {
                $origAmount = round((float) $origTx->amount, 2);
                if ($origAmount <= 0) {
                    continue;
                }
                $offsetHere = min($origAmount, $remainingReturnOffset);
                $remainingReturnOffset = round(max(0.0, $remainingReturnOffset - $offsetHere), 2);
                $reverseAmount = round($origAmount - $offsetHere, 2);
                if ($reverseAmount <= 0.001) {
                    continue;
                }

                $this->treasuryService->recordTransaction(
                    (int) $origTx->safe_id,
                    $origTx->type === 'debit' ? 'credit' : 'debit',
                    'sales_void_reversal',
                    $reverseAmount,
                    "عكس تحصيل إلغاء فاتورة مبيعات [{$invoice->invoice_no}]",
                    [
                        'shift_id' => $invoice->shift_id,
                        'source_document_type' => 'SalesInvoice',
                        'source_document_id' => $invoice->id,
                        'source_document_number' => $invoice->invoice_no,
                        'entity_type' => 'customer',
                        'entity_id' => $invoice->customer_id,
                        'entity_name' => $invoice->client_name,
                        'is_reversal' => true,
                        'reversed_transaction_id' => $origTx->id,
                        'allow_overdraft' => true,
                        'created_by' => auth()->id(),
                    ]
                );
            }

            $voidReason = $request->reason ?? 'بناءً على طلب المدير';
            $invoice->update([
                'status' => 'voided',
                'notes' => ($invoice->notes ? $invoice->notes . ' | ' : '') . 'تم الإلغاء: ' . $voidReason,
            ]);

            try {
                $this->accountingService->reverseBySource(
                    'SalesInvoice',
                    (int) $invoice->id,
                    "إلغاء فاتورة مبيعات [{$invoice->invoice_no}] - {$voidReason}",
                    auth()->id()
                );
            } catch (\Throwable $e) {
                Log::error("GL reversal failed for voided invoice {$invoice->invoice_no}: " . $e->getMessage(), [
                    'invoice_id' => $invoice->id,
                    'tenant_id' => $tenantId,
                ]);
                throw $e;
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم إلغاء الفاتورة وتصفير أثرها المالي والمخزني بنجاح',
                'data' => $invoice->fresh('items'),
            ]);
        });
    }

    /**
     * Suspended (Held) Invoices.
     */
    public function listSuspended()
    {
        $suspended = SuspendedInvoice::latest()->get();
        return response()->json([
            'status' => 'success',
            'data' => $suspended
        ]);
    }

    public function holdInvoice(Request $request)
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : $request->user()?->tenant_id;

        $shift = CashierShift::where('status', 'active')
            ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
            ->latest('id')
            ->first();
        if (!$shift && !auth()->id()) {
            $shift = CashierShift::where('status', 'active')->latest('id')->first();
        }
        $refNo = 'HOLD-' . strtoupper(Str::random(5));

        $rawItems = $request->input('items');
        if ($rawItems === null) {
            $rawItems = $request->input('items_data', []);
        }
        if (is_string($rawItems)) {
            $decoded = json_decode($rawItems, true);
            $rawItems = is_array($decoded) ? $decoded : [];
        }
        $items = is_array($rawItems) ? array_values($rawItems) : [];

        if (empty($items)) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعليق فاتورة فارغة بدون أصناف',
            ], 422);
        }

        $clientName = mb_substr((string) ($request->input('client_name')
            ?? $request->input('customer_name')
            ?? 'عميل يومي'), 0, 120);
        $referenceNote = mb_substr((string) ($request->input('reference_note')
            ?? $request->input('hold_reason')
            ?? 'فاتورة معلقة'), 0, 255);

        $totalAmount = max(0.0, round((float) $request->input('total_amount', 0), 2));

        $suspended = SuspendedInvoice::create([
            'tenant_id' => $tenantId,
            'hold_ref_number' => $refNo,
            'shift_id' => $shift ? $shift->id : null,
            'cashier_id' => auth()->id(),
            'client_name' => $clientName,
            'reference_note' => $referenceNote,
            'total_amount' => $totalAmount,
            'items_count' => count($items),
            'items_payload' => $items,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تعليق الفاتورة بنجاح',
            'data' => $suspended
        ], 201);
    }

    public function deleteSuspended($id)
    {
        $suspended = SuspendedInvoice::findOrFail($id);
        $suspended->delete();
        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الفاتورة المعلقة'
        ]);
    }

    /**
     * Returns Management.
     */
    public function listReturns(Request $request)
    {
        $query = SalesReturnsInvoice::with(['items', 'originalInvoice:id,invoice_no', 'cashier:id,name'])->latest();

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(COALESCE(return_no, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(original_invoice_no, \'\')) LIKE ?', ["%{$term}%"])
                  ->orWhereRaw('LOWER(COALESCE(client_name, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }
        if ($request->filled('status') && $request->status !== 'all') {
            $status = (string) $request->status;
            if ($status === 'completed') {
                $query->where(function ($q) {
                    $q->whereNull('status')->orWhere('status', 'completed');
                });
            } else {
                $query->where('status', $status);
            }
        }

        $perPage = min(200, max(1, (int) $request->input('per_page', 25)));
        $returns = $query->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data' => $returns
        ]);
    }

    public function storeReturn(Request $request)
    {
        $request->validate([
            'items' => 'required|array|min:1',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.unit_price' => 'required_without:original_invoice_id|nullable|numeric|gte:0',
            'items.*.discount_amount' => 'nullable|numeric|gte:0',
            'items.*.condition' => 'nullable|string|in:good,damaged,expired',
            'original_invoice_id' => 'nullable|integer',
            'original_invoice_no' => 'nullable|string',
            'customer_id' => 'nullable|integer',
            'discount_reverted' => 'nullable|numeric|gte:0',
            'refund_method' => 'nullable|string|in:cash,card,credit,client_credit,voucher',
        ]);

        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : $request->user()?->tenant_id;

        try {
            return DB::transaction(function () use ($request, $tenantId) {
                $shift = CashierShift::where('status', 'active')
                    ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
                    ->latest('id')
                    ->first();
                if (!$shift && !auth()->id()) {
                    $shift = CashierShift::where('status', 'active')->latest('id')->first();
                }
                $returnNo = 'RET-' . date('Ymd') . '-' . strtoupper(Str::random(5));

                $orig = null;
                if ($request->filled('original_invoice_id')) {
                    $orig = SalesInvoice::lockForUpdate()->find((int) $request->original_invoice_id);
                    if (!$orig) {
                        throw new \InvalidArgumentException('الفاتورة الأصلية غير موجودة أو لا تنتمي لهذا المتجر.');
                    }
                } elseif ($request->filled('original_invoice_no')) {
                    $orig = SalesInvoice::lockForUpdate()
                        ->where('invoice_no', (string) $request->original_invoice_no)
                        ->first();
                    if (!$orig) {
                        throw new \InvalidArgumentException('الفاتورة الأصلية غير موجودة أو لا تنتمي لهذا المتجر.');
                    }
                }

                if ($orig) {
                    if ($orig->status === 'voided') {
                        throw new \InvalidArgumentException('لا يمكن عمل مرتجع على فاتورة ملغاة.');
                    }
                    // Row-level lock on original invoice items prevents concurrent & duplicate-line over-return
                    $lockedOrigItems = SalesInvoiceItem::where('invoice_id', $orig->id)
                        ->lockForUpdate()
                        ->get();
                    $orig->setRelation('items', $lockedOrigItems);
                }

                $customerId = $request->filled('customer_id')
                    ? (int) $request->customer_id
                    : $orig?->customer_id;

                $rawRefundMethod = (string) ($request->refund_method ?? 'cash');
                $refundMethod = $rawRefundMethod === 'credit' ? 'client_credit' : $rawRefundMethod;
                if (!in_array($refundMethod, ['cash', 'card', 'client_credit', 'voucher'], true)) {
                    throw new \InvalidArgumentException('طريقة استرداد المبلغ غير صالحة.');
                }

                if ($refundMethod === 'client_credit' && !$customerId) {
                    throw new \InvalidArgumentException('يجب تحديد عميل مسجّل لإضافة المرتجع كرصيد آجل.');
                }

                $resolvedItems = [];
                $requestedQtyByInvoiceItem = [];
                $subtotal = 0.0;
                $itemLevelDiscountTotal = 0.0;
                foreach ($request->items as $item) {
                    $qty = (float) $item['quantity'];
                    if ($qty <= 0) {
                        throw new \InvalidArgumentException('كمية الصنف المرتجع يجب أن تكون أكبر من صفر.');
                    }
                    $productId = isset($item['product_id']) ? (int) $item['product_id'] : null;
                    $invoiceItem = null;
                    if ($orig) {
                        $invItemId = $item['invoice_item_id'] ?? $item['original_item_id'] ?? null;
                        if (!empty($invItemId)) {
                            $invoiceItem = $orig->items->firstWhere('id', (int) $invItemId);
                        }
                        if (!$invoiceItem && $productId) {
                            $invoiceItem = $orig->items->firstWhere('product_id', $productId);
                        }
                        if (!$invoiceItem) {
                            throw new \InvalidArgumentException('أحد الأصناف المرتجعة غير موجود في الفاتورة الأصلية.');
                        }
                        if ($invoiceItem->item_type === 'digital_service') {
                            throw new \InvalidArgumentException('لا يمكن إرجاع الخدمات الرقمية من شاشة مرتجعات الأصناف.');
                        }
                        $alreadyReturned = (float) ($invoiceItem->returned_quantity ?? 0);
                        $remainingQty = round((float) $invoiceItem->quantity - $alreadyReturned, 4);
                        $cumulativeQty = round(($requestedQtyByInvoiceItem[$invoiceItem->id] ?? 0.0) + $qty, 4);
                        if ($cumulativeQty > $remainingQty + 0.0001) {
                            throw new \InvalidArgumentException(
                                "الكمية المطلوب إرجاعها ({$cumulativeQty}) تتجاوز الكمية المتبقية ({$remainingQty}) للصنف [{$invoiceItem->product_name}]."
                            );
                        }
                        $requestedQtyByInvoiceItem[$invoiceItem->id] = $cumulativeQty;
                    }

                    // For linked returns, lock unit_price to original invoice item price (prevent tampering)
                    $unitPrice = $orig && $invoiceItem
                        ? (float) $invoiceItem->unit_price
                        : (float) ($item['unit_price'] ?? 0);

                    $lineGross = round($qty * $unitPrice, 2);
                    $lineDiscount = 0.0;
                    if ($orig && $invoiceItem) {
                        if ((float) $invoiceItem->quantity > 0 && (float) ($invoiceItem->discount_amount ?? 0) > 0) {
                            $lineDiscount = round(((float) $invoiceItem->discount_amount / (float) $invoiceItem->quantity) * $qty, 2);
                        }
                    } elseif (isset($item['discount_amount']) && $item['discount_amount'] !== null) {
                        $lineDiscount = min($lineGross, max(0.0, round((float) $item['discount_amount'], 2)));
                    }

                    $subtotal += $lineGross;
                    $itemLevelDiscountTotal += $lineDiscount;
                    $resolvedItems[] = [
                        'raw' => $item,
                        'qty' => $qty,
                        'unit_price' => $unitPrice,
                        'line_discount' => $lineDiscount,
                        'product_id' => $productId ?? ($invoiceItem?->product_id ? (int) $invoiceItem->product_id : null),
                        'invoice_item' => $invoiceItem,
                    ];
                }
                $subtotal = round($subtotal, 2);

                // For linked returns, compute discount_reverted STRICTLY server-side (never allow client discount_reverted=0 override)
                if ($orig) {
                    $proratedInvDiscount = ((float) $orig->subtotal > 0 && (float) $orig->discount_amount > 0)
                        ? round((float) $orig->discount_amount * min(1.0, max(0.0, ($subtotal - $itemLevelDiscountTotal) / (float) $orig->subtotal)), 2)
                        : 0.0;
                    $discountReverted = min($subtotal, round($itemLevelDiscountTotal + $proratedInvDiscount, 2));
                } elseif ($request->filled('discount_reverted')) {
                    $discountReverted = min($subtotal, max(0.0, round((float) $request->discount_reverted, 2)));
                } else {
                    $discountReverted = min($subtotal, round($itemLevelDiscountTotal, 2));
                }

                $netBeforeTax = max(0.0, round($subtotal - $discountReverted, 2));

                // Compute VAT cleanly using tenant settings
                $tenant = $tenantId ? Tenant::find($tenantId) : null;
                $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
                $vatDefaults = VatCalculator::defaultsForCurrency($currency);
                $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
                $vatMode = in_array($tenant?->vat_mode, ['inclusive', 'exclusive'], true)
                    ? (string) $tenant->vat_mode
                    : $vatDefaults['vat_mode'];
                $vatBreakdown = VatCalculator::breakdown($netBeforeTax, $vatRate, $vatMode);
                $taxReverted = $vatBreakdown['tax'];
                $netRefund = $vatBreakdown['gross'];

                $returnInvoice = SalesReturnsInvoice::create([
                    'tenant_id' => $tenantId,
                    'return_no' => $returnNo,
                    'original_invoice_id' => $orig?->id,
                    'original_invoice_no' => $orig?->invoice_no ?? $request->original_invoice_no,
                    'shift_id' => $shift ? $shift->id : null,
                    'cashier_id' => auth()->id(),
                    'customer_id' => $customerId,
                    'client_name' => $request->input('client_name') ?? $request->input('customer_name') ?? $orig?->client_name ?? 'عميل نقدي',
                    'refund_method' => $refundMethod,
                    'subtotal' => $subtotal,
                    'discount_reverted' => $discountReverted,
                    'tax_reverted' => $taxReverted,
                    'net_refund' => $netRefund,
                    'reason' => $request->input('reason') ?? $request->input('cashier_notes') ?? 'إرجاع بضاعة',
                ]);

                $warehouse = $this->resolveSaleWarehouse($request);

                $user = auth()->user();
                $isFreeReturn = !$orig;
                $requiresOverride = !$user
                    || (!in_array($user->user_type, ['admin', 'owner', 'tenant_admin', 'super_admin'], true)
                        && ($isFreeReturn || $netRefund > 500 || $user->user_type === 'cashier'));
                if ($requiresOverride) {
                    $denied = $this->authorizeSensitiveAction(
                        $request,
                        ['process_sales_return'],
                        $tenantId ? (int) $tenantId : null,
                        'غير مصرح لك باعتماد هذا المرتجع بدون موافقة المشرف.',
                        'process_sales_return'
                    );
                    if ($denied) {
                        throw new \Illuminate\Http\Exceptions\HttpResponseException($denied);
                    }
                }

                $returnedCostTotal = 0.0;
                foreach ($resolvedItems as $resolved) {
                    $item = $resolved['raw'];
                    $qty = $resolved['qty'];
                    $unitPrice = $resolved['unit_price'];
                    $lineDiscount = $resolved['line_discount'];
                    $condition = $item['condition'] ?? 'good';
                    $productId = $resolved['product_id'];
                    $invoiceItem = $resolved['invoice_item'];

                    $requestedUnitId = $item['product_unit_id'] ?? $invoiceItem?->product_unit_id ?? null;
                    $matchedUnit = null;
                    if ($productId && !empty($requestedUnitId)) {
                        $matchedUnit = ProductUnit::where('product_id', $productId)->find((int) $requestedUnitId);
                    } elseif ($productId && !empty($item['unit_name'] ?? $item['unit'] ?? null)) {
                        $matchedUnit = ProductUnit::where('product_id', $productId)
                            ->where('name', (string) ($item['unit_name'] ?? $item['unit']))
                            ->first();
                    }

                    // Lock conversion factor to original invoice item or matched unit (never trust client conversion_factor)
                    $factor = ($orig && $invoiceItem && (float) ($invoiceItem->conversion_factor ?? 0) > 0)
                        ? round((float) $invoiceItem->conversion_factor, 4)
                        : ($matchedUnit && (float) ($matchedUnit->factor ?? 0) > 0
                            ? round((float) $matchedUnit->factor, 4)
                            : 1.0);
                    $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $factor);

                    SalesReturnItem::create([
                        'tenant_id' => $tenantId,
                        'return_invoice_id' => $returnInvoice->id,
                        'product_id' => $productId,
                        'product_unit_id' => $matchedUnit?->id ?? $invoiceItem?->product_unit_id,
                        'product_name' => $item['product_name'] ?? $invoiceItem?->product_name ?? 'صنف مرتجع',
                        'unit_name' => $item['unit_name'] ?? $item['unit'] ?? $matchedUnit?->name ?? $invoiceItem?->unit_name ?? 'قطعة',
                        'conversion_factor' => $factor,
                        'base_quantity' => $baseQty,
                        'quantity' => $qty,
                        'unit_price' => $unitPrice,
                        'refund_amount' => max(0.0, round(($qty * $unitPrice) - $lineDiscount, 2)),
                        'condition' => $condition,
                    ]);

                    if ($orig && $invoiceItem) {
                        $newReturned = min((float) $invoiceItem->quantity, round((float) ($invoiceItem->returned_quantity ?? 0) + $qty, 4));
                        $invoiceItem->update(['returned_quantity' => $newReturned]);
                    }

                    if ($productId && $condition === 'good') {
                        $productModel = Product::find($productId);
                        if ($productModel) {
                            $returnedCostTotal += round((float) ($productModel->purchase_price ?? 0) * $baseQty, 2);
                        }
                        $this->incrementStockForAdjustment(
                            productId: $productId,
                            quantity: $baseQty,
                            warehouse: $warehouse,
                            tenantId: $tenantId ? (int) $tenantId : null,
                            referenceType: 'sales_return',
                            referenceId: (int) $returnInvoice->id,
                            notes: "استرداد مخزون مرتجع مبيعات [{$returnInvoice->return_no}]",
                        );
                    }
                }

                if ($orig) {
                    $orig->load('items');
                    $allReturned = $orig->items->isNotEmpty() && $orig->items->every(
                        fn ($invItem) => (float) ($invItem->returned_quantity ?? 0) >= (float) $invItem->quantity
                    );
                    $orig->update(['status' => $allReturned ? 'fully_returned' : 'partially_returned']);
                }

                if ($customerId && $netRefund > 0 && $refundMethod === 'client_credit') {
                    $customer = Customer::whereKey($customerId)->lockForUpdate()->first();
                    if ($customer) {
                        $customer->current_balance = round((float) $customer->current_balance - $netRefund, 2);
                        $customer->save();
                    }
                }

                // Deduct from Drawer Safe if refund method is cash
                if ($netRefund > 0 && in_array($refundMethod, ['cash'], true)) {
                    $safe = null;
                    if ($request->filled('safe_id')) {
                        $safe = Safe::find($request->safe_id);
                    }
                    if (!$safe) {
                        $safe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                            ?? Safe::where('status', 'active')->first();
                    }

                    if ($safe) {
                        $this->treasuryService->recordTransaction(
                            $safe->id,
                            'credit',
                            'sales_return_cash',
                            (float) $netRefund,
                            "صرف نقدية مرتجع مبيعات إشعار [{$returnInvoice->return_no}] للفاتورة [{$returnInvoice->original_invoice_no}]",
                            [
                                'allow_overdraft' => true,
                                'shift_id' => $shift?->id,
                                'source_document_type' => 'SalesReturnsInvoice',
                                'source_document_id' => $returnInvoice->id,
                                'source_document_number' => $returnInvoice->return_no,
                                'entity_type' => 'customer',
                                'entity_id' => $customerId,
                                'entity_name' => $returnInvoice->client_name,
                                'created_by' => auth()->id(),
                            ]
                        );
                    }
                }

                $this->postSalesReturnJournalEntry(
                    $returnInvoice,
                    $tenantId ? (int) $tenantId : null,
                    round($returnedCostTotal, 2)
                );

                DB::afterCommit(static function () use ($returnInvoice): void {
                    try {
                        $waPhone = $returnInvoice->customer_id
                            ? Customer::whereKey($returnInvoice->customer_id)->value('phone_1')
                            : null;
                        app(\App\Services\NotificationDispatcher::class)->emit('sale_returned', [
                            'tenant_id' => $returnInvoice->tenant_id ? (int) $returnInvoice->tenant_id : null,
                            'vars' => [
                                'client_name' => (string) ($returnInvoice->client_name ?: 'عميل نقدي'),
                                'invoice_no' => (string) ($returnInvoice->return_no ?: $returnInvoice->original_invoice_no ?: $returnInvoice->id),
                                'amount' => number_format((float) ($returnInvoice->net_refund_amount ?? $returnInvoice->total_return_amount ?? 0), 2),
                                'reason' => (string) ($returnInvoice->reason ?: 'مرتجع مبيعات'),
                            ],
                            'href' => '/admin/sales/returns',
                            'dedupe_key' => "sale_returned:{$returnInvoice->id}",
                            'whatsapp_phone' => $waPhone ? (string) $waPhone : null,
                            'whatsapp_name' => $returnInvoice->client_name ?: null,
                        ]);
                    } catch (\Throwable) {
                        // Never fail a completed return due to notification errors.
                    }
                });

                return response()->json([
                    'status' => 'success',
                    'message' => 'تم اعتماد فاتورة المرتجع واسترداد المخزون والخزينة بنجاح',
                    'data' => $returnInvoice->load(['items', 'originalInvoice:id,invoice_no', 'cashier:id,name']),
                ], 201);
            });
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function voidReturn(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $returnInvoice = SalesReturnsInvoice::with(['items', 'originalInvoice.items'])->lockForUpdate()->findOrFail($id);

            if ($returnInvoice->status === 'voided') {
                return response()->json([
                    'status' => 'success',
                    'message' => 'فاتورة المرتجع ملغاة مسبقاً',
                    'data' => $returnInvoice,
                ]);
            }

            $tenantId = $returnInvoice->tenant_id
                ? (int) $returnInvoice->tenant_id
                : (app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null);

            $denied = $this->authorizeSensitiveAction(
                $request,
                ['void_sales_return', 'void_invoice_after_save'],
                $tenantId,
                'غير مصرح لك بإلغاء فاتورة مرتجع بدون موافقة المشرف.',
                'void_sales_return'
            );
            if ($denied) {
                throw new \Illuminate\Http\Exceptions\HttpResponseException($denied);
            }

            $warehouse = $this->resolveSaleWarehouse($request);
            $fallbackTenantId = app()->bound('current_tenant_id')
                ? (int) app('current_tenant_id')
                : (int) (auth()->user()?->tenant_id ?? 0);

            $origInvoice = $returnInvoice->originalInvoice;

            foreach ($returnInvoice->items as $item) {
                // Reverse returned_quantity on the original invoice item
                if ($origInvoice) {
                    $origItem = null;
                    if (!empty($item->product_id) && !empty($item->product_unit_id)) {
                        $origItem = $origInvoice->items->first(
                            fn ($inv) => (int) $inv->product_id === (int) $item->product_id
                                && (int) ($inv->product_unit_id ?? 0) === (int) $item->product_unit_id
                        );
                    }
                    if (!$origItem && !empty($item->product_id)) {
                        $origItem = $origInvoice->items->firstWhere('product_id', (int) $item->product_id);
                    }
                    if ($origItem) {
                        $nextReturned = max(0.0, round((float) ($origItem->returned_quantity ?? 0) - (float) $item->quantity, 4));
                        $origItem->update(['returned_quantity' => $nextReturned]);
                    }
                }

                if (!$item->product_id || ($item->condition ?? 'good') !== 'good') {
                    continue;
                }

                $product = Product::whereKey((int) $item->product_id)->first();
                if (!$product) {
                    continue;
                }

                $persistedBaseQty = (float) ($item->base_quantity ?? 0);
                if ($persistedBaseQty > 0) {
                    $movementQty = $persistedBaseQty;
                    $movementFactor = 1.0;
                } else {
                    $conversionFactor = (float) ($item->conversion_factor ?? 0);
                    if ($conversionFactor <= 0) {
                        $origItems = $origInvoice?->items;
                        $origItem = null;
                        if ($origItems) {
                            if (!empty($item->product_unit_id)) {
                                $origItem = $origItems->first(
                                    fn ($inv) => (int) $inv->product_id === (int) $item->product_id
                                        && (int) ($inv->product_unit_id ?? 0) === (int) $item->product_unit_id
                                );
                            }
                            if (!$origItem && !empty($item->unit_name)) {
                                $origItem = $origItems->first(
                                    fn ($inv) => (int) $inv->product_id === (int) $item->product_id
                                        && (string) ($inv->unit_name ?? '') === (string) $item->unit_name
                                );
                            }
                            if (!$origItem) {
                                $origItem = $origItems->firstWhere('product_id', (int) $item->product_id);
                            }
                        }

                        $conversionFactor = $origItem && (float) ($origItem->conversion_factor ?? 0) > 0
                            ? (float) $origItem->conversion_factor
                            : 1.0;
                    }

                    $movementQty = (float) $item->quantity;
                    $movementFactor = $conversionFactor;
                }

                $tenantId = (int) ($returnInvoice->tenant_id ?? $product->tenant_id ?? $fallbackTenantId);
                $this->inventoryLedger->applyMovement(
                    tenantId: $tenantId,
                    productId: (int) $product->id,
                    warehouse: $warehouse,
                    quantity: $movementQty,
                    conversionFactor: $movementFactor,
                    direction: 'out',
                    referenceType: 'sales_return_void',
                    referenceId: (int) $returnInvoice->id,
                    notes: "إلغاء مرتجع مبيعات [{$returnInvoice->return_no}]",
                    userId: auth()->id(),
                    allowNegative: true,
                );
            }

            // Recompute original invoice status after reversing returned_quantity
            if ($origInvoice && $origInvoice->status !== 'voided') {
                $origInvoice->load('items');
                $anyReturned = $origInvoice->items->some(fn ($invItem) => (float) ($invItem->returned_quantity ?? 0) > 0);
                $allReturned = $origInvoice->items->isNotEmpty() && $origInvoice->items->every(
                    fn ($invItem) => (float) ($invItem->returned_quantity ?? 0) >= (float) $invItem->quantity
                );
                $nextStatus = $allReturned ? 'fully_returned' : ($anyReturned ? 'partially_returned' : 'completed');
                $origInvoice->update(['status' => $nextStatus]);
            }

            // Reverse customer credit balance if refund was client_credit
            if ($returnInvoice->customer_id && (float) $returnInvoice->net_refund > 0 && $returnInvoice->refund_method === 'client_credit') {
                $customer = Customer::whereKey($returnInvoice->customer_id)->lockForUpdate()->first();
                if ($customer) {
                    $customer->current_balance = round((float) $customer->current_balance + (float) $returnInvoice->net_refund, 2);
                    $customer->save();
                }
            }

            // Reverse cash safe deduction if refund was cash
            if ((float) $returnInvoice->net_refund > 0 && $returnInvoice->refund_method === 'cash') {
                $safe = Safe::where('type', 'pos_drawer')->where('status', 'active')->first()
                    ?? Safe::where('status', 'active')->first();
                if ($safe) {
                    $this->treasuryService->recordTransaction(
                        $safe->id,
                        'debit',
                        'sales_return_void',
                        (float) $returnInvoice->net_refund,
                        "استرداد نقدية إلغاء مرتجع مبيعات [{$returnInvoice->return_no}]",
                        [
                            'shift_id' => $returnInvoice->shift_id,
                            'source_document_type' => 'SalesReturnsInvoice',
                            'source_document_id' => $returnInvoice->id,
                            'source_document_number' => $returnInvoice->return_no,
                            'entity_type' => 'customer',
                            'entity_id' => $returnInvoice->customer_id,
                            'entity_name' => $returnInvoice->client_name,
                            'created_by' => auth()->id(),
                        ]
                    );
                }
            }

            $voidReason = $request->reason ?? 'بواسطة الإدارة';
            $returnInvoice->update([
                'status' => 'voided',
                'reason' => ($returnInvoice->reason ? $returnInvoice->reason . ' | ' : '') . 'إلغاء: ' . $voidReason,
            ]);

            try {
                $this->accountingService->reverseBySource(
                    'SalesReturnsInvoice',
                    (int) $returnInvoice->id,
                    "إلغاء فاتورة مرتجع مبيعات [{$returnInvoice->return_no}] - {$voidReason}",
                    auth()->id()
                );
            } catch (\Throwable $e) {
                Log::error("GL reversal failed for voided return {$returnInvoice->return_no}: " . $e->getMessage(), [
                    'return_invoice_id' => $returnInvoice->id,
                    'tenant_id' => $tenantId,
                ]);
                throw $e;
            }

            return response()->json([
                'status' => 'success',
                'message' => 'تم إلغاء فاتورة المرتجع بنجاح',
                'data' => $returnInvoice->fresh(['items', 'originalInvoice:id,invoice_no', 'cashier:id,name']),
            ]);
        });
    }

    /**
     * Resolve the warehouse that should absorb POS stock movement.
     */
    protected function resolveSaleWarehouse(Request $request): ?Warehouse
    {
        if ($request->filled('warehouse_id')) {
            $warehouse = Warehouse::where('status', 'active')
                ->find($request->warehouse_id);
            if ($warehouse) {
                return $warehouse;
            }
        }

        return Warehouse::where('status', 'active')->orderBy('id')->first();
    }

    /**
     * Atomically decrement catalog + warehouse stock for one completed sale line.
     * Allows negative balances (optimistic POS / concurrent depletion).
     */
    protected function decrementStockForSaleItem(
        ?int $productId,
        float $quantity,
        ?Warehouse $warehouse,
        SalesInvoice $invoice,
    ): void {
        if (!$productId || $quantity <= 0) {
            return;
        }

        $product = Product::whereKey($productId)->first();
        if (!$product) {
            return;
        }

        $tenantId = (int) ($invoice->tenant_id ?? $product->tenant_id ?? (app()->bound('current_tenant_id') ? app('current_tenant_id') : 0));

        $this->inventoryLedger->applyMovement(
            tenantId: $tenantId,
            productId: (int) $product->id,
            warehouse: $warehouse,
            quantity: $quantity,
            conversionFactor: 1.0,
            direction: 'out',
            referenceType: 'sales_invoice',
            referenceId: (int) $invoice->id,
            notes: "صرف مبيعات فاتورة [{$invoice->invoice_no}]",
            userId: auth()->id(),
            allowNegative: true,
        );

        try {
            if ($warehouse && \Illuminate\Support\Facades\Schema::hasTable('warehouse_inventory')) {
                $invRow = \Illuminate\Support\Facades\DB::table('warehouse_inventory')
                    ->where('warehouse_id', $warehouse->id)
                    ->where('product_id', $product->id)
                    ->first(['quantity', 'reserved_quantity']);
                $avail = $invRow ? ((float) $invRow->quantity - (float) ($invRow->reserved_quantity ?? 0)) : 0.0;
                if ($invRow && $avail <= 0) {
                    $productName = (string) $product->name;
                    $warehouseName = (string) ($warehouse->name ?: 'المخزن');
                    $today = now()->toDateString();
                    \Illuminate\Support\Facades\DB::afterCommit(static function () use ($tenantId, $product, $productName, $warehouse, $warehouseName, $today): void {
                        try {
                            app(\App\Services\NotificationDispatcher::class)->emit('out_of_stock', [
                                'tenant_id' => $tenantId > 0 ? $tenantId : null,
                                'vars' => [
                                    'product_name' => $productName,
                                    'warehouse_name' => $warehouseName,
                                ],
                                'href' => '/admin/inventory/matrix',
                                'dedupe_key' => "out_of_stock:{$product->id}:{$warehouse->id}:{$today}",
                            ]);
                        } catch (\Throwable) {
                            // Never fail a completed sale due to stock alert errors.
                        }
                    });
                }
            }
        } catch (\Throwable) {
            // Never fail a completed sale due to stock alert checks.
        }
    }

    protected function incrementStockForAdjustment(
        int $productId,
        float $quantity,
        ?Warehouse $warehouse,
        ?int $tenantId,
        string $referenceType,
        int $referenceId,
        string $notes,
    ): void {
        if ($quantity <= 0) {
            return;
        }

        $product = Product::whereKey($productId)->first();
        if (!$product) {
            return;
        }

        $effectiveTenantId = (int) ($tenantId ?? $product->tenant_id ?? (app()->bound('current_tenant_id') ? app('current_tenant_id') : 0));

        $this->inventoryLedger->applyMovement(
            tenantId: $effectiveTenantId,
            productId: (int) $product->id,
            warehouse: $warehouse,
            quantity: $quantity,
            conversionFactor: 1.0,
            direction: 'in',
            referenceType: $referenceType,
            referenceId: $referenceId,
            notes: $notes,
            userId: auth()->id(),
            allowNegative: false,
        );
    }

    /**
     * @param array{cash?: float, card?: float}|null $splitBreakdown
     */
    protected function postSaleJournalEntry(
        SalesInvoice $invoice,
        ?int $tenantId,
        float $collected,
        float $remaining,
        float $tax,
        float $totalCost,
        ?array $splitBreakdown = null,
        ?float $productNetRevenue = null,
        float $digitalNet = 0.0,
        float $digitalWalletOut = 0.0,
    ): void {
        try {
            if (!$tenantId || (float) $invoice->total_net <= 0) {
                return;
            }

            $cashCode = in_array($invoice->payment_method, ['card', 'visa', 'mastercard', 'wallet', 'instapay', 'vodafone_cash', 'bank_transfer'], true)
                ? '1120'
                : '1112';

            $cashAccount = ChartOfAccount::where('code', $cashCode)->first()
                ?? ChartOfAccount::where('code', '1111')->first();
            $salesAccount = ChartOfAccount::where('code', '4101')->first();

            if (!$cashAccount || !$salesAccount) {
                return;
            }

            $lines = [];
            $collected = round($collected, 2);
            $remaining = round($remaining, 2);
            $tax = round($tax, 2);
            $digitalNet = round($digitalNet, 2);
            $digitalWalletOut = round($digitalWalletOut, 2);
            $hasDigital = $digitalNet > 0 || $digitalWalletOut > 0;
            $netRevenue = $hasDigital
                ? round($productNetRevenue ?? max(0.0, (float) $invoice->total_net - $tax - $digitalNet), 2)
                : round(max(0.0, (float) $invoice->total_net - $tax), 2);

            if ($splitBreakdown !== null && $collected > 0) {
                $splitCash = round((float) ($splitBreakdown['cash'] ?? 0), 2);
                $splitCard = round((float) ($splitBreakdown['card'] ?? 0), 2);
                $drawerAccount = ChartOfAccount::where('code', '1112')->first()
                    ?? ChartOfAccount::where('code', '1111')->first();
                $bankAccount = ChartOfAccount::where('code', '1120')->first() ?? $drawerAccount;

                if ($splitCash > 0 && $drawerAccount) {
                    $lines[] = [
                        'account_id' => $drawerAccount->id,
                        'debit' => $splitCash,
                        'credit' => 0,
                        'description' => "تحصيل نقدي (مقسم) فاتورة مبيعات [{$invoice->invoice_no}]",
                    ];
                }
                if ($splitCard > 0 && $bankAccount) {
                    $lines[] = [
                        'account_id' => $bankAccount->id,
                        'debit' => $splitCard,
                        'credit' => 0,
                        'description' => "تحصيل شبكة (مقسم) فاتورة مبيعات [{$invoice->invoice_no}]",
                    ];
                }
            } elseif ($collected > 0) {
                $lines[] = [
                    'account_id' => $cashAccount->id,
                    'debit' => $collected,
                    'credit' => 0,
                    'description' => "تحصيل فاتورة مبيعات [{$invoice->invoice_no}]",
                ];
            }

            if ($remaining > 0) {
                $arAccount = ChartOfAccount::firstOrCreate(
                    ['tenant_id' => $tenantId, 'code' => '1130'],
                    [
                        'name_ar' => 'ذمم العملاء',
                        'name_en' => 'Accounts Receivable',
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

                $lines[] = [
                    'account_id' => $arAccount->id,
                    'debit' => $remaining,
                    'credit' => 0,
                    'description' => "آجل فاتورة مبيعات [{$invoice->invoice_no}]",
                ];
            }

            if ($netRevenue > 0) {
                $lines[] = [
                    'account_id' => $salesAccount->id,
                    'debit' => 0,
                    'credit' => $netRevenue,
                    'description' => "إيراد مبيعات فاتورة [{$invoice->invoice_no}]",
                ];
            }

            if ($tax > 0) {
                $vatAccount = ChartOfAccount::where('code', '2120')->first();
                if ($vatAccount) {
                    $lines[] = [
                        'account_id' => $vatAccount->id,
                        'debit' => 0,
                        'credit' => $tax,
                        'description' => "ضريبة القيمة المضافة فاتورة [{$invoice->invoice_no}]",
                    ];
                } elseif ($netRevenue > 0) {
                    $lines[array_key_last($lines)]['credit'] = round($netRevenue + $tax, 2);
                }
            }

            if ($hasDigital) {
                if ($digitalWalletOut > 0) {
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

                    $lines[] = [
                        'account_id' => $walletAssetAccount->id,
                        'debit' => 0,
                        'credit' => $digitalWalletOut,
                        'description' => "صرف أرصدة محافظ رقمية فاتورة [{$invoice->invoice_no}]",
                    ];
                }

                $digitalFeeNet = round($digitalNet - $digitalWalletOut, 2);
                if (abs($digitalFeeNet) > 0) {
                    $digitalRevAccount = ChartOfAccount::firstOrCreate(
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
                        'account_id' => $digitalRevAccount->id,
                        'debit' => $digitalFeeNet < 0 ? abs($digitalFeeNet) : 0,
                        'credit' => $digitalFeeNet > 0 ? $digitalFeeNet : 0,
                        'description' => "عمولات ورسوم خدمات رقمية فاتورة [{$invoice->invoice_no}]",
                    ];
                }
            }

            $totalCost = round($totalCost, 2);
            if ($totalCost > 0) {
                $cogsAccount = ChartOfAccount::where('code', '5101')->first();
                $inventoryAccount = ChartOfAccount::where('code', '1210')->first();
                if ($cogsAccount && $inventoryAccount) {
                    $lines[] = [
                        'account_id' => $cogsAccount->id,
                        'debit' => $totalCost,
                        'credit' => 0,
                        'description' => "تكلفة بضاعة مباعة فاتورة [{$invoice->invoice_no}]",
                    ];
                    $lines[] = [
                        'account_id' => $inventoryAccount->id,
                        'debit' => 0,
                        'credit' => $totalCost,
                        'description' => "صرف مخزون فاتورة [{$invoice->invoice_no}]",
                    ];
                }
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => date('Y-m-d'),
                    'type' => 'automated',
                    'source_document_type' => 'SalesInvoice',
                    'source_document_id' => $invoice->id,
                    'source_document_number' => $invoice->invoice_no,
                    'notes' => "قيد مبيعات آلي فاتورة [{$invoice->invoice_no}]",
                    'lines' => $lines,
                ], auth()->id());
            }
        } catch (\Throwable $e) {
            Log::error("Accounting auto-post failed for invoice {$invoice->invoice_no}: " . $e->getMessage(), [
                'invoice_id' => $invoice->id,
                'tenant_id' => $tenantId,
            ]);
            throw $e;
        }
    }

    /**
     * Post a balanced double-entry journal entry for a sales return.
     */
    protected function postSalesReturnJournalEntry(
        SalesReturnsInvoice $returnInvoice,
        ?int $tenantId,
        float $returnedCostTotal = 0.0,
    ): void {
        try {
            $netRefund = round((float) $returnInvoice->net_refund, 2);
            if (!$tenantId || $netRefund <= 0) {
                return;
            }

            $refundMethod = (string) ($returnInvoice->refund_method ?? 'cash');
            if ($refundMethod === 'client_credit') {
                $creditAccount = ChartOfAccount::where('code', '1130')->first()
                    ?? ChartOfAccount::where('code', '1112')->first()
                    ?? ChartOfAccount::where('code', '1111')->first();
            } elseif (in_array($refundMethod, ['card', 'visa', 'mastercard'], true)) {
                $creditAccount = ChartOfAccount::where('code', '1120')->first()
                    ?? ChartOfAccount::where('code', '1111')->first();
            } else {
                $creditAccount = ChartOfAccount::where('code', '1112')->first()
                    ?? ChartOfAccount::where('code', '1111')->first();
            }

            $returnsAccount = ChartOfAccount::where('code', '4102')->first()
                ?? ChartOfAccount::where('code', '4101')->first();

            if (!$creditAccount || !$returnsAccount) {
                return;
            }

            $tax = round((float) ($returnInvoice->tax_reverted ?? 0), 2);
            $netRevenue = round(max(0.0, $netRefund - $tax), 2);
            $lines = [];

            if ($netRevenue > 0) {
                $lines[] = [
                    'account_id' => $returnsAccount->id,
                    'debit' => $netRevenue,
                    'credit' => 0,
                    'description' => "مرتجع مبيعات [{$returnInvoice->return_no}]",
                ];
            }

            if ($tax > 0) {
                $vatAccount = ChartOfAccount::where('code', '2120')->first();
                if ($vatAccount) {
                    $lines[] = [
                        'account_id' => $vatAccount->id,
                        'debit' => $tax,
                        'credit' => 0,
                        'description' => "عكس ضريبة القيمة المضافة لمرتجع [{$returnInvoice->return_no}]",
                    ];
                } elseif (count($lines) > 0) {
                    $lines[0]['debit'] = round($lines[0]['debit'] + $tax, 2);
                }
            }

            $lines[] = [
                'account_id' => $creditAccount->id,
                'debit' => 0,
                'credit' => $netRefund,
                'description' => "صرف/عكس رصيد مرتجع مبيعات [{$returnInvoice->return_no}]",
            ];

            $returnedCostTotal = round($returnedCostTotal, 2);
            if ($returnedCostTotal > 0) {
                $cogsAccount = ChartOfAccount::where('code', '5101')->first();
                $inventoryAccount = ChartOfAccount::where('code', '1210')->first();
                if ($cogsAccount && $inventoryAccount) {
                    $lines[] = [
                        'account_id' => $inventoryAccount->id,
                        'debit' => $returnedCostTotal,
                        'credit' => 0,
                        'description' => "إعادة مخزون مرتجع مبيعات [{$returnInvoice->return_no}]",
                    ];
                    $lines[] = [
                        'account_id' => $cogsAccount->id,
                        'debit' => 0,
                        'credit' => $returnedCostTotal,
                        'description' => "تخفيض تكلفة بضاعة مباعة لمرتجع [{$returnInvoice->return_no}]",
                    ];
                }
            }

            if (count($lines) >= 2) {
                $this->accountingService->postEntry([
                    'entry_date' => date('Y-m-d'),
                    'type' => 'automated',
                    'source_document_type' => 'SalesReturnsInvoice',
                    'source_document_id' => $returnInvoice->id,
                    'source_document_number' => $returnInvoice->return_no,
                    'notes' => "قيد مرتجع مبيعات آلي [{$returnInvoice->return_no}]",
                    'lines' => $lines,
                ], auth()->id());
            }
        } catch (\Throwable $e) {
            Log::error("Accounting auto-post failed for return {$returnInvoice->return_no}: " . $e->getMessage(), [
                'return_invoice_id' => $returnInvoice->id,
                'tenant_id' => $tenantId,
            ]);
            throw $e;
        }
    }

    /**
     * Authorize POS sales creation (reject non-POS roles such as driver/customer).
     */
    protected function ensurePosSalesAuthorized(Request $request): ?\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'status' => 'error',
                'success' => false,
                'message' => 'غير مصرح. يرجى تسجيل الدخول.',
            ], 401);
        }

        if ($user->isSuperAdmin() || in_array($user->user_type, ['owner', 'admin', 'tenant_admin', 'super_admin'], true)) {
            return null;
        }

        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($user->tenant_id ? (int) $user->tenant_id : null);

        if (!empty($user->role_id)) {
            $role = Role::find($user->role_id);
            if ($role && !$role->is_active) {
                return response()->json([
                    'status' => 'error',
                    'success' => false,
                    'message' => 'الدور الوظيفي المعيّن لهذا الحساب غير مفعل.',
                    'code' => 'ROLE_INACTIVE',
                ], 403);
            }
            if (
                $role
                && $role->is_active
                && ($role->tenant_id === null || !$tenantId || (int) $role->tenant_id === $tenantId)
                && ($role->hasActionPermission('sales_create_invoice') || $role->hasActionPermission('create_sales'))
            ) {
                return null;
            }
        }

        if (in_array($user->user_type, ['manager', 'supervisor', 'cashier'], true)) {
            return null;
        }

        return response()->json([
            'status' => 'error',
            'success' => false,
            'message' => 'غير مصرح لك بإنشاء فواتير مبيعات.',
            'code' => 'POS_SALES_FORBIDDEN',
        ], 403);
    }

    /**
     * Resolve authoritative server-side catalog selling price from DB unit or product.
     */
    protected function resolveCatalogUnitPrice(?Product $product, ?ProductUnit $matchedUnit): float
    {
        if ($matchedUnit && (float) ($matchedUnit->selling_price ?? 0) > 0) {
            return round((float) $matchedUnit->selling_price, 2);
        }

        if ($product) {
            foreach ([$product->selling_price, $product->sale_price, $product->price] as $candidate) {
                if ($candidate !== null && (float) $candidate > 0) {
                    return round((float) $candidate, 2);
                }
            }
        }

        return 0.0;
    }

    /**
     * Authorize a sensitive sales operation via role privilege or single-use supervisor override token.
     *
     * @param  array<int, string>  $allowedActions
     */
    protected function authorizeSensitiveAction(
        Request $request,
        array $allowedActions,
        ?int $tenantId,
        string $message,
        string $primaryActionCode,
    ): ?\Illuminate\Http\JsonResponse {
        $user = auth()->user();

        if ($user) {
            if (in_array($user->user_type, ['admin', 'owner', 'tenant_admin', 'super_admin'], true)) {
                return null;
            }

            if (!empty($user->role_id)) {
                $role = Role::find($user->role_id);
                if (
                    $role
                    && $role->is_active
                    && ($role->tenant_id === null || !$tenantId || (int) $role->tenant_id === $tenantId)
                ) {
                    foreach ($allowedActions as $code) {
                        if ($role->hasActionPermission($code)) {
                            return null;
                        }
                    }
                }
            }
        }

        $overrideToken = $request->header('X-Supervisor-Override-Token')
            ?? $request->input('override_token')
            ?? $request->input('supervisor_override_token');

        if ($overrideToken) {
            $override = SupervisorOverride::consumeToken(
                token: is_string($overrideToken) ? $overrideToken : null,
                allowedActions: $allowedActions,
                tenantId: $tenantId,
                consumedByUserId: $user?->id,
                consumedAction: $primaryActionCode,
            );
            if ($override) {
                return null;
            }
        }

        return response()->json([
            'status' => 'error',
            'success' => false,
            'message' => $message,
            'code' => 'ACTION_PERMISSION_DENIED',
            'action_code' => $primaryActionCode,
            'requires_supervisor_override' => true,
        ], 403);
    }

    /**
     * Price Checker Kiosk Endpoint.
     */
    public function priceCheck(Request $request, $barcode = null)
    {
        $code = $barcode ?? $request->query('barcode');
        if (!$code) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى إدخال أو مسح الباركود'
            ], 400);
        }

        $trimmed = trim((string)$code);
        $matchedBarcode = null;
        $matchedUnit = null;
        $currentTenantId = app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null;

        if ($currentTenantId) {
            $matchedUnit = app(\App\Services\Catalog\ProductBarcodeService::class)
                ->resolveByCode($currentTenantId, $trimmed);
            if ($matchedUnit) {
                $matchedBarcode = $trimmed;
            }
        }

        if (!$matchedUnit) {
            $matchedUnit = ProductUnit::with(['product.images', 'product.units.images', 'images'])
                ->where('barcode', $trimmed)
                ->first();
        }
        $product = $matchedUnit?->product;

        if (!$product) {
            $product = Product::with(['images', 'units.images'])->where('barcode', $trimmed)->first();
        }

        // Exact SKU match (so quick-sample chips using SKU work reliably)
        if (!$product) {
            $product = Product::with(['images', 'units.images'])
                ->whereRaw('LOWER(COALESCE(sku, \'\')) = ?', [mb_strtolower($trimmed, 'UTF-8')])
                ->first();
        }

        // Support PLU for 13-digit EAN-13 scale barcodes starting with 20, 21, or 99
        $scaleWeight = null;
        if (!$product && strlen($trimmed) === 13 && ctype_digit($trimmed) && (str_starts_with($trimmed, '20') || str_starts_with($trimmed, '21') || str_starts_with($trimmed, '99'))) {
            $plu6 = substr($trimmed, 0, 6);
            $plu5 = substr($trimmed, 2, 5);
            $plu4 = substr($trimmed, 2, 4);
            $product = Product::with(['images', 'units.images'])
                ->where(function ($q) use ($plu6, $plu5, $plu4) {
                    $q->where('barcode', 'like', "{$plu6}%")
                      ->orWhere('barcode', $plu5)
                      ->orWhere('barcode', $plu4);
                })
                ->first();
            if ($product && $product->is_scale_item) {
                $weightGrams = (int) substr($trimmed, 7, 5);
                if ($weightGrams > 0) {
                    $scaleWeight = round($weightGrams / 1000, 3);
                }
            }
        }

        if (!$product) {
            return response()->json([
                'status' => 'error',
                'message' => 'الصنف غير مسجل في قاعدة البيانات'
            ], 404);
        }

        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($product->tenant_id ? (int) $product->tenant_id : null);
        $tenant = $tenantId ? Tenant::find($tenantId) : null;
        $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
        $vatDefaults = VatCalculator::defaultsForCurrency($currency);
        $isTaxable = $product->is_taxable === null ? true : (bool) $product->is_taxable;
        $vatRate = $isTaxable
            ? ($tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'])
            : 0.0;
        $vatMode = in_array($tenant?->vat_mode, ['inclusive', 'exclusive'], true)
            ? (string) $tenant->vat_mode
            : $vatDefaults['vat_mode'];

        $unitSalePrice = $matchedUnit
            ? (float) $matchedUnit->selling_price
            : (float) ($product->selling_price ?? $product->sale_price ?? $product->price ?? 0);
        $salePrice = ($scaleWeight !== null && $scaleWeight > 0)
            ? round($unitSalePrice * $scaleWeight, 2)
            : $unitSalePrice;
        $wholesalePrice = $matchedUnit && $matchedUnit->wholesale_price !== null
            ? (float) $matchedUnit->wholesale_price
            : (float) ($product->wholesale_price ?? 0);
        $breakdown = VatCalculator::breakdown($salePrice, $vatRate, $vatMode);

        $productPrimaryImg = $product->images->firstWhere('is_primary', true)?->url
            ?? $product->images->first()?->url
            ?? ($product->image ?: null);
        $unitPrimaryImg = $matchedUnit
            ? ($matchedUnit->images->firstWhere('is_primary', true)?->url ?? $matchedUnit->images->first()?->url ?? $matchedUnit->image ?? $productPrimaryImg)
            : $productPrimaryImg;

        $unitsPayload = $product->units->map(function (ProductUnit $u) use ($product, $productPrimaryImg) {
            $uPrimary = $u->images->firstWhere('is_primary', true) ?? $u->images->first();
            $uImg = $uPrimary?->url ?? $u->image ?? $productPrimaryImg;
            $uThumb = $uPrimary?->thumbnail_url ?? $uImg;
            $factor = max(0.0001, (float) ($u->factor ?? 1));
            return [
                'id' => $u->id,
                'name' => $u->name,
                'unit_type' => $u->unit_type,
                'factor' => (float) $u->factor,
                'barcode' => $u->barcode,
                'selling_price' => (float) $u->selling_price,
                'wholesale_price' => $u->wholesale_price !== null ? (float) $u->wholesale_price : null,
                'image_url' => $uImg,
                'thumbnail_url' => $uThumb,
                'available_stock' => round(((float) ($product->stock_quantity ?? 0)) / $factor, 3),
            ];
        })->values()->all();

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $product->id,
                'name' => $product->name,
                'barcode' => $matchedBarcode ?? $matchedUnit?->barcode ?? $product->barcode ?? '',
                'matched_barcode' => $matchedBarcode ?? $matchedUnit?->barcode ?? $product->barcode ?? null,
                'brand_id' => $product->brand_id,
                'brand' => $product->brand,
                'product_family_id' => $product->product_family_id,
                'sku' => $product->sku ?: ($product->id ? sprintf('PRD-%04d', $product->id) : ''),
                'price' => $salePrice,
                'sale_price' => $salePrice,
                'wholesale_price' => $wholesalePrice,
                'old_price' => null,
                'tax_rate' => $vatRate,
                'tax_amount' => $breakdown['tax'],
                'price_before_tax' => $breakdown['net'],
                'category' => (object)['name' => $product->category ?? 'عام'],
                'stock' => (float) ($product->stock_quantity ?? 0),
                'stock_quantity' => (float) ($product->stock_quantity ?? 0),
                'unit' => $matchedUnit?->name ?? $product->unit ?? 'قطعة',
                'product_unit_id' => $matchedUnit?->id,
                'conversion_factor' => (float) ($matchedUnit?->factor ?? 1),
                'matched_unit' => $matchedUnit ? [
                    'id' => $matchedUnit->id,
                    'name' => $matchedUnit->name,
                    'unit_type' => $matchedUnit->unit_type ?: 'base',
                    'factor' => (float) ($matchedUnit->factor ?? 1),
                    'barcode' => $matchedUnit->barcode,
                    'selling_price' => (float) $matchedUnit->selling_price,
                    'image_url' => $unitPrimaryImg,
                ] : null,
                'image_url' => $unitPrimaryImg,
                'units' => $unitsPayload,
                'is_scale_item' => (bool) $product->is_scale_item,
                'has_offer' => false,
                'active_discount' => 0,
                'offer_text' => null,
            ]
        ]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CashierShift;
use App\Models\DigitalService;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DigitalServiceController extends Controller
{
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
            'provider_name' => 'required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
            'min_amount' => 'nullable|numeric|min:0',
            'max_amount' => 'nullable|numeric|min:0',
            'fixed_amounts' => 'nullable|array',
            'requires_inquiry' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'instructions' => 'nullable|string',
        ]);

        $service = DigitalService::create([
            'wallet_id' => $validated['wallet_id'],
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'category' => $validated['category'],
            'provider_name' => $validated['provider_name'],
            'commission_type' => $validated['commission_type'] ?? 'percentage',
            'commission_rate' => $validated['commission_rate'] ?? 2.00,
            'customer_fee' => $validated['customer_fee'] ?? 0.00,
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
            'provider_name' => 'sometimes|required|string|max:100',
            'commission_type' => 'nullable|in:percentage,fixed',
            'commission_rate' => 'nullable|numeric|min:0',
            'customer_fee' => 'nullable|numeric|min:0',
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
     * Execute a digital service transaction atomically.
     */
    public function executeTransaction(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_id' => 'required|exists:digital_services,id',
            'customer_identifier' => 'required|string|max:100',
            'amount' => 'required|numeric|min:1',
            'customer_name' => 'nullable|string|max:255',
            'shift_id' => 'nullable|exists:cashier_shifts,id',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($validated) {
            $service = DigitalService::findOrFail($validated['service_id']);
            $wallet = $service->wallet_id
                ? DigitalWallet::whereKey($service->wallet_id)->lockForUpdate()->first()
                : null;

            if (!$wallet || !$wallet->is_active) {
                return response()->json([
                    'success' => false,
                    'message' => 'محفظة المشغل المرتبطة بهذه الخدمة غير مفعلة أو غير متوفرة',
                ], 422);
            }

            $amount = (float) $validated['amount'];

            if ($amount < (float) $service->min_amount) {
                return response()->json([
                    'success' => false,
                    'message' => "الحد الأدنى للشحن لهذه الخدمة هو {$service->min_amount}",
                ], 422);
            }

            if ($amount > (float) $service->max_amount) {
                return response()->json([
                    'success' => false,
                    'message' => "الحد الأقصى للشحن لهذه الخدمة هو {$service->max_amount}",
                ], 422);
            }

            if (!$wallet->hasSufficientBalance($amount)) {
                return response()->json([
                    'success' => false,
                    'message' => "رصيد المحفظة ({$wallet->name}) غير كافٍ لإتمام المعاملة. الرصيد الحالي: {$wallet->current_balance} {$wallet->currency}",
                ], 422);
            }

            $customerFee = (float) $service->customer_fee;
            $customerCharged = $amount + $customerFee;
            $commissionEarned = $service->calculateCommission($amount) + $customerFee;

            $wallet->deductBalance($amount);

            $shiftId = $validated['shift_id'] ?? CashierShift::where('status', 'active')
                ->when(auth()->id(), fn ($q) => $q->where('user_id', auth()->id()))
                ->latest('id')
                ->value('id');

            $ref = 'DIG-' . strtoupper(Str::random(10));
            $externalRef = 'OP-' . rand(10000000, 99999999);

            $transaction = DigitalServiceTransaction::create([
                'service_id' => $service->id,
                'wallet_id' => $wallet->id,
                'shift_id' => $shiftId,
                'cashier_id' => auth()->id() ?? null,
                'transaction_ref' => $ref,
                'customer_identifier' => $validated['customer_identifier'],
                'customer_name' => $validated['customer_name'] ?? null,
                'service_amount' => $amount,
                'customer_charged' => $customerCharged,
                'commission_earned' => $commissionEarned,
                'status' => 'completed',
                'external_ref' => $externalRef,
                'notes' => $validated['notes'] ?? null,
            ]);

            $transaction->load(['service', 'wallet', 'salesInvoice:id,invoice_no']);

            return response()->json([
                'success' => true,
                'message' => "تم تنفيذ عملية الشحن بنجاح لرقم ({$transaction->customer_identifier})",
                'data' => $transaction,
                'wallet_remaining_balance' => (float) $wallet->fresh()->current_balance,
            ], 201);
        });
    }

    /**
     * List transactions history with filters.
     */
    public function listTransactions(Request $request): JsonResponse
    {
        $query = DigitalServiceTransaction::with(['service', 'wallet', 'cashier:id,name', 'salesInvoice:id,invoice_no'])
            ->orderBy('created_at', 'desc');

        if ($request->filled('status')) {
            $query->where('status', $request->get('status'));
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

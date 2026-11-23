<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DigitalServiceTransaction;
use App\Models\DigitalWallet;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DigitalWalletController extends Controller
{
    /**
     * List all digital wallets.
     */
    public function index(Request $request): JsonResponse
    {
        $query = DigitalWallet::withCount(['services', 'transactions'])
            ->orderBy('is_active', 'desc')
            ->orderBy('name', 'asc');

        if ($request->filled('provider_code')) {
            $query->where('provider_code', $request->get('provider_code'));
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
            'current_balance' => 'nullable|numeric|min:0',
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $wallet = DigitalWallet::create([
            'name' => $validated['name'],
            'provider_code' => $validated['provider_code'],
            'current_balance' => $validated['current_balance'] ?? 0.00,
            'currency' => $validated['currency'] ?? 'EGP',
            'account_number' => $validated['account_number'] ?? null,
            'alert_threshold' => $validated['alert_threshold'] ?? 500.00,
            'is_active' => $validated['is_active'] ?? true,
            'notes' => $validated['notes'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء المحفظة الإلكترونية بنجاح',
            'data' => $wallet,
        ], 201);
    }

    /**
     * Show wallet details and recent transactions.
     */
    public function show($id): JsonResponse
    {
        $wallet = DigitalWallet::with([
            'services',
            'transactions' => function ($q) {
                $q->with('service')->latest()->limit(20);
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
            'currency' => 'nullable|string|max:10',
            'account_number' => 'nullable|string|max:100',
            'alert_threshold' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        $wallet->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات المحفظة بنجاح',
            'data' => $wallet,
        ]);
    }

    /**
     * Top-up wallet balance.
     */
    public function topUp(Request $request, $id): JsonResponse
    {
        $wallet = DigitalWallet::findOrFail($id);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:1',
            'notes' => 'nullable|string',
        ]);

        $amount = (float) $validated['amount'];
        $wallet->topUpBalance($amount);

        return response()->json([
            'success' => true,
            'message' => "تم شحن وتغذية رصيد المحفظة بمبلغ {$amount} {$wallet->currency}",
            'data' => $wallet->fresh(),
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
        $lowBalanceCount = $wallets->filter(fn($w) => (float) $w->current_balance <= (float) $w->alert_threshold)->count();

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
}

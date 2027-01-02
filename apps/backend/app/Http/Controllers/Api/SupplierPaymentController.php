<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\Supplier;
use App\Models\SupplierPayment;
use App\Rules\TenantExists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SupplierPaymentController extends Controller
{
    /**
     * List supplier payment disbursements for the active tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $query = SupplierPayment::with([
            'supplier:id,code,name,phone,current_balance',
            'safe:id,name_ar,current_balance',
            'creator:id,name',
        ]);

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }

        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }

        if ($request->filled('payment_method')) {
            $query->where('payment_method', $request->payment_method);
        }

        if ($request->filled('from_date')) {
            $query->whereDate('payment_date', '>=', $request->from_date);
        }

        if ($request->filled('to_date')) {
            $query->whereDate('payment_date', '<=', $request->to_date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('payment_number', 'like', "%{$search}%")
                  ->orWhere('reference_number', 'like', "%{$search}%")
                  ->orWhereHas('supplier', function ($sq) use ($search) {
                      $sq->where('name', 'like', "%{$search}%")
                         ->orWhere('code', 'like', "%{$search}%");
                  });
            });
        }

        $payments = $query->latest('payment_date')->latest('id')->get();

        return response()->json([
            'status' => 'success',
            'data' => $payments,
        ]);
    }

    /**
     * Show detailed payment receipt.
     */
    public function show($id): JsonResponse
    {
        $payment = SupplierPayment::with([
            'supplier',
            'safe',
            'creator:id,name,email',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $payment,
            'receipt' => [
                'receipt_title' => 'سند صرف نقدية لمورد',
                'payment_number' => $payment->payment_number,
                'payment_date' => $payment->payment_date->format('Y-m-d'),
                'supplier_name' => $payment->supplier->name,
                'supplier_code' => $payment->supplier->code,
                'amount' => $payment->amount,
                'payment_method' => $payment->payment_method,
                'safe_name' => $payment->safe->name,
                'reference_number' => $payment->reference_number,
                'notes' => $payment->notes,
                'issued_by' => $payment->creator?->name ?? 'مسؤول النظام',
                'supplier_remaining_balance' => $payment->supplier->current_balance,
            ],
        ]);
    }

    /**
     * Disburse payment to supplier.
     * Deducts from safe, generates safe ledger transaction, and deducts from supplier payable debt.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'supplier_id' => ['required', 'integer', new TenantExists('suppliers')],
            'safe_id' => ['required', 'integer', new TenantExists('safes')],
            'amount' => 'required|numeric|min:0.01',
            'payment_method' => 'nullable|in:cash,bank_transfer,check,card',
            'payment_date' => 'required|date',
            'payment_number' => 'nullable|string|max:50',
            'reference_number' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $supplier = Supplier::lockForUpdate()->findOrFail($validated['supplier_id']);
            $safe = Safe::lockForUpdate()->findOrFail($validated['safe_id']);
            $amount = round((float) $validated['amount'], 2);

            // Check safe balance if overdraft not allowed
            if (!$safe->allow_overdraft && (float) $safe->current_balance < $amount) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'INSUFFICIENT_SAFE_BALANCE',
                    'message' => "رصيد الخزينة [{$safe->name}] غير كافٍ لصرف المبلغ. الرصيد الحالي: {$safe->current_balance}",
                ], 422);
            }

            // Generate payment number if empty
            $paymentNumber = $validated['payment_number'] ?? null;
            if (empty($paymentNumber)) {
                $todayPrefix = 'SPAY-' . date('Ymd');
                $countToday = SupplierPayment::where('payment_number', 'like', "{$todayPrefix}%")
                    ->lockForUpdate()
                    ->pluck('id')
                    ->count() + 1;
                $paymentNumber = $todayPrefix . '-' . str_pad((string) $countToday, 4, '0', STR_PAD_LEFT);
            }

            // Create payment voucher
            $payment = SupplierPayment::create([
                'payment_number' => $paymentNumber,
                'supplier_id' => $supplier->id,
                'safe_id' => $safe->id,
                'amount' => $amount,
                'payment_method' => $validated['payment_method'] ?? 'cash',
                'payment_date' => $validated['payment_date'],
                'reference_number' => $validated['reference_number'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()?->id,
            ]);

            // Atomic conditional deduction from safe when overdraft is disabled
            $balanceBefore = (float) $safe->current_balance;
            if (!$safe->allow_overdraft) {
                $debited = Safe::where('id', $safe->id)
                    ->where('current_balance', '>=', $amount)
                    ->decrement('current_balance', $amount);
                if ($debited !== 1) {
                    throw new \RuntimeException("رصيد الخزينة [{$safe->name}] غير كافٍ لصرف المبلغ.");
                }
                $safe->refresh();
            } else {
                Safe::where('id', $safe->id)->decrement('current_balance', $amount);
                $safe->refresh();
            }

            // Create SafeTransaction ledger
            SafeTransaction::create([
                'transaction_number' => 'STX-' . strtoupper(Str::random(10)),
                'safe_id' => $safe->id,
                'type' => 'credit', // منصرف
                'transaction_type' => 'supplier_payment',
                'amount' => $amount,
                'balance_before' => $balanceBefore,
                'balance_after' => $safe->current_balance,
                'source_document_type' => 'SupplierPayment',
                'source_document_id' => $payment->id,
                'source_document_number' => $payment->payment_number,
                'entity_type' => 'supplier',
                'entity_id' => $supplier->id,
                'entity_name' => $supplier->name,
                'description' => "سند صرف دفعة لمورد: {$supplier->name} رقم {$payment->payment_number}",
                'created_by' => $request->user()?->id,
            ]);

            // Atomic decrement on supplier payable balance
            Supplier::where('id', $supplier->id)->decrement('current_balance', $amount);
            $supplier->refresh();

            return response()->json([
                'status' => 'success',
                'message' => 'تم صرف الدفعة النقدية للمورد وتحديث رصيد الخزينة بنجاح',
                'data' => $payment->load(['supplier', 'safe']),
                'receipt' => [
                    'receipt_title' => 'سند صرف نقدية لمورد',
                    'payment_number' => $payment->payment_number,
                    'payment_date' => $payment->payment_date->format('Y-m-d'),
                    'supplier_name' => $supplier->name,
                    'supplier_code' => $supplier->code,
                    'amount' => $payment->amount,
                    'payment_method' => $payment->payment_method,
                    'safe_name' => $safe->name,
                    'reference_number' => $payment->reference_number,
                    'notes' => $payment->notes,
                    'issued_by' => $request->user()?->name ?? 'مسؤول النظام',
                    'supplier_remaining_balance' => $supplier->current_balance,
                ],
            ], 201);
        });
    }
}

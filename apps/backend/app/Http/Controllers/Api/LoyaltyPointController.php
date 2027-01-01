<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\LoyaltyPoint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LoyaltyPointController extends Controller
{
    /**
     * Get customer loyalty points balance and financial equivalent.
     */
    public function balance($customerId): JsonResponse
    {
        $customer = Customer::findOrFail($customerId);
        $points = (int) ($customer->loyalty_points ?? 0);
        $discountValue = round($points * LoyaltyPoint::DISCOUNT_PER_POINT, 2);

        return response()->json([
            'success' => true,
            'customer_id' => $customer->id,
            'customer_name' => $customer->name,
            'loyalty_points' => $points,
            'discount_value' => $discountValue,
            'spend_per_point' => LoyaltyPoint::SPEND_PER_POINT,
            'discount_per_point' => LoyaltyPoint::DISCOUNT_PER_POINT,
        ]);
    }

    /**
     * Get customer loyalty points transaction history.
     */
    public function history(Request $request, $customerId): JsonResponse
    {
        $customer = Customer::findOrFail($customerId);

        $perPage = (int) $request->get('per_page', 20);
        $history = LoyaltyPoint::where('customer_id', $customer->id)
            ->with('invoice:id,invoice_no,total_net,created_at')
            ->orderBy('id', 'desc')
            ->paginate($perPage);

        return response()->json([
            'success' => true,
            'customer' => [
                'id' => $customer->id,
                'name' => $customer->name,
                'current_points' => (int) ($customer->loyalty_points ?? 0),
            ],
            'data' => $history,
        ]);
    }

    /**
     * Earn loyalty points on invoice completion or purchase.
     */
    public function earn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'sales_invoice_id' => 'required|exists:sales_invoices,id',
            'notes' => 'nullable|string',
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);
        $invoice = \App\Models\SalesInvoice::findOrFail($validated['sales_invoice_id']);

        if ((int) $invoice->customer_id !== (int) $customer->id) {
            return response()->json([
                'success' => false,
                'message' => 'الفاتورة غير مرتبطة بهذا العميل',
            ], 422);
        }

        $alreadyEarned = LoyaltyPoint::where('sales_invoice_id', $invoice->id)
            ->where('type', 'earn')
            ->exists();

        if ($alreadyEarned) {
            return response()->json([
                'success' => false,
                'message' => 'تم احتساب نقاط الولاء لهذه الفاتورة مسبقاً',
            ], 422);
        }

        $amountSpent = (float) ($invoice->total_net ?? 0);
        if ($amountSpent <= 0) {
            return response()->json([
                'success' => false,
                'message' => 'قيمة الفاتورة غير صالحة لاكتساب نقاط الولاء',
            ], 422);
        }

        $record = LoyaltyPoint::earn(
            $customer,
            $amountSpent,
            $invoice->id,
            $validated['notes'] ?? null
        );

        return response()->json([
            'success' => true,
            'message' => "تم إضافة {$record->points_earned} نقطة ولاء للعميل بنجاح",
            'data' => $record,
            'new_balance' => $record->balance_after,
        ], 201);
    }

    /**
     * Redeem loyalty points for checkout discount balance.
     */
    public function redeem(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'points' => 'required|integer|min:1',
            'sales_invoice_id' => 'nullable|exists:sales_invoices,id',
            'notes' => 'nullable|string',
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);
        $result = LoyaltyPoint::redeem(
            $customer,
            (int) $validated['points'],
            $validated['sales_invoice_id'] ?? null,
            $validated['notes'] ?? null
        );

        if (!$result['success']) {
            return response()->json($result, 422);
        }

        return response()->json([
            'success' => true,
            'message' => "تم استبدال {$result['points_redeemed']} نقطة بخصم قدره {$result['discount_amount']}",
            'discount_amount' => $result['discount_amount'],
            'points_redeemed' => $result['points_redeemed'],
            'remaining_balance' => $result['remaining_balance'],
            'record' => $result['record'],
        ]);
    }

    /**
     * Manually adjust loyalty points balance (bonus or correction).
     */
    public function adjust(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'points_change' => 'required|integer|not_in:0',
            'notes' => 'required|string|max:500',
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);
        $record = LoyaltyPoint::adjust(
            $customer,
            (int) $validated['points_change'],
            $validated['notes']
        );

        return response()->json([
            'success' => true,
            'message' => 'تم تعديل رصيد النقاط بنجاح',
            'data' => $record,
            'new_balance' => $record->balance_after,
        ]);
    }
}

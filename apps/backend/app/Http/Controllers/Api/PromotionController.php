<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Promotion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PromotionController extends Controller
{
    /**
     * Display a listing of promotions.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Promotion::query()->orderBy('priority', 'desc')->orderBy('id', 'desc');

        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where('name', 'like', "%{$search}%");
        }

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        if ($request->has('is_active')) {
            $query->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = (int) $request->get('per_page', 25);
        $promotions = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $promotions,
        ]);
    }

    /**
     * Store a newly created promotion.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'required|in:percentage,fixed_amount,bogo,bundle',
            'rules_payload' => 'nullable|array',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'min_purchase_amount' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'priority' => 'nullable|integer',
            'description' => 'nullable|string',
        ]);

        $promotion = Promotion::create([
            'name' => $validated['name'],
            'type' => $validated['type'],
            'rules_payload' => $validated['rules_payload'] ?? [],
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
            'min_purchase_amount' => $validated['min_purchase_amount'] ?? 0.00,
            'is_active' => $validated['is_active'] ?? true,
            'priority' => $validated['priority'] ?? 0,
            'description' => $validated['description'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء العرض الترويجي بنجاح',
            'data' => $promotion,
        ], 201);
    }

    /**
     * Display the specified promotion.
     */
    public function show($id): JsonResponse
    {
        $promotion = Promotion::findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $promotion,
        ]);
    }

    /**
     * Update the specified promotion.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $promotion = Promotion::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'type' => 'sometimes|required|in:percentage,fixed_amount,bogo,bundle',
            'rules_payload' => 'nullable|array',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'min_purchase_amount' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'priority' => 'nullable|integer',
            'description' => 'nullable|string',
        ]);

        $promotion->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث العرض الترويجي بنجاح',
            'data' => $promotion->fresh(),
        ]);
    }

    /**
     * Remove the specified promotion.
     */
    public function destroy($id): JsonResponse
    {
        $promotion = Promotion::findOrFail($id);
        $promotion->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف العرض الترويجي بنجاح',
        ]);
    }

    /**
     * Toggle active status.
     */
    public function toggle($id): JsonResponse
    {
        $promotion = Promotion::findOrFail($id);
        $promotion->update(['is_active' => !$promotion->is_active]);

        return response()->json([
            'success' => true,
            'message' => $promotion->is_active ? 'تم تفعيل العرض' : 'تم تعطيل العرض',
            'data' => $promotion,
        ]);
    }

    /**
     * Evaluate cart items against all active promotions.
     */
    public function evaluate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => 'required|array',
            'items.*.product_id' => 'required|integer',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit_price' => 'required|numeric|min:0',
            'subtotal' => 'nullable|numeric|min:0',
        ]);

        $items = $validated['items'];
        $cartSubtotal = isset($validated['subtotal'])
            ? (float) $validated['subtotal']
            : array_reduce($items, fn($carry, $i) => $carry + ($i['quantity'] * $i['unit_price']), 0.0);

        $activePromotions = Promotion::active()->get();

        $applied = [];
        $totalDiscount = 0.0;

        foreach ($activePromotions as $promo) {
            $result = $promo->calculateDiscount($items, $cartSubtotal);
            if ($result['applies'] && $result['discount'] > 0) {
                $applied[] = $result;
                $totalDiscount += $result['discount'];
            }
        }

        // Cap total discount at cart subtotal
        $totalDiscount = min($totalDiscount, $cartSubtotal);

        return response()->json([
            'success' => true,
            'cart_subtotal' => $cartSubtotal,
            'total_discount' => round($totalDiscount, 2),
            'final_total' => round(max(0, $cartSubtotal - $totalDiscount), 2),
            'applied_promotions' => $applied,
        ]);
    }
}

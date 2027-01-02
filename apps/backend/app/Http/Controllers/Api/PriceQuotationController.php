<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\PriceQuotation;
use App\Models\PriceQuotationItem;
use App\Rules\TenantExists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Exception;

class PriceQuotationController extends Controller
{
    /**
     * Display a listing of price quotations.
     */
    public function index(Request $request): JsonResponse
    {
        $query = PriceQuotation::with(['customer', 'items'])
            ->orderBy('id', 'desc');

        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('quote_number', 'like', "%{$search}%")
                  ->orWhere('customer_name', 'like', "%{$search}%")
                  ->orWhere('customer_phone', 'like', "%{$search}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('customer_id')) {
            $query->where('customer_id', $request->customer_id);
        }

        $perPage = (int) $request->get('per_page', 25);
        $quotations = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $quotations,
        ]);
    }

    /**
     * Store a newly created price quotation with items.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'quote_number' => 'nullable|string|max:50',
            'customer_id' => ['nullable', 'integer', new TenantExists('customers')],
            'customer_name' => 'nullable|string|max:255',
            'customer_phone' => 'nullable|string|max:50',
            'issue_date' => 'nullable|date',
            'valid_until' => 'nullable|date',
            'notes' => 'nullable|string',
            'terms_conditions' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => ['nullable', 'integer', new TenantExists('products')],
            'items.*.product_name' => 'required|string|max:255',
            'items.*.unit_name' => 'nullable|string|max:50',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit_price' => 'required|numeric|min:0',
            'items.*.discount_rate' => 'nullable|numeric|min:0|max:100',
            'items.*.tax_rate' => 'nullable|numeric|min:0|max:100',
            'items.*.notes' => 'nullable|string',
        ]);

        $quotation = DB::transaction(function () use ($validated, $request) {
            $quoteNumber = $validated['quote_number'] ?? ('QUO-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4)));

            $customerName = $validated['customer_name'] ?? null;
            $customerPhone = $validated['customer_phone'] ?? null;

            if (!empty($validated['customer_id'])) {
                $customer = Customer::find($validated['customer_id']);
                if ($customer) {
                    $customerName = $customerName ?: $customer->name;
                    $customerPhone = $customerPhone ?: $customer->phone_1;
                }
            }

            $quotation = PriceQuotation::create([
                'quote_number' => $quoteNumber,
                'customer_id' => $validated['customer_id'] ?? null,
                'customer_name' => $customerName,
                'customer_phone' => $customerPhone,
                'issue_date' => $validated['issue_date'] ?? date('Y-m-d'),
                'valid_until' => $validated['valid_until'] ?? date('Y-m-d', strtotime('+30 days')),
                'status' => 'draft',
                'notes' => $validated['notes'] ?? null,
                'terms_conditions' => $validated['terms_conditions'] ?? null,
                'created_by' => $request->user()?->id ?? null,
            ]);

            foreach ($validated['items'] as $itemData) {
                $qty = (float) $itemData['quantity'];
                $price = (float) $itemData['unit_price'];
                $discountRate = (float) ($itemData['discount_rate'] ?? 0);
                $taxRate = (float) ($itemData['tax_rate'] ?? 0);

                $calc = PriceQuotationItem::calculateLineTotals($qty, $price, $discountRate, $taxRate);

                PriceQuotationItem::create([
                    'price_quotation_id' => $quotation->id,
                    'product_id' => $itemData['product_id'] ?? null,
                    'product_name' => $itemData['product_name'],
                    'unit_name' => $itemData['unit_name'] ?? 'قطعة',
                    'quantity' => $qty,
                    'unit_price' => $price,
                    'discount_rate' => $discountRate,
                    'discount_amount' => $calc['discount_amount'],
                    'tax_rate' => $taxRate,
                    'tax_amount' => $calc['tax_amount'],
                    'subtotal' => $calc['subtotal'],
                    'total_amount' => $calc['total_amount'],
                    'notes' => $itemData['notes'] ?? null,
                ]);
            }

            $quotation->load('items');
            $quotation->recalculateTotals();

            return $quotation;
        });

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء عرض السعر بنجاح',
            'data' => $quotation->fresh(['items', 'customer']),
        ], 201);
    }

    /**
     * Display the specified price quotation.
     */
    public function show($id): JsonResponse
    {
        $quotation = PriceQuotation::with(['customer', 'items.product', 'convertedInvoice', 'creator'])
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $quotation,
        ]);
    }

    /**
     * Update the specified price quotation and line items.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => ['nullable', 'integer', new TenantExists('customers')],
            'customer_name' => 'nullable|string|max:255',
            'customer_phone' => 'nullable|string|max:50',
            'issue_date' => 'nullable|date',
            'valid_until' => 'nullable|date',
            'notes' => 'nullable|string',
            'terms_conditions' => 'nullable|string',
            'status' => 'nullable|in:draft,sent,accepted,rejected',
            'items' => 'sometimes|required|array|min:1',
            'items.*.product_id' => ['nullable', 'integer', new TenantExists('products')],
            'items.*.product_name' => 'required_with:items|string|max:255',
            'items.*.unit_name' => 'nullable|string|max:50',
            'items.*.quantity' => 'required_with:items|numeric|min:0.01',
            'items.*.unit_price' => 'required_with:items|numeric|min:0',
            'items.*.discount_rate' => 'nullable|numeric|min:0|max:100',
            'items.*.tax_rate' => 'nullable|numeric|min:0|max:100',
            'items.*.notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($id, $validated) {
            $quotation = PriceQuotation::lockForUpdate()->findOrFail($id);

            if ($quotation->status === 'converted') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن تعديل عرض سعر تم تحويله بالفعل إلى فاتورة مبيعات',
                ], 422);
            }

            $updateData = [];
            foreach (['customer_id', 'customer_name', 'customer_phone', 'issue_date', 'valid_until', 'notes', 'terms_conditions', 'status'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $updateData[$field] = $validated[$field];
                }
            }
            $quotation->update($updateData);

            if (isset($validated['items'])) {
                // Delete existing items and recreate
                $quotation->items()->delete();

                foreach ($validated['items'] as $itemData) {
                    $qty = (float) $itemData['quantity'];
                    $price = (float) $itemData['unit_price'];
                    $discountRate = (float) ($itemData['discount_rate'] ?? 0);
                    $taxRate = (float) ($itemData['tax_rate'] ?? 0);

                    $calc = PriceQuotationItem::calculateLineTotals($qty, $price, $discountRate, $taxRate);

                    PriceQuotationItem::create([
                        'price_quotation_id' => $quotation->id,
                        'product_id' => $itemData['product_id'] ?? null,
                        'product_name' => $itemData['product_name'],
                        'unit_name' => $itemData['unit_name'] ?? 'قطعة',
                        'quantity' => $qty,
                        'unit_price' => $price,
                        'discount_rate' => $discountRate,
                        'discount_amount' => $calc['discount_amount'],
                        'tax_rate' => $taxRate,
                        'tax_amount' => $calc['tax_amount'],
                        'subtotal' => $calc['subtotal'],
                        'total_amount' => $calc['total_amount'],
                        'notes' => $itemData['notes'] ?? null,
                    ]);
                }

                $quotation->load('items');
                $quotation->recalculateTotals();
            }

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث عرض السعر بنجاح',
                'data' => $quotation->fresh(['items', 'customer']),
            ]);
        });
    }

    /**
     * Remove the specified price quotation.
     */
    public function destroy($id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $quotation = PriceQuotation::lockForUpdate()->findOrFail($id);

            if ($quotation->status === 'converted') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن حذف عرض سعر محول لفاتورة مبيعات',
                ], 422);
            }

            $quotation->delete();

            return response()->json([
                'success' => true,
                'message' => 'تم حذف عرض السعر بنجاح',
            ]);
        });
    }

    /**
     * One-click convert price quotation to sales invoice.
     */
    public function convert(Request $request, $id): JsonResponse
    {
        $quotation = PriceQuotation::with('items')->findOrFail($id);

        try {
            $cashierId = $request->user()?->id ?? null;
            $shiftId = $request->input('shift_id', null);

            $salesInvoice = $quotation->convertToSalesInvoice($cashierId, $shiftId);

            return response()->json([
                'success' => true,
                'message' => 'تم تحويل عرض السعر إلى فاتورة مبيعات بنجاح',
                'data' => [
                    'quotation_id' => $quotation->id,
                    'quote_number' => $quotation->quote_number,
                    'sales_invoice_id' => $salesInvoice->id,
                    'invoice_no' => $salesInvoice->invoice_no,
                    'total_net' => $salesInvoice->total_net,
                ],
            ]);
        } catch (Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Update quotation status (e.g. sent, accepted, rejected).
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:draft,sent,accepted,rejected',
        ]);

        return DB::transaction(function () use ($id, $validated) {
            $quotation = PriceQuotation::lockForUpdate()->findOrFail($id);

            if ($quotation->status === 'converted') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن تغيير حالة عرض سعر محول بالفعل',
                ], 422);
            }

            $updated = PriceQuotation::where('id', $quotation->id)
                ->where('status', '!=', 'converted')
                ->update(['status' => $validated['status'], 'updated_at' => now()]);

            if ($updated !== 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن تغيير حالة عرض سعر محول بالفعل',
                ], 422);
            }

            $quotation->refresh();

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث حالة عرض السعر بنجاح',
                'data' => $quotation,
            ]);
        });
    }
}

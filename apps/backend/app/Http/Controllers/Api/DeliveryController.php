<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChartOfAccount;
use App\Models\CourierSettlement;
use App\Models\DeliveryAgent;
use App\Models\DeliveryOrder;
use App\Models\Employee;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Services\AccountingService;
use App\Services\TreasuryService;
use App\Support\CurrencyHelper;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeliveryController extends Controller
{
    protected TreasuryService $treasuryService;
    protected AccountingService $accountingService;

    public function __construct(TreasuryService $treasuryService, AccountingService $accountingService)
    {
        $this->treasuryService = $treasuryService;
        $this->accountingService = $accountingService;
    }

    // ==========================================
    // 1. DELIVERY AGENTS MANAGEMENT
    // ==========================================

    /**
     * List all delivery agents with search and status filters.
     */
    public function agents(Request $request): JsonResponse
    {
        $query = DeliveryAgent::with(['employee:id,name,code,phone,job_title'])
            ->withCount(['activeOrders', 'orders'])
            ->latest('id');

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('vehicle_type')) {
            $query->where('vehicle_type', $request->vehicle_type);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('plate_number', 'like', "%{$search}%");
            });
        }

        $perPage = (int) $request->input('per_page', 25);
        $agents = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $agents,
        ]);
    }

    /**
     * Create a new delivery agent.
     */
    public function storeAgent(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'phone' => 'required|string|max:50',
            'vehicle_type' => 'required|string|in:motorcycle,car,bicycle,van',
            'plate_number' => 'nullable|string|max:50',
            'employee_id' => 'nullable|exists:employees,id',
            'commission_rate' => 'nullable|numeric|min:0',
            'status' => 'nullable|string|in:available,on_delivery,busy,offline',
            'notes' => 'nullable|string',
        ]);

        $agent = DeliveryAgent::create([
            'name' => $validated['name'],
            'phone' => $validated['phone'],
            'vehicle_type' => $validated['vehicle_type'],
            'plate_number' => $validated['plate_number'] ?? null,
            'employee_id' => $validated['employee_id'] ?? null,
            'commission_rate' => $validated['commission_rate'] ?? 0.00,
            'status' => $validated['status'] ?? 'available',
            'current_cash_balance' => 0.00,
            'notes' => $validated['notes'] ?? null,
        ]);

        $agent->load('employee:id,name,code,phone');

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل مندوب التوصيل بنجاح',
            'data' => $agent,
        ], 201);
    }

    /**
     * Get single agent details with active orders and recent settlements.
     */
    public function showAgent(int $id): JsonResponse
    {
        $agent = DeliveryAgent::with([
            'employee:id,name,code,phone,job_title',
            'activeOrders.invoice:id,invoice_no,client_name,total_net',
            'settlements.safe:id,name_ar,name_en',
        ])
        ->withCount(['activeOrders', 'orders'])
        ->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $agent,
        ]);
    }

    /**
     * Update delivery agent details.
     */
    public function updateAgent(int $id, Request $request): JsonResponse
    {
        $agent = DeliveryAgent::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'phone' => 'sometimes|required|string|max:50',
            'vehicle_type' => 'sometimes|required|string|in:motorcycle,car,bicycle,van',
            'plate_number' => 'nullable|string|max:50',
            'employee_id' => 'nullable|exists:employees,id',
            'commission_rate' => 'nullable|numeric|min:0',
            'status' => 'sometimes|required|string|in:available,on_delivery,busy,offline',
            'notes' => 'nullable|string',
        ]);

        $agent->update($validated);
        $agent->load('employee:id,name,code,phone');

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات المندوب بنجاح',
            'data' => $agent,
        ]);
    }

    /**
     * Soft delete delivery agent.
     */
    public function destroyAgent(int $id): JsonResponse
    {
        $agent = DeliveryAgent::findOrFail($id);

        if ($agent->activeOrders()->count() > 0) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف المندوب نظراً لوجود طلبات قيد التوصيل مسندة إليه حالياً',
            ], 422);
        }

        if ((float) $agent->current_cash_balance > 0) {
            $sym = \App\Support\CurrencyHelper::symbol($agent->tenant_id);
            return response()->json([
                'success' => false,
                'message' => "لا يمكن حذف المندوب لوجود عهدة نقدية غير مسواة بقيمة {$agent->current_cash_balance} {$sym}",
            ], 422);
        }

        $agent->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف مندوب التوصيل بنجاح',
        ]);
    }

    // ==========================================
    // 2. ORDER DISPATCH & ASSIGNMENT
    // ==========================================

    /**
     * List delivery orders with pagination and filters.
     */
    public function orders(Request $request): JsonResponse
    {
        $query = DeliveryOrder::with([
            'agent:id,name,phone,vehicle_type,status',
            'invoice:id,invoice_no,client_name,client_phone,total_net,paid_amount,remaining_amount',
            'creator:id,name',
        ])->latest('id');

        if ($request->filled('status')) {
            $statuses = is_array($request->status) ? $request->status : explode(',', $request->status);
            $query->whereIn('status', $statuses);
        }

        if ($request->filled('delivery_agent_id')) {
            $query->where('delivery_agent_id', $request->delivery_agent_id);
        }

        if ($request->filled('date')) {
            $query->whereDate('created_at', $request->date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('delivery_order_number', 'like', "%{$search}%")
                  ->orWhere('customer_name', 'like', "%{$search}%")
                  ->orWhere('customer_phone', 'like', "%{$search}%")
                  ->orWhereHas('invoice', function ($iq) use ($search) {
                      $iq->where('invoice_no', 'like', "%{$search}%");
                  });
            });
        }

        $perPage = (int) $request->input('per_page', 25);
        $orders = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $orders,
        ]);
    }

    /**
     * Create delivery order from sales invoice.
     */
    public function storeOrder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'invoice_id' => 'required|exists:sales_invoices,id',
            'delivery_agent_id' => 'nullable|exists:delivery_agents,id',
            'customer_name' => 'nullable|string|max:150',
            'customer_phone' => 'nullable|string|max:50',
            'customer_address' => 'nullable|string',
            'latitude' => 'nullable|numeric|between:-90,90',
            'longitude' => 'nullable|numeric|between:-180,180',
            'delivery_fee' => 'nullable|numeric|min:0',
            'order_amount' => 'nullable|numeric|min:0',
            'total_to_collect' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        $invoice = SalesInvoice::findOrFail($validated['invoice_id']);

        // Check if order already exists for this invoice
        $existingOrder = DeliveryOrder::where('invoice_id', $invoice->id)->first();
        if ($existingOrder) {
            return response()->json([
                'success' => false,
                'message' => 'تم إنشاء أمر توصيل لهذه الفاتورة مسبقاً برقم: ' . $existingOrder->delivery_order_number,
                'data' => $existingOrder,
            ], 422);
        }

        $count = (int)DeliveryOrder::max('id') + 1;
        $orderNumber = 'DEL-' . date('Ymd') . '-' . str_pad((string)$count, 4, '0', STR_PAD_LEFT);

        $orderAmount = isset($validated['order_amount']) 
            ? round((float) $validated['order_amount'], 2) 
            : round((float) $invoice->total_net, 2);

        $deliveryFee = isset($validated['delivery_fee']) 
            ? round((float) $validated['delivery_fee'], 2) 
            : round((float) ($invoice->delivery_fee ?? 0.00), 2);

        $totalToCollect = isset($validated['total_to_collect'])
            ? round((float) $validated['total_to_collect'], 2)
            : round($orderAmount + $deliveryFee, 2);

        $agentId = $validated['delivery_agent_id'] ?? null;
        $status = $agentId ? 'dispatched' : 'pending';

        return DB::transaction(function () use (
            $validated, $invoice, $orderNumber, $orderAmount, $deliveryFee, $totalToCollect, $agentId, $status
        ) {
            $order = DeliveryOrder::create([
                'delivery_order_number' => $orderNumber,
                'invoice_id' => $invoice->id,
                'delivery_agent_id' => $agentId,
                'customer_name' => $validated['customer_name'] ?? $invoice->client_name,
                'customer_phone' => $validated['customer_phone'] ?? $invoice->client_phone,
                'customer_address' => $validated['customer_address'] ?? null,
                'latitude' => $validated['latitude'] ?? null,
                'longitude' => $validated['longitude'] ?? null,
                'order_amount' => $orderAmount,
                'delivery_fee' => $deliveryFee,
                'total_to_collect' => $totalToCollect,
                'cod_collected' => 0.00,
                'status' => $status,
                'dispatched_at' => $agentId ? now() : null,
                'notes' => $validated['notes'] ?? null,
                'created_by' => auth()->id(),
            ]);

            if ($agentId) {
                $agent = DeliveryAgent::find($agentId);
                if ($agent && $agent->status === 'available') {
                    $agent->status = 'on_delivery';
                    $agent->save();
                }
            }

            $order->load(['agent', 'invoice']);

            DB::afterCommit(static function () use ($order): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('new_delivery_order', [
                        'tenant_id' => $order->tenant_id ? (int) $order->tenant_id : null,
                        'vars' => [
                            'client_name' => (string) ($order->customer_name ?? 'عميلنا العزيز'),
                            'order_no' => (string) ($order->delivery_order_number ?? $order->id),
                            'amount' => number_format((float) ($order->total_to_collect ?? $order->order_amount ?? 0), 2),
                            'status' => 'طلب جديد',
                        ],
                        'href' => '/admin/delivery',
                        'dedupe_key' => "delivery_new:{$order->id}",
                        'whatsapp_phone' => $order->customer_phone ?? null,
                        'whatsapp_name' => $order->customer_name ?? null,
                    ]);
                } catch (\Throwable) {
                    // Never fail delivery creation due to notification errors.
                }
            });

            return response()->json([
                'success' => true,
                'message' => 'تم إنشاء أمر التوصيل بنجاح',
                'data' => $order,
            ], 201);
        });
    }

    /**
     * Show single delivery order.
     */
    public function showOrder(int $id): JsonResponse
    {
        $order = DeliveryOrder::with([
            'agent:id,name,phone,vehicle_type,plate_number,status,current_cash_balance',
            'invoice.items',
            'creator:id,name',
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $order,
        ]);
    }

    /**
     * Update delivery order fields.
     */
    public function updateOrder(int $id, Request $request): JsonResponse
    {
        $order = DeliveryOrder::findOrFail($id);

        $validated = $request->validate([
            'customer_name' => 'nullable|string|max:150',
            'customer_phone' => 'nullable|string|max:50',
            'customer_address' => 'nullable|string',
            'latitude' => 'nullable|numeric|between:-90,90',
            'longitude' => 'nullable|numeric|between:-180,180',
            'delivery_fee' => 'nullable|numeric|min:0',
            'order_amount' => 'nullable|numeric|min:0',
            'total_to_collect' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        $order->update($validated);
        $order->load(['agent', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات أمر التوصيل بنجاح',
            'data' => $order,
        ]);
    }

    /**
     * Assign or reassign order to delivery agent (Dispatch).
     */
    public function assignOrder(int $id, Request $request): JsonResponse
    {
        $validated = $request->validate([
            'delivery_agent_id' => 'required|exists:delivery_agents,id',
        ]);

        $order = DeliveryOrder::findOrFail($id);

        if (in_array($order->status, ['delivered', 'cancelled'])) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن إعادة تعيين طلب مكتمل أو ملغى',
            ], 422);
        }

        $agent = DeliveryAgent::findOrFail($validated['delivery_agent_id']);

        DB::transaction(function () use ($order, $agent) {
            $previousAgentId = $order->delivery_agent_id;

            $order->delivery_agent_id = $agent->id;
            $order->status = 'dispatched';
            $order->dispatched_at = now();
            $order->save();

            // Set new agent status to on_delivery
            $agent->status = 'on_delivery';
            $agent->save();

            // If previously assigned to another agent, check if old agent still has active orders
            if ($previousAgentId && $previousAgentId !== $agent->id) {
                $prevAgent = DeliveryAgent::find($previousAgentId);
                if ($prevAgent && $prevAgent->activeOrders()->count() === 0) {
                    $prevAgent->status = 'available';
                    $prevAgent->save();
                }
            }
        });

        $order->load(['agent', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => "تم توجيه الطلب إلى المندوب ({$agent->name}) بنجاح",
            'data' => $order,
        ]);
    }

    /**
     * Update order delivery status (dispatched, in_transit, delivered, failed, returned, cancelled).
     */
    public function updateOrderStatus(int $id, Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|string|in:dispatched,in_transit,delivered,failed,returned,cancelled',
            'cod_collected' => 'nullable|numeric|min:0',
            'failure_reason' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $order = DeliveryOrder::findOrFail($id);
        $newStatus = $validated['status'];

        if ($order->status === 'delivered') {
            return response()->json([
                'success' => false,
                'message' => 'هذا الطلب تم تسليمه مسبقاً ولا يمكن تعديل حالته أو إعادة تحصيل مبلغه',
            ], 422);
        }

        if (in_array($newStatus, ['in_transit', 'delivered']) && !$order->delivery_agent_id) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن تحويل حالة الطلب إلى جارِ التوصيل أو تم التسليم دون تعيين مندوب توصيل',
            ], 422);
        }

        return DB::transaction(function () use ($order, $newStatus, $validated, $request) {
            $order = DeliveryOrder::where('id', $order->id)->lockForUpdate()->firstOrFail();
            $agent = $order->delivery_agent_id
                ? DeliveryAgent::where('id', $order->delivery_agent_id)->lockForUpdate()->first()
                : null;
            $previousStatus = $order->status;

            if ($previousStatus === 'delivered') {
                return response()->json([
                    'success' => false,
                    'message' => 'هذا الطلب تم تسليمه مسبقاً ولا يمكن تعديل حالته أو إعادة تحصيل مبلغه',
                ], 422);
            }

            $order->status = $newStatus;

            if ($newStatus === 'in_transit') {
                if ($agent) {
                    $agent->status = 'on_delivery';
                    $agent->save();
                }
            } elseif ($newStatus === 'delivered') {
                $expectedCod = round((float) $order->total_to_collect, 2);
                $codCollected = $request->has('cod_collected')
                    ? round((float) $validated['cod_collected'], 2)
                    : $expectedCod;

                if ($expectedCod > 0 && abs($codCollected - $expectedCod) > 0.01) {
                    return response()->json([
                        'success' => false,
                        'message' => 'المبلغ المحصّل عند الاستلام (COD) لا يطابق المبلغ المطلوب للطلب',
                    ], 422);
                }

                $order->delivered_at = now();
                $order->cod_collected = $codCollected;

                // Credit agent's cash custody balance
                if ($agent && $codCollected > 0) {
                    $agent->current_cash_balance = round((float)$agent->current_cash_balance + $codCollected, 2);
                    $agent->save();
                }

                // Check remaining active orders for agent
                if ($agent) {
                    $remainingActive = DeliveryOrder::where('delivery_agent_id', $agent->id)
                        ->whereIn('status', ['dispatched', 'in_transit'])
                        ->where('id', '!=', $order->id)
                        ->count();

                    if ($remainingActive === 0) {
                        $agent->status = 'available';
                        $agent->save();
                    }
                }
            } elseif (in_array($newStatus, ['failed', 'returned', 'cancelled'])) {
                if ($request->filled('failure_reason')) {
                    $order->failure_reason = $validated['failure_reason'];
                }
                if ($newStatus === 'returned') {
                    $order->returned_at = now();
                }

                // Check remaining active orders for agent
                if ($agent) {
                    $remainingActive = DeliveryOrder::where('delivery_agent_id', $agent->id)
                        ->whereIn('status', ['dispatched', 'in_transit'])
                        ->where('id', '!=', $order->id)
                        ->count();

                    if ($remainingActive === 0) {
                        $agent->status = 'available';
                        $agent->save();
                    }
                }
            }

            if ($request->filled('notes')) {
                $order->notes = $validated['notes'];
            }

            $order->save();
            $order->load(['agent', 'invoice']);

            DB::afterCommit(static function () use ($order): void {
                try {
                    app(\App\Services\WhatsApp\WhatsAppAutomationService::class)->sendOrderStatusUpdate($order);
                } catch (\Throwable) {
                    // Never fail delivery status update due to WhatsApp notification errors.
                }
                try {
                    $rawStatus = strtolower((string) ($order->status ?? ''));
                    $statusLabels = [
                        'pending' => 'بانتظار التجهيز',
                        'assigned' => 'تم تعيين مندوب',
                        'ready' => 'جاهز للتسليم',
                        'dispatched' => 'خرج مع المندوب',
                        'in_transit' => 'في الطريق إليك',
                        'delivered' => 'تم التسليم بنجاح',
                        'failed' => 'تعذّر التسليم',
                        'cancelled' => 'ملغي',
                    ];
                    $eventCode = match ($rawStatus) {
                        'dispatched', 'in_transit' => 'order_out_for_delivery',
                        'delivered' => 'order_delivered',
                        'failed' => 'failed_deliveries',
                        default => 'order_status_updated',
                    };
                    $orderNo = (string) ($order->delivery_order_number ?? $order->id);
                    app(\App\Services\NotificationDispatcher::class)->emit($eventCode, [
                        'tenant_id' => $order->tenant_id ? (int) $order->tenant_id : null,
                        'vars' => [
                            'client_name' => (string) ($order->customer_name ?? 'عميلنا العزيز'),
                            'order_no' => $orderNo,
                            'invoice_no' => $orderNo,
                            'amount' => number_format((float) ($order->total_to_collect ?? $order->order_amount ?? 0), 2),
                            'status' => $statusLabels[$rawStatus] ?? ($order->status ?? ''),
                            'count' => '1',
                        ],
                        'href' => '/admin/delivery',
                        'dedupe_key' => "delivery_status:{$order->id}:{$rawStatus}",
                        'force_channels' => ['whatsapp' => false],
                    ]);
                } catch (\Throwable) {
                    // Never fail delivery status update due to notification errors.
                }
            });

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث حالة أمر التوصيل بنجاح',
                'data' => $order,
            ]);
        });
    }

    /**
     * Get available sales invoices that don't have a delivery order yet.
     */
    public function availableInvoices(Request $request): JsonResponse
    {
        $existingInvoiceIds = DeliveryOrder::pluck('invoice_id')->toArray();

        $query = SalesInvoice::whereNotIn('id', $existingInvoiceIds)
            ->where('status', '!=', 'voided')
            ->latest('id');

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('invoice_no', 'like', "%{$search}%")
                  ->orWhere('client_name', 'like', "%{$search}%")
                  ->orWhere('client_phone', 'like', "%{$search}%");
            });
        }

        $invoices = $query->limit(30)->get([
            'id', 'invoice_no', 'client_name', 'client_phone', 'total_net', 'delivery_fee', 'created_at'
        ]);

        return response()->json([
            'success' => true,
            'data' => $invoices,
        ]);
    }

    // ==========================================
    // 3. CASH COLLECTION & SAFE RECONCILIATION
    // ==========================================

    /**
     * List courier cash settlements.
     */
    public function settlements(Request $request): JsonResponse
    {
        $query = CourierSettlement::with([
            'agent:id,name,phone,vehicle_type,current_cash_balance',
            'safe:id,name_ar,name_en,current_balance',
            'receivedBy:id,name',
        ])->latest('id');

        if ($request->filled('delivery_agent_id')) {
            $query->where('delivery_agent_id', $request->delivery_agent_id);
        }

        if ($request->filled('safe_id')) {
            $query->where('safe_id', $request->safe_id);
        }

        if ($request->filled('date')) {
            $query->whereDate('settlement_date', $request->date);
        }

        $perPage = (int) $request->input('per_page', 25);
        $settlements = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $settlements,
        ]);
    }

    /**
     * Settle cash collected by courier and credit the cash safe.
     */
    public function settleCash(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'delivery_agent_id' => 'required|exists:delivery_agents,id',
            'safe_id' => 'required|exists:safes,id',
            'amount' => 'required|numeric|min:0.01',
            'settlement_date' => 'nullable|date',
            'notes' => 'nullable|string',
        ]);

        $amount = round((float) $validated['amount'], 2);

        return DB::transaction(function () use ($validated, $amount, $request) {
            // 1. Lock delivery agent for update
            $agent = DeliveryAgent::where('id', $validated['delivery_agent_id'])->lockForUpdate()->firstOrFail();
            $safe = Safe::where('id', $validated['safe_id'])->lockForUpdate()->firstOrFail();

            $agentBalanceBefore = (float) $agent->current_cash_balance;
            $currencySymbol = CurrencyHelper::symbol($safe->currency_code ?: $agent->tenant_id);

            if ($amount > $agentBalanceBefore) {
                return response()->json([
                    'success' => false,
                    'message' => "مبلغ التسوية ({$amount} {$currencySymbol}) أكبر من رصيد عهدة المندوب الحالية ({$agentBalanceBefore} {$currencySymbol})",
                ], 422);
            }

            $agentBalanceAfter = round($agentBalanceBefore - $amount, 2);
            $safeBalanceBefore = (float) $safe->current_balance;

            // Generate settlement number
            $count = (int)CourierSettlement::max('id') + 1;
            $settlementNumber = 'STL-' . date('Ymd') . '-' . str_pad((string)$count, 4, '0', STR_PAD_LEFT);
            $userId = auth()->id();

            // 2. Safe transaction via TreasuryService: 'debit' = وارد للخزينة
            $safeTx = $this->treasuryService->recordTransaction(
                safeId: $safe->id,
                type: 'debit', // وارد إلى الخزينة
                transactionType: 'courier_settlement',
                amount: $amount,
                description: "توريد نقدية تحصيل دليفري من المندوب: {$agent->name} (تسوية رقم: {$settlementNumber})",
                meta: [
                    'entity_type' => 'DeliveryAgent',
                    'entity_id' => $agent->id,
                    'entity_name' => $agent->name,
                    'source_document_type' => 'CourierSettlement',
                    'source_document_number' => $settlementNumber,
                    'created_by' => $userId,
                ]
            );

            $safeBalanceAfter = (float) $safeTx->balance_after;

            // 3. Deduct agent cash balance
            $agent->current_cash_balance = $agentBalanceAfter;
            $agent->save();

            // 4. Create CourierSettlement record
            $settlement = CourierSettlement::create([
                'settlement_number' => $settlementNumber,
                'delivery_agent_id' => $agent->id,
                'safe_id' => $safe->id,
                'amount' => $amount,
                'agent_balance_before' => $agentBalanceBefore,
                'agent_balance_after' => $agentBalanceAfter,
                'safe_balance_before' => $safeBalanceBefore,
                'safe_balance_after' => $safeBalanceAfter,
                'settlement_date' => $validated['settlement_date'] ?? now()->toDateString(),
                'notes' => $validated['notes'] ?? null,
                'received_by' => $userId,
            ]);

            // 5. Post double-entry journal entry in general ledger
            $this->postSettlementJournalEntry($settlement, $safe, $agent, $userId);

            $settlement->load(['agent', 'safe', 'receivedBy']);
            $safeName = $safe->name_ar ?? $safe->name ?? 'الخزينة';

            return response()->json([
                'success' => true,
                'message' => "تم استلام وتوريد مبلغ ({$amount} {$currencySymbol}) من المندوب ({$agent->name}) إلى خزينة ({$safeName}) بنجاح",
                'data' => $settlement,
            ], 201);
        });
    }

    /**
     * Post balanced double entry: Debit Safe Cash (1111), Credit Courier Custody (1145)
     */
    protected function postSettlementJournalEntry(CourierSettlement $settlement, Safe $safe, DeliveryAgent $agent, ?int $userId): void
    {
        try {
            // Find or create Courier Custody account (Asset - Debit nature)
            $courierAccount = ChartOfAccount::firstOrCreate(
                ['code' => '1145'],
                [
                    'name_ar' => 'عهد مناديب وسائقي التوصيل (Courier Custody)',
                    'name_en' => 'Courier Cash Custody & Receivables',
                    'type' => 'asset',
                    'nature' => 'debit',
                    'level' => 3,
                    'is_leaf' => true,
                    'is_system' => true,
                    'current_balance' => 0.00,
                    'is_active' => true,
                ]
            );

            // Safe Cash Account (1111)
            $safeAccount = ChartOfAccount::where('code', '1111')->first()
                ?? ChartOfAccount::where('type', 'asset')->where('is_leaf', true)->first();

            if ($courierAccount && $safeAccount) {
                $this->accountingService->postEntry([
                    'entry_date' => $settlement->settlement_date->toDateString(),
                    'type' => 'automated',
                    'source_document_type' => 'CourierSettlement',
                    'source_document_id' => $settlement->id,
                    'source_document_number' => $settlement->settlement_number,
                    'notes' => "قيد توريد نقدية تحصيل دليفري من المندوب {$agent->name} - سند رقم {$settlement->settlement_number}",
                    'lines' => [
                        [
                            'account_id' => $safeAccount->id,
                            'debit' => (float) $settlement->amount,
                            'credit' => 0.00,
                            'description' => "توريد نقدية إلى خزينة {$safe->name}",
                        ],
                        [
                            'account_id' => $courierAccount->id,
                            'debit' => 0.00,
                            'credit' => (float) $settlement->amount,
                            'description' => "تسوية عهدة المندوب {$agent->name}",
                        ],
                    ]
                ], $userId);
            }
        } catch (Exception $e) {
            // Continue gracefully if accounting service fails in local or test environment
        }
    }

    // ==========================================
    // 4. DRIVER MOBILE VIEW
    // ==========================================

    /**
     * Get active orders for mobile courier view.
     */
    public function driverOrders(Request $request): JsonResponse
    {
        $user = auth()->user();
        if (! $user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $employee = Employee::where('user_id', $user->id)->first();
        $agent = $employee ? DeliveryAgent::where('employee_id', $employee->id)->first() : null;

        if (! $agent) {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد حساب مندوب توصيل مرتبط بهذا المستخدم',
            ], 403);
        }

        $agentId = $agent->id;

        $orders = DeliveryOrder::with(['invoice.items'])
            ->where('delivery_agent_id', $agentId)
            ->whereIn('status', ['dispatched', 'in_transit', 'delivered'])
            ->whereDate('created_at', '>=', now()->subDays(2)->toDateString())
            ->orderByRaw("CASE 
                WHEN status = 'in_transit' THEN 1 
                WHEN status = 'dispatched' THEN 2 
                WHEN status = 'delivered' THEN 3 
                ELSE 4 END")
            ->latest('id')
            ->get();

        return response()->json([
            'success' => true,
            'agent' => $agent,
            'orders' => $orders,
        ]);
    }

    /**
     * 1-Click status update from driver view.
     */
    public function driverUpdateStatus(int $id, Request $request): JsonResponse
    {
        $user = auth()->user();
        if (! $user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $employee = Employee::where('user_id', $user->id)->first();
        $agent = $employee ? DeliveryAgent::where('employee_id', $employee->id)->first() : null;

        if (! $agent) {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد حساب مندوب توصيل مرتبط بهذا المستخدم',
            ], 403);
        }

        $order = DeliveryOrder::findOrFail($id);
        if ((int) $order->delivery_agent_id !== (int) $agent->id) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح لك بتعديل حالة طلب غير مُسند إليك',
            ], 403);
        }

        return $this->updateOrderStatus($id, $request);
    }

    // ==========================================
    // 5. STATS & OVERVIEW METRICS
    // ==========================================

    /**
     * Get delivery operations summary metrics.
     */
    public function stats(): JsonResponse
    {
        $today = now()->toDateString();

        $stats = [
            'total_agents' => DeliveryAgent::count(),
            'available_agents' => DeliveryAgent::where('status', 'available')->count(),
            'on_delivery_agents' => DeliveryAgent::where('status', 'on_delivery')->count(),
            'busy_agents' => DeliveryAgent::where('status', 'busy')->count(),
            'offline_agents' => DeliveryAgent::where('status', 'offline')->count(),

            'pending_orders' => DeliveryOrder::where('status', 'pending')->count(),
            'dispatched_orders' => DeliveryOrder::where('status', 'dispatched')->count(),
            'in_transit_orders' => DeliveryOrder::where('status', 'in_transit')->count(),
            'delivered_today' => DeliveryOrder::where('status', 'delivered')->whereDate('delivered_at', $today)->count(),
            'failed_today' => DeliveryOrder::whereIn('status', ['failed', 'returned'])->whereDate('updated_at', $today)->count(),

            'total_cash_in_custody' => (float) DeliveryAgent::sum('current_cash_balance'),
            'total_settled_today' => (float) CourierSettlement::whereDate('settlement_date', $today)->sum('amount'),
            'total_delivery_fees_today' => (float) DeliveryOrder::where('status', 'delivered')->whereDate('delivered_at', $today)->sum('delivery_fee'),
        ];

        return response()->json([
            'success' => true,
            'data' => $stats,
        ]);
    }
}

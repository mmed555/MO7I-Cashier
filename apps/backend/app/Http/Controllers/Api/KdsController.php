<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\KitchenOrder;
use App\Models\KitchenOrderItem;
use App\Models\SalesInvoice;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class KdsController extends Controller
{
    /**
     * List kitchen orders with active/status filters, stations, and time analysis.
     */
    public function index(Request $request): JsonResponse
    {
        $query = KitchenOrder::with(['items.product', 'invoice'])
            ->orderByRaw("CASE WHEN priority = 'urgent' THEN 0 WHEN priority = 'vip' THEN 1 ELSE 2 END")
            ->orderBy('created_at', 'asc');

        // Status filter: defaults to active queue (pending, preparing, ready)
        if ($request->filled('status')) {
            $status = $request->get('status');
            if ($status === 'active') {
                $query->whereIn('status', ['pending', 'preparing', 'ready']);
            } elseif ($status === 'completed') {
                $query->whereIn('status', ['served', 'cancelled'])
                    ->orderBy('updated_at', 'desc');
            } else {
                $query->where('status', $status);
            }
        } else {
            $query->whereIn('status', ['pending', 'preparing', 'ready']);
        }

        // Station filter
        if ($request->filled('station') && $request->get('station') !== 'all') {
            $station = $request->get('station');
            $query->where(function ($q) use ($station) {
                $q->where('station', $station)
                  ->orWhereHas('items', function ($itemQuery) use ($station) {
                      $itemQuery->where('station', $station);
                  });
            });
        }

        // Order type filter (dine_in, takeaway, delivery)
        if ($request->filled('order_type') && $request->get('order_type') !== 'all') {
            $query->where('order_type', $request->get('order_type'));
        }

        // Search by order_number or table_number
        if ($request->filled('search')) {
            $search = $request->get('search');
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                  ->orWhere('table_number', 'like', "%{$search}%")
                  ->orWhere('waiter_name', 'like', "%{$search}%");
            });
        }

        $orders = $query->get();

        return response()->json([
            'success' => true,
            'data' => $orders,
            'count' => $orders->count(),
            'server_time' => Carbon::now()->toIso8601String(),
        ]);
    }

    /**
     * Stream live KDS updates via Server-Sent Events (SSE).
     */
    public function stream(Request $request): StreamedResponse
    {
        $response = new StreamedResponse(function () use ($request) {
            // Disable output buffering
            if (ob_get_level()) {
                ob_end_clean();
            }

            $station = $request->get('station', 'all');

            // Send initial connected event
            echo "event: connected\n";
            echo "data: " . json_encode(['connected_at' => Carbon::now()->toIso8601String()]) . "\n\n";
            flush();

            // Fetch current active orders snapshot
            $query = KitchenOrder::with(['items.product'])
                ->whereIn('status', ['pending', 'preparing', 'ready'])
                ->orderByRaw("CASE WHEN priority = 'urgent' THEN 0 WHEN priority = 'vip' THEN 1 ELSE 2 END")
                ->orderBy('created_at', 'asc');

            if ($station !== 'all') {
                $query->where(function ($q) use ($station) {
                    $q->where('station', $station)
                      ->orWhereHas('items', function ($itemQ) use ($station) {
                          $itemQ->where('station', $station);
                      });
                });
            }

            $orders = $query->get();

            echo "event: initial_snapshot\n";
            echo "data: " . json_encode($orders) . "\n\n";
            flush();

            // Send heartbeat ping
            echo "event: ping\n";
            echo "data: " . json_encode(['time' => Carbon::now()->toIso8601String()]) . "\n\n";
            flush();
        });

        $response->headers->set('Content-Type', 'text/event-stream');
        $response->headers->set('Cache-Control', 'no-cache');
        $response->headers->set('Connection', 'keep-alive');
        $response->headers->set('X-Accel-Buffering', 'no');

        return $response;
    }

    /**
     * Create a kitchen order (standalone or from a POS invoice).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_number' => 'nullable|string|max:50',
            'invoice_id' => 'nullable|exists:sales_invoices,id',
            'order_type' => 'nullable|in:dine_in,takeaway,delivery',
            'table_number' => 'nullable|string|max:20',
            'guest_count' => 'nullable|integer|min:1',
            'waiter_name' => 'nullable|string|max:100',
            'cashier_name' => 'nullable|string|max:100',
            'priority' => 'nullable|in:normal,urgent,vip',
            'station' => 'nullable|string|max:50',
            'target_prep_minutes' => 'nullable|integer|min:1',
            'notes' => 'nullable|string',
            'items' => 'nullable|array',
            'items.*.product_id' => 'nullable|exists:products,id',
            'items.*.item_name' => 'required|string|max:255',
            'items.*.quantity' => 'required|numeric|min:0.1',
            'items.*.station' => 'nullable|string|max:50',
            'items.*.modifiers' => 'nullable|array',
            'items.*.notes' => 'nullable|string',
        ]);

        $orderNumber = $validated['order_number'] ?? ('KDS-' . strtoupper(uniqid()));
        $orderType = $validated['order_type'] ?? 'dine_in';
        $itemsData = $validated['items'] ?? [];

        // If invoice_id provided and items array empty, pull items from the SalesInvoice
        if (!empty($validated['invoice_id']) && empty($itemsData)) {
            $invoice = SalesInvoice::with('items')->find($validated['invoice_id']);
            if ($invoice) {
                $orderNumber = 'KDS-' . $invoice->invoice_no;
                $orderType = $invoice->invoice_type === 'delivery' ? 'delivery' : 'dine_in';
                foreach ($invoice->items as $invItem) {
                    $itemsData[] = [
                        'product_id' => $invItem->product_id,
                        'item_name' => $invItem->product_name,
                        'quantity' => $invItem->quantity,
                        'station' => 'kitchen',
                        'modifiers' => [],
                        'notes' => null,
                    ];
                }
            }
        }

        $order = KitchenOrder::create([
            'order_number' => $orderNumber,
            'invoice_id' => $validated['invoice_id'] ?? null,
            'order_type' => $orderType,
            'table_number' => $validated['table_number'] ?? null,
            'guest_count' => $validated['guest_count'] ?? 1,
            'waiter_name' => $validated['waiter_name'] ?? null,
            'cashier_name' => $validated['cashier_name'] ?? auth()->user()?->name ?? 'الكاشير',
            'status' => 'pending',
            'priority' => $validated['priority'] ?? 'normal',
            'station' => $validated['station'] ?? 'kitchen',
            'target_prep_minutes' => $validated['target_prep_minutes'] ?? 15,
            'notes' => $validated['notes'] ?? null,
        ]);

        foreach ($itemsData as $item) {
            $order->items()->create([
                'product_id' => $item['product_id'] ?? null,
                'item_name' => $item['item_name'],
                'quantity' => $item['quantity'],
                'station' => $item['station'] ?? $order->station,
                'modifiers' => $item['modifiers'] ?? null,
                'notes' => $item['notes'] ?? null,
                'status' => 'pending',
            ]);
        }

        $order->load(['items.product', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء طلب المطبخ بنجاح وإرساله للشاشة المباشرة',
            'data' => $order,
        ], 201);
    }

    /**
     * Show a single kitchen order.
     */
    public function show($id): JsonResponse
    {
        $order = KitchenOrder::with(['items.product', 'invoice'])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $order,
        ]);
    }

    /**
     * Update order stage status (pending -> preparing -> ready -> served -> cancelled).
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,preparing,ready,served,cancelled',
        ]);

        $order = KitchenOrder::with('items')->findOrFail($id);
        $newStatus = $validated['status'];
        $order->status = $newStatus;

        if ($newStatus === 'preparing' && !$order->started_at) {
            $order->started_at = Carbon::now();
        } elseif ($newStatus === 'ready') {
            if (!$order->started_at) {
                $order->started_at = Carbon::now();
            }
            $order->ready_at = Carbon::now();
            // Mark all active items as ready
            $order->items()->where('status', '!=', 'cancelled')->update([
                'status' => 'ready',
                'ready_at' => Carbon::now(),
            ]);
        } elseif ($newStatus === 'served') {
            if (!$order->ready_at) {
                $order->ready_at = Carbon::now();
            }
            $order->served_at = Carbon::now();
        }

        $order->save();
        $order->load(['items.product', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => "تم تحديث حالة الطلب إلى {$newStatus}",
            'data' => $order,
        ]);
    }

    /**
     * Bump order to next pipeline stage:
     * pending -> preparing -> ready -> served
     */
    public function bump(Request $request, $id): JsonResponse
    {
        $order = KitchenOrder::with('items')->findOrFail($id);

        $nextStage = match ($order->status) {
            'pending' => 'preparing',
            'preparing' => 'ready',
            'ready' => 'served',
            default => null,
        };

        if (!$nextStage) {
            return response()->json([
                'success' => false,
                'message' => 'الطلب مكتمل بالفعل أو ملغي ولا يمكن تقديمه لمرحلة أخرى',
            ], 422);
        }

        $order->status = $nextStage;

        if ($nextStage === 'preparing' && !$order->started_at) {
            $order->started_at = Carbon::now();
        } elseif ($nextStage === 'ready') {
            if (!$order->started_at) {
                $order->started_at = Carbon::now();
            }
            $order->ready_at = Carbon::now();
            $order->items()->where('status', '!=', 'cancelled')->update([
                'status' => 'ready',
                'ready_at' => Carbon::now(),
            ]);
        } elseif ($nextStage === 'served') {
            $order->served_at = Carbon::now();
        }

        $order->save();
        $order->load(['items.product', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => "تم ترقية حالة الطلب إلى {$nextStage}",
            'data' => $order,
        ]);
    }

    /**
     * Recall order back to previous pipeline stage:
     * served -> ready, or ready -> preparing
     */
    public function recall(Request $request, $id): JsonResponse
    {
        $order = KitchenOrder::with('items')->findOrFail($id);

        $prevStage = match ($order->status) {
            'served' => 'ready',
            'ready' => 'preparing',
            default => null,
        };

        if (!$prevStage) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن استرجاع هذا الطلب للمرحلة السابقة',
            ], 422);
        }

        $order->status = $prevStage;
        if ($prevStage === 'ready') {
            $order->served_at = null;
        } elseif ($prevStage === 'preparing') {
            $order->ready_at = null;
        }

        $order->save();
        $order->load(['items.product', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => "تم استرجاع الطلب إلى مرحلة {$prevStage}",
            'data' => $order,
        ]);
    }

    /**
     * Toggle/update individual item status (e.g. strike-through on touch).
     */
    public function updateItemStatus(Request $request, $itemId): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,preparing,ready,cancelled',
        ]);

        $item = KitchenOrderItem::findOrFail($itemId);
        $item->status = $validated['status'];
        if ($validated['status'] === 'ready') {
            $item->ready_at = Carbon::now();
        } else {
            $item->ready_at = null;
        }
        $item->save();

        // Check if all non-cancelled items in order are ready
        $order = KitchenOrder::with('items')->findOrFail($item->kitchen_order_id);
        $allItems = $order->items;
        $nonCancelled = $allItems->where('status', '!=', 'cancelled');
        $allReady = $nonCancelled->count() > 0 && $nonCancelled->every(fn($i) => $i->status === 'ready');

        if ($allReady && $order->status !== 'ready' && $order->status !== 'served') {
            $order->status = 'ready';
            $order->ready_at = Carbon::now();
            $order->save();
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث حالة الصنف',
            'data' => $item,
            'order_status' => $order->fresh()->status,
        ]);
    }

    /**
     * KDS summary statistics:
     * active count, delayed count, average prep time, stages breakdown.
     */
    public function stats(Request $request): JsonResponse
    {
        $activeOrders = KitchenOrder::whereIn('status', ['pending', 'preparing', 'ready'])->get();

        $pendingCount = $activeOrders->where('status', 'pending')->count();
        $preparingCount = $activeOrders->where('status', 'preparing')->count();
        $readyCount = $activeOrders->where('status', 'ready')->count();
        $delayedCount = $activeOrders->filter(fn($o) => $o->wait_status === 'delayed')->count();

        // Calculate average prep time for served/ready orders today
        $todayOrders = KitchenOrder::whereDate('created_at', Carbon::today())
            ->whereNotNull('ready_at')
            ->get();

        $avgPrepMinutes = 0;
        if ($todayOrders->count() > 0) {
            $totalMinutes = $todayOrders->sum(function ($order) {
                return $order->created_at->diffInMinutes($order->ready_at);
            });
            $avgPrepMinutes = round($totalMinutes / $todayOrders->count(), 1);
        }

        $completedTodayCount = KitchenOrder::whereDate('created_at', Carbon::today())
            ->where('status', 'served')
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'active_orders_count' => $activeOrders->count(),
                'pending_count' => $pendingCount,
                'preparing_count' => $preparingCount,
                'ready_count' => $readyCount,
                'delayed_count' => $delayedCount,
                'avg_prep_minutes' => $avgPrepMinutes,
                'completed_today_count' => $completedTodayCount,
            ],
        ]);
    }
}

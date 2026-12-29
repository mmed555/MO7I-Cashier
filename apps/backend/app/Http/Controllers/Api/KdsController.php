<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\KitchenOrder;
use App\Models\KitchenOrderItem;
use App\Models\SalesInvoice;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class KdsController extends Controller
{
    /**
     * List kitchen orders with active/status filters, stations, and time analysis.
     */
    public function index(Request $request): JsonResponse
    {
        $status = $request->filled('status') ? (string) $request->get('status') : 'active';
        $query = KitchenOrder::with(['items.product', 'invoice']);

        // Status filter: defaults to active queue (pending, preparing, ready)
        if ($status === 'active') {
            $query->whereIn('status', ['pending', 'preparing', 'ready'])
                ->orderByRaw("CASE WHEN priority = 'urgent' THEN 0 WHEN priority = 'vip' THEN 1 ELSE 2 END")
                ->orderBy('created_at', 'asc');
        } elseif ($status === 'completed') {
            $query->whereIn('status', ['served', 'cancelled'])
                ->whereDate('updated_at', Carbon::today())
                ->orderBy('updated_at', 'desc');
        } else {
            $query->where('status', $status)
                ->orderByRaw("CASE WHEN priority = 'urgent' THEN 0 WHEN priority = 'vip' THEN 1 ELSE 2 END")
                ->orderBy('created_at', 'asc');
        }

        // Station filter
        if ($request->filled('station') && $request->get('station') !== 'all') {
            $station = (string) $request->get('station');
            $query->where(function ($q) use ($station) {
                $q->where('station', $station)
                  ->orWhereHas('items', function ($itemQuery) use ($station) {
                      $itemQuery->where('station', $station);
                  });
            });
        }

        // Order type filter (dine_in, takeaway, delivery)
        if ($request->filled('order_type') && $request->get('order_type') !== 'all') {
            $query->where('order_type', (string) $request->get('order_type'));
        }

        // Portable case-insensitive search (PostgreSQL & SQLite safe)
        if ($request->filled('search')) {
            $search = mb_strtolower(trim((string) $request->get('search')), 'UTF-8');
            $query->where(function ($q) use ($search) {
                $q->whereRaw("LOWER(COALESCE(order_number, '')) LIKE ?", ["%{$search}%"])
                  ->orWhereRaw("LOWER(COALESCE(table_number, '')) LIKE ?", ["%{$search}%"])
                  ->orWhereRaw("LOWER(COALESCE(waiter_name, '')) LIKE ?", ["%{$search}%"]);
            });
        }

        $orders = $query->limit(200)->get();

        return response()->json([
            'success' => true,
            'data' => $orders,
            'count' => $orders->count(),
            'server_time' => Carbon::now()->toIso8601String(),
        ]);
    }

    /**
     * Stream live KDS updates via Server-Sent Events (SSE).
     * Emits retry directive to avoid aggressive reconnect storms on single-snapshot PHP workers.
     */
    public function stream(Request $request): StreamedResponse
    {
        $response = new StreamedResponse(function () use ($request) {
            while (ob_get_level() > 0) {
                ob_end_clean();
            }

            $station = (string) $request->get('station', 'all');

            echo "retry: 10000\n";
            echo "event: connected\n";
            echo "data: " . json_encode(['connected_at' => Carbon::now()->toIso8601String()]) . "\n\n";
            flush();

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

            $orders = $query->limit(200)->get();

            echo "event: initial_snapshot\n";
            echo "data: " . json_encode($orders) . "\n\n";
            flush();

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
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);

        $invoiceRule = Rule::exists('sales_invoices', 'id');
        $productRule = Rule::exists('products', 'id');
        if ($tenantId) {
            $invoiceRule = $invoiceRule->where('tenant_id', $tenantId);
            $productRule = $productRule->where('tenant_id', $tenantId);
        }

        $validated = $request->validate([
            'order_number' => 'nullable|string|max:50',
            'invoice_id' => ['nullable', $invoiceRule],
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
            'items.*.product_id' => ['nullable', $productRule],
            'items.*.item_name' => 'required|string|max:255',
            'items.*.quantity' => 'required|numeric|min:0.1',
            'items.*.station' => 'nullable|string|max:50',
            'items.*.modifiers' => 'nullable|array',
            'items.*.notes' => 'nullable|string',
        ]);

        $orderNumber = $validated['order_number'] ?? ('KDS-' . strtoupper(Str::random(6)));
        $orderType = $validated['order_type'] ?? 'dine_in';
        $itemsData = $validated['items'] ?? [];

        if (!empty($validated['invoice_id']) && empty($itemsData)) {
            $invoice = SalesInvoice::with('items')->find($validated['invoice_id']);
            if ($invoice && $invoice->status !== 'voided') {
                $orderNumber = 'KDS-' . $invoice->invoice_no;
                $orderType = $invoice->invoice_type === 'delivery' ? 'delivery' : ($invoice->invoice_type === 'takeaway' ? 'takeaway' : 'dine_in');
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

        if (empty($itemsData)) {
            return response()->json([
                'success' => false,
                'message' => 'يجب إضافة صنف واحد على الأقل لطلب المطبخ',
            ], 422);
        }

        $order = DB::transaction(function () use ($validated, $orderNumber, $orderType, $itemsData) {
            $created = KitchenOrder::create([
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
                $created->items()->create([
                    'product_id' => $item['product_id'] ?? null,
                    'item_name' => $item['item_name'],
                    'quantity' => $item['quantity'],
                    'station' => $item['station'] ?? $created->station,
                    'modifiers' => $item['modifiers'] ?? null,
                    'notes' => $item['notes'] ?? null,
                    'status' => 'pending',
                ]);
            }

            return $created;
        });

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

        $order = DB::transaction(function () use ($validated, $id) {
            $order = KitchenOrder::with('items')->lockForUpdate()->findOrFail($id);
            $newStatus = $validated['status'];
            $now = Carbon::now();
            $order->status = $newStatus;

            if ($newStatus === 'pending') {
                $order->started_at = null;
                $order->ready_at = null;
                $order->served_at = null;
            } elseif ($newStatus === 'preparing') {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                $order->ready_at = null;
                $order->served_at = null;
            } elseif ($newStatus === 'ready') {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                $order->ready_at = $now;
                $order->served_at = null;
                $order->items()->where('status', '!=', 'cancelled')->update([
                    'status' => 'ready',
                    'ready_at' => $now,
                ]);
            } elseif ($newStatus === 'served') {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                if (!$order->ready_at) {
                    $order->ready_at = $now;
                }
                $order->served_at = $now;
            }

            $order->save();
            return $order;
        });

        $order->load(['items.product', 'invoice']);

        return response()->json([
            'success' => true,
            'message' => "تم تحديث حالة الطلب إلى {$validated['status']}",
            'data' => $order,
        ]);
    }

    /**
     * Bump order to next pipeline stage:
     * pending -> preparing -> ready -> served
     */
    public function bump(Request $request, $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $order = KitchenOrder::with('items')->lockForUpdate()->findOrFail($id);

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

            $now = Carbon::now();
            $order->status = $nextStage;

            if ($nextStage === 'preparing' && !$order->started_at) {
                $order->started_at = $now;
            } elseif ($nextStage === 'ready') {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                $order->ready_at = $now;
                $order->items()->where('status', '!=', 'cancelled')->update([
                    'status' => 'ready',
                    'ready_at' => $now,
                ]);
            } elseif ($nextStage === 'served') {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                if (!$order->ready_at) {
                    $order->ready_at = $now;
                }
                $order->served_at = $now;
            }

            $order->save();
            $order->load(['items.product', 'invoice']);

            return response()->json([
                'success' => true,
                'message' => "تم ترقية حالة الطلب إلى {$nextStage}",
                'data' => $order,
            ]);
        });
    }

    /**
     * Recall order back to previous pipeline stage:
     * served -> ready, or ready -> preparing
     */
    public function recall(Request $request, $id): JsonResponse
    {
        return DB::transaction(function () use ($id) {
            $order = KitchenOrder::with('items')->lockForUpdate()->findOrFail($id);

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
                $order->items()->where('status', 'ready')->update([
                    'status' => 'preparing',
                    'ready_at' => null,
                ]);
            }

            $order->save();
            $order->load(['items.product', 'invoice']);

            return response()->json([
                'success' => true,
                'message' => "تم استرجاع الطلب إلى مرحلة {$prevStage}",
                'data' => $order,
            ]);
        });
    }

    /**
     * Toggle/update individual item status (e.g. strike-through on touch).
     */
    public function updateItemStatus(Request $request, $itemId): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,preparing,ready,cancelled',
        ]);

        return DB::transaction(function () use ($validated, $itemId) {
            $item = KitchenOrderItem::lockForUpdate()->findOrFail($itemId);
            $order = KitchenOrder::with('items')->lockForUpdate()->findOrFail($item->kitchen_order_id);

            if ($order->status === 'cancelled') {
                return response()->json([
                    'success' => false,
                    'message' => 'لا يمكن تعديل أصناف طلب ملغي',
                ], 422);
            }

            $now = Carbon::now();
            $item->status = $validated['status'];
            $item->ready_at = $validated['status'] === 'ready' ? $now : null;
            $item->save();

            $order->load('items');
            $nonCancelled = $order->items->where('status', '!=', 'cancelled');
            $allReady = $nonCancelled->count() > 0 && $nonCancelled->every(fn($i) => $i->status === 'ready');

            if ($allReady && !in_array($order->status, ['ready', 'served', 'cancelled'], true)) {
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                $order->status = 'ready';
                $order->ready_at = $now;
                $order->save();
            } elseif (!$allReady && $order->status === 'ready') {
                $order->status = 'preparing';
                $order->ready_at = null;
                $order->save();
            } elseif ($validated['status'] === 'preparing' && $order->status === 'pending') {
                $order->status = 'preparing';
                if (!$order->started_at) {
                    $order->started_at = $now;
                }
                $order->save();
            }

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث حالة الصنف',
                'data' => $item,
                'order_status' => $order->status,
            ]);
        });
    }

    /**
     * KDS summary statistics:
     * active count, delayed count, average prep time, stages breakdown.
     */
    public function stats(Request $request): JsonResponse
    {
        $station = $request->filled('station') ? (string) $request->get('station') : 'all';
        $scopeStation = function ($query) use ($station) {
            if ($station !== 'all') {
                $query->where(function ($q) use ($station) {
                    $q->where('station', $station)
                      ->orWhereHas('items', function ($itemQ) use ($station) {
                          $itemQ->where('station', $station);
                      });
                });
            }
        };

        $activeQuery = KitchenOrder::whereIn('status', ['pending', 'preparing', 'ready']);
        $scopeStation($activeQuery);
        $activeOrders = $activeQuery->get();

        $pendingCount = $activeOrders->where('status', 'pending')->count();
        $preparingCount = $activeOrders->where('status', 'preparing')->count();
        $readyCount = $activeOrders->where('status', 'ready')->count();
        $delayedCount = $activeOrders->filter(fn($o) => $o->wait_status === 'delayed')->count();

        $todayQuery = KitchenOrder::whereDate('created_at', Carbon::today())
            ->whereNotNull('ready_at');
        $scopeStation($todayQuery);
        $todayOrders = $todayQuery->get();

        $avgPrepMinutes = 0;
        if ($todayOrders->count() > 0) {
            $totalMinutes = $todayOrders->sum(function ($order) {
                return max(0, $order->created_at->diffInMinutes($order->ready_at));
            });
            $avgPrepMinutes = round($totalMinutes / $todayOrders->count(), 1);
        }

        $completedQuery = KitchenOrder::whereDate('updated_at', Carbon::today())
            ->whereIn('status', ['served', 'cancelled']);
        $scopeStation($completedQuery);
        $completedTodayCount = $completedQuery->count();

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

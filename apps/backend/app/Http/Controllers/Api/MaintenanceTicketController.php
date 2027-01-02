<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\MaintenancePartUsed;
use App\Models\MaintenanceTicket;
use App\Models\Product;
use App\Models\Scopes\TenantScope;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Rules\TenantExists;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MaintenanceTicketController extends Controller
{
    /**
     * List all maintenance tickets with filtering.
     */
    public function index(Request $request): JsonResponse
    {
        $query = MaintenanceTicket::with([
            'customer:id,name,phone_1,phone_2',
            'partsUsed',
            'technician:id,name',
            'warranties:id,maintenance_ticket_id,status,start_date,end_date',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('priority')) {
            $query->where('priority', $request->priority);
        }

        if ($request->filled('technician_id')) {
            $query->where('technician_id', $request->technician_id);
        }

        if ($request->filled('customer_id')) {
            $query->where('customer_id', $request->customer_id);
        }

        if ($request->filled('device_type')) {
            $query->where('device_type', $request->device_type);
        }

        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('ticket_number', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('serial_number', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%");
            });
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }

        $tickets = $query->orderBy('id', 'desc')->get();

        return response()->json([
            'success' => true,
            'data' => $tickets,
            'count' => $tickets->count(),
        ]);
    }

    /**
     * Get maintenance ticket operational statistics.
     */
    public function stats(Request $request): JsonResponse
    {
        $tenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : null;

        $baseQuery = MaintenanceTicket::query();

        $stats = [
            'total' => (clone $baseQuery)->count(),
            'received' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_RECEIVED)->count(),
            'diagnosing' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_DIAGNOSING)->count(),
            'quoted' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_QUOTED)->count(),
            'approved' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_APPROVED)->count(),
            'in_progress' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_IN_PROGRESS)->count(),
            'ready_for_pickup' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_READY_FOR_PICKUP)->count(),
            'delivered' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_DELIVERED)->count(),
            'unrepairable' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_UNREPAIRABLE)->count(),
            'cancelled' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_CANCELLED)->count(),
            'total_revenue' => (clone $baseQuery)->where('status', MaintenanceTicket::STATUS_DELIVERED)->sum('total_price'),
        ];

        return response()->json([
            'success' => true,
            'data' => $stats,
        ]);
    }

    /**
     * Create a new maintenance device intake ticket.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => 'nullable|integer',
            'customer_name' => 'required|string|max:255',
            'customer_phone' => 'required|string|max:50',
            'customer_email' => 'nullable|email|max:255',
            'device_type' => 'nullable|string|max:100',
            'brand' => 'required|string|max:100',
            'model' => 'required|string|max:100',
            'serial_number' => 'nullable|string|max:100',
            'color' => 'nullable|string|max:100',
            'passcode' => 'nullable|string|max:100',
            'accessories_received' => 'nullable|array',
            'physical_condition_notes' => 'nullable|string',
            'reported_fault' => 'required|string',
            'diagnosis_notes' => 'nullable|string',
            'technician_id' => 'nullable|integer',
            'technician_name' => 'nullable|string|max:255',
            'priority' => 'nullable|in:low,normal,high,urgent',
            'cost_estimate' => 'nullable|numeric|min:0',
            'labor_cost' => 'nullable|numeric|min:0',
            'paid_amount' => 'nullable|numeric|min:0',
            'warranty_duration_days' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $tenantId = app()->bound('current_tenant_id') && app('current_tenant_id')
                ? (int) app('current_tenant_id')
                : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);
            if (!$tenantId) {
                throw new \RuntimeException('سياق المتجر مطلوب لإنشاء تذكرة الصيانة.');
            }
            $ticketNumber = MaintenanceTicket::generateTicketNumber($tenantId);

            $costEstimate = (float) ($validated['cost_estimate'] ?? 0);
            $laborCost = (float) ($validated['labor_cost'] ?? 0);
            $paidAmount = (float) ($validated['paid_amount'] ?? 0);
            $totalPrice = $laborCost;

            $paymentStatus = 'unpaid';
            if ($paidAmount >= $totalPrice && $totalPrice > 0) {
                $paymentStatus = 'paid';
            } elseif ($paidAmount > 0) {
                $paymentStatus = 'partial';
            }

            $ticket = MaintenanceTicket::create([
                'tenant_id' => $tenantId,
                'ticket_number' => $ticketNumber,
                'customer_id' => $validated['customer_id'] ?? null,
                'customer_name' => $validated['customer_name'],
                'customer_phone' => $validated['customer_phone'],
                'customer_email' => $validated['customer_email'] ?? null,
                'device_type' => $validated['device_type'] ?? 'smartphone',
                'brand' => $validated['brand'],
                'model' => $validated['model'],
                'serial_number' => $validated['serial_number'] ?? null,
                'color' => $validated['color'] ?? null,
                'passcode' => $validated['passcode'] ?? null,
                'accessories_received' => $validated['accessories_received'] ?? [],
                'physical_condition_notes' => $validated['physical_condition_notes'] ?? null,
                'reported_fault' => $validated['reported_fault'],
                'diagnosis_notes' => $validated['diagnosis_notes'] ?? null,
                'technician_id' => $validated['technician_id'] ?? null,
                'technician_name' => $validated['technician_name'] ?? null,
                'status' => MaintenanceTicket::STATUS_RECEIVED,
                'priority' => $validated['priority'] ?? 'normal',
                'cost_estimate' => $costEstimate,
                'labor_cost' => $laborCost,
                'parts_cost' => 0.00,
                'total_price' => $totalPrice,
                'paid_amount' => $paidAmount,
                'payment_status' => $paymentStatus,
                'warranty_duration_days' => $validated['warranty_duration_days'] ?? 30,
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()?->id,
            ]);

            $ticket->load(['customer:id,name,phone_1,phone_2', 'technician:id,name']);

            DB::afterCommit(static function () use ($ticket): void {
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('maintenance_created', [
                        'tenant_id' => $ticket->tenant_id ? (int) $ticket->tenant_id : null,
                        'vars' => [
                            'client_name' => (string) ($ticket->customer_name ?? $ticket->customer?->name ?? 'عميلنا العزيز'),
                            'ticket_no' => (string) ($ticket->ticket_number ?? $ticket->id),
                            'invoice_no' => (string) ($ticket->ticket_number ?? $ticket->id),
                        ],
                        'href' => '/admin/maintenance',
                        'dedupe_key' => "maint_new:{$ticket->id}",
                        'whatsapp_phone' => $ticket->customer_phone ?? $ticket->customer?->phone ?? null,
                        'whatsapp_name' => $ticket->customer_name ?? $ticket->customer?->name ?? null,
                    ]);
                } catch (\Throwable) {
                    // Never fail ticket creation due to notification errors.
                }
            });

            return response()->json([
                'success' => true,
                'message' => 'تم استلام الجهاز وإنشاء تذكرة الصيانة بنجاح',
                'data' => $ticket,
            ], 201);
        });
    }

    /**
     * Show ticket details.
     */
    public function show($id): JsonResponse
    {
        $ticket = MaintenanceTicket::with([
            'customer',
            'partsUsed.product',
            'partsUsed.warehouse',
            'technician:id,name',
            'warranties.policy',
            'creator:id,name',
        ])->findOrFail($id);

        $ticket->makeVisible('passcode');

        return response()->json([
            'success' => true,
            'data' => $ticket,
        ]);
    }

    /**
     * Update ticket information.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $ticket = MaintenanceTicket::findOrFail($id);

        $validated = $request->validate([
            'customer_name' => 'sometimes|string|max:255',
            'customer_phone' => 'sometimes|string|max:50',
            'customer_email' => 'nullable|email|max:255',
            'device_type' => 'nullable|string|max:100',
            'brand' => 'sometimes|string|max:100',
            'model' => 'sometimes|string|max:100',
            'serial_number' => 'nullable|string|max:100',
            'color' => 'nullable|string|max:100',
            'passcode' => 'nullable|string|max:100',
            'accessories_received' => 'nullable|array',
            'physical_condition_notes' => 'nullable|string',
            'reported_fault' => 'sometimes|string',
            'diagnosis_notes' => 'nullable|string',
            'technician_id' => 'nullable|integer',
            'technician_name' => 'nullable|string|max:255',
            'priority' => 'nullable|in:low,normal,high,urgent',
            'cost_estimate' => 'nullable|numeric|min:0',
            'labor_cost' => 'nullable|numeric|min:0',
            'paid_amount' => 'nullable|numeric|min:0',
            'warranty_duration_days' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
            'pickup_signature' => 'nullable|string',
        ]);

        $ticket->fill($validated);
        $ticket->recalculateTotals();

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات تذكرة الصيانة بنجاح',
            'data' => $ticket->fresh([
                'customer',
                'partsUsed.product',
                'partsUsed.warehouse',
                'technician:id,name',
                'warranties',
            ]),
        ]);
    }

    /**
     * Advance or update ticket status in workflow.
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $ticket = MaintenanceTicket::findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|in:' . implode(',', MaintenanceTicket::ALLOWED_STATUSES),
            'notes' => 'nullable|string',
            'diagnosis_notes' => 'nullable|string',
            'labor_cost' => 'nullable|numeric|min:0',
            'paid_amount' => 'nullable|numeric|min:0',
            'force' => 'nullable|boolean',
        ]);

        $targetStatus = $validated['status'];
        $force = $validated['force'] ?? false;

        if (!$force && !$ticket->canTransitionTo($targetStatus)) {
            return response()->json([
                'success' => false,
                'message' => "لا يمكن الانتقال من حالة ({$ticket->status}) إلى حالة ({$targetStatus}) مباشرة.",
            ], 422);
        }

        return DB::transaction(function () use ($ticket, $targetStatus, $validated, $request) {
            $ticket->status = $targetStatus;

            if (isset($validated['diagnosis_notes'])) {
                $ticket->diagnosis_notes = $validated['diagnosis_notes'];
            }

            if (isset($validated['labor_cost'])) {
                $ticket->labor_cost = $validated['labor_cost'];
            }

            if (isset($validated['paid_amount'])) {
                $ticket->paid_amount = $validated['paid_amount'];
            }

            if (isset($validated['notes'])) {
                $ticket->notes = $ticket->notes ? ($ticket->notes . "\n" . $validated['notes']) : $validated['notes'];
            }

            // 1. When completing or ready for pickup: Auto-deduct stock for spare parts used
            if (in_array($targetStatus, [MaintenanceTicket::STATUS_READY_FOR_PICKUP, MaintenanceTicket::STATUS_DELIVERED])) {
                if (empty($ticket->completed_at)) {
                    $ticket->completed_at = Carbon::now();
                }
                $ticket->deductSparePartsStock($request->user()?->id);
            }

            // 2. When delivering to customer: set delivered_at and issue warranty
            if ($targetStatus === MaintenanceTicket::STATUS_DELIVERED) {
                $ticket->delivered_at = Carbon::now();
                if ($ticket->warranty_duration_days > 0) {
                    $ticket->issueWarrantyOnDelivery();
                }
            }

            $ticket->recalculateTotals();

            $freshTicket = $ticket->fresh([
                'customer',
                'partsUsed.product',
                'partsUsed.warehouse',
                'technician:id,name',
                'warranties',
            ]);

            DB::afterCommit(static function () use ($freshTicket): void {
                try {
                    if ($freshTicket) {
                        app(\App\Services\WhatsApp\WhatsAppAutomationService::class)->sendMaintenanceStatusUpdate($freshTicket);
                    }
                } catch (\Throwable) {
                    // Never fail ticket status update due to WhatsApp notification errors.
                }
                try {
                    if ($freshTicket) {
                        $rawStatus = strtolower((string) ($freshTicket->status ?? ''));
                        $statusLabels = [
                            'received' => 'تم الاستلام',
                            'diagnosing' => 'جاري الفحص',
                            'waiting_parts' => 'بانتظار قطع غيار',
                            'in_progress' => 'قيد الصيانة',
                            'ready' => 'جاهز للاستلام',
                            'ready_for_pickup' => 'جاهز للاستلام',
                            'completed' => 'مكتمل',
                            'delivered' => 'تم التسليم',
                            'cancelled' => 'ملغي',
                        ];
                        $eventCode = in_array($rawStatus, ['ready', 'ready_for_pickup'], true)
                            ? 'maintenance_ready'
                            : 'maintenance_update';
                        $ticketNo = (string) ($freshTicket->ticket_number ?? $freshTicket->id);
                        app(\App\Services\NotificationDispatcher::class)->emit($eventCode, [
                            'tenant_id' => $freshTicket->tenant_id ? (int) $freshTicket->tenant_id : null,
                            'vars' => [
                                'client_name' => (string) ($freshTicket->customer_name ?? $freshTicket->customer?->name ?? 'عميلنا العزيز'),
                                'ticket_no' => $ticketNo,
                                'invoice_no' => $ticketNo,
                                'amount' => number_format((float) ($freshTicket->total_price ?? $freshTicket->cost_estimate ?? 0), 2),
                                'status' => $statusLabels[$rawStatus] ?? ($freshTicket->status ?? ''),
                            ],
                            'href' => '/admin/maintenance',
                            'dedupe_key' => "maint_status:{$freshTicket->id}:{$rawStatus}",
                            'force_channels' => ['whatsapp' => false],
                        ]);
                    }
                } catch (\Throwable) {
                    // Never fail ticket status update due to notification errors.
                }
            });

            return response()->json([
                'success' => true,
                'message' => "تم تحديث حالة تذكرة الصيانة إلى ({$targetStatus}) بنجاح",
                'data' => $freshTicket,
            ]);
        });
    }

    /**
     * Add a spare part used to the maintenance ticket.
     */
    public function addPart(Request $request, $id): JsonResponse
    {
        $ticket = MaintenanceTicket::findOrFail($id);

        $validated = $request->validate([
            'part_name' => 'required|string|max:255',
            'product_id' => ['nullable', 'integer', new TenantExists('products')],
            'warehouse_id' => ['nullable', 'integer', new TenantExists('warehouses')],
            'part_number' => 'nullable|string|max:100',
            'quantity' => 'required|numeric|min:0.01',
            'unit_cost' => 'nullable|numeric|min:0',
            'unit_price' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($ticket, $validated, $request) {
            $qty = (float) $validated['quantity'];
            $unitCost = (float) ($validated['unit_cost'] ?? 0);
            $unitPrice = (float) ($validated['unit_price'] ?? 0);

            // If product is selected from catalog, auto-fill prices if missing
            if (!empty($validated['product_id'])) {
                $product = Product::find($validated['product_id']);
                if ($product) {
                    if ($unitCost <= 0) {
                        $unitCost = (float) ($product->purchase_price ?? $product->price ?? 0);
                    }
                    if ($unitPrice <= 0) {
                        $unitPrice = (float) ($product->price ?? $unitCost);
                    }
                }
            }

            $subtotalCost = round($qty * $unitCost, 2);
            $subtotalPrice = round($qty * $unitPrice, 2);

            $tenantId = $ticket->tenant_id
                ?? (app()->bound('current_tenant_id') && app('current_tenant_id') ? (int) app('current_tenant_id') : null);
            if (!$tenantId) {
                throw new \RuntimeException('سياق المتجر مطلوب لإضافة قطعة الغيار.');
            }

            $part = MaintenancePartUsed::create([
                'tenant_id' => $tenantId,
                'maintenance_ticket_id' => $ticket->id,
                'product_id' => $validated['product_id'] ?? null,
                'warehouse_id' => $validated['warehouse_id'] ?? null,
                'part_name' => $validated['part_name'],
                'part_number' => $validated['part_number'] ?? null,
                'quantity' => $qty,
                'unit_cost' => $unitCost,
                'unit_price' => $unitPrice,
                'subtotal_cost' => $subtotalCost,
                'subtotal_price' => $subtotalPrice,
                'is_stock_deducted' => false,
                'notes' => $validated['notes'] ?? null,
            ]);

            // If ticket is already in completed/ready state, deduct immediately
            if (in_array($ticket->status, [MaintenanceTicket::STATUS_READY_FOR_PICKUP, MaintenanceTicket::STATUS_DELIVERED])) {
                $ticket->deductSparePartsStock($request->user()?->id);
            }

            $ticket->recalculateTotals();

            return response()->json([
                'success' => true,
                'message' => 'تم إضافة قطعة الغيار إلى تذكرة الصيانة بنجاح',
                'data' => [
                    'part' => $part->fresh(['product', 'warehouse']),
                    'ticket' => $ticket->fresh(['partsUsed.product', 'partsUsed.warehouse']),
                ],
            ], 201);
        });
    }

    /**
     * Remove a spare part from the maintenance ticket.
     */
    public function removePart($id, $partId): JsonResponse
    {
        $ticket = MaintenanceTicket::findOrFail($id);
        $part = MaintenancePartUsed::where('maintenance_ticket_id', $ticket->id)->findOrFail($partId);

        return DB::transaction(function () use ($ticket, $part) {
            // If stock was already deducted, restore it
            if ($part->is_stock_deducted && $part->warehouse_id && $part->product_id) {
                $inv = WarehouseInventory::where('warehouse_id', $part->warehouse_id)
                    ->where('product_id', $part->product_id)
                    ->first();

                if ($inv) {
                    $inv->quantity = (float) $inv->quantity + (float) $part->quantity;
                    $inv->save();

                    StockTransaction::create([
                        'tenant_id' => $ticket->tenant_id,
                        'warehouse_id' => $part->warehouse_id,
                        'product_id' => $part->product_id,
                        'type' => 'in',
                        'quantity' => $part->quantity,
                        'balance_after' => $inv->quantity,
                        'reference_type' => 'maintenance_ticket_reversal',
                        'reference_id' => $ticket->id,
                        'notes' => "إلغاء صرف قطعة غيار تذكرة صيانة رقم {$ticket->ticket_number}: {$part->part_name}",
                        'created_by' => null,
                    ]);
                }
            }

            $part->delete();
            $ticket->recalculateTotals();

            return response()->json([
                'success' => true,
                'message' => 'تم حذف قطعة الغيار وإعادة حساب التكلفة بنجاح',
                'data' => $ticket->fresh(['partsUsed.product', 'partsUsed.warehouse']),
            ]);
        });
    }

    /**
     * Delete a maintenance ticket.
     */
    public function destroy($id): JsonResponse
    {
        $ticket = MaintenanceTicket::findOrFail($id);

        if ($ticket->status === MaintenanceTicket::STATUS_DELIVERED) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف تذكرة صيانة تم تسليمها للعميل مسبقاً',
            ], 422);
        }

        $ticket->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف تذكرة الصيانة بنجاح',
        ]);
    }

    /**
     * Public Customer Status Tracking Portal (strictly tenant-scoped).
     */
    public function track(Request $request, $ticketNumber): JsonResponse
    {
        $tenantId = app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null;
        if (!$tenantId) {
            return response()->json([
                'success' => false,
                'code' => 'TENANT_CONTEXT_REQUIRED',
                'message' => 'يتطلب تتبع التذكرة تحديد المتجر أولاً.',
            ], 403);
        }

        $validated = $request->validate([
            'phone_last4' => 'nullable|string|max:10',
        ]);

        $normalizedTicketNumber = trim((string) $ticketNumber);
        $isAuthorizedStaff = $this->isAuthorizedMaintenanceStaff($request, $tenantId);

        $phoneLast4 = null;
        $attemptLockKey = null;
        if (!$isAuthorizedStaff) {
            $rawPhoneLast4 = $this->normalizeDigits(trim((string) ($validated['phone_last4'] ?? '')));
            if (!preg_match('/^\d{4}\z/', $rawPhoneLast4)) {
                return response()->json([
                    'success' => false,
                    'code' => 'PHONE_VERIFICATION_REQUIRED',
                    'message' => 'يرجى إدخال آخر 4 أرقام من رقم الهاتف المسجل للتحقق.',
                ], 422);
            }
            $phoneLast4 = $rawPhoneLast4;

            // Per-(tenant, ticketNumber) brute-force cap independent of client IP (max 5 failed attempts / 15 min)
            $attemptLockKey = 'ticket_track_fail:' . $tenantId . ':' . hash('sha256', mb_strtolower($normalizedTicketNumber, 'UTF-8'));
            if (\Illuminate\Support\Facades\RateLimiter::tooManyAttempts($attemptLockKey, 5)) {
                return response()->json([
                    'success' => false,
                    'code' => 'TOO_MANY_ATTEMPTS',
                    'message' => 'تم تجاوز الحد الأقصى لمحاولات التحقق لهذه التذكرة. يرجى المحاولة لاحقاً.',
                ], 429);
            }
        }

        $ticket = MaintenanceTicket::where('tenant_id', $tenantId)
            ->where('ticket_number', $normalizedTicketNumber)
            ->first();

        if (!$ticket || (!$isAuthorizedStaff && !$this->matchesPhoneLast4($ticket->customer_phone, $phoneLast4))) {
            if ($attemptLockKey !== null) {
                \Illuminate\Support\Facades\RateLimiter::hit($attemptLockKey, 900);
            }
            return response()->json([
                'success' => false,
                'message' => 'لم يتم العثور على تذكرة صيانة بهذا الرقم',
            ], 404);
        }

        $statusLabels = [
            'received' => ['ar' => 'تم الاستلام والفحص الأولي', 'en' => 'Received'],
            'diagnosing' => ['ar' => 'قيد الفحص والتشخيص الفني', 'en' => 'Diagnosing'],
            'quoted' => ['ar' => 'تم إصدار عرض السعر بانتظار موافقتكم', 'en' => 'Quoted'],
            'approved' => ['ar' => 'تمت الموافقة وجاري التجهيز', 'en' => 'Approved'],
            'in_progress' => ['ar' => 'جاري العمل على إصلاح الجهاز', 'en' => 'In Progress'],
            'ready_for_pickup' => ['ar' => 'الجهاز جاهز للاستلام بفرعنا', 'en' => 'Ready for Pickup'],
            'delivered' => ['ar' => 'تم تسليم الجهاز بنجاح', 'en' => 'Delivered'],
            'unrepairable' => ['ar' => 'تعذر الإصلاح لعدم توفر قطع أو تلف اللوحة', 'en' => 'Unrepairable'],
            'cancelled' => ['ar' => 'تم إلغاء طلب الصيانة', 'en' => 'Cancelled'],
        ];

        $data = [
            'ticket_number' => $ticket->ticket_number,
            'created_at' => $ticket->created_at?->toIso8601String(),
            'device_type' => $ticket->device_type,
            'brand' => $ticket->brand,
            'model' => $ticket->model,
            'serial_number_masked' => $this->maskLast4($ticket->serial_number),
            'status' => $ticket->status,
            'status_label' => $statusLabels[$ticket->status] ?? ['ar' => $ticket->status, 'en' => $ticket->status],
            'reported_fault' => $ticket->reported_fault,
            'cost_estimate' => $ticket->cost_estimate,
            'total_price' => $ticket->total_price,
            'is_ready' => in_array($ticket->status, [MaintenanceTicket::STATUS_READY_FOR_PICKUP, MaintenanceTicket::STATUS_DELIVERED], true),
            'warranty_duration_days' => $ticket->warranty_duration_days,
            'completed_at' => $ticket->completed_at?->toIso8601String(),
            'delivered_at' => $ticket->delivered_at?->toIso8601String(),
        ];

        if ($isAuthorizedStaff) {
            $phone = (string) ($ticket->customer_phone ?? '');
            $data['customer_name'] = $ticket->customer_name;
            $data['customer_phone'] = mb_strlen($phone, 'UTF-8') > 4
                ? mb_substr($phone, 0, 3, 'UTF-8') . '****' . mb_substr($phone, -3, null, 'UTF-8')
                : $phone;
            $data['diagnosis_notes'] = $ticket->diagnosis_notes;
        }

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    private function isAuthorizedMaintenanceStaff(Request $request, int $tenantId): bool
    {
        $user = $request->user() ?? $request->user('sanctum');
        if (!$user || !(bool) $user->is_active) {
            return false;
        }

        $impersonationSession = $request->attributes->get('impersonation_session');
        if ($impersonationSession) {
            return $user->isSuperAdmin() && (int) $impersonationSession->tenant_id === $tenantId;
        }

        if ($user->isSuperAdmin()) {
            return $user->hasPlatformRole('owner', 'support');
        }

        if ((int) $user->tenant_id !== $tenantId) {
            return false;
        }

        if (!empty($user->role_id)) {
            $role = $user->relationLoaded('role') ? $user->role : \App\Models\Role::find($user->role_id);
            return $role !== null
                && (bool) $role->is_active
                && ($role->tenant_id === null || (int) $role->tenant_id === $tenantId)
                && $role->hasActionPermission('maintenance_manage');
        }

        return in_array($user->user_type, ['owner', 'admin', 'tenant_admin'], true);
    }

    private function matchesPhoneLast4(?string $storedPhone, ?string $providedLast4): bool
    {
        if (!$storedPhone || !$providedLast4) {
            return false;
        }

        $digits = preg_replace('/\D+/', '', $this->normalizeDigits($storedPhone)) ?? '';
        if (strlen($digits) < 4) {
            return false;
        }

        return hash_equals(substr($digits, -4), $providedLast4);
    }

    private function normalizeDigits(string $value): string
    {
        return strtr($value, [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);
    }

    private function maskLast4(?string $value): ?string
    {
        $trimmed = trim((string) ($value ?? ''));
        if ($trimmed === '') {
            return null;
        }

        $len = mb_strlen($trimmed, 'UTF-8');

        return $len <= 4
            ? str_repeat('*', $len)
            : '****' . mb_substr($trimmed, -4, null, 'UTF-8');
    }
}

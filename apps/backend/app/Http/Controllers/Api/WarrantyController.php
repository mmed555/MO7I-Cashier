<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\MaintenanceTicket;
use App\Models\Product;
use App\Models\ProductWarranty;
use App\Models\WarrantyPolicy;
use App\Rules\TenantExists;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WarrantyController extends Controller
{
    /**
     * List product warranties.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ProductWarranty::with([
            'policy',
            'product:id,name,barcode',
            'ticket:id,ticket_number,status',
            'customer:id,name,phone_1,phone_2',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('customer_id')) {
            $query->where('customer_id', $request->customer_id);
        }

        if ($request->filled('product_id')) {
            $query->where('product_id', $request->product_id);
        }

        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('serial_number', 'like', "%{$search}%")
                    ->orWhere('invoice_barcode', 'like', "%{$search}%")
                    ->orWhere('product_name', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%");
            });
        }

        $today = Carbon::today();
        ProductWarranty::where('status', 'active')
            ->whereDate('end_date', '<', $today)
            ->update(['status' => 'expired']);

        $warranties = $query->orderBy('id', 'desc')->get();

        return response()->json([
            'success' => true,
            'data' => $warranties,
            'count' => $warranties->count(),
        ]);
    }

    /**
     * Create a product warranty record.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'serial_number' => 'required|string|max:100',
            'product_id' => ['nullable', 'integer', new TenantExists('products')],
            'product_name' => 'nullable|string|max:255',
            'warranty_policy_id' => ['nullable', 'integer', new TenantExists('warranty_policies')],
            'invoice_barcode' => 'nullable|string|max:100',
            'sales_invoice_id' => 'nullable|integer',
            'maintenance_ticket_id' => ['nullable', 'integer', new TenantExists('maintenance_tickets')],
            'customer_id' => ['nullable', 'integer', new TenantExists('customers')],
            'customer_name' => 'nullable|string|max:255',
            'customer_phone' => 'nullable|string|max:50',
            'start_date' => 'required|date',
            'duration_days' => 'nullable|integer|min:1',
            'end_date' => 'nullable|date',
            'terms' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $tenantId = app()->bound('current_tenant_id') && app('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);
        if (!$tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'سياق المتجر مطلوب لإنشاء سجل الضمان.',
            ], 403);
        }

        $startDate = Carbon::parse($validated['start_date']);
        $durationDays = $validated['duration_days'] ?? null;

        if (!$durationDays && !empty($validated['warranty_policy_id'])) {
            $policy = WarrantyPolicy::find($validated['warranty_policy_id']);
            $durationDays = $policy ? $policy->duration_days : 30;
        }

        $endDate = !empty($validated['end_date'])
            ? Carbon::parse($validated['end_date'])
            : $startDate->copy()->addDays($durationDays ?: 30);

        $productName = $validated['product_name'] ?? null;
        if (!$productName && !empty($validated['product_id'])) {
            $product = Product::find($validated['product_id']);
            $productName = $product?->name;
        }

        $warranty = ProductWarranty::create([
            'tenant_id' => $tenantId,
            'warranty_policy_id' => $validated['warranty_policy_id'] ?? null,
            'product_id' => $validated['product_id'] ?? null,
            'product_name' => $productName ?: 'صنف غير محدد',
            'serial_number' => $validated['serial_number'],
            'invoice_barcode' => $validated['invoice_barcode'] ?? null,
            'sales_invoice_id' => $validated['sales_invoice_id'] ?? null,
            'maintenance_ticket_id' => $validated['maintenance_ticket_id'] ?? null,
            'customer_id' => $validated['customer_id'] ?? null,
            'customer_name' => $validated['customer_name'] ?? null,
            'customer_phone' => $validated['customer_phone'] ?? null,
            'start_date' => $startDate->toDateString(),
            'end_date' => $endDate->toDateString(),
            'status' => 'active',
            'claims_count' => 0,
            'terms' => $validated['terms'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل شهادة الضمان بنجاح',
            'data' => $warranty->load(['policy', 'product:id,name', 'customer:id,name,phone_1,phone_2']),
        ], 201);
    }

    /**
     * Show single warranty.
     */
    public function show($id): JsonResponse
    {
        $warranty = ProductWarranty::with([
            'policy',
            'product',
            'ticket',
            'customer',
            'salesInvoice',
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $warranty,
        ]);
    }

    /**
     * Update warranty details or status.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $warranty = ProductWarranty::findOrFail($id);

        $validated = $request->validate([
            'status' => 'sometimes|in:active,expired,voided,claimed',
            'end_date' => 'sometimes|date',
            'terms' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $warranty->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الضمان بنجاح',
            'data' => $warranty->fresh(['policy', 'product', 'customer']),
        ]);
    }

    /**
     * Check warranty validity by serial number or invoice barcode (strictly tenant-scoped).
     */
    public function check(Request $request): JsonResponse
    {
        $tenantId = app()->bound('current_tenant_id') ? (int) app('current_tenant_id') : null;
        if (!$tenantId) {
            return response()->json([
                'success' => false,
                'code' => 'TENANT_CONTEXT_REQUIRED',
                'message' => 'يتطلب فحص الضمان تحديد المتجر أولاً.',
            ], 403);
        }

        $validated = $request->validate([
            'serial_number' => 'nullable|string|max:120',
            'invoice_barcode' => 'nullable|string|max:120',
            'query' => 'nullable|string|max:120',
            'phone_last4' => 'nullable|string|max:10',
        ]);

        $queryStr = trim($validated['query'] ?? $validated['serial_number'] ?? $validated['invoice_barcode'] ?? '');

        if ($queryStr === '') {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال الرقم التسلسلي (Serial/IMEI) أو باركود الفاتورة للتحقق.',
            ], 422);
        }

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

            // Per-(tenant, query) brute-force cap independent of client IP (max 5 failed attempts / 15 min)
            $attemptLockKey = 'warranty_check_fail:' . $tenantId . ':' . hash('sha256', mb_strtolower($queryStr, 'UTF-8'));
            if (\Illuminate\Support\Facades\RateLimiter::tooManyAttempts($attemptLockKey, 5)) {
                return response()->json([
                    'success' => false,
                    'code' => 'TOO_MANY_ATTEMPTS',
                    'message' => 'تم تجاوز الحد الأقصى لمحاولات التحقق لهذا السجل. يرجى المحاولة لاحقاً.',
                ], 429);
            }
        }

        // Search strictly within the resolved tenant's product warranties
        $warranty = ProductWarranty::with([
            'policy:id,name',
            'customer:id,phone_1,phone_2',
            'ticket:id,customer_phone',
        ])
            ->where('tenant_id', $tenantId)
            ->where(function ($q) use ($queryStr) {
                $q->where('serial_number', $queryStr)
                    ->orWhere('invoice_barcode', $queryStr);
            })
            ->latest('id')
            ->first();

        $today = Carbon::today();

        if ($warranty) {
            if (!$isAuthorizedStaff) {
                $candidatePhones = [
                    $warranty->customer_phone,
                    $warranty->customer?->phone_1,
                    $warranty->customer?->phone_2,
                    $warranty->ticket?->customer_phone,
                ];
                if (!$this->matchesAnyPhoneLast4($candidatePhones, $phoneLast4)) {
                    if ($attemptLockKey !== null) {
                        \Illuminate\Support\Facades\RateLimiter::hit($attemptLockKey, 900);
                    }
                    return $this->warrantyNotFoundResponse();
                }
            }

            $endDate = Carbon::parse($warranty->end_date)->endOfDay();
            $isValid = ($warranty->status === 'active') && $endDate->gte($today);
            $daysRemaining = $isValid ? (int) $today->diffInDays($endDate) : 0;
            $effectiveStatus = ($warranty->status === 'active' && !$isValid) ? 'expired' : $warranty->status;

            // Only authorized maintenance staff requests may persist lazy expiry state transitions.
            if ($isAuthorizedStaff && $warranty->status === 'active' && !$isValid) {
                $warranty->status = 'expired';
                $warranty->save();
            }

            $statusText = match ($effectiveStatus) {
                'active' => $isValid ? "الضمان سارٍ وصالح (متبقي {$daysRemaining} يوم)" : 'انتهت فترة سريان الضمان',
                'expired' => 'الضمان منتهي الصلاحية',
                'voided' => 'تم إلغاء الضمان لسوء الاستخدام أو فتح الجهاز خارج المركز',
                'claimed' => 'تمت المطالبة بالضمان مسبقاً',
                default => $effectiveStatus,
            };

            $dto = $isAuthorizedStaff
                ? [
                    'id' => $warranty->id,
                    'source' => 'product_warranty',
                    'serial_number' => $warranty->serial_number,
                    'invoice_barcode' => $warranty->invoice_barcode,
                    'product_name' => $warranty->product_name,
                    'customer_name' => $warranty->customer_name,
                    'policy_name' => $warranty->policy?->name,
                    'start_date' => $warranty->start_date,
                    'end_date' => $warranty->end_date,
                    'status' => $effectiveStatus,
                    'terms' => $warranty->terms,
                ]
                : [
                    'source' => 'product_warranty',
                    'product_name' => $warranty->product_name,
                    'serial_number_masked' => $this->maskLast4($warranty->serial_number),
                    'start_date' => $warranty->start_date,
                    'end_date' => $warranty->end_date,
                    'status' => $effectiveStatus,
                    'is_valid' => $isValid,
                ];

            return response()->json([
                'success' => true,
                'found' => true,
                'is_valid' => $isValid,
                'status' => $effectiveStatus,
                'days_remaining' => $daysRemaining,
                'message' => $statusText,
                'data' => $dto,
            ]);
        }

        // Fallback: Check strictly within the resolved tenant's maintenance tickets
        $ticket = MaintenanceTicket::where('tenant_id', $tenantId)
            ->where(function ($q) use ($queryStr) {
                $q->where('serial_number', $queryStr)
                    ->orWhere('ticket_number', $queryStr);
            })
            ->latest('id')
            ->first();

        if ($ticket && $ticket->warranty_expires_at) {
            if (!$isAuthorizedStaff && !$this->matchesAnyPhoneLast4([$ticket->customer_phone], $phoneLast4)) {
                if ($attemptLockKey !== null) {
                    \Illuminate\Support\Facades\RateLimiter::hit($attemptLockKey, 900);
                }
                return $this->warrantyNotFoundResponse();
            }

            $warrantyExpiry = Carbon::parse($ticket->warranty_expires_at)->endOfDay();
            $isValid = $warrantyExpiry->gte($today);
            $daysRemaining = $isValid ? (int) $today->diffInDays($warrantyExpiry) : 0;

            $ticketDto = $isAuthorizedStaff
                ? [
                    'source' => 'maintenance_ticket',
                    'ticket_number' => $ticket->ticket_number,
                    'serial_number' => $ticket->serial_number,
                    'customer_name' => $ticket->customer_name,
                    'device' => trim("{$ticket->brand} {$ticket->model}"),
                    'warranty_expires_at' => $ticket->warranty_expires_at,
                    'is_valid' => $isValid,
                ]
                : [
                    'source' => 'maintenance_ticket',
                    'device' => trim("{$ticket->brand} {$ticket->model}"),
                    'serial_number_masked' => $this->maskLast4($ticket->serial_number ?: $ticket->ticket_number),
                    'warranty_expires_at' => $ticket->warranty_expires_at,
                    'is_valid' => $isValid,
                ];

            return response()->json([
                'success' => true,
                'found' => true,
                'is_valid' => $isValid,
                'status' => $isValid ? 'active' : 'expired',
                'days_remaining' => $daysRemaining,
                'message' => $isValid
                    ? "الضمان سارٍ بناءً على تذكرة صيانة (متبقي {$daysRemaining} يوم)"
                    : 'الضمان منتهي الصلاحية',
                'data' => $ticketDto,
            ]);
        }

        if ($attemptLockKey !== null) {
            \Illuminate\Support\Facades\RateLimiter::hit($attemptLockKey, 900);
        }

        return $this->warrantyNotFoundResponse();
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

    private function warrantyNotFoundResponse(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'found' => false,
            'is_valid' => false,
            'message' => 'لم يتم العثور على ضمان مسجل بهذا الرقم التسلسلي أو الباركود.',
            'data' => null,
        ]);
    }

    /**
     * @param  array<int, string|null>  $phones
     */
    private function matchesAnyPhoneLast4(array $phones, ?string $providedLast4): bool
    {
        if (!$providedLast4) {
            return false;
        }

        foreach ($phones as $phone) {
            if (!is_string($phone) || $phone === '') {
                continue;
            }
            $digits = preg_replace('/\D+/', '', $this->normalizeDigits($phone)) ?? '';
            if (strlen($digits) >= 4 && hash_equals(substr($digits, -4), $providedLast4)) {
                return true;
            }
        }

        return false;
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

    /**
     * Record a warranty claim.
     */
    public function claim(Request $request, $id): JsonResponse
    {
        $warranty = ProductWarranty::findOrFail($id);

        $validated = $request->validate([
            'defect_description' => 'required|string',
            'create_maintenance_ticket' => 'nullable|boolean',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($warranty, $validated, $request) {
            $warranty->claims_count = ((int) $warranty->claims_count) + 1;
            if ($validated['notes'] ?? false) {
                $warranty->notes = $warranty->notes ? ($warranty->notes . "\n" . $validated['notes']) : $validated['notes'];
            }
            $warranty->save();

            $ticket = null;
            if (!empty($validated['create_maintenance_ticket'])) {
                $tenantId = $warranty->tenant_id;
                $ticketNumber = MaintenanceTicket::generateTicketNumber($tenantId);

                $ticket = MaintenanceTicket::create([
                    'tenant_id' => $tenantId,
                    'ticket_number' => $ticketNumber,
                    'customer_id' => $warranty->customer_id,
                    'customer_name' => $warranty->customer_name ?: 'عميل ضمان',
                    'customer_phone' => $warranty->customer_phone ?: '-',
                    'device_type' => 'other',
                    'brand' => $warranty->product_name ?: 'جهاز تحت الضمان',
                    'model' => 'ضمان ساري',
                    'serial_number' => $warranty->serial_number,
                    'reported_fault' => "مطالبة ضمان: " . $validated['defect_description'],
                    'status' => MaintenanceTicket::STATUS_RECEIVED,
                    'cost_estimate' => 0.00,
                    'labor_cost' => 0.00,
                    'parts_cost' => 0.00,
                    'total_price' => 0.00,
                    'paid_amount' => 0.00,
                    'warranty_duration_days' => 30,
                    'notes' => "تذكرة صيانة منشأة آلياً بموجب مطالبة ضمان رقم #{$warranty->id}",
                    'created_by' => $request->user()?->id,
                ]);
            }

            return response()->json([
                'success' => true,
                'message' => 'تم تسجيل مطالبة الضمان بنجاح',
                'data' => [
                    'warranty' => $warranty->fresh(['policy', 'product', 'customer']),
                    'ticket' => $ticket,
                ],
            ]);
        });
    }

    /**
     * List all warranty policies.
     */
    public function listPolicies(Request $request): JsonResponse
    {
        $policies = WarrantyPolicy::withCount('warranties')
            ->orderBy('id', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $policies,
        ]);
    }

    /**
     * Store a new warranty policy.
     */
    public function storePolicy(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'duration_days' => 'required|integer|min:1',
            'coverage_type' => 'required|in:full,parts_only,labor_only',
            'terms_conditions' => 'nullable|string',
            'is_active' => 'nullable|boolean',
        ]);

        $tenantId = app()->bound('current_tenant_id') && app('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);
        if (!$tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'سياق المتجر مطلوب لإنشاء سياسة الضمان.',
            ], 403);
        }

        $policy = WarrantyPolicy::create([
            'tenant_id' => $tenantId,
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'duration_days' => $validated['duration_days'],
            'coverage_type' => $validated['coverage_type'],
            'terms_conditions' => $validated['terms_conditions'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء سياسة الضمان بنجاح',
            'data' => $policy,
        ], 201);
    }

    /**
     * Update an existing warranty policy.
     */
    public function updatePolicy(Request $request, $id): JsonResponse
    {
        $policy = WarrantyPolicy::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'code' => 'nullable|string|max:50',
            'duration_days' => 'sometimes|integer|min:1',
            'coverage_type' => 'sometimes|in:full,parts_only,labor_only',
            'terms_conditions' => 'nullable|string',
            'is_active' => 'sometimes|boolean',
        ]);

        $policy->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث سياسة الضمان بنجاح',
            'data' => $policy,
        ]);
    }

    /**
     * Delete a warranty policy.
     */
    public function deletePolicy($id): JsonResponse
    {
        $policy = WarrantyPolicy::findOrFail($id);

        if ($policy->warranties()->count() > 0) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف سياسة ضمان مرتبطة بسجلات ضمانات سارية',
            ], 422);
        }

        $policy->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف سياسة الضمان بنجاح',
        ]);
    }
}

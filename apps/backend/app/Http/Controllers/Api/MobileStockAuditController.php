<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\StockAuditMobileSession;
use App\Models\WarehouseInventory;
use App\Services\Inventory\InventoryBarcodeService;
use App\Services\Printing\ZatcaQrService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Manages temporary, encrypted, single-use QR sessions for mobile phone stocktaking.
 *
 * Security model:
 * - Only SHA-256 hashes of the one-time QR token and exchanged session token are persisted.
 * - Preview endpoint does NOT consume the QR token (prevents chat/link-preview bots burning it).
 * - Claim endpoint atomically burns the QR token once (`consumed_at = now()`) under lockForUpdate
 *   and returns a short-lived working `session_token` strictly scoped to that single stock audit.
 * - Optional 4-digit PIN with lockout (auto-revoked after 5 wrong attempts).
 * - Blind audits NEVER leak `system_quantity`, `variance`, `unit_cost`, or `variance_value` to mobile.
 * - Mobile sessions CANNOT approve/complete audits or modify warehouse balances directly.
 */
class MobileStockAuditController extends Controller
{
    private const MAX_PIN_ATTEMPTS = 5;
    private const WORKING_SESSION_HOURS = 4;
    private const MAX_TTL_MINUTES = 10080; // 7 days

    public function __construct(
        private readonly InventoryBarcodeService $barcodeService,
        private readonly ZatcaQrService $qrService,
    ) {
    }

    /**
     * Manager endpoint: list mobile QR sessions for a stock audit.
     */
    public function listSessions(int $id): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);

        $sessions = StockAuditMobileSession::where('stock_audit_id', $audit->id)
            ->with(['creator:id,name', 'revoker:id,name', 'claimedByUser:id,name'])
            ->latest('id')
            ->get()
            ->map(fn (StockAuditMobileSession $s) => $this->serializeManagerSession($s));

        return response()->json([
            'status' => 'success',
            'data' => $sessions,
        ]);
    }

    /**
     * Manager endpoint: create a new one-time encrypted QR session for an open audit.
     */
    public function createSession(Request $request, int $id): JsonResponse
    {
        $audit = StockAudit::with('warehouse:id,code,name')->findOrFail($id);

        if ($audit->status !== 'in_progress') {
            return response()->json([
                'status' => 'error',
                'message' => 'يمكن إنشاء رابط QR لجلسات الجرد المفتوحة (قيد التنفيذ) فقط.',
            ], 422);
        }

        $validated = $request->validate([
            'ttl_minutes' => 'nullable|integer|min:5|max:' . self::MAX_TTL_MINUTES,
            'label' => 'nullable|string|max:120',
            'generate_pin' => 'nullable|boolean',
            'pin' => 'nullable|string|regex:/^\d{4,6}$/',
            'base_url' => 'nullable|url|max:255',
        ]);

        $ttlMinutes = (int) ($validated['ttl_minutes'] ?? 60);
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);

        $plainPin = null;
        $requiresPin = false;
        if (!empty($validated['pin'])) {
            $plainPin = $validated['pin'];
            $requiresPin = true;
        } elseif (!empty($validated['generate_pin'])) {
            $plainPin = str_pad((string) random_int(0, 9999), 4, '0', STR_PAD_LEFT);
            $requiresPin = true;
        }

        $tenantId = (int) ($audit->tenant_id ?? $request->user()?->tenant_id ?? app('current_tenant_id'));

        $session = StockAuditMobileSession::create([
            'tenant_id' => $tenantId,
            'stock_audit_id' => $audit->id,
            'warehouse_id' => $audit->warehouse_id,
            'token_hash' => $tokenHash,
            'requires_pin' => $requiresPin,
            'pin_hash' => $plainPin !== null ? Hash::make($plainPin) : null,
            'label' => !empty($validated['label']) ? trim($validated['label']) : null,
            'status' => 'active',
            'expires_at' => now()->addMinutes($ttlMinutes),
            'created_by' => $request->user()?->id,
        ]);

        $baseUrl = rtrim($validated['base_url'] ?? config('app.frontend_url', config('app.url')), '/');
        $mobileUrl = $baseUrl . '/m/audit?t=' . $rawToken;
        $qrSvgDataUri = $this->qrService->qrSvgDataUri($mobileUrl, 260);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء رمز QR مؤقت ومشفّر ولمرة واحدة بنجاح',
            'data' => [
                'session' => $this->serializeManagerSession($session),
                'url' => $mobileUrl,
                'qr_svg_data_uri' => $qrSvgDataUri,
                'pin' => $plainPin,
                'expires_at' => $session->expires_at->toISOString(),
                'ttl_minutes' => $ttlMinutes,
            ],
        ], 201);
    }

    /**
     * Manager endpoint: immediately revoke an active or claimed mobile QR session.
     */
    public function revokeSession(Request $request, int $id, int $sessionId): JsonResponse
    {
        $audit = StockAudit::findOrFail($id);
        $session = StockAuditMobileSession::where('stock_audit_id', $audit->id)->findOrFail($sessionId);

        if ($session->revoked_at !== null) {
            return response()->json([
                'status' => 'success',
                'message' => 'تم إبطال الجلسة مسبقاً.',
                'data' => $this->serializeManagerSession($session),
            ]);
        }

        $session->update([
            'status' => 'revoked',
            'revoked_at' => now(),
            'revoked_by' => $request->user()?->id,
            'session_token_hash' => null,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إبطال رابط الـ QR وإيقاف صلاحية الهاتف فوراً.',
            'data' => $this->serializeManagerSession($session->fresh(['creator', 'revoker', 'claimedByUser'])),
        ]);
    }

    /**
     * Public pre-claim preview: safe metadata only. Does NOT consume the one-time QR token.
     */
    public function preview(Request $request): JsonResponse
    {
        $rawToken = trim((string) ($request->query('t') ?: $request->input('token', '')));
        if ($rawToken === '' || strlen($rawToken) < 20) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_TOKEN',
                'message' => 'رابط الجرد غير صالح.',
            ], 404);
        }

        $tokenHash = hash('sha256', $rawToken);
        $session = StockAuditMobileSession::withoutGlobalScopes()
            ->where('token_hash', $tokenHash)
            ->with(['audit.warehouse:id,code,name'])
            ->first();

        if (!$session || !$session->audit) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_TOKEN',
                'message' => 'رابط الجرد غير موجود أو غير صالح.',
            ], 404);
        }

        if ($session->revoked_at !== null || $session->status === 'revoked') {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_REVOKED',
                'message' => 'تم إلغاء رابط الـ QR من قِبل الإدارة.',
            ], 410);
        }

        if ($session->submitted_at !== null || $session->status === 'submitted') {
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_SUBMITTED',
                'message' => 'تم إنهاء وإرسال هذه الجلسة للمراجعة مسبقاً.',
            ], 410);
        }

        if ($session->consumed_at !== null) {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_ALREADY_USED',
                'message' => 'تم استخدام رمز الـ QR هذا مسبقاً (يعمل لمرة واحدة فقط). اطلب رمزاً جديداً من المدير.',
            ], 410);
        }

        if ($session->isQrExpired()) {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_EXPIRED',
                'message' => 'انتهت صلاحية رمز الـ QR. اطلب رمزاً جديداً من المدير.',
            ], 410);
        }

        if ($session->audit->status !== 'in_progress') {
            return response()->json([
                'status' => 'error',
                'code' => 'AUDIT_CLOSED',
                'message' => 'جلسة الجرد مغلقة أو ملغاة حالياً.',
            ], 410);
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'audit_number' => $session->audit->audit_number,
                'warehouse_name' => $session->audit->warehouse?->name,
                'warehouse_code' => $session->audit->warehouse?->code,
                'audit_type' => $session->audit->type,
                'label' => $session->label,
                'requires_pin' => (bool) $session->requires_pin,
                'expires_at' => $session->expires_at->toISOString(),
            ],
        ]);
    }

    /**
     * Public one-time token exchange: atomically consumes the QR token and returns
     * a working session token strictly bound to this stock audit.
     */
    public function claim(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => 'required|string|min:20|max:200',
            'pin' => 'nullable|string|max:10',
            'counter_name' => 'nullable|string|max:120',
        ]);

        $tokenHash = hash('sha256', trim($validated['token']));
        $authUser = $request->user('sanctum');

        return DB::transaction(function () use ($tokenHash, $validated, $request, $authUser) {
            $session = StockAuditMobileSession::withoutGlobalScopes()
                ->where('token_hash', $tokenHash)
                ->lockForUpdate()
                ->first();

            if (!$session) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'INVALID_TOKEN',
                    'message' => 'رابط الجرد غير صالح.',
                ], 404);
            }

            if ($session->revoked_at !== null || $session->status === 'revoked') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TOKEN_REVOKED',
                    'message' => 'تم إلغاء رابط الـ QR من قِبل الإدارة.',
                ], 410);
            }

            if ($session->consumed_at !== null) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TOKEN_ALREADY_USED',
                    'message' => 'تم استخدام رمز الـ QR هذا مسبقاً. الرمز صالح لمرة واحدة فقط.',
                ], 410);
            }

            if ($session->isQrExpired()) {
                $session->update(['status' => 'expired']);
                return response()->json([
                    'status' => 'error',
                    'code' => 'TOKEN_EXPIRED',
                    'message' => 'انتهت صلاحية رمز الـ QR. اطلب رمزاً جديداً من المدير.',
                ], 410);
            }

            $audit = StockAudit::withoutGlobalScopes()
                ->with('warehouse:id,code,name')
                ->whereKey($session->stock_audit_id)
                ->first();

            if (!$audit || $audit->status !== 'in_progress') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'AUDIT_CLOSED',
                    'message' => 'جلسة الجرد مغلقة أو غير متاحة.',
                ], 410);
            }

            // Verify optional PIN with brute-force lockout
            if ($session->requires_pin) {
                $pin = trim((string) ($validated['pin'] ?? ''));
                if ($pin === '' || !$session->pin_hash || !Hash::check($pin, $session->pin_hash)) {
                    $attempts = $session->pin_attempts + 1;
                    $updates = ['pin_attempts' => $attempts];

                    if ($attempts >= self::MAX_PIN_ATTEMPTS) {
                        $updates['status'] = 'revoked';
                        $updates['revoked_at'] = now();
                    }

                    $session->update($updates);

                    return response()->json([
                        'status' => 'error',
                        'code' => $attempts >= self::MAX_PIN_ATTEMPTS ? 'PIN_LOCKED' : 'INVALID_PIN',
                        'message' => $attempts >= self::MAX_PIN_ATTEMPTS
                            ? 'تم قفل وإلغاء الرمز بسبب تكرار المحاولات الخاطئة.'
                            : 'رمز PIN غير صحيح. تبقّى ' . (self::MAX_PIN_ATTEMPTS - $attempts) . ' محاولة.',
                    ], 403);
                }
            }

            // Issue working session token & burn one-time QR token atomically.
            // Working session honors the duration chosen by the manager (minimum 4 hours).
            $workingToken = bin2hex(random_bytes(32));
            $counterName = trim((string) ($validated['counter_name'] ?? '')) ?: ($authUser?->name ?? $session->label ?? 'موظف الجرد');
            $configuredMinutes = ($session->created_at && $session->expires_at)
                ? (int) round($session->created_at->diffInMinutes($session->expires_at, false))
                : 0;
            $sessionMinutes = max(self::WORKING_SESSION_HOURS * 60, min(self::MAX_TTL_MINUTES, $configuredMinutes));

            $session->update([
                'status' => 'claimed',
                'consumed_at' => now(),
                'session_token_hash' => hash('sha256', $workingToken),
                'session_expires_at' => now()->addMinutes($sessionMinutes),
                'last_activity_at' => now(),
                'counter_name' => $counterName,
                'claimed_by_user_id' => $authUser?->id,
                'claimed_ip' => substr((string) $request->ip(), 0, 64),
                'claimed_user_agent' => substr((string) $request->userAgent(), 0, 255),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم تفعيل جلسة الجرد على الهاتف بنجاح',
                'data' => [
                    'session_token' => $workingToken,
                    'session_expires_at' => $session->session_expires_at->toISOString(),
                    'counter_name' => $counterName,
                    'audit' => $this->serializeMobileAudit($audit),
                ],
            ]);
        });
    }

    /**
     * Mobile session endpoint: fetch current audit state and counted progress.
     * Strictly hides system quantities & financial variances on blind audits.
     */
    public function getSession(Request $request): JsonResponse
    {
        $resolved = $this->authenticateMobileSession($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$session, $audit] = $resolved;

        $session->update(['last_activity_at' => now()]);

        return response()->json([
            'status' => 'success',
            'data' => [
                'session' => [
                    'id' => $session->id,
                    'label' => $session->label,
                    'counter_name' => $session->counter_name,
                    'status' => $session->effectiveStatus(),
                    'session_expires_at' => optional($session->session_expires_at)->toISOString(),
                    'counted_updates_count' => $session->counted_updates_count,
                ],
                'audit' => $this->serializeMobileAudit($audit, includeItems: true),
            ],
        ]);
    }

    /**
     * Mobile session endpoint: scan barcode or search products by name/barcode.
     */
    public function lookup(Request $request): JsonResponse
    {
        $resolved = $this->authenticateMobileSession($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$session, $audit] = $resolved;

        $code = trim((string) $request->query('code', ''));
        $search = trim((string) $request->query('q', ''));
        $tenantId = (int) $session->tenant_id;
        $isBlind = $audit->type === 'blind';

        if ($code !== '') {
            $match = $this->barcodeService->resolveByBarcode($tenantId, $code);
            if (!$match) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'PRODUCT_NOT_FOUND',
                    'message' => 'لم يتم العثور على منتج بهذا الباركود.',
                ], 404);
            }

            $product = $match['product'];
            $auditItem = StockAuditItem::withoutGlobalScopes()
                ->where('stock_audit_id', $audit->id)
                ->where('product_id', $product->id)
                ->first();

            $inv = WarehouseInventory::withoutGlobalScopes()
                ->where('warehouse_id', $audit->warehouse_id)
                ->where('product_id', $product->id)
                ->first();

            return response()->json([
                'status' => 'success',
                'data' => [
                    'product' => [
                        'id' => $product->id,
                        'name' => $product->name,
                        'barcode' => $product->barcode,
                        'sku' => $product->sku ?? null,
                        'unit' => $product->unit ?? 'قطعة',
                        'category' => $product->category,
                    ],
                    'matched_barcode' => $match['matched_barcode'],
                    'matched_unit_id' => $match['unit']?->id,
                    'is_secondary' => $match['is_secondary'],
                    'unit_name' => $match['unit']?->name ?? ($product->unit ?? 'قطعة'),
                    'conversion_factor' => $match['factor'],
                    'units' => $this->barcodeService->getProductUnitOptions($product),
                    'location_bin' => $auditItem?->location_bin ?? $inv?->location_bin,
                    'in_audit' => $auditItem !== null,
                    'counted_quantity' => $auditItem?->counted_quantity === null ? null : (float) $auditItem->counted_quantity,
                    'notes' => $auditItem?->notes,
                    'system_quantity' => $isBlind ? null : (float) ($auditItem?->system_quantity ?? $inv?->quantity ?? 0),
                ],
            ]);
        }

        if ($search !== '') {
            $products = $this->barcodeService->searchProducts($tenantId, $search, 50);
            $productIds = $products->pluck('id');
            $auditItemsByProduct = StockAuditItem::withoutGlobalScopes()
                ->where('stock_audit_id', $audit->id)
                ->whereIn('product_id', $productIds)
                ->get()
                ->keyBy('product_id');

            $unitsByProduct = collect();
            if ($productIds->isNotEmpty() && \Illuminate\Support\Facades\Schema::hasTable('product_units')) {
                $unitsByProduct = \App\Models\ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('product_id', $productIds)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get()
                    ->groupBy('product_id');
            }

            return response()->json([
                'status' => 'success',
                'data' => $products->map(function ($product) use ($auditItemsByProduct, $unitsByProduct, $isBlind) {
                    $item = $auditItemsByProduct->get($product->id);
                    $unitRows = $unitsByProduct->get($product->id, collect());
                    return [
                        'id' => $product->id,
                        'name' => $product->name,
                        'barcode' => $product->barcode,
                        'sku' => $product->sku ?? null,
                        'unit' => $product->unit ?? 'قطعة',
                        'category' => $product->category,
                        'units' => $this->barcodeService->getProductUnitOptions($product, $unitRows),
                        'counted_quantity' => $item?->counted_quantity === null ? null : (float) $item->counted_quantity,
                        'system_quantity' => $isBlind ? null : ($item ? (float) $item->system_quantity : null),
                    ];
                })->values(),
            ]);
        }

        return response()->json([
            'status' => 'error',
            'message' => 'يرجى تمرير الباركود أو كلمة البحث.',
        ], 422);
    }

    /**
     * Mobile session endpoint: save one or batch counted items (idempotent via client_mutation_id).
     */
    public function saveItems(Request $request): JsonResponse
    {
        $resolved = $this->authenticateMobileSession($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$session, $audit] = $resolved;

        $validated = $request->validate([
            'items' => 'required|array|min:1|max:100',
            'items.*.product_id' => 'required|integer',
            'items.*.counted_quantity' => 'required|numeric|min:0',
            'items.*.mode' => 'nullable|in:set,add',
            'items.*.notes' => 'nullable|string|max:500',
            'items.*.client_mutation_id' => 'nullable|string|max:80',
        ]);

        $tenantId = (int) $session->tenant_id;
        $isBlind = $audit->type === 'blind';

        return DB::transaction(function () use ($session, $audit, $validated, $tenantId, $isBlind) {
            $saved = [];

            foreach ($validated['items'] as $input) {
                $product = \App\Models\Product::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->whereKey($input['product_id'])
                    ->first();

                if (!$product) {
                    continue;
                }

                $mutationId = !empty($input['client_mutation_id']) ? trim($input['client_mutation_id']) : null;

                $inv = WarehouseInventory::withoutGlobalScopes()
                    ->where('warehouse_id', $audit->warehouse_id)
                    ->where('product_id', $product->id)
                    ->first();

                $auditItem = StockAuditItem::withoutGlobalScopes()
                    ->where('stock_audit_id', $audit->id)
                    ->where('product_id', $product->id)
                    ->lockForUpdate()
                    ->first();

                if (!$auditItem) {
                    $auditItem = new StockAuditItem([
                        'tenant_id' => $tenantId,
                        'stock_audit_id' => $audit->id,
                        'product_id' => $product->id,
                        'system_quantity' => (float) ($inv->quantity ?? 0),
                        'unit_cost' => round((float) ($product->purchase_price ?? 0), 2),
                        'location_bin' => $inv?->location_bin,
                        'snapshot_updated_at' => $inv?->updated_at,
                    ]);
                }

                // Offline queue idempotency guard
                if ($mutationId !== null && $auditItem->last_client_mutation_id === $mutationId) {
                    $saved[] = $this->serializeMobileItem($auditItem, $product, $isBlind);
                    continue;
                }

                $mode = $input['mode'] ?? 'set';
                $qty = (float) $input['counted_quantity'];
                $newCounted = ($mode === 'add' && $auditItem->counted_quantity !== null)
                    ? round((float) $auditItem->counted_quantity + $qty, 2)
                    : round($qty, 2);

                $liveSystemQty = (float) ($inv->quantity ?? 0);
                $variance = round($newCounted - (float) $auditItem->system_quantity, 2);
                $unitCost = (float) ($auditItem->unit_cost > 0 ? $auditItem->unit_cost : ($product->purchase_price ?? 0));

                $auditItem->counted_quantity = $newCounted;
                $auditItem->variance = $variance;
                $auditItem->unit_cost = round($unitCost, 2);
                $auditItem->variance_value = round($variance * $unitCost, 2);
                $auditItem->system_quantity_at_count = $liveSystemQty;
                $auditItem->movement_since_snapshot = abs($liveSystemQty - (float) $auditItem->system_quantity) > 0.0001;
                $auditItem->counted_at = now();
                $auditItem->counted_by = $session->claimed_by_user_id;
                $auditItem->counted_by_name = $session->counter_name ?: ($session->label ?: 'هاتف الجرد');
                $auditItem->counted_via = 'mobile_qr';
                $auditItem->mobile_session_id = $session->id;
                $auditItem->last_client_mutation_id = $mutationId;
                if (array_key_exists('notes', $input)) {
                    $auditItem->notes = $input['notes'];
                }
                $auditItem->save();

                $saved[] = $this->serializeMobileItem($auditItem, $product, $isBlind);
            }

            // Recalculate audit totals safely
            $allItems = StockAuditItem::withoutGlobalScopes()
                ->where('stock_audit_id', $audit->id)
                ->get();
            $counted = $allItems->filter(fn ($it) => $it->counted_quantity !== null);
            $shortageVal = (float) $counted
                ->filter(fn ($it) => (float) ($it->variance ?? 0) < 0)
                ->sum(fn ($it) => abs((float) ($it->variance_value ?? 0)));
            $surplusVal = (float) $counted
                ->filter(fn ($it) => (float) ($it->variance ?? 0) > 0)
                ->sum(fn ($it) => (float) ($it->variance_value ?? 0));

            $audit->update([
                'total_items' => $allItems->count(),
                'counted_items' => $counted->count(),
                'total_variance' => round((float) $counted->sum(fn ($it) => (float) ($it->variance ?? 0)), 2),
                'total_shortage_value' => round($shortageVal, 2),
                'total_surplus_value' => round($surplusVal, 2),
                'net_variance_value' => round($surplusVal - $shortageVal, 2),
            ]);

            $session->update([
                'last_activity_at' => now(),
                'counted_updates_count' => $session->counted_updates_count + count($saved),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'تم حفظ الكمية المجرودة بنجاح',
                'data' => [
                    'items' => $saved,
                    'progress' => [
                        'total_items' => $allItems->count(),
                        'counted_items' => $counted->count(),
                    ],
                ],
            ]);
        });
    }

    /**
     * Mobile session endpoint: finish counting and hand off for manager review.
     * Permanently closes the mobile session token; does NOT adjust warehouse stock.
     */
    public function submit(Request $request): JsonResponse
    {
        $resolved = $this->authenticateMobileSession($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$session, $audit] = $resolved;

        $countedItems = StockAuditItem::withoutGlobalScopes()
            ->where('stock_audit_id', $audit->id)
            ->whereNotNull('counted_quantity')
            ->count();

        $session->update([
            'status' => 'submitted',
            'submitted_at' => now(),
            'last_activity_at' => now(),
            'session_token_hash' => null,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنهاء الجرد وإرسال الأرقام لمراجعة المدير بنجاح.',
            'data' => [
                'audit_number' => $audit->audit_number,
                'counted_items' => $countedItems,
                'submitted_at' => $session->submitted_at->toISOString(),
            ],
        ]);
    }

    /**
     * @return array{0: StockAuditMobileSession, 1: StockAudit}|JsonResponse
     */
    private function authenticateMobileSession(Request $request): array|JsonResponse
    {
        $sessionToken = trim((string) ($request->header('X-Audit-Session') ?: $request->bearerToken() ?: ''));
        if ($sessionToken === '' || strlen($sessionToken) < 20) {
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_REQUIRED',
                'message' => 'جلسة الجرد على الهاتف غير مصرح بها.',
            ], 401);
        }

        $hash = hash('sha256', $sessionToken);
        $session = StockAuditMobileSession::withoutGlobalScopes()
            ->where('session_token_hash', $hash)
            ->first();

        if (!$session) {
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_INVALID',
                'message' => 'انتهت أو أُلغيت جلسة الجرد على الهاتف.',
            ], 401);
        }

        if ($session->revoked_at !== null || $session->status === 'revoked') {
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_REVOKED',
                'message' => 'تم إبطال صلاحية هذا الهاتف من لوحة التحكم.',
            ], 401);
        }

        if ($session->submitted_at !== null || $session->status === 'submitted') {
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_SUBMITTED',
                'message' => 'تم إرسال هذه الجلسة للمراجعة مسبقاً.',
            ], 410);
        }

        if ($session->isSessionExpired()) {
            $session->update(['status' => 'expired']);
            return response()->json([
                'status' => 'error',
                'code' => 'SESSION_EXPIRED',
                'message' => 'انتهت مدة جلسة الجرد على الهاتف. اطلب رمز QR جديداً.',
            ], 401);
        }

        $audit = StockAudit::withoutGlobalScopes()
            ->with('warehouse:id,code,name')
            ->whereKey($session->stock_audit_id)
            ->first();

        if (!$audit || $audit->status !== 'in_progress') {
            return response()->json([
                'status' => 'error',
                'code' => 'AUDIT_CLOSED',
                'message' => 'تم إغلاق أو اعتماد جلسة الجرد من الإدارة.',
            ], 410);
        }

        return [$session, $audit];
    }

    private function serializeManagerSession(StockAuditMobileSession $session): array
    {
        return [
            'id' => $session->id,
            'stock_audit_id' => $session->stock_audit_id,
            'label' => $session->label,
            'counter_name' => $session->counter_name,
            'status' => $session->effectiveStatus(),
            'requires_pin' => (bool) $session->requires_pin,
            'expires_at' => optional($session->expires_at)->toISOString(),
            'session_expires_at' => optional($session->session_expires_at)->toISOString(),
            'consumed_at' => optional($session->consumed_at)->toISOString(),
            'submitted_at' => optional($session->submitted_at)->toISOString(),
            'revoked_at' => optional($session->revoked_at)->toISOString(),
            'last_activity_at' => optional($session->last_activity_at)->toISOString(),
            'counted_updates_count' => $session->counted_updates_count,
            'creator' => $session->creator,
            'revoker' => $session->revoker,
            'claimed_by_user' => $session->claimedByUser,
            'created_at' => optional($session->created_at)->toISOString(),
        ];
    }

    private function serializeMobileAudit(StockAudit $audit, bool $includeItems = false): array
    {
        $isBlind = $audit->type === 'blind';
        $itemsQuery = StockAuditItem::withoutGlobalScopes()
            ->where('stock_audit_id', $audit->id)
            ->with('product:id,tenant_id,name,barcode,unit,category');

        $allItems = $includeItems ? $itemsQuery->get() : null;
        $totalItems = $allItems ? $allItems->count() : StockAuditItem::withoutGlobalScopes()->where('stock_audit_id', $audit->id)->count();
        $countedItems = $allItems
            ? $allItems->filter(fn ($i) => $i->counted_quantity !== null)->count()
            : StockAuditItem::withoutGlobalScopes()->where('stock_audit_id', $audit->id)->whereNotNull('counted_quantity')->count();

        $payload = [
            'id' => $audit->id,
            'audit_number' => $audit->audit_number,
            'type' => $audit->type,
            'status' => $audit->status,
            'warehouse' => $audit->warehouse,
            'total_items' => $totalItems,
            'counted_items' => $countedItems,
        ];

        if ($includeItems && $allItems) {
            $productIds = $allItems->pluck('product_id')->filter()->unique()->values();
            $unitsByProduct = collect();
            if ($productIds->isNotEmpty() && \Illuminate\Support\Facades\Schema::hasTable('product_units')) {
                $unitsByProduct = \App\Models\ProductUnit::withoutGlobalScopes()
                    ->where('tenant_id', $audit->tenant_id)
                    ->whereIn('product_id', $productIds)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get()
                    ->groupBy('product_id');
            }

            $payload['items'] = $allItems
                ->sortByDesc(fn ($i) => $i->counted_at?->timestamp ?? 0)
                ->values()
                ->map(fn ($i) => $this->serializeMobileItem($i, $i->product, $isBlind, $unitsByProduct->get($i->product_id, collect())))
                ->all();
        }

        return $payload;
    }

    private function serializeMobileItem(StockAuditItem $item, $product, bool $isBlind, $preloadedUnits = null): array
    {
        return [
            'id' => $item->id,
            'product_id' => $item->product_id,
            'product' => $product ? [
                'id' => $product->id,
                'name' => $product->name,
                'barcode' => $product->barcode,
                'unit' => $product->unit ?? 'قطعة',
                'category' => $product->category,
                'units' => $this->barcodeService->getProductUnitOptions($product, $preloadedUnits),
            ] : null,
            'location_bin' => $item->location_bin,
            'system_quantity' => $isBlind ? null : (float) $item->system_quantity,
            'counted_quantity' => $item->counted_quantity === null ? null : (float) $item->counted_quantity,
            'counted_at' => optional($item->counted_at)->toISOString(),
            'counted_by_name' => $item->counted_by_name,
            'counted_via' => $item->counted_via,
            'notes' => $item->notes,
        ];
    }
}

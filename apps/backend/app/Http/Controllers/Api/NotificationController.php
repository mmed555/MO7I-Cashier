<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\NotificationPreference;
use App\Models\PushSubscription;
use App\Services\NotificationDispatcher;
use App\Services\WebPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class NotificationController extends Controller
{
    public function __construct(
        private readonly WebPushService $webPush,
        private readonly NotificationDispatcher $dispatcher,
    ) {
    }

    private function resolveTenantId(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id') !== null) {
            return (int) app('current_tenant_id');
        }

        return $request->user()?->tenant_id ? (int) $request->user()->tenant_id : null;
    }

    private function resolveUserId(Request $request): ?int
    {
        $id = $request->user()?->id;
        return $id ? (int) $id : null;
    }

    /**
     * Collect real-time operational alert items and counts for the current tenant.
     *
     * @return array{counts: array<string, int>, items: array<int, array<string, mixed>>}
     */
    private function collectOperationalAlerts(Request $request, ?int $tenantId): array
    {
        $applyTenant = static function ($query, ?int $tenantId, string $column = 'tenant_id') {
            if ($tenantId !== null) {
                $query->where($column, $tenantId);
            } else {
                $query->whereNull($column);
            }
        };

        $items = [];
        $counts = [
            'low_stock' => 0,
            'expiring_soon' => 0,
            'expired_batches' => 0,
            'pending_deliveries' => 0,
            'failed_deliveries' => 0,
            'suspended_invoices' => 0,
            'fraud_alerts' => 0,
        ];

        // 1. Low stock products across active warehouses
        if (
            Schema::hasTable('warehouse_inventory')
            && Schema::hasTable('warehouses')
            && Schema::hasTable('products')
        ) {
            $availExpr = 'CASE WHEN (COALESCE(wi.quantity, 0) - COALESCE(wi.reserved_quantity, 0)) > 0 THEN (COALESCE(wi.quantity, 0) - COALESCE(wi.reserved_quantity, 0)) ELSE 0 END';
            $minStockExpr = Schema::hasColumn('warehouse_inventory', 'min_stock_level')
                ? 'COALESCE(wi.min_stock_level, p.min_stock_level, 0)'
                : 'COALESCE(p.min_stock_level, 0)';
            $lowStockQuery = DB::table('warehouse_inventory as wi')
                ->join('warehouses as w', 'w.id', '=', 'wi.warehouse_id')
                ->join('products as p', 'p.id', '=', 'wi.product_id')
                ->where('w.status', 'active')
                ->whereRaw("{$minStockExpr} > 0")
                ->whereRaw("({$availExpr}) <= {$minStockExpr}");
            $applyTenant($lowStockQuery, $tenantId, 'w.tenant_id');
            $applyTenant($lowStockQuery, $tenantId, 'p.tenant_id');

            $counts['low_stock'] = (int) (clone $lowStockQuery)->count();
            if ($counts['low_stock'] > 0) {
                $items[] = [
                    'id' => 'low_stock',
                    'severity' => 'critical',
                    'title' => 'أصناف وصلت لحد النفاذ أو إعادة الطلب',
                    'description' => "يوجد {$counts['low_stock']} رصيد مخزني منخفض بحاجة لإعادة تموين.",
                    'count' => $counts['low_stock'],
                    'href' => '/admin/inventory/matrix',
                ];
            }
        }

        // 2. Expiring / expired product batches (next 30 days)
        if (Schema::hasTable('product_batches')) {
            $today = now()->toDateString();
            $threshold = now()->addDays(30)->toDateString();

            $expiredQuery = DB::table('product_batches')
                ->where('remaining_quantity', '>', 0)
                ->whereNotNull('expiry_date')
                ->where('expiry_date', '<', $today);
            $applyTenant($expiredQuery, $tenantId);
            $counts['expired_batches'] = (int) $expiredQuery->count();

            $expiringQuery = DB::table('product_batches')
                ->where('remaining_quantity', '>', 0)
                ->whereNotNull('expiry_date')
                ->whereBetween('expiry_date', [$today, $threshold]);
            $applyTenant($expiringQuery, $tenantId);
            $counts['expiring_soon'] = (int) $expiringQuery->count();

            if ($counts['expired_batches'] > 0) {
                $items[] = [
                    'id' => 'expired_batches',
                    'severity' => 'critical',
                    'title' => 'دفعات منتهية الصلاحية',
                    'description' => "يوجد {$counts['expired_batches']} دفعة منتهية الصلاحية وبرصيد متاح.",
                    'count' => $counts['expired_batches'],
                    'href' => '/admin/inventory/batches',
                ];
            }
            if ($counts['expiring_soon'] > 0) {
                $items[] = [
                    'id' => 'expiring_soon',
                    'severity' => 'warning',
                    'title' => 'صلاحيات قريبة الانتهاء (30 يوماً)',
                    'description' => "يوجد {$counts['expiring_soon']} دفعة تنتهي صلاحيتها خلال 30 يوماً.",
                    'count' => $counts['expiring_soon'],
                    'href' => '/admin/inventory/batches',
                ];
            }
        }

        // 3. Pending & failed delivery orders
        if (Schema::hasTable('delivery_orders')) {
            $pendingDeliveryQuery = DB::table('delivery_orders')
                ->where('status', 'pending');
            $applyTenant($pendingDeliveryQuery, $tenantId);
            $counts['pending_deliveries'] = (int) $pendingDeliveryQuery->count();

            $failedDeliveryQuery = DB::table('delivery_orders')
                ->where('status', 'failed');
            $applyTenant($failedDeliveryQuery, $tenantId);
            $counts['failed_deliveries'] = (int) $failedDeliveryQuery->count();

            if ($counts['pending_deliveries'] > 0) {
                $items[] = [
                    'id' => 'pending_deliveries',
                    'severity' => 'info',
                    'title' => 'طلبات توصيل بانتظار التوجيه',
                    'description' => "يوجد {$counts['pending_deliveries']} طلب توصيل معلق.",
                    'count' => $counts['pending_deliveries'],
                    'href' => '/admin/delivery',
                ];
            }
            if ($counts['failed_deliveries'] > 0) {
                $items[] = [
                    'id' => 'failed_deliveries',
                    'severity' => 'warning',
                    'title' => 'طلبات توصيل فاشلة',
                    'description' => "يوجد {$counts['failed_deliveries']} طلب توصيل يحتاج متابعة أو إعادة جدولة.",
                    'count' => $counts['failed_deliveries'],
                    'href' => '/admin/delivery',
                ];
            }
        }

        // 4. Suspended / held sales invoices
        if (Schema::hasTable('sales_invoices')) {
            $suspendedQuery = DB::table('sales_invoices')
                ->where('status', 'suspended');
            $applyTenant($suspendedQuery, $tenantId);
            $counts['suspended_invoices'] = (int) $suspendedQuery->count();

            if ($counts['suspended_invoices'] > 0) {
                $items[] = [
                    'id' => 'suspended_invoices',
                    'severity' => 'info',
                    'title' => 'فواتير بيع معلّقة',
                    'description' => "يوجد {$counts['suspended_invoices']} فاتورة معلّقة بانتظار الإغلاق.",
                    'count' => $counts['suspended_invoices'],
                    'href' => '/admin/sales/held-invoices',
                ];
            }
        }

        // 5. Unresolved fraud/security alerts (if user has management role)
        $userType = strtolower((string) ($request->user()?->user_type ?? ''));
        $canViewSecurity = in_array($userType, ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager'], true)
            || ($request->user() && $request->user()->hasActionPermission('settings_general'));

        if ($canViewSecurity && Schema::hasTable('fraud_alerts')) {
            $fraudQuery = DB::table('fraud_alerts')
                ->where('is_resolved', false);
            $applyTenant($fraudQuery, $tenantId);
            $counts['fraud_alerts'] = (int) $fraudQuery->count();

            if ($counts['fraud_alerts'] > 0) {
                $items[] = [
                    'id' => 'fraud_alerts',
                    'severity' => 'critical',
                    'title' => 'تنبيهات أمان ومخالفات غير محلولة',
                    'description' => "يوجد {$counts['fraud_alerts']} تنبيه أمان يحتاج مراجعة الإدارة.",
                    'count' => $counts['fraud_alerts'],
                    'href' => '/admin/settings/roles',
                ];
            }
        }

        return ['counts' => $counts, 'items' => $items];
    }

    private function scopeVisibleNotifications($query, ?int $tenantId, ?int $userId)
    {
        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        } else {
            $query->whereNull('tenant_id');
        }

        return $query->where(function ($sub) use ($userId) {
            $sub->where('user_id', $userId)->orWhereNull('user_id');
        });
    }

    /**
     * Aggregated real operational alerts + persistent in-app notifications feed + push status.
     */
    public function overview(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        ['counts' => $counts, 'items' => $items] = $this->collectOperationalAlerts($request, $tenantId);

        $preferences = $this->dispatcher->resolvePreferences($userId);
        $hasNotifTable = Schema::hasTable('app_notifications');
        $today = now()->toDateString();

        // Sync active operational alerts into persistent app_notifications (idempotent per day + user + alert type)
        if ($hasNotifTable && $userId !== null && $preferences['in_app_enabled']) {
            $allowedTypes = $preferences['alert_types'];
            foreach ($items as $item) {
                if (is_array($allowedTypes) && !in_array($item['id'], $allowedTypes, true)) {
                    continue;
                }
                $this->dispatcher->send([
                    'tenant_id' => $tenantId,
                    'user_id' => $userId,
                    'type' => (string) $item['id'],
                    'severity' => (string) $item['severity'],
                    'title' => (string) $item['title'],
                    'body' => (string) $item['description'],
                    'href' => (string) $item['href'],
                    'dedupe_key' => $item['id'] . ':' . $today,
                    'meta' => ['count' => $item['count']],
                    'send_device' => true,
                ]);
            }
        }

        $notifications = [];
        $unreadCount = 0;
        if ($hasNotifTable && $userId !== null) {
            $baseQuery = AppNotification::query();
            $this->scopeVisibleNotifications($baseQuery, $tenantId, $userId);

            $unreadCount = (int) (clone $baseQuery)->whereNull('read_at')->count();
            $notifications = (clone $baseQuery)
                ->orderByDesc('id')
                ->limit(20)
                ->get(['id', 'type', 'severity', 'title', 'body', 'href', 'meta', 'read_at', 'created_at'])
                ->toArray();
        }

        $subscriptionCount = 0;
        if (Schema::hasTable('push_subscriptions') && $userId !== null) {
            $subQuery = PushSubscription::query()
                ->active()
                ->where('user_id', $userId);
            if ($tenantId !== null) {
                $subQuery->where('tenant_id', $tenantId);
            }
            $subscriptionCount = (int) $subQuery->count();
        }

        $operationalTotal = array_sum($counts);
        // Prefer unread persistent notifications count when the table exists, fallback to live operational sum
        $badgeTotal = $hasNotifTable && $userId !== null ? $unreadCount : $operationalTotal;

        return response()->json([
            'status' => 'success',
            'data' => [
                'total' => $badgeTotal,
                'unread_count' => $unreadCount,
                'operational_total' => $operationalTotal,
                'counts' => $counts,
                'items' => $items,
                'notifications' => $notifications,
                'device_push' => [
                    'configured' => $this->webPush->isConfigured(),
                    'subscribed' => $subscriptionCount > 0,
                    'subscription_count' => $subscriptionCount,
                ],
                'preferences' => $preferences,
                'generated_at' => now()->toIso8601String(),
            ],
        ]);
    }

    /**
     * Paginated list of persistent in-app notifications.
     */
    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json([
                'status' => 'success',
                'data' => [],
                'meta' => ['unread_count' => 0],
            ]);
        }

        $query = AppNotification::query();
        $this->scopeVisibleNotifications($query, $tenantId, $userId);

        if ($request->boolean('unread_only')) {
            $query->whereNull('read_at');
        }

        $perPage = min(50, max(5, (int) $request->input('per_page', 20)));
        $rows = $query->orderByDesc('id')->paginate($perPage);

        $unreadQuery = AppNotification::query();
        $this->scopeVisibleNotifications($unreadQuery, $tenantId, $userId);
        $unreadCount = (int) $unreadQuery->whereNull('read_at')->count();

        return response()->json([
            'status' => 'success',
            'data' => $rows->items(),
            'meta' => [
                'unread_count' => $unreadCount,
                'current_page' => $rows->currentPage(),
                'last_page' => $rows->lastPage(),
                'total' => $rows->total(),
            ],
        ]);
    }

    /**
     * Mark a single notification as read.
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'error', 'message' => 'غير متاح حالياً.'], 404);
        }

        $query = AppNotification::query()->where('id', $id);
        $this->scopeVisibleNotifications($query, $tenantId, $userId);
        $notification = $query->firstOrFail();

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

        $unreadQuery = AppNotification::query();
        $this->scopeVisibleNotifications($unreadQuery, $tenantId, $userId);

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $notification->id,
                'read_at' => $notification->read_at?->toIso8601String(),
                'unread_count' => (int) $unreadQuery->whereNull('read_at')->count(),
            ],
        ]);
    }

    /**
     * Mark all visible notifications as read for the current user.
     */
    public function markAllRead(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'success', 'data' => ['updated' => 0, 'unread_count' => 0]]);
        }

        $query = AppNotification::query()->whereNull('read_at');
        $this->scopeVisibleNotifications($query, $tenantId, $userId);
        $updated = $query->update(['read_at' => now()]);

        return response()->json([
            'status' => 'success',
            'data' => [
                'updated' => $updated,
                'unread_count' => 0,
            ],
        ]);
    }

    /**
     * Return VAPID public key for browser PushManager subscription.
     */
    public function vapidPublicKey(): JsonResponse
    {
        $publicKey = $this->webPush->getPublicKey();

        return response()->json([
            'status' => 'success',
            'data' => [
                'configured' => $this->webPush->isConfigured(),
                'public_key' => $publicKey,
            ],
        ]);
    }

    /**
     * Get notification preferences for the current user.
     */
    public function preferences(Request $request): JsonResponse
    {
        $userId = $this->resolveUserId($request);
        return response()->json([
            'status' => 'success',
            'data' => $this->dispatcher->resolvePreferences($userId),
        ]);
    }

    /**
     * Update notification preferences for the current user.
     */
    public function updatePreferences(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId) {
            return response()->json(['status' => 'error', 'message' => 'غير مصرح.'], 401);
        }

        if (!Schema::hasTable('notification_preferences')) {
            return response()->json([
                'status' => 'error',
                'message' => 'جدول إعدادات الإشعارات غير مفعّل بعد. يرجى تشغيل الترحيلات.',
            ], 503);
        }

        $validated = $request->validate([
            'in_app_enabled' => ['sometimes', 'boolean'],
            'device_enabled' => ['sometimes', 'boolean'],
            'sound_enabled' => ['sometimes', 'boolean'],
            'alert_types' => ['sometimes', 'nullable', 'array'],
            'alert_types.*' => ['string', 'max:64'],
        ]);

        $pref = NotificationPreference::query()->firstOrNew(['user_id' => $userId]);
        $pref->tenant_id = $tenantId;
        foreach (['in_app_enabled', 'device_enabled', 'sound_enabled', 'alert_types'] as $field) {
            if (array_key_exists($field, $validated)) {
                $pref->{$field} = $validated[$field];
            }
        }
        $pref->save();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حفظ إعدادات الإشعارات بنجاح.',
            'data' => $this->dispatcher->resolvePreferences($userId),
        ]);
    }

    /**
     * Register or update a browser/device Web Push subscription.
     */
    public function storePushSubscription(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId) {
            return response()->json(['status' => 'error', 'message' => 'غير مصرح.'], 401);
        }

        if (!Schema::hasTable('push_subscriptions')) {
            return response()->json([
                'status' => 'error',
                'message' => 'جدول اشتراكات الأجهزة غير مفعّل بعد. يرجى تشغيل الترحيلات.',
            ], 503);
        }

        $validated = $request->validate([
            'endpoint' => ['required', 'string', 'max:2000', 'url'],
            'keys.p256dh' => ['required', 'string', 'max:512'],
            'keys.auth' => ['required', 'string', 'max:256'],
            'device_label' => ['nullable', 'string', 'max:120'],
        ]);

        $endpoint = trim($validated['endpoint']);
        if (strtolower((string) parse_url($endpoint, PHP_URL_SCHEME)) !== 'https') {
            return response()->json([
                'status' => 'error',
                'message' => 'يجب أن يستخدم رابط الاشتراك HTTPS.',
            ], 422);
        }

        $hash = hash('sha256', $endpoint);
        $subscription = PushSubscription::query()->updateOrCreate(
            ['endpoint_hash' => $hash],
            [
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'endpoint' => $endpoint,
                'p256dh' => trim($validated['keys']['p256dh']),
                'auth' => trim($validated['keys']['auth']),
                'device_label' => isset($validated['device_label']) ? trim($validated['device_label']) : null,
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
                'is_active' => true,
            ],
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم تفعيل إشعارات الجهاز بنجاح.',
            'data' => [
                'id' => $subscription->id,
                'is_active' => $subscription->is_active,
                'vapid_configured' => $this->webPush->isConfigured(),
            ],
        ], 201);
    }

    /**
     * Deactivate a browser/device Web Push subscription.
     */
    public function destroyPushSubscription(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('push_subscriptions')) {
            return response()->json(['status' => 'success', 'data' => ['removed' => 0]]);
        }

        $endpoint = trim((string) $request->input('endpoint', ''));
        $query = PushSubscription::query()->where('user_id', $userId);
        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        }

        if ($endpoint !== '') {
            $query->where('endpoint_hash', hash('sha256', $endpoint));
        }

        $removed = $query->update(['is_active' => false]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إيقاف إشعارات هذا الجهاز.',
            'data' => ['removed' => $removed],
        ]);
    }

    /**
     * Send a real test notification (persisted in-app + dispatched to device push subscriptions).
     */
    public function sendTest(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId) {
            return response()->json(['status' => 'error', 'message' => 'غير مصرح.'], 401);
        }

        $title = trim((string) $request->input('title', 'إشعار تجريبي من مُقترن'));
        $body = trim((string) $request->input('body', 'تم التحقق بنجاح من عمل إشعارات داخل الموقع وإشعارات الجهاز.'));

        $result = $this->dispatcher->send([
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'type' => 'test',
            'severity' => 'info',
            'title' => $title !== '' ? $title : 'إشعار تجريبي من مُقترن',
            'body' => $body !== '' ? $body : 'تم التحقق بنجاح من عمل نظام الإشعارات.',
            'href' => '/admin',
            'send_device' => true,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إرسال الإشعار التجريبي بنجاح.',
            'data' => [
                'notification' => $result['notification'],
                'push' => $result['push'],
            ],
        ]);
    }
}

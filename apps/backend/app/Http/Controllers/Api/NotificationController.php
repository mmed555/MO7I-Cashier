<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\NotificationEventRule;
use App\Models\NotificationPreference;
use App\Models\PushSubscription;
use App\Services\NotificationDispatcher;
use App\Services\Notifications\NotificationEventRegistry;
use App\Services\Notifications\OperationalAlertService;
use App\Services\WebPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\StreamedResponse;

class NotificationController extends Controller
{
    private const MAX_CONCURRENT_SSE_STREAMS_PER_USER = 2;
    private const SSE_LOCK_TTL_SECONDS = 30;
    private const EXTRA_ADMIN_BROADCAST_TYPES = [
        'fraud_alert',
        'fraud_alerts',
        'security_alert',
        'admin_alert',
        'system_security',
        'subscription_expired',
        'subscription_expiring',
        'low_stock',
        'out_of_stock',
        'expired_batches',
        'expiring_soon',
        'damaged_goods_recorded',
        'shift_closed',
        'whatsapp_session_disconnected',
    ];
    public function __construct(
        private readonly WebPushService $webPush,
        private readonly NotificationDispatcher $dispatcher,
        private readonly NotificationEventRegistry $registry,
        private readonly OperationalAlertService $operationalAlerts,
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

    private function canManageRules(Request $request): bool
    {
        $user = $request->user();
        if (! $user) {
            return false;
        }
        if (method_exists($user, 'isSuperAdmin') && $user->isSuperAdmin()) {
            return true;
        }
        $userType = strtolower((string) ($user->user_type ?? ''));
        $role = $user->role_id ? \App\Models\Role::find($user->role_id) : null;
        $roleNameEn = strtolower(trim((string) ($role?->name_en ?? '')));

        if ($role) {
            if (! $role->is_active || in_array($roleNameEn, ['cashier', 'driver', 'courier'], true)) {
                return false;
            }
            if (in_array($roleNameEn, ['super admin', 'store admin', 'manager', 'supervisor', 'accountant'], true)) {
                return true;
            }
        }

        return in_array($userType, ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager', 'accountant'], true);
    }

    private function canManageBroadcasts(Request $request): bool
    {
        $user = $request->user();
        if (! $user) {
            return false;
        }
        if (method_exists($user, 'isSuperAdmin') && $user->isSuperAdmin()) {
            return true;
        }
        $userType = strtolower((string) ($user->user_type ?? ''));
        $role = $user->role_id ? \App\Models\Role::find($user->role_id) : null;
        $roleNameEn = strtolower(trim((string) ($role?->name_en ?? '')));

        if ($role) {
            if (! $role->is_active || in_array($roleNameEn, ['cashier', 'driver', 'courier', 'delivery', 'waiter', 'kitchen'], true)) {
                return false;
            }
            if (in_array($roleNameEn, ['super admin', 'store admin', 'store manager', 'manager', 'supervisor', 'owner', 'admin'], true)) {
                return true;
            }
        }

        return in_array($userType, ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager'], true);
    }

    /**
     * @return array<int, string>
     */
    private function adminBroadcastTypes(): array
    {
        $types = self::EXTRA_ADMIN_BROADCAST_TYPES;
        foreach (NotificationEventRegistry::catalog() as $code => $def) {
            if (($def['audience'] ?? '') === 'admin') {
                $types[] = (string) $code;
            }
        }

        return array_values(array_unique($types));
    }

    private function isAdminBroadcastType(?string $type): bool
    {
        $normalized = strtolower(trim((string) $type));
        if ($normalized === '') {
            return false;
        }

        return in_array($normalized, $this->adminBroadcastTypes(), true)
            || str_starts_with($normalized, 'fraud')
            || str_starts_with($normalized, 'security')
            || str_starts_with($normalized, 'admin_');
    }

    private function scopeTenantOnly($query, ?int $tenantId)
    {
        if ($tenantId !== null) {
            return $query->where('tenant_id', $tenantId);
        }

        return $query->whereNull('tenant_id');
    }

    private function scopeVisibleNotifications($query, ?int $tenantId, ?int $userId, bool $includeAdminBroadcasts = false)
    {
        $this->scopeTenantOnly($query, $tenantId);

        $adminTypes = $this->adminBroadcastTypes();

        return $query->where(function ($sub) use ($userId, $includeAdminBroadcasts, $adminTypes) {
            $sub->where('user_id', $userId)
                ->orWhere(function ($broadcast) use ($includeAdminBroadcasts, $adminTypes) {
                    $broadcast->whereNull('user_id');
                    if (! $includeAdminBroadcasts && $adminTypes !== []) {
                        $broadcast->whereNotIn('type', $adminTypes);
                    }
                });
        });
    }

    private function scopeUnreadForUser($query, int $userId)
    {
        if (! Schema::hasTable('notification_reads')) {
            return $query->whereNull('read_at');
        }

        return $query->where(function ($sub) use ($userId) {
            $sub->where(function ($personal) {
                $personal->whereNotNull('user_id')->whereNull('read_at');
            })->orWhere(function ($broadcast) use ($userId) {
                $broadcast->whereNull('user_id')
                    ->whereNotExists(function ($exists) use ($userId) {
                        $exists->select(DB::raw(1))
                            ->from('notification_reads')
                            ->whereColumn('notification_reads.notification_id', 'app_notifications.id')
                            ->where('notification_reads.user_id', $userId);
                    });
            });
        });
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, array<string, mixed>>
     */
    private function hydratePerUserReadState(array $rows, int $userId): array
    {
        if ($rows === [] || ! Schema::hasTable('notification_reads')) {
            return $rows;
        }

        $broadcastIds = [];
        foreach ($rows as $row) {
            if (($row['user_id'] ?? null) === null && isset($row['id'])) {
                $broadcastIds[] = (int) $row['id'];
            }
        }

        if ($broadcastIds === []) {
            return $rows;
        }

        $readMap = DB::table('notification_reads')
            ->where('user_id', $userId)
            ->whereIn('notification_id', $broadcastIds)
            ->pluck('read_at', 'notification_id')
            ->all();

        foreach ($rows as &$row) {
            if (($row['user_id'] ?? null) === null && isset($row['id'])) {
                $id = (int) $row['id'];
                $row['read_at'] = $readMap[$id] ?? null;
            }
        }
        unset($row);

        return $rows;
    }

    private function pushSubscriptionQuery(?int $tenantId)
    {
        if ($tenantId === null) {
            return PushSubscription::withoutGlobalScopes()->whereNull('tenant_id');
        }

        return PushSubscription::query()->where('tenant_id', $tenantId);
    }

    /**
     * Read-only aggregated operational alerts + persistent in-app notifications feed + push status.
     * DB sync and Web Push dispatch run via scheduled `notifications:sync-operational` and real-time events.
     */
    public function overview(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        $userType = strtolower((string) ($request->user()?->user_type ?? ''));
        $canViewSecurity = in_array($userType, ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager'], true)
            || ($request->user() && $request->user()->hasActionPermission('settings_general'));

        ['counts' => $counts, 'items' => $items] = $this->operationalAlerts->collect($tenantId, $canViewSecurity);

        $preferences = $this->dispatcher->resolvePreferences($userId);
        $hasNotifTable = Schema::hasTable('app_notifications');

        $notifications = [];
        $unreadCount = 0;
        $includeAdminBroadcasts = $this->canManageBroadcasts($request);
        if ($hasNotifTable && $userId !== null) {
            $baseQuery = AppNotification::query();
            $this->scopeVisibleNotifications($baseQuery, $tenantId, $userId, $includeAdminBroadcasts);

            $unreadCount = (int) $this->scopeUnreadForUser(clone $baseQuery, $userId)->count();
            $notifications = $this->hydratePerUserReadState(
                (clone $baseQuery)
                    ->orderByDesc('id')
                    ->limit(20)
                    ->get(['id', 'user_id', 'type', 'severity', 'title', 'body', 'href', 'meta', 'read_at', 'created_at'])
                    ->toArray(),
                $userId,
            );
        }

        $subscriptionCount = 0;
        if (Schema::hasTable('push_subscriptions') && $userId !== null) {
            $subscriptionCount = (int) $this->pushSubscriptionQuery($tenantId)
                ->active()
                ->where('user_id', $userId)
                ->count();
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
     * Lightweight Server-Sent Events (SSE) stream for real-time notification updates.
     * Caps each connection at ~24s to stay friendly with PHP-FPM workers; clients reconnect cleanly.
     */
    public function stream(Request $request): StreamedResponse|JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);
        $includeAdminBroadcasts = $this->canManageBroadcasts($request);
        $lastSeenId = max(0, (int) $request->query('last_id', 0));
        $lastUnread = $request->has('last_unread') ? (int) $request->query('last_unread', -1) : -1;

        $acquiredLock = null;
        if ($userId !== null) {
            $tenantKey = $tenantId !== null ? "t{$tenantId}" : 'global';
            for ($slot = 1; $slot <= self::MAX_CONCURRENT_SSE_STREAMS_PER_USER; $slot++) {
                $candidate = Cache::lock(
                    "notif_sse_stream:{$tenantKey}:u{$userId}:slot{$slot}",
                    self::SSE_LOCK_TTL_SECONDS,
                );
                if ($candidate->get()) {
                    $acquiredLock = $candidate;
                    break;
                }
            }

            if ($acquiredLock === null) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تم الوصول للحد الأقصى من اتصالات البث الحي المتزامنة للإشعارات.',
                    'code' => 'NOTIFICATION_STREAM_LIMIT',
                ], 429);
            }
        }

        return response()->stream(function () use ($tenantId, $userId, $includeAdminBroadcasts, $lastSeenId, $lastUnread, $acquiredLock) {
            try {
                if (! $userId || ! Schema::hasTable('app_notifications')) {
                    echo ": disabled\n\n";
                    @ob_flush();
                    flush();
                    return;
                }

                $deadline = time() + 24;
                $currentLatest = $lastSeenId;
                $currentUnread = $lastUnread;
                $sentInitial = false;

                while (! connection_aborted() && time() < $deadline) {
                    $baseQuery = AppNotification::query();
                    $this->scopeVisibleNotifications($baseQuery, $tenantId, $userId, $includeAdminBroadcasts);

                    $unreadCount = (int) $this->scopeUnreadForUser(clone $baseQuery, $userId)->count();
                    $latestId = (int) ((clone $baseQuery)->max('id') ?? 0);

                    if (! $sentInitial || $latestId !== $currentLatest || $unreadCount !== $currentUnread) {
                        $sentInitial = true;
                        $currentLatest = $latestId;
                        $currentUnread = $unreadCount;
                        $latest = $this->hydratePerUserReadState(
                            (clone $baseQuery)
                                ->orderByDesc('id')
                                ->limit(20)
                                ->get(['id', 'user_id', 'type', 'severity', 'title', 'body', 'href', 'meta', 'read_at', 'created_at'])
                                ->toArray(),
                            $userId,
                        );

                        $payload = json_encode([
                            'unread_count' => $unreadCount,
                            'latest_id' => $latestId,
                            'notifications' => $latest,
                            'ts' => now()->toIso8601String(),
                        ], JSON_UNESCAPED_UNICODE);

                        echo "event: notifications\n";
                        echo "data: {$payload}\n\n";
                    } else {
                        echo ": ping\n\n";
                    }

                    if (ob_get_level() > 0) {
                        @ob_flush();
                    }
                    flush();

                    if (time() + 3 >= $deadline) {
                        break;
                    }
                    sleep(3);
                }
            } finally {
                $acquiredLock?->release();
            }
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=utf-8',
            'Cache-Control' => 'no-cache, no-transform',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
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

        $includeAdminBroadcasts = $this->canManageBroadcasts($request);
        $query = AppNotification::query();
        $this->scopeVisibleNotifications($query, $tenantId, $userId, $includeAdminBroadcasts);

        if ($request->boolean('unread_only')) {
            $this->scopeUnreadForUser($query, $userId);
        }
        $severity = trim((string) $request->input('severity', ''));
        if (in_array($severity, ['info', 'warning', 'critical'], true)) {
            $query->where('severity', $severity);
        }
        $type = trim((string) $request->input('type', ''));
        if ($type !== '') {
            $query->where('type', $type);
        }
        $search = trim((string) $request->input('q', ''));
        if ($search !== '') {
            $query->where(function ($sub) use ($search) {
                $sub->where('title', 'like', "%{$search}%")
                    ->orWhere('body', 'like', "%{$search}%")
                    ->orWhere('type', 'like', "%{$search}%");
            });
        }

        $perPage = min(50, max(5, (int) $request->input('per_page', 20)));
        $rows = $query->orderByDesc('id')->paginate($perPage);

        $items = $this->hydratePerUserReadState(
            collect($rows->items())->map(static fn ($row) => $row->toArray())->all(),
            $userId,
        );

        $unreadQuery = AppNotification::query();
        $this->scopeVisibleNotifications($unreadQuery, $tenantId, $userId, $includeAdminBroadcasts);
        $unreadCount = (int) $this->scopeUnreadForUser($unreadQuery, $userId)->count();

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'meta' => [
                'unread_count' => $unreadCount,
                'current_page' => $rows->currentPage(),
                'last_page' => $rows->lastPage(),
                'total' => $rows->total(),
            ],
        ]);
    }

    /**
     * Delete a single notification owned by the current user (or a broadcast by a manager).
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'error', 'message' => 'غير متاح حالياً.'], 404);
        }

        $includeAdminBroadcasts = $this->canManageBroadcasts($request);
        $notification = $this->scopeTenantOnly(AppNotification::query()->where('id', $id), $tenantId)->first();

        if (! $notification) {
            return response()->json(['status' => 'error', 'message' => 'الإشعار غير موجود.'], 404);
        }

        if ($notification->user_id === null) {
            if (! $includeAdminBroadcasts) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'غير مصرح لك بحذف الإشعارات العامة للمتجر.',
                    'code' => 'BROADCAST_DELETE_FORBIDDEN',
                ], 403);
            }
        } elseif ((int) $notification->user_id !== $userId) {
            return response()->json(['status' => 'error', 'message' => 'الإشعار غير موجود.'], 404);
        }

        if ($notification->user_id === null && Schema::hasTable('notification_reads')) {
            DB::table('notification_reads')->where('notification_id', $notification->id)->delete();
        }
        $notification->delete();

        $unreadQuery = AppNotification::query();
        $this->scopeVisibleNotifications($unreadQuery, $tenantId, $userId, $includeAdminBroadcasts);

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الإشعار.',
            'data' => [
                'id' => $id,
                'unread_count' => (int) $this->scopeUnreadForUser($unreadQuery, $userId)->count(),
            ],
        ]);
    }

    /**
     * Clear all read personal notifications owned by the current user.
     * Shared broadcasts (`user_id IS NULL`) are never deleted globally by this action.
     */
    public function clearRead(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'success', 'data' => ['deleted' => 0]]);
        }

        $query = AppNotification::query()
            ->where('user_id', $userId)
            ->whereNotNull('read_at');
        $this->scopeTenantOnly($query, $tenantId);
        $deleted = $query->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم تنظيف الإشعارات المقروءة.',
            'data' => ['deleted' => $deleted],
        ]);
    }

    /**
     * Mark a single notification as read (per-user tracking for shared broadcasts).
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'error', 'message' => 'غير متاح حالياً.'], 404);
        }

        $includeAdminBroadcasts = $this->canManageBroadcasts($request);
        $notification = $this->scopeTenantOnly(AppNotification::query()->where('id', $id), $tenantId)->first();

        if (! $notification) {
            return response()->json(['status' => 'error', 'message' => 'الإشعار غير موجود.'], 404);
        }

        if ($notification->user_id === null) {
            if (! $includeAdminBroadcasts && $this->isAdminBroadcastType($notification->type)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'غير مصرح لك بالوصول إلى هذا الإشعار الإداري.',
                    'code' => 'ADMIN_BROADCAST_FORBIDDEN',
                ], 403);
            }

            $readAt = now();
            if (Schema::hasTable('notification_reads')) {
                DB::table('notification_reads')->updateOrInsert(
                    [
                        'notification_id' => $notification->id,
                        'user_id' => $userId,
                    ],
                    [
                        'tenant_id' => $tenantId,
                        'read_at' => $readAt,
                        'updated_at' => $readAt,
                        'created_at' => $readAt,
                    ],
                );
            } elseif ($includeAdminBroadcasts && $notification->read_at === null) {
                $notification->update(['read_at' => $readAt]);
            }

            $readAtIso = $readAt->toIso8601String();
        } elseif ((int) $notification->user_id !== $userId) {
            return response()->json(['status' => 'error', 'message' => 'الإشعار غير موجود.'], 404);
        } else {
            if ($notification->read_at === null) {
                $notification->update(['read_at' => now()]);
            }
            $readAtIso = $notification->read_at?->toIso8601String();
        }

        $unreadQuery = AppNotification::query();
        $this->scopeVisibleNotifications($unreadQuery, $tenantId, $userId, $includeAdminBroadcasts);

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $notification->id,
                'read_at' => $readAtIso,
                'unread_count' => (int) $this->scopeUnreadForUser($unreadQuery, $userId)->count(),
            ],
        ]);
    }

    /**
     * Mark all visible notifications as read for the current user (without mutating shared broadcasts globally).
     */
    public function markAllRead(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId || !Schema::hasTable('app_notifications')) {
            return response()->json(['status' => 'success', 'data' => ['updated' => 0, 'unread_count' => 0]]);
        }

        $now = now();
        $personalQuery = AppNotification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at');
        $this->scopeTenantOnly($personalQuery, $tenantId);
        $updated = $personalQuery->update(['read_at' => $now]);

        if (Schema::hasTable('notification_reads')) {
            $includeAdminBroadcasts = $this->canManageBroadcasts($request);
            $broadcastQuery = AppNotification::query()->whereNull('user_id');
            $this->scopeTenantOnly($broadcastQuery, $tenantId);
            if (! $includeAdminBroadcasts) {
                $broadcastQuery->whereNotIn('type', $this->adminBroadcastTypes());
            }
            $unreadBroadcastIds = $this->scopeUnreadForUser($broadcastQuery, $userId)
                ->pluck('id')
                ->all();

            foreach ($unreadBroadcastIds as $broadcastId) {
                DB::table('notification_reads')->updateOrInsert(
                    [
                        'notification_id' => (int) $broadcastId,
                        'user_id' => $userId,
                    ],
                    [
                        'tenant_id' => $tenantId,
                        'read_at' => $now,
                        'updated_at' => $now,
                        'created_at' => $now,
                    ],
                );
                $updated++;
            }
        }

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
        $subscription = $this->pushSubscriptionQuery($tenantId)->updateOrCreate(
            [
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'endpoint_hash' => $hash,
            ],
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
        $query = $this->pushSubscriptionQuery($tenantId)->where('user_id', $userId);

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
     * List all unified notification events with resolved per-tenant (and optional branch) channels and templates.
     */
    public function events(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $branchId = null;
        $rawBranchId = $request->query('branch_id');
        if ($rawBranchId !== null && $rawBranchId !== '' && $rawBranchId !== 'all') {
            $candidate = (int) $rawBranchId;
            if ($candidate <= 0 || $tenantId === null || !Schema::hasTable('branches')) {
                return response()->json(['status' => 'error', 'message' => 'الفرع المحدد غير صالح.'], 422);
            }
            $exists = \App\Models\Branch::withoutGlobalScopes()
                ->where('id', $candidate)
                ->where('tenant_id', $tenantId)
                ->exists();
            if (!$exists) {
                return response()->json(['status' => 'error', 'message' => 'الفرع المحدد غير موجود.'], 404);
            }
            $branchId = $candidate;
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'categories' => NotificationEventRegistry::CATEGORIES,
                'events' => $this->registry->listResolved($tenantId, $branchId),
                'canonical_whatsapp_templates' => \App\Services\WhatsApp\WhatsAppMessageComposer::defaultTemplates(),
                'variables_catalog' => NotificationEventRegistry::variableCatalog(),
                'branches' => TemplateCenterController::activeBranchesForTenant($tenantId),
                'selected_branch_id' => $branchId,
                'rules_table_ready' => Schema::hasTable('notification_event_rules'),
                'branch_overrides_ready' => Schema::hasTable('notification_event_rules')
                    && Schema::hasColumn('notification_event_rules', 'branch_id'),
                'revisions_table_ready' => Schema::hasTable('template_revisions'),
                'can_manage_rules' => $this->canManageRules($request),
            ],
        ]);
    }

    /**
     * Update channel toggles and/or templates for a specific unified event (tenant-wide or branch override).
     */
    public function updateEvent(Request $request, string $code): JsonResponse
    {
        $def = NotificationEventRegistry::find($code);
        if (!$def) {
            return response()->json(['status' => 'error', 'message' => 'الحدث غير موجود.'], 404);
        }

        if (!Schema::hasTable('notification_event_rules')) {
            return response()->json([
                'status' => 'error',
                'message' => 'جدول قواعد وقوالب الإشعارات غير مفعّل بعد. يرجى تشغيل الترحيلات.',
            ], 503);
        }

        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        $validated = $request->validate([
            'branch_id' => ['sometimes', 'nullable', 'integer'],
            'is_active' => ['sometimes', 'boolean'],
            'in_app_enabled' => ['sometimes', 'boolean'],
            'device_enabled' => ['sometimes', 'boolean'],
            'whatsapp_enabled' => ['sometimes', 'boolean'],
            'whatsapp_attach_pdf' => ['sometimes', 'boolean'],
            'severity' => ['sometimes', 'nullable', 'in:info,warning,critical'],
            'title_template' => ['sometimes', 'nullable', 'string', 'max:190'],
            'body_template' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'whatsapp_template' => ['sometimes', 'nullable', 'string', 'max:4000'],
            'change_summary' => ['sometimes', 'nullable', 'string', 'max:190'],
        ]);

        $branchId = null;
        $hasBranchColumn = Schema::hasColumn('notification_event_rules', 'branch_id');
        $hasPdfColumn = Schema::hasColumn('notification_event_rules', 'whatsapp_attach_pdf');

        if (array_key_exists('branch_id', $validated) && $validated['branch_id'] !== null) {
            if (!$hasBranchColumn) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'تخصيص الفروع غير مفعّل بعد. يرجى تشغيل الترحيلات.',
                ], 503);
            }
            $candidate = (int) $validated['branch_id'];
            $exists = $tenantId !== null
                && Schema::hasTable('branches')
                && \App\Models\Branch::withoutGlobalScopes()
                    ->where('id', $candidate)
                    ->where('tenant_id', $tenantId)
                    ->exists();
            if (!$exists) {
                return response()->json(['status' => 'error', 'message' => 'الفرع المحدد غير موجود أو لا ينتمي لهذا المتجر.'], 404);
            }
            $branchId = $candidate;
        }

        $defaults = $def['default_channels'];
        $ruleQuery = NotificationEventRule::query()->where('event_code', $code);
        if ($tenantId !== null) {
            $ruleQuery->where('tenant_id', $tenantId);
        } else {
            $ruleQuery->whereNull('tenant_id');
        }
        if ($hasBranchColumn) {
            if ($branchId !== null) {
                $ruleQuery->where('branch_id', $branchId);
            } else {
                $ruleQuery->whereNull('branch_id');
            }
        }
        $rule = $ruleQuery->first();
        if (!$rule) {
            // Seed a new branch override from the resolved tenant-wide rule so unchanged fields inherit cleanly.
            $baseResolved = $branchId !== null ? $this->registry->resolve($tenantId, $code, null) : null;
            $rule = new NotificationEventRule([
                'tenant_id' => $tenantId,
                'event_code' => $code,
                ...($hasBranchColumn ? ['branch_id' => $branchId] : []),
                'is_active' => $baseResolved ? (bool) $baseResolved['is_active'] : true,
                'in_app_enabled' => $baseResolved ? (bool) $baseResolved['in_app_enabled'] : (bool) ($defaults['in_app'] ?? false),
                'device_enabled' => $baseResolved ? (bool) $baseResolved['device_enabled'] : (bool) ($defaults['device'] ?? false),
                'whatsapp_enabled' => $baseResolved ? (bool) $baseResolved['whatsapp_enabled'] : (bool) ($defaults['whatsapp'] ?? false),
                ...($hasPdfColumn ? [
                    'whatsapp_attach_pdf' => $baseResolved
                        ? (bool) ($baseResolved['whatsapp_attach_pdf'] ?? false)
                        : NotificationEventRegistry::defaultAttachPdfFor($code),
                ] : []),
            ]);
        }

        $fields = ['is_active', 'in_app_enabled', 'device_enabled', 'whatsapp_enabled', 'severity', 'title_template', 'body_template', 'whatsapp_template'];
        if ($hasPdfColumn) {
            $fields[] = 'whatsapp_attach_pdf';
        }
        $changedLabels = [];
        $labelMap = [
            'is_active' => 'تفعيل الحدث',
            'in_app_enabled' => 'إشعار النظام',
            'device_enabled' => 'إشعار الجهاز',
            'whatsapp_enabled' => 'إشعار واتساب',
            'whatsapp_attach_pdf' => 'إرفاق PDF',
            'severity' => 'الأولوية',
            'title_template' => 'العنوان',
            'body_template' => 'النص',
            'whatsapp_template' => 'قالب واتساب',
        ];
        foreach ($fields as $field) {
            if (array_key_exists($field, $validated)) {
                $val = $validated[$field];
                if (is_string($val) && trim($val) === '' && in_array($field, ['severity', 'title_template', 'body_template', 'whatsapp_template'], true)) {
                    $val = null;
                }
                if ($rule->{$field} !== $val) {
                    $changedLabels[] = $labelMap[$field] ?? $field;
                }
                $rule->{$field} = $val;
            }
        }
        $rule->updated_by = $userId;
        $rule->save();

        $summary = isset($validated['change_summary']) && trim((string) $validated['change_summary']) !== ''
            ? trim((string) $validated['change_summary'])
            : ($changedLabels !== [] ? 'تعديل: ' . implode('، ', array_slice($changedLabels, 0, 4)) : 'حفظ القاعدة');

        NotificationEventRegistry::recordRevision(
            $tenantId,
            $branchId,
            'notification_event',
            $code,
            [
                'is_active' => (bool) $rule->is_active,
                'in_app_enabled' => (bool) $rule->in_app_enabled,
                'device_enabled' => (bool) $rule->device_enabled,
                'whatsapp_enabled' => (bool) $rule->whatsapp_enabled,
                'whatsapp_attach_pdf' => $hasPdfColumn ? (bool) $rule->whatsapp_attach_pdf : false,
                'severity' => $rule->severity,
                'title_template' => $rule->title_template,
                'body_template' => $rule->body_template,
                'whatsapp_template' => $rule->whatsapp_template,
            ],
            $summary,
            $userId,
        );

        $waSynced = false;
        // Only sync back into the shared WhatsApp templates library for tenant-wide rules (never branch overrides).
        if ($branchId === null && array_key_exists('whatsapp_template', $validated) && $rule->whatsapp_template !== null && trim($rule->whatsapp_template) !== '') {
            $waSynced = $this->registry->syncLinkedWhatsAppTemplate($tenantId, $code, $rule->whatsapp_template);
        }

        $message = $branchId !== null
            ? 'تم حفظ تخصيص الحدث لهذا الفرع بنجاح.'
            : ($waSynced
                ? 'تم حفظ إعدادات وقالب الحدث ومزامنته مع مكتبة قوالب واتساب.'
                : 'تم حفظ إعدادات وقالب الحدث بنجاح.');

        return response()->json([
            'status' => 'success',
            'message' => $message,
            'data' => $this->registry->resolve($tenantId, $code, $branchId),
            'whatsapp_template_synced' => $waSynced,
        ]);
    }

    /**
     * Reset a specific event back to canonical defaults (or remove a branch override so it inherits tenant-wide settings).
     */
    public function resetEvent(Request $request, string $code): JsonResponse
    {
        if (!NotificationEventRegistry::find($code)) {
            return response()->json(['status' => 'error', 'message' => 'الحدث غير موجود.'], 404);
        }

        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);
        $rawBranchId = $request->input('branch_id', $request->query('branch_id'));
        $branchId = ($rawBranchId !== null && $rawBranchId !== '' && $rawBranchId !== 'all') ? (int) $rawBranchId : null;
        $hasBranchColumn = Schema::hasTable('notification_event_rules')
            && Schema::hasColumn('notification_event_rules', 'branch_id');
        $hasPdfColumn = Schema::hasTable('notification_event_rules')
            && Schema::hasColumn('notification_event_rules', 'whatsapp_attach_pdf');

        if (Schema::hasTable('notification_event_rules')) {
            $query = NotificationEventRule::query()->where('event_code', $code);
            if ($tenantId !== null) {
                $query->where('tenant_id', $tenantId);
            } else {
                $query->whereNull('tenant_id');
            }
            if ($hasBranchColumn) {
                if ($branchId !== null) {
                    $query->where('branch_id', $branchId);
                } else {
                    $query->whereNull('branch_id');
                }
            }
            $existing = $query->first();
            if ($existing) {
                NotificationEventRegistry::recordRevision(
                    $tenantId,
                    $branchId,
                    'notification_event',
                    $code,
                    [
                        'is_active' => (bool) $existing->is_active,
                        'in_app_enabled' => (bool) $existing->in_app_enabled,
                        'device_enabled' => (bool) $existing->device_enabled,
                        'whatsapp_enabled' => (bool) $existing->whatsapp_enabled,
                        'whatsapp_attach_pdf' => $hasPdfColumn ? (bool) $existing->whatsapp_attach_pdf : false,
                        'severity' => $existing->severity,
                        'title_template' => $existing->title_template,
                        'body_template' => $existing->body_template,
                        'whatsapp_template' => $existing->whatsapp_template,
                    ],
                    $branchId !== null ? 'نسخة احتياطية قبل إلغاء تخصيص الفرع' : 'نسخة احتياطية قبل إعادة التعيين للافتراضي',
                    $userId,
                );
                $existing->delete();
            }
        }

        return response()->json([
            'status' => 'success',
            'message' => $branchId !== null
                ? 'تم إلغاء تخصيص الفرع وإعادة الوراثة من القاعدة العامة.'
                : 'تمت إعادة الحدث إلى القالب الافتراضي.',
            'data' => $this->registry->resolve($tenantId, $code, $branchId),
        ]);
    }

    /**
     * Send a real test notification for a specific event across enabled channels
     * (in-app + device push + optional WhatsApp test phone).
     */
    public function testEvent(Request $request, string $code): JsonResponse
    {
        if (!NotificationEventRegistry::find($code)) {
            return response()->json(['status' => 'error', 'message' => 'الحدث غير موجود.'], 404);
        }

        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);
        if (!$userId) {
            return response()->json(['status' => 'error', 'message' => 'غير مصرح.'], 401);
        }

        $sampleVars = [
            'client_name' => 'عميل تجريبي',
            'invoice_no' => 'INV-TEST-101',
            'order_no' => 'ORD-TEST-202',
            'ticket_no' => 'MNT-TEST-303',
            'shift_no' => 'SHF-12',
            'voucher_no' => 'DMG-05',
            'transfer_no' => 'TRF-09',
            'cashier_name' => (string) ($request->user()?->name ?: 'كاشير'),
            'amount' => '250.00 ج.م',
            'paid_amount' => '250.00 ج.م',
            'remaining_amount' => '0.00 ج.م',
            'difference' => '0.00 ج.م',
            'status' => 'قيد التجهيز',
            'reason' => 'تجربة النظام',
            'count' => '5',
            'product_name' => 'منتج تجريبي',
            'warehouse_name' => 'المخزن الرئيسي',
            'session_name' => 'جلسة المتجر',
            'days_left' => '3',
            'otp_code' => '482913',
            'ttl_minutes' => '5',
            'message_preview' => 'مرحباً، هل المنتج متوفر حالياً؟',
            'phone' => '+201000000000',
            'pdf_url' => rtrim((string) config('app.url', ''), '/') . '/admin/sales/invoices',
        ];

        $waPhone = trim((string) $request->input('whatsapp_phone', ''));
        $result = $this->dispatcher->emit($code, [
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'vars' => $sampleVars,
            'whatsapp_phone' => $waPhone !== '' ? $waPhone : null,
            'whatsapp_name' => 'عميل تجريبي',
            'sync' => true,
            'force_channels' => [
                'in_app' => $request->boolean('in_app', true),
                'device' => $request->boolean('device', true),
                'whatsapp' => $waPhone !== '',
            ],
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إرسال تجربة الحدث بنجاح.',
            'data' => $result,
        ]);
    }

    /**
     * Send a real test notification (persisted in-app + dispatched to device push subscriptions).
     * Uses a daily dedupe key when ?replace=1 so repeated tests never flood the unread badge.
     */
    public function sendTest(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $userId = $this->resolveUserId($request);

        if (!$userId) {
            return response()->json(['status' => 'error', 'message' => 'غير مصرح.'], 401);
        }

        $title = trim((string) $request->input('title', 'إشعار تجريبي من مُقترن كاشير'));
        $body = trim((string) $request->input('body', 'يعمل نظام الإشعارات داخل الموقع وعلى الجهاز بنجاح.'));

        $result = $this->dispatcher->send([
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'type' => 'test',
            'severity' => 'info',
            'title' => $title !== '' ? $title : 'إشعار تجريبي من مُقترن كاشير',
            'body' => $body !== '' ? $body : 'تم التحقق بنجاح من عمل نظام الإشعارات.',
            'href' => '/admin/notifications',
            'send_device' => true,
            'sync' => true,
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

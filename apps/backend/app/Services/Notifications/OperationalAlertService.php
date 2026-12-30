<?php

declare(strict_types=1);

namespace App\Services\Notifications;

use App\Models\User;
use App\Services\NotificationDispatcher;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Collects live operational alerts for a tenant and persists them on a schedule
 * (keeps GET /notifications/overview strictly read-only).
 */
class OperationalAlertService
{
    public function __construct(
        private readonly NotificationDispatcher $dispatcher,
        private readonly NotificationEventRegistry $registry,
    ) {
    }

    /**
     * Collect real-time operational alert items and counts for a tenant.
     *
     * @return array{counts: array<string, int>, items: array<int, array<string, mixed>>}
     */
    public function collect(?int $tenantId, bool $includeSecurity = true): array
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

        if (Schema::hasTable('delivery_orders')) {
            $pendingDeliveryQuery = DB::table('delivery_orders')->where('status', 'pending');
            $applyTenant($pendingDeliveryQuery, $tenantId);
            $counts['pending_deliveries'] = (int) $pendingDeliveryQuery->count();

            $failedDeliveryQuery = DB::table('delivery_orders')->where('status', 'failed');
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

        if (Schema::hasTable('sales_invoices')) {
            $suspendedQuery = DB::table('sales_invoices')->where('status', 'suspended');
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

        if ($includeSecurity && Schema::hasTable('fraud_alerts')) {
            $fraudQuery = DB::table('fraud_alerts')->where('is_resolved', false);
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

    /**
     * Sync active operational alerts into persistent `app_notifications` for a tenant's managers.
     *
     * @return array{alerts_found: int, notifications_dispatched: int}
     */
    public function syncTenant(?int $tenantId): array
    {
        if (! Schema::hasTable('app_notifications') || ! Schema::hasTable('users')) {
            return ['alerts_found' => 0, 'notifications_dispatched' => 0];
        }

        ['items' => $items] = $this->collect($tenantId, true);
        if (empty($items)) {
            return ['alerts_found' => 0, 'notifications_dispatched' => 0];
        }

        $today = now()->toDateString();
        $usersQuery = User::query();
        if ($tenantId !== null) {
            $usersQuery->where('tenant_id', $tenantId);
        } else {
            $usersQuery->whereNull('tenant_id');
        }
        if (Schema::hasColumn('users', 'is_active')) {
            $usersQuery->where('is_active', true);
        }
        $usersQuery->whereIn('user_type', ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager', 'supervisor']);
        $users = $usersQuery->get(['id', 'user_type']);

        if ($users->isEmpty()) {
            return ['alerts_found' => count($items), 'notifications_dispatched' => 0];
        }

        $dispatched = 0;

        foreach ($items as $item) {
            $eventCode = (string) $item['id'];
            $rendered = $this->registry->render(
                $eventCode,
                [
                    'count' => (string) $item['count'],
                    'date' => $today,
                    'order_no' => '-',
                    'store_name' => '',
                ],
                $tenantId,
            );
            $rule = $rendered['rule'];
            if (empty($rule['is_active']) || (empty($rule['in_app_enabled']) && empty($rule['device_enabled']))) {
                continue;
            }

            foreach ($users as $user) {
                $userType = strtolower((string) ($user->user_type ?? ''));
                if ($eventCode === 'fraud_alerts' && ! in_array($userType, ['super_admin', 'owner', 'admin', 'tenant_admin', 'manager'], true)) {
                    continue;
                }

                $prefs = $this->dispatcher->resolvePreferences((int) $user->id);
                if (is_array($prefs['alert_types']) && ! in_array($eventCode, $prefs['alert_types'], true)) {
                    continue;
                }

                $this->dispatcher->send([
                    'tenant_id' => $tenantId,
                    'user_id' => (int) $user->id,
                    'type' => $eventCode,
                    'severity' => (string) ($rendered['severity'] ?: $item['severity']),
                    'title' => (string) ($rendered['title'] ?: $item['title']),
                    'body' => (string) ($rendered['body'] ?: $item['description']),
                    'href' => (string) $item['href'],
                    'dedupe_key' => $eventCode . ':' . $today,
                    'meta' => ['count' => $item['count']],
                    'send_device' => (bool) ($rule['device_enabled'] ?? true),
                ]);
                $dispatched++;
            }
        }

        return [
            'alerts_found' => count($items),
            'notifications_dispatched' => $dispatched,
        ];
    }
}

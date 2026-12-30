<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Notifications\OperationalAlertService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SyncOperationalNotificationsCommand extends Command
{
    protected $signature = 'notifications:sync-operational {--tenant= : Sync a single tenant ID}';

    protected $description = 'Sync operational alerts (low stock, expired batches, pending deliveries, fraud alerts) into persistent notifications';

    public function handle(OperationalAlertService $service): int
    {
        $tenantOpt = $this->option('tenant');
        $tenantIds = [];

        if ($tenantOpt !== null && $tenantOpt !== '') {
            $tenantIds[] = (int) $tenantOpt;
        } else {
            if (Schema::hasTable('tenants')) {
                $query = DB::table('tenants');
                if (Schema::hasColumn('tenants', 'status')) {
                    $query->whereNotIn('status', ['suspended', 'deleted', 'cancelled']);
                }
                $tenantIds = $query->pluck('id')->map(static fn ($id) => (int) $id)->all();
            }
            $tenantIds[] = null; // Super-admin / unscoped notifications
        }

        $totalAlerts = 0;
        $totalDispatched = 0;

        foreach ($tenantIds as $tenantId) {
            try {
                if ($tenantId !== null) {
                    app()->instance('current_tenant_id', $tenantId);
                }
                $result = $service->syncTenant($tenantId);
                $totalAlerts += $result['alerts_found'];
                $totalDispatched += $result['notifications_dispatched'];
            } catch (\Throwable $e) {
                $this->warn('Failed syncing tenant ' . ($tenantId ?? 'global') . ': ' . $e->getMessage());
            }
        }

        $this->info("Operational notifications synced: {$totalAlerts} alert group(s), {$totalDispatched} dispatch(es).");

        return self::SUCCESS;
    }
}

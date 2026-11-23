<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\Tenant;
use Carbon\Carbon;

class CheckTenantSubscriptions extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tenants:check-subscriptions';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Evaluate tenant subscription expiration dates, apply grace periods, and suspend delinquent stores';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $now = Carbon::now();
        $this->info("Running subscription check at {$now}...");

        // 1. Move active tenants whose subscription has expired into grace period
        $expiringTenants = Tenant::where('is_active', true)
            ->where('subscription_status', 'active')
            ->whereNotNull('subscription_expires_at')
            ->where('subscription_expires_at', '<', $now)
            ->get();

        foreach ($expiringTenants as $tenant) {
            $tenant->update([
                'subscription_status' => 'grace_period',
                'grace_period_expires_at' => $now->copy()->addDays(3),
            ]);
            $this->warn("Tenant [{$tenant->slug}] moved to grace period (expires in 3 days).");
        }

        // 2. Suspend tenants whose grace period has expired
        $suspendedTenants = Tenant::where('is_active', true)
            ->where('subscription_status', 'grace_period')
            ->whereNotNull('grace_period_expires_at')
            ->where('grace_period_expires_at', '<', $now)
            ->get();

        foreach ($suspendedTenants as $tenant) {
            $tenant->update([
                'subscription_status' => 'suspended',
                'is_active' => false,
            ]);
            $this->error("Tenant [{$tenant->slug}] suspended due to expired grace period.");
        }

        $this->info("Subscription check completed. Active expiring: {$expiringTenants->count()}, Suspended: {$suspendedTenants->count()}");
        return 0;
    }
}

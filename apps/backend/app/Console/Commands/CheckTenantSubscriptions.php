<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Tenant;
use Carbon\Carbon;
use Illuminate\Console\Command;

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
    protected $description = 'Evaluate tenant subscription expiration dates, apply grace periods, and suspend delinquent or expired demo/trial stores';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $now = Carbon::now();
        $this->info("Running subscription check at {$now}...");

        // 1. Move active non-demo tenants whose subscription has expired into grace period
        $expiringTenants = Tenant::where('is_active', true)
            ->where('subscription_status', 'active')
            ->where(function ($query) {
                $query->where('is_demo', false)->orWhereNull('is_demo');
            })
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

        // 3. Suspend expired demo tenants
        $expiredDemoTenants = Tenant::where('is_active', true)
            ->where('is_demo', true)
            ->whereNotNull('demo_expires_at')
            ->where('demo_expires_at', '<', $now)
            ->get();

        foreach ($expiredDemoTenants as $tenant) {
            $tenant->update([
                'subscription_status' => 'suspended',
                'is_active' => false,
            ]);
            $this->error("Demo tenant [{$tenant->slug}] suspended due to demo expiration.");
        }

        // 4. Suspend trialing tenants past expiration
        $expiredTrialTenants = Tenant::where('is_active', true)
            ->where('subscription_status', 'trialing')
            ->whereNotNull('subscription_expires_at')
            ->where('subscription_expires_at', '<', $now)
            ->get();

        foreach ($expiredTrialTenants as $tenant) {
            $tenant->update([
                'subscription_status' => 'suspended',
                'is_active' => false,
            ]);
            $this->error("Trial tenant [{$tenant->slug}] suspended due to trial expiration.");
        }

        $this->info(
            "Subscription check completed. Active expiring: {$expiringTenants->count()}, "
            . "Grace suspended: {$suspendedTenants->count()}, "
            . "Demo suspended: {$expiredDemoTenants->count()}, "
            . "Trial suspended: {$expiredTrialTenants->count()}"
        );

        return 0;
    }
}

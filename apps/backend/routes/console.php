<?php

declare(strict_types=1);

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(function (): void {
    Cache::put('platform:scheduler_heartbeat', now()->toIso8601String(), now()->addMinutes(15));
})->name('platform:scheduler_heartbeat')->everyMinute();

Schedule::command('tenants:check-subscriptions')->hourly();
Schedule::command('platform:backup')->daily();
Schedule::command('digital-wallets:process-installments')->daily();
Schedule::command('whatsapp:send-reminders')->dailyAt('10:00');
Schedule::command('whatsapp:flush-queued')->everyFiveMinutes()->withoutOverlapping();
Schedule::command('notifications:sync-operational')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('billing:prune-checkouts')->daily();

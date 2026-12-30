<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\Tenant;
use App\Services\WhatsApp\WhatsAppAutomationService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

class SendWhatsAppRemindersCommand extends Command
{
    protected $signature = 'whatsapp:send-reminders {--dry-run : Preview counts without sending messages}';

    protected $description = 'Send automated daily WhatsApp debt reminders and expiring SaaS subscription alerts.';

    public function handle(WhatsAppAutomationService $automation): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $debtSent = 0;
        $saasSent = 0;

        $tenants = Tenant::where('is_active', true)->get();

        foreach ($tenants as $tenant) {
            // 1) SaaS subscription expiry alert (within 3 days) via central session
            if ($tenant->subscription_expires_at) {
                $daysLeft = (int) Carbon::now()->diffInDays($tenant->subscription_expires_at, false);
                if ($daysLeft >= 0 && $daysLeft <= 3) {
                    $msg = "تنبيه من منصة مقترن: اشتراك متجر ({$tenant->name}) سينتهي خلال {$daysLeft} أيام ({$tenant->subscription_expires_at->format('Y-m-d')}). يرجى التجديد لتجنب توقف الخدمة.";
                    if ($dryRun) {
                        $this->line("[DRY-RUN] SaaS alert -> {$tenant->name} ({$daysLeft}d left)");
                        $saasSent++;
                    } else {
                        if ($automation->sendSaasAlertToTenant($tenant, "sub_expiry_{$daysLeft}d", $msg)) {
                            $saasSent++;
                        }
                        try {
                            app(\App\Services\NotificationDispatcher::class)->emit('subscription_expiring', [
                                'tenant_id' => (int) $tenant->id,
                                'vars' => [
                                    'days_left' => (string) $daysLeft,
                                    'store_name' => (string) $tenant->name,
                                ],
                                'href' => '/admin/settings/subscription',
                                'dedupe_key' => "sub_exp:{$daysLeft}d:" . now()->toDateString(),
                                'force_channels' => ['whatsapp' => false],
                            ]);
                        } catch (\Throwable) {
                            // Never fail scheduled command due to push errors.
                        }
                    }
                }
            }

            // 2) Customer debt reminders (if tenant opted in via whatsapp_settings)
            if (! Schema::hasTable('customers')) {
                continue;
            }

            $settings = $automation->getTenantSettings((int) $tenant->id);
            if (empty($settings['auto_debt_reminders'])) {
                continue;
            }

            $minBalance = max(1.0, (float) ($settings['debt_reminder_min_balance'] ?? 100.0));
            $customers = Customer::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('current_balance', '>=', $minBalance)
                ->where(function ($q): void {
                    $q->whereNotNull('phone_1')->orWhereNotNull('phone_2');
                })
                ->limit(100)
                ->get();

            foreach ($customers as $customer) {
                if ($dryRun) {
                    $this->line("[DRY-RUN] Debt reminder -> {$tenant->name} / {$customer->name} ({$customer->current_balance})");
                    $debtSent++;
                } elseif ($automation->sendDebtReminder($customer, (float) $customer->current_balance)) {
                    $debtSent++;
                }
            }
        }

        $this->info("WhatsApp reminders complete: {$debtSent} debt reminders, {$saasSent} SaaS alerts.");

        return self::SUCCESS;
    }
}

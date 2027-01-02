<?php

namespace App\Providers;

use App\Models\CustomerFeedback;
use App\Models\User;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Policies\ProductFeedbackPolicy;
use App\Services\OtpDispatcher;
use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\PdfRendererManager;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Queue\Jobs\SyncJob;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(PdfRendererInterface::class, PdfRendererManager::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(CustomerFeedback::class, ProductFeedbackPolicy::class);

        RateLimiter::for('feedback-submit', static function (Request $request): Limit {
            $user = $request->user('sanctum') ?? $request->user();

            return Limit::perHour(5)->by('feedback-submit:'.($user?->id ?? $request->ip()));
        });

        RateLimiter::for('feedback-vote', static function (Request $request): Limit {
            $user = $request->user('sanctum') ?? $request->user();

            return Limit::perMinute(20)->by('feedback-vote:'.($user?->id ?? $request->ip()));
        });

        RateLimiter::for('feedback-public', static function (Request $request): Limit {
            return Limit::perMinute(60)->by('feedback-public:'.$request->ip());
        });

        RateLimiter::for('feedback-resend-webhook', static function (Request $request): Limit {
            $user = $request->user('sanctum') ?? $request->user();

            return Limit::perMinute(10)->by('feedback-resend-webhook:'.($user?->id ?? $request->ip()));
        });

        RateLimiter::for('orca-callback', static function (Request $request): Limit {
            return Limit::perMinute(60)->by('orca-callback:'.$request->ip());
        });

        $clearTenantContext = static function (object $event): void {
            if (isset($event->job) && $event->job instanceof SyncJob) {
                return;
            }

            app()->forgetInstance('current_tenant_id');
            app()->forgetInstance('bypass_tenant_scope');
            config(['tenant.current_id' => null]);
        };

        Queue::before($clearTenantContext);
        Queue::after($clearTenantContext);
        Queue::failing($clearTenantContext);
        Queue::exceptionOccurred($clearTenantContext);

        OtpDispatcher::viaWhatsAppUsing(function (
            User $user,
            string $otpCode,
            string $purpose,
            int $ttlMinutes,
            ?string $recipient,
        ): bool {
            $phone = PhoneNormalizer::toE164($recipient, $user->tenant_id);
            if ($phone === '') {
                return false;
            }

            $antiBan = app(\App\Services\WhatsApp\WhatsAppAntiBanGuard::class);
            if (! $antiBan->acquireCooldown("otp:{$phone}", 60)) {
                Log::info('WhatsApp OTP skipped due to 60s cooldown', ['phone' => $phone]);

                return false;
            }

            $session = $antiBan->pickSessionForPurpose($user->tenant_id ? (int) $user->tenant_id : null, 'otp');

            if (! $session) {
                Log::warning('No connected WhatsApp session available for OTP dispatch', [
                    'user_id' => $user->id,
                    'tenant_id' => $user->tenant_id,
                ]);

                return false;
            }

            $composer = app(\App\Services\WhatsApp\WhatsAppMessageComposer::class);
            $storeCtx = $composer->resolveStoreContext($session->tenant_id ? (int) $session->tenant_id : ($user->tenant_id ? (int) $user->tenant_id : null));

            $templateQuery = WhatsAppTemplate::withoutGlobalScopes()
                ->where('code', 'otp_code')
                ->where('is_active', true);
            if ($session->tenant_id) {
                $templateQuery->where('tenant_id', $session->tenant_id);
            } else {
                $templateQuery->whereNull('tenant_id');
            }
            $template = $templateQuery->first();

            $vars = [
                'client_name' => $user->name ?? '',
                'otp_code' => $otpCode,
                'ttl_minutes' => (string) $ttlMinutes,
                'purpose' => $purpose,
                'store_name' => $storeCtx['store_name'],
                'store_url' => $storeCtx['store_url'],
                'support_phone' => $storeCtx['support_phone'],
            ];

            $rawMessage = $template
                ? $template->render($vars)
                : $composer->renderDefault('otp_code', $vars);

            $message = $composer->decorate($rawMessage, $session, $session->tenant_id ? (int) $session->tenant_id : null, 'otp');

            $redactedMessage = preg_replace('/\b\d{4,8}\b/', '******', $message) ?? '******';

            try {
                $dispatch = app(WhatsAppProviderFactory::class)
                    ->forSession($session)
                    ->sendText($session, $phone, $message);

                WhatsAppMessageLog::withoutGlobalScopes()->create([
                    'tenant_id' => $session->tenant_id,
                    'session_id' => $session->id,
                    'recipient_phone' => $phone,
                    'recipient_name' => $user->name,
                    'message_body' => $redactedMessage,
                    'message_type' => 'otp',
                    'status' => $dispatch['status'],
                    'external_message_id' => $dispatch['external_message_id'],
                    'sent_at' => Carbon::now(),
                ]);

                return true;
            } catch (\Throwable $e) {
                Log::warning('WhatsApp OTP dispatch failed', [
                    'user_id' => $user->id,
                    'session_id' => $session->id,
                    'error' => $e->getMessage(),
                ]);

                WhatsAppMessageLog::withoutGlobalScopes()->create([
                    'tenant_id' => $session->tenant_id,
                    'session_id' => $session->id,
                    'recipient_phone' => $phone,
                    'recipient_name' => $user->name,
                    'message_body' => $redactedMessage,
                    'message_type' => 'otp',
                    'status' => 'failed',
                    'error_message' => $e->getMessage(),
                    'sent_at' => Carbon::now(),
                ]);

                return false;
            }
        });
    }
}

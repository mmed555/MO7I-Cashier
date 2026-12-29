<?php

namespace App\Providers;

use App\Models\User;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Services\OtpDispatcher;
use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\PdfRendererManager;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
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

            $sessionQuery = WhatsAppSession::withoutGlobalScopes()
                ->where('status', 'connected')
                ->orderByDesc('is_default')
                ->orderByDesc('last_active_at');

            $session = null;
            if ($user->tenant_id) {
                $session = (clone $sessionQuery)->where('tenant_id', $user->tenant_id)->first();
            }
            $session ??= (clone $sessionQuery)->whereNull('tenant_id')->first();

            if (! $session) {
                Log::warning('No connected WhatsApp session available for OTP dispatch', [
                    'user_id' => $user->id,
                    'tenant_id' => $user->tenant_id,
                ]);

                return false;
            }

            $template = WhatsAppTemplate::withoutGlobalScopes()
                ->where('code', 'otp_code')
                ->where('is_active', true)
                ->when($session->tenant_id, fn ($q) => $q->where('tenant_id', $session->tenant_id))
                ->first();

            $message = $template
                ? $template->render([
                    'client_name' => $user->name ?? '',
                    'otp_code' => $otpCode,
                    'ttl_minutes' => (string) $ttlMinutes,
                    'purpose' => $purpose,
                ])
                : "رمز التحقق الخاص بك هو: {$otpCode}\nصالح لمدة {$ttlMinutes} دقائق. لا تشارك هذا الرمز مع أي شخص.";

            try {
                $dispatch = app(WhatsAppProviderFactory::class)
                    ->forSession($session)
                    ->sendText($session, $phone, $message);

                WhatsAppMessageLog::withoutGlobalScopes()->create([
                    'tenant_id' => $session->tenant_id,
                    'session_id' => $session->id,
                    'recipient_phone' => $phone,
                    'recipient_name' => $user->name,
                    'message_body' => $message,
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
                    'message_body' => $message,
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

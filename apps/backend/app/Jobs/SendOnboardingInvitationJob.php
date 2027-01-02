<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\PasswordSetupToken;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * Generates a 256-bit CSPRNG onboarding password-setup token INSIDE handle()
 * (never stored on queue payloads or logged).
 *
 * ADR-0034 Rev 2.2.2 (ADR34-V22-002):
 * - NEVER checks users.password !== null (TenantProvisioningService.php:47 sets Str::random(12)).
 * - Sole authoritative completion signal:
 *   EXISTS (SELECT 1 FROM password_setup_tokens WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL).
 * - On retry/resend, DELETEs prior used_at IS NULL tokens for (user_id, tenant_id) so used_at stays pure.
 */
class SendOnboardingInvitationJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 3;

    public function __construct(
        public readonly int $tenantId,
        public readonly int $userId,
    ) {}

    public function handle(): void
    {
        $alreadyCompleted = PasswordSetupToken::query()
            ->where('user_id', $this->userId)
            ->where('tenant_id', $this->tenantId)
            ->whereNotNull('used_at')
            ->exists();

        if ($alreadyCompleted) {
            return;
        }

        $user = User::query()
            ->whereKey($this->userId)
            ->where('tenant_id', $this->tenantId)
            ->first();

        if (! $user || ! $user->email) {
            Log::warning('onboarding.invite.user_not_found', [
                'tenant_id' => $this->tenantId,
                'user_id' => $this->userId,
            ]);
            return;
        }

        $rawToken = bin2hex(random_bytes(32)); // 256-bit CSPRNG
        $tokenHash = hash('sha256', $rawToken);
        $nowUtc = CarbonImmutable::now('UTC');
        $expiresAt = $nowUtc->addHours(72);
        $emailLower = strtolower(trim((string) $user->email));

        DB::transaction(function () use ($emailLower, $tokenHash, $nowUtc, $expiresAt): void {
            // DELETE prior unused tokens — NEVER stamp used_at on superseded links!
            PasswordSetupToken::query()
                ->where('user_id', $this->userId)
                ->where('tenant_id', $this->tenantId)
                ->whereNull('used_at')
                ->delete();

            PasswordSetupToken::create([
                'tenant_id' => $this->tenantId,
                'user_id' => $this->userId,
                'email_lower' => $emailLower,
                'token_hash' => $tokenHash,
                'expires_at' => $expiresAt,
                'created_at' => $nowUtc,
            ]);
        });

        $appUrl = rtrim((string) config('app.url', 'https://mo7i-cashier.com'), '/');
        $setupUrl = "{$appUrl}/setup-password?token={$rawToken}";

        Mail::raw(
            "مرحبًا بك في مقترن كاشير.\nلإكمال إعداد كلمة المرور الخاصة بحسابك، يرجى استخدام الرابط التالي (صالح لمدة 72 ساعة):\n{$setupUrl}",
            static function ($message) use ($user): void {
                $message->to($user->email)->subject('إعداد كلمة المرور - مقترن كاشير');
            },
        );

        Log::info('onboarding.invite.dispatched', [
            'tenant_id' => $this->tenantId,
            'user_id' => $this->userId,
        ]);
    }
}

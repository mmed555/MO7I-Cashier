<?php

namespace App\Services;

use App\Mail\OtpCodeMail;
use App\Models\OtpVerification;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class OtpDispatcher
{
    /** @var callable|null */
    private static $whatsappHook = null;

    public static function viaWhatsAppUsing(?callable $hook): void
    {
        self::$whatsappHook = $hook;
    }

    public function resolveChannel(User $user): string
    {
        $type = $user->two_factor_type ?? 'email';

        return in_array($type, ['email', 'whatsapp', 'both'], true) ? $type : 'email';
    }

    /**
     * Generate, persist, and dispatch a 6-digit OTP for the user.
     *
     * @return array{channel: string, channels: array<int, string>, expires_at: Carbon}
     */
    public function createAndDispatch(User $user, string $purpose = '2fa_login', int $ttlMinutes = 5): array
    {
        $channel = $this->resolveChannel($user);
        $otpCode = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = Carbon::now()->addMinutes($ttlMinutes);

        // Invalidate previous unused codes for the same user and purpose.
        OtpVerification::where('user_id', $user->id)
            ->where('purpose', $purpose)
            ->where('is_used', false)
            ->update(['is_used' => true]);

        $storageChannels = $channel === 'both' ? ['email', 'whatsapp'] : [$channel];

        foreach ($storageChannels as $storageChannel) {
            OtpVerification::create([
                'user_id' => $user->id,
                'otp_code' => $otpCode,
                'channel' => $storageChannel,
                'purpose' => $purpose,
                'expires_at' => $expiresAt,
                'is_used' => false,
                'attempts_count' => 0,
            ]);
        }

        $dispatched = $this->dispatch($user, $otpCode, $channel, $purpose, $ttlMinutes);

        return [
            'channel' => $channel,
            'channels' => $dispatched,
            'expires_at' => $expiresAt,
        ];
    }

    /**
     * Dispatch an OTP code via email, whatsapp, or both.
     *
     * @return array<int, string>
     */
    public function dispatch(
        User $user,
        string $otpCode,
        string $channel = 'email',
        string $purpose = '2fa_login',
        int $ttlMinutes = 5,
    ): array {
        $normalized = in_array($channel, ['email', 'whatsapp', 'both'], true) ? $channel : 'email';
        $dispatched = [];

        if (in_array($normalized, ['email', 'both'], true)) {
            $this->sendEmail($user, $otpCode, $purpose, $ttlMinutes);
            $dispatched[] = 'email';
        }

        if (in_array($normalized, ['whatsapp', 'both'], true)) {
            if ($this->sendWhatsApp($user, $otpCode, $purpose, $ttlMinutes)) {
                $dispatched[] = 'whatsapp';
            }
        }

        return $dispatched;
    }

    protected function sendEmail(User $user, string $otpCode, string $purpose, int $ttlMinutes): void
    {
        if (!empty($user->email)) {
            Mail::to($user->email)->send(new OtpCodeMail($otpCode, $purpose, $user, $ttlMinutes));
        }

        Log::info('OTP email dispatched', [
            'user_id' => $user->id,
            'email' => $user->email,
            'purpose' => $purpose,
            'channel' => 'email',
        ]);
    }

    protected function sendWhatsApp(User $user, string $otpCode, string $purpose, int $ttlMinutes): bool
    {
        $recipient = $user->whatsapp_number ?: $user->phone;

        if (self::$whatsappHook === null) {
            Log::warning('OTP whatsapp hook is not configured; message was not sent', [
                'user_id' => $user->id,
                'recipient' => $recipient,
                'purpose' => $purpose,
                'channel' => 'whatsapp',
            ]);

            return false;
        }

        $result = (self::$whatsappHook)($user, $otpCode, $purpose, $ttlMinutes, $recipient);
        $sent = $result !== false;

        if ($sent) {
            Log::info('OTP whatsapp dispatched', [
                'user_id' => $user->id,
                'recipient' => $recipient,
                'purpose' => $purpose,
                'channel' => 'whatsapp',
            ]);
        } else {
            Log::warning('OTP whatsapp dispatch returned false', [
                'user_id' => $user->id,
                'recipient' => $recipient,
                'purpose' => $purpose,
                'channel' => 'whatsapp',
            ]);
        }

        return $sent;
    }
}

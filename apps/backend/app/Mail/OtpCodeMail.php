<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class OtpCodeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $otpCode,
        public readonly string $purpose,
        public readonly User $user,
        public readonly int $ttlMinutes = 5,
    ) {
    }

    public function build(): static
    {
        $safeName = e($this->user->name ?? 'User');
        $safeCode = e($this->otpCode);
        $safePurpose = e($this->purpose);

        return $this
            ->subject('MUQTARIN-Cashier - Verification Code')
            ->html(
                "<p>Hello {$safeName},</p>"
                . "<p>Your verification code for <strong>{$safePurpose}</strong> is: <strong>{$safeCode}</strong></p>"
                . "<p>This code expires in {$this->ttlMinutes} minutes.</p>"
            );
    }
}

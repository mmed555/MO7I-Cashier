<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use Closure;

final class FeedbackValidators
{
    /**
     * Validation rule for external_ref:
     * allows only https:// URLs or safe plain identifiers (rejects javascript:, data:, http://, etc.).
     */
    public static function externalRefRule(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }

            if (! is_string($value)) {
                $fail('يجب أن يكون المرجع الخارجي نصاً صالحاً.');

                return;
            }

            $trimmed = trim($value);
            if ($trimmed === '') {
                return;
            }

            if (mb_strlen($trimmed) > 500) {
                $fail('المرجع الخارجي طويل جداً.');

                return;
            }

            $lower = strtolower($trimmed);
            if (preg_match('/^(javascript|data|vbscript|file|ftp|http):/i', $lower) === 1) {
                $fail('المرجع الخارجي يجب أن يستخدم رابط https:// آمن أو معرّف نصي بسيط.');

                return;
            }

            if (str_contains($trimmed, '://')) {
                if (
                    ! str_starts_with($lower, 'https://')
                    || filter_var($trimmed, FILTER_VALIDATE_URL) === false
                ) {
                    $fail('المرجع الخارجي كرابط يجب أن يبدأ بـ https:// ويكون صالحاً.');
                }

                return;
            }

            if (preg_match('/^[A-Za-z0-9_#:\/.-]{1,120}$/', $trimmed) !== 1) {
                $fail('صيغة المرجع الخارجي غير صالحة.');
            }
        };
    }
}

<?php

declare(strict_types=1);

namespace App\Support;

final class PhoneNormalizer
{
    /**
     * Default dialing code per tenant currency.
     *
     * @var array<string, string>
     */
    private const DIAL_CODE_BY_CURRENCY = [
        'EGP' => '20',
        'SAR' => '966',
        'AED' => '971',
        'KWD' => '965',
        'BHD' => '973',
        'OMR' => '968',
        'QAR' => '974',
        'JOD' => '962',
    ];

    /**
     * Normalize a local or international phone string to E.164 format (+<digits>).
     * Preserves already-international numbers starting with '+' or '00'.
     */
    public static function toE164(?string $raw, int|string|null $tenantOrCurrency = null): string
    {
        if ($raw === null) {
            return '';
        }

        // Convert Arabic-Indic and Eastern Arabic-Indic digits to ASCII digits.
        $value = strtr(trim($raw), [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);

        // Keep leading '+' if present, strip everything else except digits.
        $hasPlus = str_starts_with($value, '+');
        $digits = preg_replace('/\D+/', '', $value) ?? '';

        if ($digits === '') {
            return '';
        }

        if ($hasPlus) {
            return '+'.$digits;
        }

        if (str_starts_with($digits, '00') && strlen($digits) > 4) {
            return '+'.substr($digits, 2);
        }

        $dialCode = self::resolveDialCode($tenantOrCurrency);

        // Already starts with country dial code (e.g. 201001234567 or 966501234567).
        if (str_starts_with($digits, $dialCode) && strlen($digits) >= strlen($dialCode) + 8) {
            return '+'.$digits;
        }

        // Local number with leading zero (e.g. 01001234567 -> +201001234567, 0501234567 -> +966501234567).
        if (str_starts_with($digits, '0')) {
            return '+'.$dialCode.ltrim($digits, '0');
        }

        // Common Egypt/KSA mobile length without leading zero (10 digits starting with 1 for EG, 9 digits starting with 5 for SA).
        if ($dialCode === '20' && strlen($digits) === 10 && str_starts_with($digits, '1')) {
            return '+20'.$digits;
        }
        if ($dialCode === '966' && strlen($digits) === 9 && str_starts_with($digits, '5')) {
            return '+966'.$digits;
        }

        // Fall back to prefixing '+' when it looks like a full international number (11–15 digits).
        if (strlen($digits) >= 11 && strlen($digits) <= 15) {
            return '+'.$digits;
        }

        return '+'.$dialCode.$digits;
    }

    private static function resolveDialCode(int|string|null $tenantOrCurrency): string
    {
        $code = CurrencyHelper::resolveCode($tenantOrCurrency);

        return self::DIAL_CODE_BY_CURRENCY[$code] ?? '20';
    }
}

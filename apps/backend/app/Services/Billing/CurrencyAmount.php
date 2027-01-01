<?php

declare(strict_types=1);

namespace App\Services\Billing;

use InvalidArgumentException;
use Illuminate\Support\Facades\Log;

/**
 * Exact integer minor-unit currency math (ADR-0034 Rev 2.2.2).
 *
 * IMPORTANT: Never reuse CurrencyHelper::resolveCode(), which silently defaults
 * unknown currency codes to 'SAR'. Unknown ISO-4217 codes MUST throw & warn.
 */
final class CurrencyAmount
{
    /** @var array<string, int> */
    private const EXPONENTS = [
        // 0-decimal currencies
        'JPY' => 0,
        'KRW' => 0,
        // 2-decimal currencies
        'SAR' => 2,
        'EGP' => 2,
        'AED' => 2,
        'QAR' => 2,
        'USD' => 2,
        'EUR' => 2,
        'GBP' => 2,
        // 3-decimal currencies
        'KWD' => 3,
        'BHD' => 3,
        'OMR' => 3,
        'JOD' => 3, // test-only ISO 3-decimal case
    ];

    public static function exponent(string $currency): int
    {
        $code = strtoupper(trim($currency));

        if (! array_key_exists($code, self::EXPONENTS)) {
            Log::warning('billing.currency_amount.unknown_currency', [
                'currency' => $code,
            ]);
            throw new InvalidArgumentException("Unsupported ISO-4217 currency code: {$code}");
        }

        return self::EXPONENTS[$code];
    }

    /**
     * Strictly convert a positive exact decimal string to integer minor units.
     * Rejects negatives, malformed strings, and any fractional precision beyond
     * the currency's ISO-4217 exponent (zero rounding).
     */
    public static function fromExactDecimalString(string $amount, string $currency): int
    {
        $exponent = self::exponent($currency);
        $trimmed = trim($amount);

        if (preg_match('/^\d+(?:\.(\d+))?$/', $trimmed, $matches) !== 1) {
            throw new InvalidArgumentException("Invalid non-negative decimal amount: {$amount}");
        }

        $fraction = $matches[1] ?? '';
        $fractionLen = strlen($fraction);

        if ($fractionLen > $exponent) {
            // Allow trailing zeros beyond exponent only if they are all zeros? No: reject to prevent hidden rounding.
            throw new InvalidArgumentException(
                "Amount {$amount} exceeds allowed {$exponent} decimal places for {$currency}"
            );
        }

        $parts = explode('.', $trimmed, 2);
        $whole = $parts[0];
        $paddedFraction = str_pad($fraction, $exponent, '0', STR_PAD_RIGHT);
        $combined = ltrim($whole.$paddedFraction, '0');
        $combined = $combined === '' ? '0' : $combined;

        if (strlen($combined) > 18 && bccomp($combined, (string) PHP_INT_MAX) > 0) {
            throw new InvalidArgumentException("Amount overflows integer minor units: {$amount}");
        }

        $cents = (int) $combined;
        if ($cents <= 0) {
            throw new InvalidArgumentException("Amount must be strictly positive: {$amount}");
        }

        return $cents;
    }

    public static function toMinorUnitsOrNull(mixed $amount, string $currency): ?int
    {
        if ($amount === null) {
            return null;
        }

        try {
            return self::fromExactDecimalString((string) $amount, $currency);
        } catch (InvalidArgumentException) {
            return null;
        }
    }
}

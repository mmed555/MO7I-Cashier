<?php

declare(strict_types=1);

namespace App\Support;

final class VatCalculator
{
    /**
     * @return array{tax: float, net: float, gross: float}
     */
    public static function breakdown(float $amount, float $vatRatePercent, string $mode): array
    {
        $rate = max(0.0, $vatRatePercent) / 100.0;
        $mode = strtolower($mode) === 'exclusive' ? 'exclusive' : 'inclusive';

        if ($rate <= 0.0) {
            return ['tax' => 0.0, 'net' => $amount, 'gross' => $amount];
        }

        if ($mode === 'exclusive') {
            $tax = round($amount * $rate, 2);
            return [
                'tax' => $tax,
                'net' => round($amount, 2),
                'gross' => round($amount + $tax, 2),
            ];
        }

        // inclusive: amount already includes VAT
        $net = round($amount / (1 + $rate), 2);
        $tax = round($amount - $net, 2);

        return [
            'tax' => $tax,
            'net' => $net,
            'gross' => round($amount, 2),
        ];
    }

    /**
     * @return array{vat_rate: float, vat_mode: string}
     */
    public static function defaultsForCurrency(string $currency): array
    {
        $currency = strtoupper($currency);

        if ($currency === 'EGP') {
            return ['vat_rate' => 14.0, 'vat_mode' => 'exclusive'];
        }

        return ['vat_rate' => 15.0, 'vat_mode' => 'inclusive'];
    }
}

<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Tenant;

final class CurrencyHelper
{
    /**
     * @var array<string, array{symbol: string, major_ar: string, minor_ar: string}>
     */
    private const CURRENCY_MAP = [
        'SAR' => ['symbol' => 'ر.س', 'major_ar' => 'ريال سعودي', 'minor_ar' => 'هللة'],
        'EGP' => ['symbol' => 'ج.م', 'major_ar' => 'جنيه مصري', 'minor_ar' => 'قرشاً'],
        'AED' => ['symbol' => 'د.إ', 'major_ar' => 'درهم إماراتي', 'minor_ar' => 'فلساً'],
        'KWD' => ['symbol' => 'د.ك', 'major_ar' => 'دينار كويتي', 'minor_ar' => 'فلساً'],
        'BHD' => ['symbol' => 'د.ب', 'major_ar' => 'دينار بحريني', 'minor_ar' => 'فلساً'],
        'OMR' => ['symbol' => 'ر.ع', 'major_ar' => 'ريال عماني', 'minor_ar' => 'بيسة'],
        'QAR' => ['symbol' => 'ر.ق', 'major_ar' => 'ريال قطري', 'minor_ar' => 'درهماً'],
        'USD' => ['symbol' => '$', 'major_ar' => 'دولار أمريكي', 'minor_ar' => 'سنتاً'],
    ];

    public static function resolveCode(Tenant|string|int|null $tenantOrCode = null): string
    {
        if ($tenantOrCode instanceof Tenant) {
            return strtoupper((string) ($tenantOrCode->currency ?: 'SAR'));
        }

        if (is_string($tenantOrCode) && $tenantOrCode !== '' && !is_numeric($tenantOrCode)) {
            $code = strtoupper(trim($tenantOrCode));

            return isset(self::CURRENCY_MAP[$code]) ? $code : 'SAR';
        }

        if (is_int($tenantOrCode) && $tenantOrCode > 0) {
            $tenant = Tenant::find($tenantOrCode);
            if ($tenant && !empty($tenant->currency)) {
                return strtoupper((string) $tenant->currency);
            }
        }

        if (app()->bound('current_tenant')) {
            $current = app('current_tenant');
            if ($current instanceof Tenant && !empty($current->currency)) {
                return strtoupper((string) $current->currency);
            }
        }

        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            $tenant = Tenant::find((int) app('current_tenant_id'));
            if ($tenant && !empty($tenant->currency)) {
                return strtoupper((string) $tenant->currency);
            }
        }

        $user = auth()->user();
        if ($user?->tenant_id) {
            $tenant = Tenant::find((int) $user->tenant_id);
            if ($tenant && !empty($tenant->currency)) {
                return strtoupper((string) $tenant->currency);
            }
        }

        return 'SAR';
    }

    public static function symbol(Tenant|string|int|null $tenantOrCode = null): string
    {
        $code = self::resolveCode($tenantOrCode);

        return self::CURRENCY_MAP[$code]['symbol'] ?? 'ر.س';
    }

    /**
     * @return array{symbol: string, major_ar: string, minor_ar: string, code: string}
     */
    public static function meta(Tenant|string|int|null $tenantOrCode = null): array
    {
        $code = self::resolveCode($tenantOrCode);
        $entry = self::CURRENCY_MAP[$code] ?? self::CURRENCY_MAP['SAR'];

        return [
            'code' => $code,
            'symbol' => $entry['symbol'],
            'major_ar' => $entry['major_ar'],
            'minor_ar' => $entry['minor_ar'],
        ];
    }
}

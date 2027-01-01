<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackImpactArea: string
{
    case POS = 'pos';
    case INVENTORY = 'inventory';
    case ACCOUNTING = 'accounting';
    case STOREFRONT = 'storefront';
    case REPORTS = 'reports';
    case BILLING = 'billing';
    case SETTINGS = 'settings';
    case OTHER = 'other';

    /**
     * @return array<int, string>
     */
    public static function values(): array
    {
        return array_map(static fn (self $case): string => $case->value, self::cases());
    }
}

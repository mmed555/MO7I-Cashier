<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackEffort: string
{
    case XS = 'xs';
    case S = 's';
    case M = 'm';
    case L = 'l';
    case XL = 'xl';

    public function divisor(): float
    {
        return match ($this) {
            self::XS => 0.5,
            self::S => 1.0,
            self::M => 2.0,
            self::L => 4.0,
            self::XL => 8.0,
        };
    }

    /**
     * @return array<int, string>
     */
    public static function values(): array
    {
        return array_map(static fn (self $case): string => $case->value, self::cases());
    }
}

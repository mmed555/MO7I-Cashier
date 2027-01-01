<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackSeverity: string
{
    case BLOCKER = 'blocker';
    case MAJOR = 'major';
    case MINOR = 'minor';

    public function weight(): float
    {
        return match ($this) {
            self::BLOCKER => 5.0,
            self::MAJOR => 3.0,
            self::MINOR => 1.0,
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

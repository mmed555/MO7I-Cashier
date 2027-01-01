<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackStatus: string
{
    case PENDING = 'pending';
    case TRIAGED = 'triaged';
    case PLANNED = 'planned';
    case IN_PROGRESS = 'in_progress';
    case SHIPPED = 'shipped';
    case REJECTED = 'rejected';
    case DUPLICATE = 'duplicate';

    public static function normalizeLegacy(string $value): self
    {
        return match (strtolower(trim($value))) {
            'pending' => self::PENDING,
            'reviewed', 'triaged' => self::TRIAGED,
            'planned' => self::PLANNED,
            'in_progress' => self::IN_PROGRESS,
            'completed', 'shipped' => self::SHIPPED,
            'rejected' => self::REJECTED,
            'duplicate' => self::DUPLICATE,
            default => throw new \ValueError("Unsupported feedback status: {$value}"),
        };
    }

    public function isTerminal(): bool
    {
        return match ($this) {
            self::SHIPPED, self::REJECTED, self::DUPLICATE => true,
            default => false,
        };
    }

    /**
     * @return array<int, string>
     */
    public static function publicDefaultValues(): array
    {
        return [
            self::TRIAGED->value,
            self::PLANNED->value,
            self::IN_PROGRESS->value,
            self::SHIPPED->value,
            self::REJECTED->value,
            self::DUPLICATE->value,
        ];
    }

    /**
     * @return array<int, string>
     */
    public static function values(): array
    {
        return array_map(static fn (self $case): string => $case->value, self::cases());
    }
}

<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackType: string
{
    case BUG = 'bug';
    case FEATURE_REQUEST = 'feature_request';
    case IMPROVEMENT = 'improvement';

    public static function normalizeLegacy(string $value): self
    {
        return match (strtolower(trim($value))) {
            'bug' => self::BUG,
            'feature', 'feature_request', 'suggestion' => self::FEATURE_REQUEST,
            'general', 'improvement' => self::IMPROVEMENT,
            default => throw new \ValueError("Unsupported feedback type: {$value}"),
        };
    }

    /**
     * @return array<int, string>
     */
    public static function acceptedInputValues(): array
    {
        return ['bug', 'feature_request', 'improvement', 'feature', 'suggestion', 'general'];
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use App\Enums\FeedbackEffort;
use App\Enums\FeedbackSeverity;
use App\Enums\FeedbackType;

final class FeedbackPriorityCalculator
{
    public const DEFAULT_SEVERITY_WEIGHT = 2.0;

    public const DEFAULT_EFFORT_DIVISOR = 2.0;

    /**
     * Calculate numeric priority score:
     *   priority_score = round((severity_weight * max(1, unique_tenants_count)) / effort_divisor, 2)
     */
    public function calculate(
        FeedbackSeverity|string|null $severity,
        int $uniqueTenantsCount,
        FeedbackEffort|string|null $effort,
        FeedbackType|string|null $type = null,
    ): float {
        $resolvedType = $type instanceof FeedbackType
            ? $type
            : ($type !== null && $type !== '' ? FeedbackType::tryFrom($type) : null);

        $severityWeight = self::DEFAULT_SEVERITY_WEIGHT;
        if ($resolvedType === null || $resolvedType === FeedbackType::BUG) {
            $resolvedSeverity = $severity instanceof FeedbackSeverity
                ? $severity
                : ($severity !== null && $severity !== '' ? FeedbackSeverity::tryFrom($severity) : null);

            if ($resolvedSeverity !== null) {
                $severityWeight = $resolvedSeverity->weight();
            }
        }

        $reach = max(1, $uniqueTenantsCount);

        $resolvedEffort = $effort instanceof FeedbackEffort
            ? $effort
            : ($effort !== null && $effort !== '' ? FeedbackEffort::tryFrom($effort) : null);

        $effortDivisor = $resolvedEffort !== null
            ? $resolvedEffort->divisor()
            : self::DEFAULT_EFFORT_DIVISOR;

        return round(($severityWeight * $reach) / $effortDivisor, 2);
    }

    public function format(
        FeedbackSeverity|string|null $severity,
        int $uniqueTenantsCount,
        FeedbackEffort|string|null $effort,
        FeedbackType|string|null $type = null,
    ): string {
        return number_format($this->calculate($severity, $uniqueTenantsCount, $effort, $type), 2, '.', '');
    }
}

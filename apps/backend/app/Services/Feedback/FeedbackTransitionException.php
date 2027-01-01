<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use RuntimeException;

final class FeedbackTransitionException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $statusCode = 422,
        public readonly string $errorCode = 'INVALID_FEEDBACK_TRANSITION',
    ) {
        parent::__construct($message);
    }
}

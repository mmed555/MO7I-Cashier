<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use RuntimeException;

class WhatsAppProviderException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $statusCode = 422,
        public readonly ?array $context = null,
        public readonly ?int $retryAfter = null,
    ) {
        parent::__construct($message);
    }

    public function isRateLimited(): bool
    {
        return $this->statusCode === 429;
    }
}

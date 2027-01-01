<?php

declare(strict_types=1);

namespace App\Services\Billing\Exceptions;

use RuntimeException;

final class MalformedWebhookPayloadException extends RuntimeException
{
    public function __construct(string $message = 'Malformed webhook payload.')
    {
        parent::__construct($message);
    }
}

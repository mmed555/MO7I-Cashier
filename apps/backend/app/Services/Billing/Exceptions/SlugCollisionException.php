<?php

declare(strict_types=1);

namespace App\Services\Billing\Exceptions;

use RuntimeException;

final class SlugCollisionException extends RuntimeException
{
    public function __construct(string $message = 'Store slug is already in use.')
    {
        parent::__construct($message);
    }
}

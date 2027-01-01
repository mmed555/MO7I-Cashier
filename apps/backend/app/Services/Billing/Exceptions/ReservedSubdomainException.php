<?php

declare(strict_types=1);

namespace App\Services\Billing\Exceptions;

use RuntimeException;

final class ReservedSubdomainException extends RuntimeException
{
    public function __construct(string $message = 'Requested subdomain is reserved.')
    {
        parent::__construct($message);
    }
}

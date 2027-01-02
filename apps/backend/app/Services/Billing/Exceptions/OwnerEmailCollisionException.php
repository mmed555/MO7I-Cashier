<?php

declare(strict_types=1);

namespace App\Services\Billing\Exceptions;

use RuntimeException;

final class OwnerEmailCollisionException extends RuntimeException
{
    public function __construct(string $message = 'Owner email already exists in another account.')
    {
        parent::__construct($message);
    }
}

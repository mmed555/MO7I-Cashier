<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use RuntimeException;

final class ThemePackageRejectedException extends RuntimeException
{
    public function __construct(public readonly ThemePackageValidationResult $result)
    {
        parent::__construct('Storefront Theme Package was rejected by the validator.');
    }
}

<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackVisibility: string
{
    case PRIVATE = 'private';
    case PUBLIC = 'public';
}

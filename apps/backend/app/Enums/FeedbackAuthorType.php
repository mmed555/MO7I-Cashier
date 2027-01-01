<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackAuthorType: string
{
    case MERCHANT = 'merchant';
    case STAFF = 'staff';
    case ORCA_AGENT = 'orca_agent';
    case SYSTEM = 'system';
}

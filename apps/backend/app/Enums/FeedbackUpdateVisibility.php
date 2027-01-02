<?php

declare(strict_types=1);

namespace App\Enums;

enum FeedbackUpdateVisibility: string
{
    case PUBLIC = 'public';
    case INTERNAL_NOTE = 'internal_note';
}

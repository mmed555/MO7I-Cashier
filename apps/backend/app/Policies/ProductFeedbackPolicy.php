<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\FeedbackVisibility;
use App\Models\CustomerFeedback;
use App\Models\User;

class ProductFeedbackPolicy
{
    public function view(User $user, CustomerFeedback $feedback): bool
    {
        if (! $user->is_active) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        return $user->tenant_id !== null && (int) $user->tenant_id === (int) $feedback->tenant_id;
    }

    public function create(User $user): bool
    {
        return $user->is_active && $user->tenant_id !== null;
    }

    public function vote(User $user, CustomerFeedback $feedback): bool
    {
        if (! $user->is_active) {
            return false;
        }

        if ($feedback->visibility === FeedbackVisibility::PUBLIC->value) {
            return true;
        }

        return $user->tenant_id !== null && (int) $user->tenant_id === (int) $feedback->tenant_id;
    }

    public function downloadAttachment(User $user, CustomerFeedback $feedback): bool
    {
        return $this->view($user, $feedback);
    }

    public function manage(User $user): bool
    {
        return $user->is_active && $user->isSuperAdmin();
    }
}

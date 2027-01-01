<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use App\Enums\FeedbackStatus;
use App\Models\CustomerFeedback;
use App\Models\FeedbackUpdate;
use App\Services\NotificationDispatcher;
use Illuminate\Support\Facades\Log;

final class FeedbackNotificationService
{
    public function __construct(
        private readonly NotificationDispatcher $dispatcher,
    ) {}

    public function notifyStatusChanged(
        CustomerFeedback $feedback,
        FeedbackStatus $from,
        FeedbackStatus $to,
    ): void {
        if (! $feedback->tenant_id) {
            return;
        }

        $statusLabel = $this->statusLabelAr($to);
        $this->safeDispatch([
            'tenant_id' => (int) $feedback->tenant_id,
            'user_id' => $feedback->user_id !== null ? (int) $feedback->user_id : null,
            'type' => 'feedback.status_changed',
            'severity' => 'info',
            'title' => "تحديث حالة البلاغ #{$feedback->id}",
            'body' => "تم تغيير حالة «{$feedback->title}» إلى: {$statusLabel}.",
            'href' => "/admin/feedback?highlight={$feedback->id}",
            'dedupe_key' => "feedback-status-{$feedback->id}-{$to->value}-{$feedback->updated_at?->timestamp}",
            'meta' => [
                'feedback_id' => $feedback->id,
                'status_from' => $from->value,
                'status_to' => $to->value,
            ],
        ]);
    }

    public function notifyPublicUpdate(CustomerFeedback $feedback, FeedbackUpdate $update): void
    {
        // Hard guard: never notify merchants on internal notes.
        if ($update->visibility !== 'public' || ! $feedback->tenant_id) {
            return;
        }

        $excerpt = mb_substr(trim((string) $update->body), 0, 180);
        $this->safeDispatch([
            'tenant_id' => (int) $feedback->tenant_id,
            'user_id' => $feedback->user_id !== null ? (int) $feedback->user_id : null,
            'type' => 'feedback.public_reply',
            'severity' => 'info',
            'title' => "رد جديد على البلاغ #{$feedback->id}",
            'body' => $excerpt !== '' ? $excerpt : "تم إضافة رد جديد على «{$feedback->title}».",
            'href' => "/admin/feedback?highlight={$feedback->id}",
            'dedupe_key' => "feedback-update-{$update->id}",
            'meta' => [
                'feedback_id' => $feedback->id,
                'update_id' => $update->id,
            ],
        ]);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function safeDispatch(array $payload): void
    {
        try {
            $this->dispatcher->send($payload);
        } catch (\Throwable $e) {
            Log::warning('ProductFeedback notification dispatch failed', [
                'type' => $payload['type'] ?? null,
                'error' => mb_substr($e->getMessage(), 0, 200),
            ]);
        }
    }

    private function statusLabelAr(FeedbackStatus $status): string
    {
        return match ($status) {
            FeedbackStatus::PENDING => 'قيد الانتظار',
            FeedbackStatus::TRIAGED => 'تم الفرز',
            FeedbackStatus::PLANNED => 'مخطط لها',
            FeedbackStatus::IN_PROGRESS => 'جاري التنفيذ',
            FeedbackStatus::SHIPPED => 'تم الإطلاق',
            FeedbackStatus::REJECTED => 'مرفوض',
            FeedbackStatus::DUPLICATE => 'مكرر',
        };
    }
}

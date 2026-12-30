<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\AppNotification;
use App\Models\NotificationPreference;
use App\Models\PushSubscription;
use Illuminate\Support\Facades\Schema;

/**
 * Unified dual-channel notification dispatcher:
 * 1) Persists real in-app notifications in `app_notifications`
 * 2) Dispatches Web Push device notifications via `WebPushService`
 */
class NotificationDispatcher
{
    public function __construct(
        private readonly WebPushService $webPush,
    ) {
    }

    /**
     * Send an in-app and/or device notification to a specific user (or tenant broadcast when $userId is null).
     *
     * @param  array{
     *   tenant_id: int|null,
     *   user_id: int|null,
     *   type: string,
     *   severity?: 'info'|'warning'|'critical',
     *   title: string,
     *   body: string,
     *   href?: string|null,
     *   dedupe_key?: string|null,
     *   meta?: array<string, mixed>|null,
     *   send_device?: bool
     * }  $data
     * @return array{notification: AppNotification|null, push: array{sent: int, failed: int, expired: int, configured: bool}}
     */
    public function send(array $data): array
    {
        $tenantId = $data['tenant_id'] ?? null;
        $userId = $data['user_id'] ?? null;
        $type = (string) ($data['type'] ?? 'system');
        $severity = in_array($data['severity'] ?? 'info', ['info', 'warning', 'critical'], true)
            ? (string) $data['severity']
            : 'info';
        $title = mb_substr(trim((string) $data['title']), 0, 190);
        $body = trim((string) $data['body']);
        $href = isset($data['href']) ? (string) $data['href'] : null;
        $dedupeKey = isset($data['dedupe_key']) ? (string) $data['dedupe_key'] : null;
        $meta = $data['meta'] ?? null;
        $sendDevice = (bool) ($data['send_device'] ?? true);

        $prefs = $this->resolvePreferences($userId);
        $notification = null;
        $createdNew = false;

        if ($prefs['in_app_enabled'] && Schema::hasTable('app_notifications')) {
            if ($dedupeKey !== null && $dedupeKey !== '') {
                $existing = AppNotification::query()
                    ->where('tenant_id', $tenantId)
                    ->where('user_id', $userId)
                    ->where('dedupe_key', $dedupeKey)
                    ->first();

                if ($existing) {
                    $existing->update([
                        'severity' => $severity,
                        'title' => $title,
                        'body' => $body,
                        'href' => $href,
                        'meta' => $meta,
                    ]);
                    $notification = $existing;
                } else {
                    $notification = AppNotification::create([
                        'tenant_id' => $tenantId,
                        'user_id' => $userId,
                        'type' => $type,
                        'severity' => $severity,
                        'title' => $title,
                        'body' => $body,
                        'href' => $href,
                        'dedupe_key' => $dedupeKey,
                        'meta' => $meta,
                    ]);
                    $createdNew = true;
                }
            } else {
                $notification = AppNotification::create([
                    'tenant_id' => $tenantId,
                    'user_id' => $userId,
                    'type' => $type,
                    'severity' => $severity,
                    'title' => $title,
                    'body' => $body,
                    'href' => $href,
                    'meta' => $meta,
                ]);
                $createdNew = true;
            }
        }

        $pushResult = [
            'sent' => 0,
            'failed' => 0,
            'expired' => 0,
            'configured' => $this->webPush->isConfigured(),
        ];

        $shouldSendPush = $sendDevice
            && $prefs['device_enabled']
            && ($createdNew || $dedupeKey === null)
            && Schema::hasTable('push_subscriptions')
            && $this->webPush->isConfigured();

        if ($shouldSendPush) {
            $subsQuery = PushSubscription::query()->active();
            if ($tenantId !== null) {
                $subsQuery->where('tenant_id', $tenantId);
            }
            if ($userId !== null) {
                $subsQuery->where('user_id', $userId);
            }
            $subscriptions = $subsQuery->get();

            if ($subscriptions->isNotEmpty()) {
                $pushResult = $this->webPush->sendToMany($subscriptions, [
                    'id' => $notification?->id,
                    'tag' => $dedupeKey ?: ('notif-' . ($notification?->id ?? uniqid('', true))),
                    'type' => $type,
                    'severity' => $severity,
                    'title' => $title,
                    'body' => $body,
                    'href' => $href ?: '/admin',
                    'sent_at' => now()->toIso8601String(),
                ]);
            }
        }

        return [
            'notification' => $notification,
            'push' => $pushResult,
        ];
    }

    /**
     * @return array{in_app_enabled: bool, device_enabled: bool, sound_enabled: bool, alert_types: array<string>|null}
     */
    public function resolvePreferences(?int $userId): array
    {
        $defaults = [
            'in_app_enabled' => true,
            'device_enabled' => true,
            'sound_enabled' => true,
            'alert_types' => null,
        ];

        if ($userId === null || !Schema::hasTable('notification_preferences')) {
            return $defaults;
        }

        $pref = NotificationPreference::query()->where('user_id', $userId)->first();
        if (!$pref) {
            return $defaults;
        }

        return [
            'in_app_enabled' => (bool) $pref->in_app_enabled,
            'device_enabled' => (bool) $pref->device_enabled,
            'sound_enabled' => (bool) $pref->sound_enabled,
            'alert_types' => is_array($pref->alert_types) ? $pref->alert_types : null,
        ];
    }
}

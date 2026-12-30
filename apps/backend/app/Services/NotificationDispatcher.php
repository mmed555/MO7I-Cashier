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
                $existingQuery = AppNotification::query()
                    ->where('user_id', $userId)
                    ->where('dedupe_key', $dedupeKey);
                if ($tenantId !== null) {
                    $existingQuery->where('tenant_id', $tenantId);
                } else {
                    $existingQuery->whereNull('tenant_id');
                }
                $existing = $existingQuery->first();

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
            'queued' => false,
            'configured' => $this->webPush->isConfigured(),
        ];

        $shouldSendPush = $sendDevice
            && $prefs['device_enabled']
            && ($createdNew || $dedupeKey === null)
            && Schema::hasTable('push_subscriptions')
            && $this->webPush->isConfigured();

        if ($shouldSendPush) {
            $pushPayload = [
                'id' => $notification?->id,
                'tag' => $dedupeKey ?: ('notif-' . ($notification?->id ?? uniqid('', true))),
                'type' => $type,
                'severity' => $severity,
                'title' => $title,
                'body' => $body,
                'href' => $href ?: '/admin',
                'sent_at' => now()->toIso8601String(),
            ];

            $runSync = (bool) ($data['sync'] ?? false)
                || config('queue.default') === 'sync';

            if ($runSync) {
                $subsQuery = PushSubscription::query()->active();
                if ($tenantId !== null) {
                    $subsQuery->where('tenant_id', $tenantId);
                } else {
                    $subsQuery->whereNull('tenant_id');
                }
                if ($userId !== null) {
                    $subsQuery->where('user_id', $userId);
                }
                $subscriptions = $subsQuery->get();

                if ($subscriptions->isNotEmpty()) {
                    $pushResult = array_merge(
                        ['queued' => false],
                        $this->webPush->sendToMany($subscriptions, $pushPayload),
                    );
                }
            } else {
                \App\Jobs\SendWebPushNotificationJob::dispatch(
                    $tenantId !== null ? (int) $tenantId : null,
                    $userId !== null ? (int) $userId : null,
                    $pushPayload,
                );
                $pushResult['queued'] = true;
            }
        }

        return [
            'notification' => $notification,
            'push' => $pushResult,
        ];
    }

    /**
     * Broadcast an in-app + device notification to all active users matching roles within a tenant.
     *
     * @param  array<int, string>  $roles
     * @param  array<string, mixed>  $payload
     * @return array{users: int, push_sent: int, push_failed: int}
     */
    public function sendToRoles(?int $tenantId, array $roles, array $payload): array
    {
        if (! Schema::hasTable('users')) {
            return ['users' => 0, 'push_sent' => 0, 'push_failed' => 0];
        }

        $query = \App\Models\User::query();
        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        } else {
            $query->whereNull('tenant_id');
        }
        if (Schema::hasColumn('users', 'is_active')) {
            $query->where('is_active', true);
        }
        if (! empty($roles)) {
            $query->whereIn('user_type', $roles);
        }

        $userIds = $query->pluck('id')->all();
        $pushSent = 0;
        $pushFailed = 0;

        foreach ($userIds as $uid) {
            $res = $this->send(array_merge($payload, [
                'tenant_id' => $tenantId,
                'user_id' => (int) $uid,
            ]));
            $pushSent += (int) ($res['push']['sent'] ?? 0);
            $pushFailed += (int) ($res['push']['failed'] ?? 0);
        }

        return [
            'users' => count($userIds),
            'push_sent' => $pushSent,
            'push_failed' => $pushFailed,
        ];
    }

    /**
     * Unified 3-channel event emitter: In-App + Device Web Push + WhatsApp.
     * Driven by `NotificationEventRegistry` and per-tenant `notification_event_rules`.
     *
     * @param  array{
     *   tenant_id: int|null,
     *   user_id?: int|null,
     *   roles?: array<int, string>|null,
     *   vars?: array<string, scalar|null>,
     *   href?: string|null,
     *   dedupe_key?: string|null,
     *   meta?: array<string, mixed>|null,
     *   whatsapp_phone?: string|null,
     *   whatsapp_name?: string|null,
     *   whatsapp_media_url?: string|null,
     *   whatsapp_message_type?: string|null,
     *   force_channels?: array{in_app?: bool, device?: bool, whatsapp?: bool}|null,
     * }  $context
     * @return array{event: string, users_notified: int, push_sent: int, whatsapp_sent: bool, title: string, body: string}
     */
    public function emit(string $eventCode, array $context): array
    {
        $tenantId = isset($context['tenant_id']) ? (int) $context['tenant_id'] : null;
        $vars = $context['vars'] ?? [];
        $registry = app(\App\Services\Notifications\NotificationEventRegistry::class);

        if ($tenantId && ! isset($vars['store_name'])) {
            $ctx = app(\App\Services\WhatsApp\WhatsAppMessageComposer::class)->resolveStoreContext($tenantId);
            $vars['store_name'] = $ctx['store_name'];
            $vars['store_url'] = $vars['store_url'] ?? $ctx['store_url'];
            $vars['support_phone'] = $vars['support_phone'] ?? $ctx['support_phone'];
        }
        $vars['date'] = $vars['date'] ?? now()->format('Y-m-d H:i');

        $branchId = isset($context['branch_id']) && $context['branch_id'] !== null ? (int) $context['branch_id'] : null;
        $rendered = $registry->render($eventCode, $vars, $tenantId, $branchId);
        $rule = $rendered['rule'];
        $force = $context['force_channels'] ?? null;

        if (empty($rule['is_active']) && $force === null) {
            return [
                'event' => $eventCode,
                'users_notified' => 0,
                'push_sent' => 0,
                'whatsapp_sent' => false,
                'title' => $rendered['title'],
                'body' => $rendered['body'],
            ];
        }

        $inAppEnabled = is_array($force) && array_key_exists('in_app', $force)
            ? (bool) $force['in_app']
            : (bool) ($rule['in_app_enabled'] ?? false);
        $deviceEnabled = is_array($force) && array_key_exists('device', $force)
            ? (bool) $force['device']
            : (bool) ($rule['device_enabled'] ?? false);
        $whatsappEnabled = is_array($force) && array_key_exists('whatsapp', $force)
            ? (bool) $force['whatsapp']
            : (bool) ($rule['whatsapp_enabled'] ?? false);

        $usersNotified = 0;
        $pushSent = 0;
        $runSync = (bool) ($context['sync'] ?? false) || config('queue.default') === 'sync';

        if ($inAppEnabled || $deviceEnabled) {
            $payload = [
                'type' => $eventCode,
                'severity' => $rendered['severity'],
                'title' => $rendered['title'],
                'body' => $rendered['body'],
                'href' => $context['href'] ?? $rendered['href'],
                'dedupe_key' => $context['dedupe_key'] ?? null,
                'meta' => $context['meta'] ?? null,
                'send_device' => $deviceEnabled,
                'sync' => $runSync,
            ];

            if (! empty($context['user_id'])) {
                $res = $this->send(array_merge($payload, [
                    'tenant_id' => $tenantId,
                    'user_id' => (int) $context['user_id'],
                ]));
                $usersNotified = $res['notification'] ? 1 : 0;
                $pushSent = (int) ($res['push']['sent'] ?? 0);
            } else {
                $audience = (string) ($rule['audience'] ?? 'admin');
                $defaultRoles = $audience === 'staff' || $audience === 'both'
                    ? ['owner', 'admin', 'tenant_admin', 'manager', 'cashier', 'supervisor']
                    : ['owner', 'admin', 'tenant_admin', 'manager'];
                $roles = $context['roles'] ?? $defaultRoles;
                $res = $this->sendToRoles($tenantId, $roles, $payload);
                $usersNotified = $res['users'];
                $pushSent = $res['push_sent'];
            }
        }

        $whatsappSent = false;
        $whatsappQueued = false;
        $waPhone = trim((string) ($context['whatsapp_phone'] ?? ''));
        if ($whatsappEnabled && $tenantId && $waPhone !== '' && trim($rendered['whatsapp']) !== '') {
            $attachPdf = ! isset($rule['invoice_doc_type'])
                || $rule['invoice_doc_type'] === null
                || (bool) ($rule['whatsapp_attach_pdf'] ?? true);
            $mediaUrl = $attachPdf ? ($context['whatsapp_media_url'] ?? null) : null;

            try {
                if ($runSync) {
                    $whatsappSent = app(\App\Services\WhatsApp\WhatsAppAutomationService::class)->sendFormattedMessage(
                        $tenantId,
                        $waPhone,
                        $context['whatsapp_name'] ?? null,
                        $rendered['whatsapp'],
                        (string) ($context['whatsapp_message_type'] ?? $eventCode),
                        $mediaUrl,
                    );
                } else {
                    \App\Jobs\SendUnifiedWhatsAppJob::dispatch(
                        $tenantId,
                        $waPhone,
                        $context['whatsapp_name'] ?? null,
                        $rendered['whatsapp'],
                        (string) ($context['whatsapp_message_type'] ?? $eventCode),
                        $mediaUrl,
                    );
                    $whatsappQueued = true;
                }
            } catch (\Throwable) {
                $whatsappSent = false;
                $whatsappQueued = false;
            }
        }

        return [
            'event' => $eventCode,
            'users_notified' => $usersNotified,
            'push_sent' => $pushSent,
            'whatsapp_sent' => $whatsappSent,
            'whatsapp_queued' => $whatsappQueued,
            'title' => $rendered['title'],
            'body' => $rendered['body'],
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

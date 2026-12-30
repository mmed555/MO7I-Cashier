<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Providers\WasenderProvider;
use App\Services\WhatsApp\WhatsAppAutomationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class WasenderWebhookController extends Controller
{
    public function __construct(
        private readonly WasenderProvider $wasender,
        private readonly WhatsAppAutomationService $automation,
    ) {}

    public function __invoke(Request $request, int $sessionId): JsonResponse
    {
        $session = WhatsAppSession::withoutGlobalScopes()->find($sessionId);

        if (! $session || $session->provider !== 'wasender') {
            return response()->json(['message' => 'Session not found'], 404);
        }

        $expectedSecret = $this->wasender->decryptMeta($session, 'webhook_secret');
        $signature = (string) $request->header('X-Webhook-Signature', '');

        if ($expectedSecret === null || $signature === '' || ! hash_equals($expectedSecret, $signature)) {
            return response()->json(['message' => 'Invalid webhook signature'], 401);
        }

        if ($session->tenant_id) {
            app()->instance('current_tenant_id', $session->tenant_id);
        }

        $event = (string) $request->input('event', '');
        $data = $request->input('data', []);
        $payload = is_array($data) ? $data : [];

        try {
            match ($event) {
                'session.status' => $this->handleSessionStatus($session, $payload),
                'messages.update' => $this->handleMessageUpdate($session, $payload),
                'messages.received', 'messages-personal.received', 'messages.upsert' => $this->handleIncomingMessage($session, $event, $payload),
                default => null,
            };
        } catch (\Throwable $e) {
            Log::warning('Wasender webhook processing failed', [
                'session_id' => $session->id,
                'event' => $event,
                'error' => $e->getMessage(),
            ]);
        }

        return response()->json(['received' => true]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function handleSessionStatus(WhatsAppSession $session, array $data): void
    {
        $remoteStatus = strtolower((string) ($data['status'] ?? ''));
        $mapped = WasenderProvider::mapRemoteStatus($remoteStatus);

        if ($mapped === null) {
            return;
        }

        $previousStatus = (string) $session->status;

        $updates = [
            'status' => $mapped,
            'last_active_at' => Carbon::now(),
        ];

        if ($mapped === 'connected') {
            $updates['qr_code'] = null;
            if (! empty($data['phone_number'])) {
                $updates['phone_number'] = (string) $data['phone_number'];
            }
        }

        if ($mapped === 'disconnected') {
            $updates['qr_code'] = null;
        }

        $meta = $session->provider_meta ?? [];
        $meta['remote_status'] = $remoteStatus;
        $updates['provider_meta'] = $meta;

        $session->update($updates);

        // Notify merchant via central platform session if an active session disconnects unexpectedly.
        if ($mapped === 'disconnected' && $previousStatus === 'connected' && $session->tenant_id) {
            $tenant = Tenant::find($session->tenant_id);
            if ($tenant) {
                $this->automation->sendSaasAlertToTenant(
                    $tenant,
                    "session_disconnected_{$session->id}",
                    "تنبيه: تم فصل جلسة الواتساب ({$session->session_name}) الخاصة بمتجرك. يرجى إعادة الربط من لوحة التحكم لاستمرار الإشعارات والحملات.",
                );
                try {
                    app(\App\Services\NotificationDispatcher::class)->emit('whatsapp_session_disconnected', [
                        'tenant_id' => (int) $tenant->id,
                        'vars' => [
                            'session_name' => (string) $session->session_name,
                        ],
                        'href' => '/admin/whatsapp',
                        'dedupe_key' => "wa_disc:{$session->id}:" . now()->toDateString(),
                        'force_channels' => ['whatsapp' => false],
                    ]);
                } catch (\Throwable) {
                    // Never fail webhook handling due to notification errors.
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function handleMessageUpdate(WhatsAppSession $session, array $data): void
    {
        $messageId = (string) (
            data_get($data, 'key.id')
            ?? data_get($data, 'id')
            ?? data_get($data, 'msgId')
            ?? ''
        );

        if ($messageId === '') {
            return;
        }

        $statusRaw = strtolower((string) (
            $data['status']
            ?? data_get($data, 'update.status')
            ?? ''
        ));

        $mapped = match ($statusRaw) {
            'delivered', 'delivery_ack', '2' => 'delivered',
            'read', 'read_ack', '3', '4' => 'read',
            'failed', 'error' => 'failed',
            'sent', 'server_ack', 'in_progress', '1' => 'sent',
            default => null,
        };

        if ($mapped === null) {
            return;
        }

        $this->automation->syncMessageStatus($session->id, $messageId, $mapped);
    }

    /**
     * Persist incoming message into two-way inbox, handle opt-out keywords,
     * and trigger optional NOVA AI auto-reply.
     *
     * @param  array<string, mixed>  $data
     */
    private function handleIncomingMessage(WhatsAppSession $session, string $event, array $data): void
    {
        $rawMessages = $data['messages'] ?? null;

        if (is_array($rawMessages) && array_is_list($rawMessages)) {
            foreach ($rawMessages as $item) {
                if (is_array($item)) {
                    $this->processSingleIncomingMessage($session, $event, $item, $data);
                }
            }

            return;
        }

        $msg = is_array($rawMessages) ? $rawMessages : $data;
        $this->processSingleIncomingMessage($session, $event, $msg, $data);
    }

    /**
     * @param  array<string, mixed>  $msg
     * @param  array<string, mixed>  $rootData
     */
    private function processSingleIncomingMessage(
        WhatsAppSession $session,
        string $event,
        array $msg,
        array $rootData,
    ): void {
        $key = is_array($msg['key'] ?? null)
            ? $msg['key']
            : (is_array($rootData['key'] ?? null) ? $rootData['key'] : []);

        // Ignore our own outbound echoes so they don't appear as unread customer messages.
        if (! empty($key['fromMe'])) {
            return;
        }

        $remoteJid = trim((string) ($key['remoteJid'] ?? ''));
        if ($remoteJid === '') {
            return;
        }

        $remoteLower = strtolower($remoteJid);
        if (
            $remoteLower === 'status@broadcast'
            || str_ends_with($remoteLower, '@broadcast')
            || str_ends_with($remoteLower, '@newsletter')
            || str_ends_with($remoteLower, '@g.us')
        ) {
            return;
        }

        $messageId = $key['id'] ?? null;
        $pushName = $msg['pushName'] ?? $rootData['pushName'] ?? null;
        $senderLid = trim((string) (
            $key['senderLid']
            ?? (str_ends_with($remoteLower, '@lid') ? $remoteJid : '')
        ));

        $rawPhone = $this->resolveSenderPhone($session, $key, $remoteJid);
        $text = $this->extractMessageText($msg, $rootData);

        Log::info('Wasender incoming message event received', [
            'tenant_id' => $session->tenant_id,
            'session_id' => $session->id,
            'event' => $event,
            'from' => $remoteJid,
            'sender_lid' => $senderLid !== '' ? $senderLid : null,
            'resolved_phone' => $rawPhone,
            'addressing_mode' => $key['addressingMode'] ?? null,
            'message_id' => $messageId,
        ]);

        if ($rawPhone === '') {
            return;
        }

        $meta = [
            'provider' => 'wasender',
            'event' => $event,
            'remote_jid' => $remoteJid,
        ];
        if ($senderLid !== '') {
            $meta['sender_lid'] = $senderLid;
        }
        if (isset($key['addressingMode']) && is_string($key['addressingMode'])) {
            $meta['addressing_mode'] = $key['addressingMode'];
        }
        if (str_ends_with($remoteLower, '@lid') && $rawPhone === (preg_replace('/@.*$/', '', $remoteJid) ?: '')) {
            $meta['is_unresolved_lid'] = true;
        }

        $this->automation->handleInboundMessage(
            session: $session,
            rawPhone: $rawPhone,
            text: $text,
            externalMessageId: is_scalar($messageId) ? (string) $messageId : null,
            contactName: is_string($pushName) && trim($pushName) !== '' ? trim($pushName) : null,
            meta: $meta,
        );
    }

    /**
     * Prefer real phone-number fields from WasenderAPI over remoteJid (which may be a @lid).
     *
     * @param  array<string, mixed>  $key
     */
    private function resolveSenderPhone(WhatsAppSession $session, array $key, string $remoteJid): string
    {
        $candidates = [
            $key['cleanedSenderPn'] ?? null,
            $key['senderPn'] ?? null,
            $key['cleanedParticipantPn'] ?? null,
            $key['participantPn'] ?? null,
        ];

        foreach ($candidates as $candidate) {
            if (! is_string($candidate) && ! is_numeric($candidate)) {
                continue;
            }
            $value = trim((string) $candidate);
            if ($value === '') {
                continue;
            }
            if (str_ends_with(strtolower($value), '@lid')) {
                continue;
            }
            $stripped = preg_replace('/@.*$/', '', $value) ?: '';
            $digits = preg_replace('/\D+/', '', $stripped) ?: '';
            if (strlen($digits) >= 7) {
                return $digits;
            }
        }

        $remoteLower = strtolower($remoteJid);
        if (str_ends_with($remoteLower, '@lid')) {
            $resolved = $this->wasender->resolvePhoneFromLid($session, $remoteJid);
            if ($resolved !== null) {
                return $resolved;
            }
        }

        // Fallback to the local part of remoteJid so the message is still captured in the inbox.
        return preg_replace('/@.*$/', '', $remoteJid) ?: '';
    }

    /**
     * @param  array<string, mixed>  $msg
     * @param  array<string, mixed>  $rootData
     */
    private function extractMessageText(array $msg, array $rootData): string
    {
        $candidates = [
            $msg['messageBody'] ?? null,
            data_get($msg, 'message.conversation'),
            data_get($msg, 'message.extendedTextMessage.text'),
            data_get($msg, 'message.imageMessage.caption'),
            data_get($msg, 'message.videoMessage.caption'),
            data_get($msg, 'message.documentMessage.caption'),
            data_get($msg, 'message.buttonsResponseMessage.selectedDisplayText'),
            data_get($msg, 'message.listResponseMessage.title'),
            $rootData['messageBody'] ?? null,
            data_get($rootData, 'message.conversation'),
            data_get($rootData, 'message.extendedTextMessage.text'),
            $rootData['text'] ?? null,
        ];

        foreach ($candidates as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '') {
                return $candidate;
            }
        }

        return '';
    }
}

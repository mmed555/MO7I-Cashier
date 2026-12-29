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
        $remoteJid = (string) (data_get($data, 'messages.key.remoteJid') ?? data_get($data, 'key.remoteJid') ?? '');
        $messageId = data_get($data, 'messages.key.id') ?? data_get($data, 'key.id');
        $pushName = data_get($data, 'messages.pushName') ?? data_get($data, 'pushName');
        $text = (string) (
            data_get($data, 'messages.message.conversation')
            ?? data_get($data, 'messages.message.extendedTextMessage.text')
            ?? data_get($data, 'message.conversation')
            ?? data_get($data, 'message.extendedTextMessage.text')
            ?? data_get($data, 'text')
            ?? ''
        );

        Log::info('Wasender incoming message event received', [
            'tenant_id' => $session->tenant_id,
            'session_id' => $session->id,
            'event' => $event,
            'from' => $remoteJid,
            'message_id' => $messageId,
        ]);

        if ($remoteJid === '') {
            return;
        }

        $rawPhone = preg_replace('/@.*$/', '', $remoteJid) ?: '';
        $this->automation->handleInboundMessage(
            session: $session,
            rawPhone: $rawPhone,
            text: $text,
            externalMessageId: is_scalar($messageId) ? (string) $messageId : null,
            contactName: is_string($pushName) && trim($pushName) !== '' ? trim($pushName) : null,
            meta: ['provider' => 'wasender', 'event' => $event, 'remote_jid' => $remoteJid],
        );
    }
}

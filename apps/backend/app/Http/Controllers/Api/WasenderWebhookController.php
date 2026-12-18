<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Providers\WasenderProvider;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class WasenderWebhookController extends Controller
{
    public function __construct(
        private readonly WasenderProvider $wasender,
    ) {}

    public function __invoke(Request $request, int $sessionId): JsonResponse
    {
        $session = WhatsAppSession::query()->find($sessionId);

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

        try {
            match ($event) {
                'session.status' => $this->handleSessionStatus($session, is_array($data) ? $data : []),
                'messages.update' => $this->handleMessageUpdate(is_array($data) ? $data : []),
                'messages.received', 'messages.upsert' => null,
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

        $mapped = match ($remoteStatus) {
            'connected' => 'connected',
            'connecting' => 'connecting',
            'need_scan', 'need_passkey' => 'qr_ready',
            'disconnected', 'logged_out', 'expired' => 'disconnected',
            default => null,
        };

        if ($mapped === null) {
            return;
        }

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

        if (in_array($mapped, ['disconnected', 'qr_ready'], true)) {
            // Keep QR until a fresh generateQr call replaces it for need_scan.
            if ($mapped === 'disconnected') {
                $updates['qr_code'] = null;
            }
        }

        $meta = $session->provider_meta ?? [];
        $meta['remote_status'] = $remoteStatus;
        $updates['provider_meta'] = $meta;

        $session->update($updates);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function handleMessageUpdate(array $data): void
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
            'sent', 'server_ack', '1' => 'sent',
            default => null,
        };

        if ($mapped === null) {
            return;
        }

        WhatsAppMessageLog::query()
            ->where('external_message_id', $messageId)
            ->update(['status' => $mapped]);
    }
}

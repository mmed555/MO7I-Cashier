<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Providers\MetaCloudProvider;
use App\Services\WhatsApp\WhatsAppAutomationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

/**
 * Handles official Meta WhatsApp Cloud API webhooks:
 * - GET: hub verification challenge
 * - POST: inbound messages and delivery/read statuses
 */
class MetaWebhookController extends Controller
{
    public function __construct(
        private readonly MetaCloudProvider $metaProvider,
        private readonly WhatsAppAutomationService $automation,
    ) {}

    public function verify(Request $request, int $sessionId): Response|JsonResponse
    {
        $session = WhatsAppSession::withoutGlobalScopes()->find($sessionId);
        if (! $session || $session->provider !== 'meta_cloud') {
            return response()->json(['message' => 'Session not found'], 404);
        }

        $mode = (string) $request->query('hub_mode', $request->query('hub.mode', ''));
        $token = (string) $request->query('hub_verify_token', $request->query('hub.verify_token', ''));
        $challenge = (string) $request->query('hub_challenge', $request->query('hub.challenge', ''));

        $expected = $this->metaProvider->decryptMeta($session, 'webhook_secret');
        if ($mode === 'subscribe' && $expected !== null && trim($expected) !== '' && $token !== '' && hash_equals($expected, $token)) {
            return response($challenge, 200)->header('Content-Type', 'text/plain');
        }

        return response()->json(['message' => 'Invalid verify token'], 403);
    }

    public function handle(Request $request, int $sessionId): JsonResponse
    {
        $session = WhatsAppSession::withoutGlobalScopes()->find($sessionId);
        if (! $session || $session->provider !== 'meta_cloud') {
            return response()->json(['message' => 'Session not found'], 404);
        }

        $signingSecret = $this->resolveSigningSecret($session);
        if ($signingSecret === null || ! $this->hasValidMetaSignature($request, $signingSecret)) {
            Log::warning('Rejected Meta WhatsApp webhook with missing or invalid signature', [
                'session_id' => $session->id,
                'has_secret' => $signingSecret !== null,
            ]);

            return response()->json([
                'message' => 'Invalid Meta webhook signature',
                'code' => 'INVALID_WEBHOOK_SIGNATURE',
            ], 401);
        }

        if ($session->tenant_id) {
            app()->instance('current_tenant_id', $session->tenant_id);
        }

        $expectedPhoneNumberId = trim((string) (data_get($session->provider_meta, 'phone_number_id') ?: $session->external_session_id));

        try {
            $entries = $request->input('entry', []);
            if (! is_array($entries)) {
                return response()->json(['received' => true]);
            }

            foreach ($entries as $entry) {
                $changes = data_get($entry, 'changes', []);
                if (! is_array($changes)) {
                    continue;
                }

                foreach ($changes as $change) {
                    $value = data_get($change, 'value', []);
                    if (! is_array($value)) {
                        continue;
                    }

                    $payloadPhoneNumberId = trim((string) data_get($value, 'metadata.phone_number_id', ''));
                    if (
                        $expectedPhoneNumberId !== ''
                        && ($payloadPhoneNumberId === '' || ! hash_equals($expectedPhoneNumberId, $payloadPhoneNumberId))
                    ) {
                        continue;
                    }

                    // 1) Status updates (sent / delivered / read / failed)
                    foreach ((array) ($value['statuses'] ?? []) as $statusItem) {
                        $msgId = (string) ($statusItem['id'] ?? '');
                        $status = strtolower((string) ($statusItem['status'] ?? ''));
                        if ($msgId !== '' && in_array($status, ['sent', 'delivered', 'read', 'failed'], true)) {
                            $this->automation->syncMessageStatus($session->id, $msgId, $status);
                        }
                    }

                    // 2) Inbound messages
                    $contacts = collect((array) ($value['contacts'] ?? []))->keyBy('wa_id');
                    foreach ((array) ($value['messages'] ?? []) as $msg) {
                        $from = (string) ($msg['from'] ?? '');
                        $msgId = isset($msg['id']) ? (string) $msg['id'] : null;
                        $type = (string) ($msg['type'] ?? 'text');
                        $text = match ($type) {
                            'text' => (string) data_get($msg, 'text.body', ''),
                            'button' => (string) data_get($msg, 'button.text', ''),
                            'interactive' => (string) (
                                data_get($msg, 'interactive.button_reply.title')
                                ?? data_get($msg, 'interactive.list_reply.title')
                                ?? ''
                            ),
                            default => "[{$type}]",
                        };

                        $contactName = (string) data_get($contacts->get($from), 'profile.name', '');
                        if ($from !== '') {
                            $this->automation->handleInboundMessage(
                                session: $session,
                                rawPhone: $from,
                                text: $text,
                                externalMessageId: $msgId,
                                contactName: $contactName !== '' ? $contactName : null,
                                meta: ['provider' => 'meta_cloud', 'type' => $type],
                            );
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Meta WhatsApp webhook processing failed', [
                'session_id' => $session->id,
                'error' => $e->getMessage(),
            ]);
        }

        return response()->json(['received' => true]);
    }

    /**
     * Resolve per-session Meta webhook HMAC signing secret (prefers app_secret, then webhook_secret).
     * Never falls back to a global secret; returns null when unconfigured so verification fails closed.
     */
    private function resolveSigningSecret(WhatsAppSession $session): ?string
    {
        foreach (['app_secret', 'webhook_secret'] as $key) {
            $secret = $this->metaProvider->decryptMeta($session, $key);
            if ($secret !== null && trim($secret) !== '') {
                return trim($secret);
            }
        }

        return null;
    }

    private function hasValidMetaSignature(Request $request, string $secret): bool
    {
        $header = trim((string) $request->header('X-Hub-Signature-256', ''));
        if ($header === '' || preg_match('/^sha256=([0-9a-f]{64})$/i', $header, $matches) !== 1) {
            return false;
        }

        $expected = hash_hmac('sha256', $request->getContent(), $secret);

        return hash_equals($expected, strtolower($matches[1]));
    }
}

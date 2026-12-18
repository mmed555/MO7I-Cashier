<?php

declare(strict_types=1);

namespace App\Services\WhatsApp\Providers;

use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\WhatsAppProviderException;
use Carbon\Carbon;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class WasenderProvider implements WhatsAppProvider
{
    public function provision(WhatsAppSession $session): WhatsAppSession
    {
        if (! empty($session->external_session_id)) {
            return $session;
        }

        $phone = $session->phone_number;
        if (! is_string($phone) || trim($phone) === '') {
            throw new WhatsAppProviderException(
                'رقم الهاتف مطلوب لإنشاء جلسة WasenderAPI',
                422,
            );
        }

        $webhookUrl = $this->webhookUrlFor($session);

        $response = $this->personalClient()->post('/api/whatsapp-sessions', [
            'name' => $session->session_name,
            'phone_number' => $phone,
            'account_protection' => (bool) config('whatsapp.wasender.account_protection', true),
            'log_messages' => (bool) config('whatsapp.wasender.log_messages', true),
            'webhook_url' => $webhookUrl,
            'webhook_enabled' => true,
            'webhook_events' => config('whatsapp.wasender.webhook_events', [
                'session.status',
                'messages.received',
                'messages.update',
            ]),
            'read_incoming_messages' => false,
        ]);

        $data = $this->unwrapData($response, 'فشل إنشاء جلسة WasenderAPI');

        $apiKey = isset($data['api_key']) ? (string) $data['api_key'] : null;
        $webhookSecret = isset($data['webhook_secret']) ? (string) $data['webhook_secret'] : null;

        $session->update([
            'external_session_id' => (string) ($data['id'] ?? ''),
            'webhook_url' => $webhookUrl,
            'provider_meta' => [
                'api_key' => $apiKey ? Crypt::encryptString($apiKey) : null,
                'webhook_secret' => $webhookSecret ? Crypt::encryptString($webhookSecret) : null,
                'remote_status' => $data['status'] ?? null,
            ],
            'status' => 'disconnected',
        ]);

        return $session->fresh();
    }

    public function generateQr(WhatsAppSession $session): array
    {
        $session = $this->provision($session);
        $remoteId = $this->requireExternalId($session);

        $connect = $this->personalClient()->post("/api/whatsapp-sessions/{$remoteId}/connect", [
            'linkMethod' => 'qr',
        ]);

        $connectData = $this->unwrapData($connect, 'فشل تهيئة اتصال جلسة WasenderAPI');

        $qrCode = isset($connectData['qrCode']) ? (string) $connectData['qrCode'] : null;

        if ($qrCode === null || $qrCode === '') {
            $qrResponse = $this->personalClient()->get("/api/whatsapp-sessions/{$remoteId}/qrcode");
            $qrData = $this->unwrapData($qrResponse, 'فشل جلب رمز QR من WasenderAPI');
            $qrCode = isset($qrData['qrCode']) ? (string) $qrData['qrCode'] : '';
        }

        if ($qrCode === '') {
            throw new WhatsAppProviderException('لم يُرجع WasenderAPI رمز QR صالحاً', 502);
        }

        $session->update([
            'status' => 'qr_ready',
            'qr_code' => $qrCode,
            'last_active_at' => Carbon::now(),
        ]);

        return [
            'qr_code' => $qrCode,
            'status' => 'qr_ready',
            'expires_in_seconds' => 60,
        ];
    }

    public function disconnect(WhatsAppSession $session): WhatsAppSession
    {
        if (! empty($session->external_session_id)) {
            $response = $this->personalClient()->post(
                "/api/whatsapp-sessions/{$session->external_session_id}/disconnect"
            );

            if ($response->failed() && $response->status() !== 404) {
                $this->throwFromResponse($response, 'فشل فصل جلسة WasenderAPI');
            }
        }

        $session->update([
            'status' => 'disconnected',
            'qr_code' => null,
            'battery_level' => null,
        ]);

        return $session->fresh();
    }

    public function destroyRemote(WhatsAppSession $session): void
    {
        if (empty($session->external_session_id)) {
            return;
        }

        $response = $this->personalClient()->delete(
            "/api/whatsapp-sessions/{$session->external_session_id}"
        );

        if ($response->failed() && $response->status() !== 404) {
            $this->throwFromResponse($response, 'فشل حذف جلسة WasenderAPI');
        }
    }

    public function sendText(
        WhatsAppSession $session,
        string $to,
        string $text,
        ?string $mediaUrl = null,
    ): array {
        $apiKey = $this->decryptMeta($session, 'api_key');
        if ($apiKey === null) {
            throw new WhatsAppProviderException(
                'مفتاح جلسة WasenderAPI غير متوفر. أعد إنشاء الجلسة أو اربط الرقم أولاً.',
                422,
            );
        }

        $payload = [
            'to' => $to,
            'text' => $text,
        ];

        if ($mediaUrl) {
            $payload['documentUrl'] = $mediaUrl;
            $payload['fileName'] = basename(parse_url($mediaUrl, PHP_URL_PATH) ?: 'document.pdf');
        }

        $response = $this->sessionClient($apiKey)->post('/api/send-message', $payload);
        $data = $this->unwrapData($response, 'فشل إرسال رسالة WasenderAPI');

        $externalId = (string) (
            $data['msgId']
            ?? $data['messageId']
            ?? data_get($data, 'key.id')
            ?? data_get($data, 'message.key.id')
            ?? ('WAM-'.strtoupper(Str::random(12)))
        );

        return [
            'external_message_id' => $externalId,
            'status' => 'sent',
        ];
    }

    public function decryptMeta(WhatsAppSession $session, string $key): ?string
    {
        $meta = $session->provider_meta ?? [];
        $encrypted = $meta[$key] ?? null;
        if (! is_string($encrypted) || $encrypted === '') {
            return null;
        }

        try {
            return Crypt::decryptString($encrypted);
        } catch (\Throwable) {
            return null;
        }
    }

    private function personalClient(): PendingRequest
    {
        $token = config('whatsapp.wasender.personal_access_token');
        if (! is_string($token) || trim($token) === '') {
            throw new WhatsAppProviderException(
                'لم يتم ضبط WASENDER_PERSONAL_ACCESS_TOKEN في إعدادات الخادم',
                503,
            );
        }

        return Http::baseUrl((string) config('whatsapp.wasender.base_url'))
            ->timeout((int) config('whatsapp.wasender.timeout_seconds', 30))
            ->acceptJson()
            ->withToken($token);
    }

    private function sessionClient(string $apiKey): PendingRequest
    {
        return Http::baseUrl((string) config('whatsapp.wasender.base_url'))
            ->timeout((int) config('whatsapp.wasender.timeout_seconds', 30))
            ->acceptJson()
            ->withToken($apiKey);
    }

    private function webhookUrlFor(WhatsAppSession $session): string
    {
        return rtrim((string) config('app.url'), '/').'/api/webhooks/wasender/'.$session->id;
    }

    private function requireExternalId(WhatsAppSession $session): string
    {
        if (empty($session->external_session_id)) {
            throw new WhatsAppProviderException('جلسة WasenderAPI بدون معرف خارجي', 422);
        }

        return (string) $session->external_session_id;
    }

    /**
     * @return array<string, mixed>
     */
    private function unwrapData(Response $response, string $fallbackMessage): array
    {
        if ($response->failed()) {
            $this->throwFromResponse($response, $fallbackMessage);
        }

        $json = $response->json();
        if (! is_array($json)) {
            throw new WhatsAppProviderException($fallbackMessage, 502);
        }

        if (array_key_exists('success', $json) && $json['success'] === false) {
            $message = (string) ($json['error'] ?? $json['message'] ?? $fallbackMessage);
            throw new WhatsAppProviderException($message, $response->status() >= 400 ? $response->status() : 422, $json);
        }

        $data = $json['data'] ?? $json;
        return is_array($data) ? $data : [];
    }

    private function throwFromResponse(Response $response, string $fallbackMessage): never
    {
        $json = $response->json();
        $message = is_array($json)
            ? (string) ($json['error'] ?? $json['message'] ?? $fallbackMessage)
            : $fallbackMessage;

        throw new WhatsAppProviderException(
            $message,
            $response->status() >= 400 ? $response->status() : 502,
            is_array($json) ? $json : null,
        );
    }
}

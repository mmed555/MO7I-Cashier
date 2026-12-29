<?php

declare(strict_types=1);

namespace App\Services\WhatsApp\Providers;

use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\WhatsAppProviderException;
use Carbon\Carbon;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

/**
 * Official Meta WhatsApp Cloud API provider.
 * Uses Graph API (Phone Number ID + Permanent Access Token) instead of QR scanning.
 */
class MetaCloudProvider implements WhatsAppProvider
{
    private const DEFAULT_GRAPH_VERSION = 'v21.0';
    private const DEFAULT_BASE_URL = 'https://graph.facebook.com';

    public function provision(WhatsAppSession $session): WhatsAppSession
    {
        $meta = $session->provider_meta ?? [];
        $phoneNumberId = trim((string) ($meta['phone_number_id'] ?? $session->external_session_id ?? ''));
        $accessToken = $this->decryptMeta($session, 'access_token')
            ?? $this->decryptMeta($session, 'api_key');

        if ($phoneNumberId === '' || empty($accessToken)) {
            throw new WhatsAppProviderException(
                'إعدادات Meta Cloud API غير مكتملة: أدخل معرّف الرقم (Phone Number ID) ومفتاح الوصول الدائم (Access Token).',
                422,
            );
        }

        $verifyToken = $this->decryptMeta($session, 'webhook_secret')
            ?? bin2hex(random_bytes(16));

        $meta['phone_number_id'] = $phoneNumberId;
        $meta['access_token'] = Crypt::encryptString($accessToken);
        $meta['webhook_secret'] = Crypt::encryptString($verifyToken);

        $appUrl = rtrim((string) config('app.url', ''), '/');
        $webhookUrl = $appUrl !== '' ? "{$appUrl}/api/webhooks/meta/{$session->id}" : $session->webhook_url;

        $session->update([
            'external_session_id' => $phoneNumberId,
            'provider_meta' => $meta,
            'webhook_url' => $webhookUrl,
        ]);

        // Verify token & phone number immediately via Graph API.
        $status = $this->checkStatus($session->fresh());
        $session->refresh();

        if ($status['status'] === 'connected') {
            $session->update([
                'status' => 'connected',
                'last_active_at' => Carbon::now(),
            ]);
        }

        return $session->fresh();
    }

    public function generateQr(WhatsAppSession $session): array
    {
        throw new WhatsAppProviderException(
            'مزوّد Meta Cloud API الرسمي لا يستخدم مسح رمز QR. يتم الربط عبر Phone Number ID ومفتاح Access Token الدائم.',
            422,
        );
    }

    public function disconnect(WhatsAppSession $session): WhatsAppSession
    {
        $session->update([
            'status' => 'disconnected',
            'qr_code' => null,
            'last_active_at' => Carbon::now(),
        ]);

        return $session->fresh();
    }

    public function destroyRemote(WhatsAppSession $session): void
    {
        // Meta phone numbers are managed in Meta Business Manager; no remote delete needed.
    }

    public function checkStatus(WhatsAppSession $session): array
    {
        $phoneNumberId = trim((string) (data_get($session->provider_meta, 'phone_number_id') ?: $session->external_session_id));
        $accessToken = $this->decryptMeta($session, 'access_token')
            ?? $this->decryptMeta($session, 'api_key');

        if ($phoneNumberId === '' || empty($accessToken)) {
            return ['status' => 'disconnected', 'remote_status' => 'missing_credentials'];
        }

        $url = $this->endpoint($phoneNumberId);
        $response = Http::withToken($accessToken)
            ->timeout($this->timeout())
            ->acceptJson()
            ->get($url, [
                'fields' => 'id,display_phone_number,verified_name,quality_rating',
            ]);

        if (! $response->successful()) {
            $error = (string) ($response->json('error.message') ?? $response->body());
            throw new WhatsAppProviderException("تعذر التحقق من جلسة Meta Cloud API: {$error}", $response->status());
        }

        $displayPhone = (string) ($response->json('display_phone_number') ?? '');
        $meta = $session->provider_meta ?? [];
        $meta['verified_name'] = $response->json('verified_name');
        $meta['quality_rating'] = $response->json('quality_rating');

        $session->update([
            'status' => 'connected',
            'phone_number' => $displayPhone !== '' ? $displayPhone : $session->phone_number,
            'provider_meta' => $meta,
            'last_active_at' => Carbon::now(),
        ]);

        return [
            'status' => 'connected',
            'remote_status' => (string) ($response->json('quality_rating') ?? 'CONNECTED'),
        ];
    }

    public function sendText(
        WhatsAppSession $session,
        string $to,
        string $text,
        ?string $mediaUrl = null,
    ): array {
        $phoneNumberId = trim((string) (data_get($session->provider_meta, 'phone_number_id') ?: $session->external_session_id));
        $accessToken = $this->decryptMeta($session, 'access_token')
            ?? $this->decryptMeta($session, 'api_key');

        if ($phoneNumberId === '' || empty($accessToken)) {
            throw new WhatsAppProviderException('بيانات اعتماد Meta Cloud API مفقودة لهذه الجلسة.', 422);
        }

        // Meta Graph API expects international digits without leading '+'.
        $recipient = ltrim(preg_replace('/\D+/', '', $to) ?: '', '0');
        if ($recipient === '') {
            throw new WhatsAppProviderException('رقم هاتف المستلم غير صالح لإرساله عبر Meta Cloud API.', 422);
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $recipient,
        ];

        if ($mediaUrl !== null && $mediaUrl !== '') {
            $isImage = preg_match('/\.(png|jpe?g|webp|gif)(\?.*)?$/i', $mediaUrl) === 1;
            if ($isImage) {
                $payload['type'] = 'image';
                $payload['image'] = [
                    'link' => $mediaUrl,
                    'caption' => $text,
                ];
            } else {
                $payload['type'] = 'document';
                $payload['document'] = [
                    'link' => $mediaUrl,
                    'caption' => $text,
                ];
            }
        } else {
            $payload['type'] = 'text';
            $payload['text'] = [
                'preview_url' => true,
                'body' => $text,
            ];
        }

        $response = Http::withToken($accessToken)
            ->timeout($this->timeout())
            ->acceptJson()
            ->post($this->endpoint("{$phoneNumberId}/messages"), $payload);

        if (! $response->successful()) {
            $error = (string) ($response->json('error.message') ?? $response->body());
            throw new WhatsAppProviderException("فشل الإرسال عبر Meta Cloud API: {$error}", $response->status());
        }

        $msgId = (string) ($response->json('messages.0.id') ?? '');

        return [
            'external_message_id' => $msgId !== '' ? $msgId : ('meta_'.uniqid()),
            'status' => 'sent',
        ];
    }

    public function decryptMeta(WhatsAppSession $session, string $key): ?string
    {
        $raw = data_get($session->provider_meta, $key);
        if (! is_string($raw) || $raw === '') {
            return null;
        }

        try {
            return Crypt::decryptString($raw);
        } catch (DecryptException) {
            return $raw;
        }
    }

    private function endpoint(string $path): string
    {
        $base = rtrim((string) config('whatsapp.meta_cloud.base_url', self::DEFAULT_BASE_URL), '/');
        $version = trim((string) config('whatsapp.meta_cloud.api_version', self::DEFAULT_GRAPH_VERSION), '/');

        return "{$base}/{$version}/".ltrim($path, '/');
    }

    private function timeout(): int
    {
        return max(5, (int) config('whatsapp.meta_cloud.timeout_seconds', 30));
    }
}

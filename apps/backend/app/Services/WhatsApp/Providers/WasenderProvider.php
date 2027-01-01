<?php

declare(strict_types=1);

namespace App\Services\WhatsApp\Providers;

use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\WhatsAppConfigService;
use App\Services\WhatsApp\WhatsAppProviderException;
use Carbon\Carbon;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class WasenderProvider implements WhatsAppProvider
{
    public function __construct(
        private readonly WhatsAppConfigService $config,
    ) {}

    public static function mapRemoteStatus(?string $remoteStatus): ?string
    {
        return match (strtolower(trim((string) $remoteStatus))) {
            'connected' => 'connected',
            'connecting' => 'connecting',
            'need_scan', 'need_passkey' => 'qr_ready',
            'disconnected', 'logged_out', 'expired' => 'disconnected',
            default => null,
        };
    }

    public function provision(WhatsAppSession $session): WhatsAppSession
    {
        if (! empty($session->external_session_id)) {
            return $session;
        }

        // BYO Session API Key flow: verify an existing WasenderAPI session via GET /api/status
        // without requiring a global Personal Access Token.
        $existingApiKey = $this->decryptMeta($session, 'api_key');
        if ($existingApiKey !== null) {
            $status = $this->fetchRemoteStatus($existingApiKey);
            $mapped = self::mapRemoteStatus($status) ?? 'disconnected';
            $meta = $session->provider_meta ?? [];
            $meta['remote_status'] = $status;
            $meta['is_byo_key'] = true;

            $session->update([
                'webhook_url' => $session->webhook_url ?: $this->webhookUrlFor($session),
                'provider_meta' => $meta,
                'status' => $mapped,
                'last_active_at' => $mapped === 'connected' ? Carbon::now() : $session->last_active_at,
            ]);

            return $session->fresh();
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
            'account_protection' => $this->config->wasenderAccountProtection(),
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

        $remoteId = (string) ($data['id'] ?? '');
        $apiKey = isset($data['api_key']) ? (string) $data['api_key'] : null;
        $webhookSecret = isset($data['webhook_secret']) ? (string) $data['webhook_secret'] : null;

        try {
            $session->update([
                'external_session_id' => $remoteId,
                'webhook_url' => $webhookUrl,
                'provider_meta' => [
                    'api_key' => $apiKey ? Crypt::encryptString($apiKey) : null,
                    'webhook_secret' => $webhookSecret ? Crypt::encryptString($webhookSecret) : null,
                    'remote_status' => $data['status'] ?? null,
                    'is_byo_key' => false,
                ],
                'status' => self::mapRemoteStatus($data['status'] ?? null) ?? 'disconnected',
            ]);
        } catch (\Throwable $e) {
            if ($remoteId !== '') {
                try {
                    $this->personalClient()->delete("/api/whatsapp-sessions/{$remoteId}");
                } catch (\Throwable) {
                    // Best-effort cleanup of orphaned remote session.
                }
            }
            throw $e;
        }

        return $session->fresh();
    }

    public function generateQr(WhatsAppSession $session): array
    {
        $session = $this->provision($session);

        if (empty($session->external_session_id) && $this->decryptMeta($session, 'api_key') !== null) {
            $status = $this->checkStatus($session);
            if ($status['status'] === 'connected') {
                throw new WhatsAppProviderException('الجلسة متصلة بالفعل عبر مفتاح API المباشر.', 422);
            }
            throw new WhatsAppProviderException(
                'جلسة المفتاح المباشر (BYO API Key) تُدار من لوحة تحكم WasenderAPI. اربط الرقم هناك ثم اضغط تحديث الحالة.',
                422,
            );
        }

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

    public function checkStatus(WhatsAppSession $session): array
    {
        $apiKey = $this->decryptMeta($session, 'api_key');
        if ($apiKey === null) {
            throw new WhatsAppProviderException(
                'مفتاح جلسة WasenderAPI غير متوفر. أعد إنشاء الجلسة أو أضف مفتاح API الخاص بها.',
                422,
            );
        }

        $remoteStatus = $this->fetchRemoteStatus($apiKey);
        $mapped = self::mapRemoteStatus($remoteStatus) ?? $session->status;

        $meta = $session->provider_meta ?? [];
        $meta['remote_status'] = $remoteStatus;

        $updates = [
            'status' => $mapped,
            'provider_meta' => $meta,
            'last_active_at' => Carbon::now(),
        ];

        if ($mapped === 'connected' || $mapped === 'disconnected') {
            $updates['qr_code'] = null;
        }

        $session->update($updates);

        return [
            'status' => $mapped,
            'remote_status' => $remoteStatus,
        ];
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
            $path = parse_url($mediaUrl, PHP_URL_PATH) ?: '';
            $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
                $payload['imageUrl'] = $mediaUrl;
            } else {
                $payload['documentUrl'] = $mediaUrl;
                $payload['fileName'] = basename($path ?: 'document.pdf');
            }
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

        // WasenderAPI returns "in_progress" on accepted sends; our log enum stores sent/delivered/read/failed.
        $rawStatus = strtolower((string) ($data['status'] ?? 'sent'));
        $status = match ($rawStatus) {
            'delivered' => 'delivered',
            'read' => 'read',
            'failed', 'error' => 'failed',
            default => 'sent',
        };

        return [
            'external_message_id' => $externalId,
            'status' => $status,
        ];
    }

    /**
     * Resolve a WhatsApp Privacy Link ID (@lid) to its real phone number digits
     * via WasenderAPI GET /api/pn-from-lid/{lid}. Returns null if unavailable.
     */
    public function resolvePhoneFromLid(WhatsAppSession $session, string $lid): ?string
    {
        $apiKey = $this->decryptMeta($session, 'api_key');
        if ($apiKey === null) {
            return null;
        }

        $trimmed = trim($lid);
        if ($trimmed === '') {
            return null;
        }

        $lidJid = str_contains($trimmed, '@') ? $trimmed : $trimmed.'@lid';
        if (! str_ends_with(strtolower($lidJid), '@lid')) {
            return null;
        }

        try {
            $response = $this->sessionClient($apiKey)->get('/api/pn-from-lid/'.rawurlencode($lidJid));
            if ($response->failed()) {
                return null;
            }

            $json = $response->json();
            if (! is_array($json)) {
                return null;
            }

            if (array_key_exists('success', $json) && $json['success'] === false) {
                return null;
            }

            $pn = data_get($json, 'data.pn')
                ?? data_get($json, 'pn')
                ?? data_get($json, 'data.phone_number')
                ?? data_get($json, 'data.jid');

            if (! is_string($pn) || trim($pn) === '') {
                return null;
            }

            $clean = preg_replace('/@.*$/', '', trim($pn)) ?? '';
            $digits = preg_replace('/\D+/', '', $clean) ?? '';

            return strlen($digits) >= 7 ? $digits : null;
        } catch (\Throwable) {
            return null;
        }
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

    private function fetchRemoteStatus(string $apiKey): ?string
    {
        $response = $this->sessionClient($apiKey)->get('/api/status');

        if ($response->failed()) {
            $this->throwFromResponse($response, 'تعذر التحقق من حالة جلسة WasenderAPI');
        }

        $json = $response->json();
        if (! is_array($json)) {
            throw new WhatsAppProviderException('استجابة غير صالحة من WasenderAPI', 502);
        }

        $status = $json['status'] ?? data_get($json, 'data.status');

        return is_string($status) ? $status : null;
    }

    /**
     * Test either a Personal Access Token (lists sessions) or a Session API Key (GET /api/status).
     *
     * @return array{success: bool, mode: string, status: int, message: string, data?: array<string, mixed>}
     */
    public function testCredentials(?string $pat = null, ?string $sessionApiKey = null, ?string $baseUrl = null): array
    {
        $savedBaseUrl = rtrim(trim($this->config->wasenderBaseUrl()), '/');
        $providedBaseUrl = $baseUrl !== null ? rtrim(trim($baseUrl), '/') : '';
        $isCustomBaseUrl = $providedBaseUrl !== '' && strcasecmp($providedBaseUrl, $savedBaseUrl) !== 0;
        $url = $providedBaseUrl !== '' ? $providedBaseUrl : $savedBaseUrl;
        $timeout = (int) config('whatsapp.wasender.timeout_seconds', 30);

        $scheme = strtolower((string) (parse_url($url, PHP_URL_SCHEME) ?? ''));
        if ($scheme !== 'https') {
            return [
                'success' => false,
                'mode' => ($sessionApiKey !== null && trim($sessionApiKey) !== '') ? 'session_api_key' : 'personal_access_token',
                'status' => 422,
                'message' => 'يجب أن يكون عنوان WasenderAPI رابط HTTPS خارجي آمن.',
            ];
        }

        try {
            app(\App\Services\MediaSearch\RemoteUrlSecurityGuard::class)->assertSafePublicUrl($url);
        } catch (\RuntimeException $e) {
            return [
                'success' => false,
                'mode' => ($sessionApiKey !== null && trim($sessionApiKey) !== '') ? 'session_api_key' : 'personal_access_token',
                'status' => 422,
                'message' => $e->getMessage(),
            ];
        }

        if ($sessionApiKey !== null && trim($sessionApiKey) !== '') {
            $response = Http::baseUrl($url)
                ->timeout($timeout)
                ->withoutRedirecting()
                ->acceptJson()
                ->withToken(trim($sessionApiKey))
                ->get('/api/status');

            if ($response->successful()) {
                $remoteStatus = (string) ($response->json('status') ?? data_get($response->json(), 'data.status') ?? 'unknown');
                return [
                    'success' => true,
                    'mode' => 'session_api_key',
                    'status' => $response->status(),
                    'message' => "مفتاح الجلسة يعمل بنجاح. الحالة الحالية: {$remoteStatus}",
                    'data' => ['remote_status' => $remoteStatus],
                ];
            }

            return [
                'success' => false,
                'mode' => 'session_api_key',
                'status' => $response->status(),
                'message' => (string) ($response->json('message') ?? 'فشل التحقق من مفتاح الجلسة'),
            ];
        }

        $providedPat = $pat !== null ? trim($pat) : '';
        if ($isCustomBaseUrl && $providedPat === '') {
            return [
                'success' => false,
                'mode' => 'personal_access_token',
                'status' => 422,
                'message' => 'لا يمكن استخدام Personal Access Token المحفوظ عند تغيير عنوان Base URL. يرجى إدخال مفتاح خاص بهذا الخادم.',
            ];
        }

        $token = $providedPat !== '' ? $providedPat : trim($this->config->wasenderPersonalAccessToken());
        if ($token === '') {
            return [
                'success' => false,
                'mode' => 'personal_access_token',
                'status' => 422,
                'message' => 'لا يوجد Personal Access Token مضبوط للاختبار.',
            ];
        }

        $response = Http::baseUrl($url)
            ->timeout($timeout)
            ->withoutRedirecting()
            ->acceptJson()
            ->withToken($token)
            ->get('/api/whatsapp-sessions');

        if ($response->successful()) {
            $sessions = $response->json('data') ?? $response->json();
            $count = is_array($sessions) ? count($sessions) : 0;
            return [
                'success' => true,
                'mode' => 'personal_access_token',
                'status' => $response->status(),
                'message' => "تم الاتصال بنجاح عبر PAT. عدد الجلسات الموجودة: {$count}",
                'data' => ['sessions_count' => $count],
            ];
        }

        return [
            'success' => false,
            'mode' => 'personal_access_token',
            'status' => $response->status(),
            'message' => (string) ($response->json('message') ?? 'رفض WasenderAPI المفتاح (تأكد أنه Personal Access Token وليس Session API Key)'),
        ];
    }

    private function personalClient(): PendingRequest
    {
        $token = $this->config->wasenderPersonalAccessToken();
        if ($token === '') {
            throw new WhatsAppProviderException(
                'لم يتم ضبط WASENDER_PERSONAL_ACCESS_TOKEN في إعدادات المنصة أو الخادم. يمكنك بدلاً من ذلك إدخال مفتاح API الخاص بالجلسة مباشرة.',
                503,
            );
        }

        return Http::baseUrl($this->config->wasenderBaseUrl())
            ->timeout((int) config('whatsapp.wasender.timeout_seconds', 30))
            ->acceptJson()
            ->withToken($token);
    }

    private function sessionClient(string $apiKey): PendingRequest
    {
        return Http::baseUrl($this->config->wasenderBaseUrl())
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

        $retryAfter = null;
        if ($response->status() === 429) {
            $headerRetry = $response->header('Retry-After');
            $bodyRetry = is_array($json) && isset($json['retry_after']) ? (int) $json['retry_after'] : 0;
            $retryAfter = max(
                $headerRetry !== '' ? (int) $headerRetry : 0,
                $bodyRetry,
                $this->config->wasenderMinIntervalSeconds(),
            );
        }

        throw new WhatsAppProviderException(
            $message,
            $response->status() >= 400 ? $response->status() : 502,
            is_array($json) ? $json : null,
            $retryAfter,
        );
    }
}

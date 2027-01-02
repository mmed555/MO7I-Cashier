<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\PushSubscription;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Pure PHP 8.3 Web Push sender implementing:
 * - VAPID JWT authentication (RFC 8292, ES256 / P-256)
 * - Message encryption using aes128gcm content encoding (RFC 8291 / RFC 8188)
 *
 * Requires zero external Composer packages (uses built-in OpenSSL & hash_hkdf).
 */
class WebPushService
{
    public function getPublicKey(): ?string
    {
        $key = trim((string) config('services.webpush.public_key', ''));
        return $key !== '' ? $key : null;
    }

    public function getPrivateKey(): ?string
    {
        $key = trim((string) config('services.webpush.private_key', ''));
        return $key !== '' ? $key : null;
    }

    public function getSubject(): string
    {
        $subject = trim((string) config('services.webpush.subject', 'mailto:support@muqtaren.com'));
        return $subject !== '' ? $subject : 'mailto:support@muqtaren.com';
    }

    public function isConfigured(): bool
    {
        return $this->getPublicKey() !== null && $this->getPrivateKey() !== null;
    }

    /**
     * Generate a fresh VAPID P-256 keypair in base64url raw format.
     *
     * @return array{public_key: string, private_key: string}
     */
    public static function generateVapidKeys(): array
    {
        $key = openssl_pkey_new([
            'private_key_type' => OPENSSL_KEYTYPE_EC,
            'curve_name' => 'prime256v1',
        ]);
        if ($key === false) {
            throw new RuntimeException('Failed to generate EC P-256 keypair via OpenSSL.');
        }

        $details = openssl_pkey_get_details($key);
        if (!$details || !isset($details['ec']['x'], $details['ec']['y'], $details['ec']['d'])) {
            throw new RuntimeException('Failed to read EC key details.');
        }

        $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
        $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
        $d = str_pad($details['ec']['d'], 32, "\x00", STR_PAD_LEFT);

        return [
            'public_key' => self::base64UrlEncode("\x04" . $x . $y),
            'private_key' => self::base64UrlEncode($d),
        ];
    }

    /**
     * Send a push payload to a single PushSubscription record.
     *
     * @param  array<string, mixed>  $payload
     * @return array{ok: bool, status: int|null, expired: bool, error: string|null}
     */
    public function sendToSubscription(PushSubscription $subscription, array $payload): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'status' => null, 'expired' => false, 'error' => 'vapid_not_configured'];
        }

        $endpoint = trim((string) $subscription->endpoint);
        $userPublicKey = trim((string) $subscription->p256dh);
        $userAuth = trim((string) $subscription->auth);

        if ($endpoint === '' || !filter_var($endpoint, FILTER_VALIDATE_URL)) {
            return ['ok' => false, 'status' => null, 'expired' => true, 'error' => 'invalid_endpoint'];
        }

        $parts = parse_url($endpoint);
        if (!$parts || !isset($parts['scheme'], $parts['host']) || strtolower($parts['scheme']) !== 'https') {
            return ['ok' => false, 'status' => null, 'expired' => false, 'error' => 'endpoint_must_be_https'];
        }

        $host = strtolower((string) $parts['host']);
        $allowedHost = str_ends_with($host, '.googleapis.com')
            || $host === 'fcm.googleapis.com'
            || str_ends_with($host, '.push.services.mozilla.com')
            || $host === 'push.services.mozilla.com'
            || str_ends_with($host, '.push.apple.com')
            || $host === 'web.push.apple.com'
            || str_ends_with($host, '.notify.windows.com');

        if (! $allowedHost) {
            return ['ok' => false, 'status' => null, 'expired' => true, 'error' => 'endpoint_host_not_allowed'];
        }

        try {
            app(\App\Services\MediaSearch\RemoteUrlSecurityGuard::class)->assertSafePublicUrl($endpoint);
        } catch (RuntimeException) {
            return ['ok' => false, 'status' => null, 'expired' => true, 'error' => 'endpoint_blocked_ssrf'];
        }

        $audience = $parts['scheme'] . '://' . $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');

        try {
            $jwt = $this->createVapidJwt($audience);
            $vapidHeader = sprintf('vapid t=%s, k=%s', $jwt, $this->getPublicKey());

            $headers = [
                'Authorization' => $vapidHeader,
                'TTL' => '86400',
                'Urgency' => ($payload['severity'] ?? 'info') === 'critical' ? 'high' : 'normal',
            ];

            $body = '';
            if ($userPublicKey !== '' && $userAuth !== '') {
                $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
                $body = $this->encryptPayloadAes128Gcm($json, $userPublicKey, $userAuth);
                $headers['Content-Encoding'] = 'aes128gcm';
                $headers['Content-Type'] = 'application/octet-stream';
            }

            $response = Http::timeout(10)
                ->withoutRedirecting()
                ->withHeaders($headers)
                ->withBody($body, $headers['Content-Type'] ?? 'application/octet-stream')
                ->post($endpoint);

            $status = $response->status();
            $expired = in_array($status, [404, 410], true);

            if ($expired) {
                $subscription->update(['is_active' => false]);
            } elseif ($response->successful()) {
                $subscription->update(['last_used_at' => now()]);
            }

            return [
                'ok' => $response->successful(),
                'status' => $status,
                'expired' => $expired,
                'error' => $response->successful() ? null : substr($response->body(), 0, 200),
            ];
        } catch (\Throwable $e) {
            Log::warning('WebPush delivery failed', [
                'subscription_id' => $subscription->id,
                'error' => $e->getMessage(),
            ]);

            return [
                'ok' => false,
                'status' => null,
                'expired' => false,
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Send payload to a collection/array of PushSubscription models.
     *
     * @param  iterable<PushSubscription>  $subscriptions
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, expired: int, configured: bool}
     */
    public function sendToMany(iterable $subscriptions, array $payload): array
    {
        if (!$this->isConfigured()) {
            return ['sent' => 0, 'failed' => 0, 'expired' => 0, 'configured' => false];
        }

        $sent = 0;
        $failed = 0;
        $expired = 0;

        foreach ($subscriptions as $subscription) {
            $res = $this->sendToSubscription($subscription, $payload);
            if ($res['ok']) {
                $sent++;
            } else {
                $failed++;
                if ($res['expired']) {
                    $expired++;
                }
            }
        }

        return [
            'sent' => $sent,
            'failed' => $failed,
            'expired' => $expired,
            'configured' => true,
        ];
    }

    /**
     * Create an ES256 VAPID JWT token.
     */
    public function createVapidJwt(
        string $audience,
        ?string $publicKeyB64 = null,
        ?string $privateKeyB64 = null,
        ?string $subject = null,
        int $ttlSeconds = 43200,
    ): string {
        $pubRaw = self::base64UrlDecode($publicKeyB64 ?? (string) $this->getPublicKey());
        $privRaw = self::base64UrlDecode($privateKeyB64 ?? (string) $this->getPrivateKey());

        if (strlen($pubRaw) !== 65 || $pubRaw[0] !== "\x04") {
            throw new RuntimeException('Invalid VAPID public key format (expected 65-byte uncompressed P-256 point).');
        }
        if (strlen($privRaw) !== 32) {
            throw new RuntimeException('Invalid VAPID private key format (expected 32-byte scalar).');
        }

        $header = self::base64UrlEncode(json_encode(['typ' => 'JWT', 'alg' => 'ES256'], JSON_THROW_ON_ERROR));
        $claims = self::base64UrlEncode(json_encode([
            'aud' => $audience,
            'exp' => time() + $ttlSeconds,
            'sub' => $subject ?? $this->getSubject(),
        ], JSON_THROW_ON_ERROR));

        $signingInput = $header . '.' . $claims;
        $pem = self::ecPrivateKeyToPem($privRaw, $pubRaw);
        $pkey = openssl_pkey_get_private($pem);
        if ($pkey === false) {
            throw new RuntimeException('Failed to load VAPID private key PEM.');
        }

        $derSig = '';
        if (!openssl_sign($signingInput, $derSig, $pkey, OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('Failed to sign VAPID JWT.');
        }

        $rawSig = self::derSignatureToRaw($derSig);

        return $signingInput . '.' . self::base64UrlEncode($rawSig);
    }

    /**
     * Encrypt a plaintext notification JSON payload per RFC 8291 (aes128gcm).
     */
    public function encryptPayloadAes128Gcm(
        string $plaintext,
        string $userPublicKeyB64,
        string $userAuthB64,
        ?string $salt = null,
        mixed $localKey = null,
    ): string {
        $uaPublic = self::base64UrlDecode($userPublicKeyB64);
        $authSecret = self::base64UrlDecode($userAuthB64);

        if (strlen($uaPublic) !== 65 || $uaPublic[0] !== "\x04") {
            throw new RuntimeException('Invalid subscription p256dh public key.');
        }
        if (strlen($authSecret) !== 16) {
            throw new RuntimeException('Invalid subscription auth secret (expected 16 bytes).');
        }

        $salt = $salt ?? random_bytes(16);
        $asKey = $localKey ?? openssl_pkey_new([
            'private_key_type' => OPENSSL_KEYTYPE_EC,
            'curve_name' => 'prime256v1',
        ]);
        if ($asKey === false) {
            throw new RuntimeException('Failed to generate ephemeral EC key.');
        }

        $asDetails = openssl_pkey_get_details($asKey);
        if (!$asDetails || !isset($asDetails['ec']['x'], $asDetails['ec']['y'])) {
            throw new RuntimeException('Failed to read ephemeral EC public key.');
        }
        $asPublic = "\x04"
            . str_pad($asDetails['ec']['x'], 32, "\x00", STR_PAD_LEFT)
            . str_pad($asDetails['ec']['y'], 32, "\x00", STR_PAD_LEFT);

        $uaPublicPem = self::ecPublicKeyToPem($uaPublic);
        $uaPublicKey = openssl_pkey_get_public($uaPublicPem);
        if ($uaPublicKey === false) {
            throw new RuntimeException('Failed to load subscription public key PEM.');
        }

        $sharedSecret = openssl_pkey_derive($uaPublicKey, $asKey, 32);
        if ($sharedSecret === false) {
            throw new RuntimeException('ECDH key derivation failed.');
        }
        $sharedSecret = str_pad($sharedSecret, 32, "\x00", STR_PAD_LEFT);

        // RFC 8291 §3.4 key schedule
        $keyInfo = "WebPush: info\x00" . $uaPublic . $asPublic;
        $ikm = hash_hkdf('sha256', $sharedSecret, 32, $keyInfo, $authSecret);

        // RFC 8188 §2.2 / §2.3 CEK & nonce derivation
        $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\x00", $salt);
        $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\x00", $salt);

        // Single final record: plaintext + delimiter 0x02
        $padded = $plaintext . "\x02";
        $tag = '';
        $ciphertext = openssl_encrypt($padded, 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
        if ($ciphertext === false || strlen($tag) !== 16) {
            throw new RuntimeException('AES-128-GCM encryption failed.');
        }

        // RFC 8188 header: salt(16) || rs(4, BE) || idlen(1) || keyid(65)
        $rs = pack('N', 4096);
        $header = $salt . $rs . chr(strlen($asPublic)) . $asPublic;

        return $header . $ciphertext . $tag;
    }

    public static function ecPublicKeyToPem(string $uncompressed65): string
    {
        // SubjectPublicKeyInfo DER header for prime256v1 (P-256) uncompressed point
        $spkiPrefix = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
        $der = $spkiPrefix . $uncompressed65;

        return "-----BEGIN PUBLIC KEY-----\n"
            . chunk_split(base64_encode($der), 64, "\n")
            . "-----END PUBLIC KEY-----\n";
    }

    public static function ecPrivateKeyToPem(string $rawPriv32, string $rawPub65): string
    {
        // SEC1 ECPrivateKey DER for prime256v1:
        // SEQUENCE { version(1), OCTET STRING(priv32), [0] OID(prime256v1), [1] BIT STRING(pub65) }
        $der = hex2bin('30770201010420')
            . $rawPriv32
            . hex2bin('a00a06082a8648ce3d030107a144034200')
            . $rawPub65;

        return "-----BEGIN EC PRIVATE KEY-----\n"
            . chunk_split(base64_encode($der), 64, "\n")
            . "-----END EC PRIVATE KEY-----\n";
    }

    public static function derSignatureToRaw(string $der): string
    {
        $offset = 0;
        if (ord($der[$offset++]) !== 0x30) {
            throw new RuntimeException('Invalid DER signature sequence.');
        }
        $seqLen = ord($der[$offset++]);
        if ($seqLen & 0x80) {
            $lenBytes = $seqLen & 0x7F;
            $offset += $lenBytes;
        }

        if (ord($der[$offset++]) !== 0x02) {
            throw new RuntimeException('Invalid DER signature R integer.');
        }
        $rLen = ord($der[$offset++]);
        $r = ltrim(substr($der, $offset, $rLen), "\x00");
        $offset += $rLen;

        if (ord($der[$offset++]) !== 0x02) {
            throw new RuntimeException('Invalid DER signature S integer.');
        }
        $sLen = ord($der[$offset++]);
        $s = ltrim(substr($der, $offset, $sLen), "\x00");

        return str_pad($r, 32, "\x00", STR_PAD_LEFT) . str_pad($s, 32, "\x00", STR_PAD_LEFT);
    }

    public static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    public static function base64UrlDecode(string $data): string
    {
        $padded = str_pad(strtr($data, '-_', '+/'), (int) (ceil(strlen($data) / 4) * 4), '=', STR_PAD_RIGHT);
        $decoded = base64_decode($padded, true);
        if ($decoded === false) {
            throw new RuntimeException('Invalid base64url string.');
        }

        return $decoded;
    }
}

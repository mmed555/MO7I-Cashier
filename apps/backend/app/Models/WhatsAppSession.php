<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WhatsAppSession extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'whatsapp_sessions';

    protected $guarded = [];

    protected $hidden = [
        'provider_meta',
    ];

    protected $appends = [
        'is_byo_key',
        'has_webhook_secret',
    ];

    protected $casts = [
        'is_default' => 'boolean',
        'battery_level' => 'integer',
        'last_active_at' => 'datetime',
        'provider_meta' => 'array',
    ];

    public function getIsByoKeyAttribute(): bool
    {
        return (bool) data_get($this->provider_meta, 'is_byo_key', false);
    }

    public function getHasWebhookSecretAttribute(): bool
    {
        $raw = data_get($this->provider_meta, 'webhook_secret');

        return is_string($raw) && trim($raw) !== '';
    }

    public function getWebhookUrlAttribute(?string $value): ?string
    {
        if (is_string($value) && trim($value) !== '') {
            return preg_replace('#(?<!:)//+#', '/', trim($value));
        }

        if (! $this->id) {
            return null;
        }

        $appUrl = rtrim((string) config('app.url', ''), '/');
        if ($appUrl === '') {
            return null;
        }

        $channel = $this->provider === 'meta_cloud' ? 'meta' : 'wasender';

        return preg_replace('#(?<!:)//+#', '/', "{$appUrl}/api/webhooks/{$channel}/{$this->id}");
    }

    /**
     * @return array{
     *   session_id: int,
     *   provider: string,
     *   webhook_url: string,
     *   webhook_secret: string|null,
     *   verify_token: string|null,
     *   has_webhook_secret: bool,
     *   signature_header: string,
     *   recommended_events: array<int, string>,
     *   app_url_is_local: bool
     * }
     */
    public function buildWebhookInfo(): array
    {
        $rawSecret = data_get($this->provider_meta, 'webhook_secret');
        $decrypted = null;

        if (is_string($rawSecret) && trim($rawSecret) !== '') {
            try {
                $decrypted = \Illuminate\Support\Facades\Crypt::decryptString($rawSecret);
            } catch (\Illuminate\Contracts\Encryption\DecryptException) {
                $decrypted = $rawSecret;
            }
        }

        $isMeta = $this->provider === 'meta_cloud';
        $appUrl = (string) config('app.url', '');
        $host = strtolower((string) parse_url($appUrl, PHP_URL_HOST));
        $isLocal = $host === ''
            || in_array($host, ['localhost', '127.0.0.1', '0.0.0.0'], true)
            || str_ends_with($host, '.test')
            || str_ends_with($host, '.local');

        return [
            'session_id' => (int) $this->id,
            'provider' => (string) $this->provider,
            'webhook_url' => (string) ($this->webhook_url ?? ''),
            'webhook_secret' => $decrypted,
            'verify_token' => $isMeta ? $decrypted : null,
            'has_webhook_secret' => $decrypted !== null && $decrypted !== '',
            'signature_header' => $isMeta ? 'hub.verify_token' : 'X-Webhook-Signature',
            'recommended_events' => $isMeta
                ? ['messages']
                : ['session.status', 'messages.received', 'messages-personal.received', 'messages.update'],
            'app_url_is_local' => $isLocal,
        ];
    }

    public function saveWebhookSecret(string $secret): void
    {
        $trimmed = trim($secret);
        $meta = $this->provider_meta ?? [];
        $meta['webhook_secret'] = $trimmed !== ''
            ? \Illuminate\Support\Facades\Crypt::encryptString($trimmed)
            : null;

        $this->update([
            'provider_meta' => $meta,
            'webhook_url' => $this->webhook_url,
        ]);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(WhatsAppCampaign::class, 'session_id');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(WhatsAppMessageLog::class, 'session_id');
    }
}

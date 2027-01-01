<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Models\Tenant;
use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use RuntimeException;

final class NovaTenantSettingsService
{
    /**
     * @return array{base_url: ?string, model: ?string, api_key: ?string, api_key_configured: bool}
     */
    public function publicPayload(?array $novaSettings): array
    {
        $settings = is_array($novaSettings) ? $novaSettings : [];
        $apiKeyPlain = $this->decryptApiKey($settings['api_key_encrypted'] ?? null);

        return [
            'base_url' => isset($settings['base_url']) ? (string) $settings['base_url'] : null,
            'model' => isset($settings['model']) ? (string) $settings['model'] : null,
            'api_key' => $apiKeyPlain !== null && $apiKeyPlain !== '' ? $this->maskSecret($apiKeyPlain) : null,
            'api_key_configured' => $apiKeyPlain !== null && $apiKeyPlain !== '',
        ];
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>|null
     */
    public function mergeUpdate(?array $existing, array $input): ?array
    {
        $settings = is_array($existing) ? $existing : [];

        if (array_key_exists('clear_nova_provider', $input) && $input['clear_nova_provider']) {
            return null;
        }

        if (array_key_exists('base_url', $input)) {
            $url = trim((string) $input['base_url']);
            if ($url === '') {
                unset($settings['base_url']);
            } else {
                $scheme = strtolower((string) (parse_url($url, PHP_URL_SCHEME) ?? ''));
                if ($scheme !== 'https') {
                    throw new RuntimeException('يجب أن يستخدم عنوان مزود الذكاء الاصطناعي بروتوكول HTTPS الآمن.');
                }
                app(RemoteUrlSecurityGuard::class)->assertSafePublicUrl($url);
                $settings['base_url'] = $url;
            }
        }

        if (array_key_exists('model', $input)) {
            $model = trim((string) $input['model']);
            if ($model === '') {
                unset($settings['model']);
            } else {
                $settings['model'] = $model;
            }
        }

        if (array_key_exists('api_key', $input)) {
            $key = (string) $input['api_key'];
            if ($this->isMaskedPlaceholder($key)) {
                // keep existing
            } elseif ($key === '') {
                unset($settings['api_key_encrypted']);
            } else {
                $settings['api_key_encrypted'] = Crypt::encryptString($key);
            }
        }

        if ($settings === []) {
            return null;
        }

        return $settings;
    }

    /**
     * @param  array<string, mixed>|null  $novaSettings
     */
    public function decryptedApiKey(?array $novaSettings): ?string
    {
        if (! is_array($novaSettings)) {
            return null;
        }

        return $this->decryptApiKey($novaSettings['api_key_encrypted'] ?? null);
    }

    public function tenantHasCompleteProvider(Tenant $tenant): bool
    {
        $settings = is_array($tenant->nova_settings) ? $tenant->nova_settings : [];
        $baseUrl = trim((string) ($settings['base_url'] ?? ''));
        $model = trim((string) ($settings['model'] ?? ''));
        $key = $this->decryptedApiKey($settings);

        return $baseUrl !== '' && $model !== '' && $key !== null && $key !== '';
    }

    private function decryptApiKey(mixed $encrypted): ?string
    {
        if ($encrypted === null || $encrypted === '') {
            return null;
        }

        try {
            return Crypt::decryptString((string) $encrypted);
        } catch (DecryptException) {
            return null;
        }
    }

    private function maskSecret(string $plain): string
    {
        if (mb_strlen($plain) > 4) {
            return '••••'.mb_substr($plain, -4);
        }

        return '••••••••';
    }

    private function isMaskedPlaceholder(string $value): bool
    {
        if ($value === '') {
            return false;
        }

        return str_contains($value, '••••') || preg_match('/^\*{4,}$/', $value) === 1;
    }
}
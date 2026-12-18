<?php

declare(strict_types=1);

namespace App\Services\MediaSearch;

use App\Models\Tenant;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;

final class MediaSearchSettingsService
{
    /**
     * @return array{serper_api_key: ?string, serper_api_key_configured: bool}
     */
    public function publicPayload(?array $mediaSearchSettings): array
    {
        $settings = is_array($mediaSearchSettings) ? $mediaSearchSettings : [];
        $plainKey = $this->decryptApiKey($settings['serper_api_key_encrypted'] ?? null);

        return [
            'serper_api_key' => $plainKey !== null && $plainKey !== '' ? $this->maskSecret($plainKey) : null,
            'serper_api_key_configured' => $plainKey !== null && $plainKey !== '',
        ];
    }

    /**
     * @param  array<string, mixed>|null  $existing
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>|null
     */
    public function mergeUpdate(?array $existing, array $input): ?array
    {
        $settings = is_array($existing) ? $existing : [];

        if (! empty($input['clear_serper_key'])) {
            unset($settings['serper_api_key_encrypted']);

            return $settings === [] ? null : $settings;
        }

        if (array_key_exists('serper_api_key', $input)) {
            $key = trim((string) ($input['serper_api_key'] ?? ''));
            if ($this->isMaskedPlaceholder($key)) {
                // Keep existing encrypted key untouched
            } elseif ($key === '') {
                unset($settings['serper_api_key_encrypted']);
            } else {
                $settings['serper_api_key_encrypted'] = Crypt::encryptString($key);
            }
        }

        return $settings === [] ? null : $settings;
    }

    public function decryptedTenantSerperKey(?Tenant $tenant): ?string
    {
        if (! $tenant || ! is_array($tenant->media_search_settings)) {
            return null;
        }

        $plain = $this->decryptApiKey($tenant->media_search_settings['serper_api_key_encrypted'] ?? null);

        return $plain !== null && trim($plain) !== '' ? trim($plain) : null;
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
            return '••••' . mb_substr($plain, -4);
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

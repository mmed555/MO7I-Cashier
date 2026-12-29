<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\SystemSetting;
use Carbon\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;

/**
 * Dynamic WhatsApp configuration service.
 * Reads encrypted/plain settings from SystemSetting first, falling back to config('whatsapp.*') / .env.
 */
class WhatsAppConfigService
{
    public const KEY_GLOBAL_ENABLED = 'whatsapp_global_enabled';
    public const KEY_DEFAULT_PROVIDER = 'whatsapp_default_provider';
    public const KEY_WASENDER_BASE_URL = 'whatsapp_wasender_base_url';
    public const KEY_WASENDER_PAT = 'whatsapp_wasender_personal_access_token';
    public const KEY_WASENDER_ACCOUNT_PROTECTION = 'whatsapp_wasender_account_protection';
    public const KEY_WASENDER_MIN_INTERVAL = 'whatsapp_wasender_campaign_min_interval_seconds';
    public const KEY_QUIET_HOURS_ENABLED = 'whatsapp_quiet_hours_enabled';
    public const KEY_QUIET_HOURS_START = 'whatsapp_quiet_hours_start';
    public const KEY_QUIET_HOURS_END = 'whatsapp_quiet_hours_end';

    public function isGlobalEnabled(): bool
    {
        $raw = $this->getString(self::KEY_GLOBAL_ENABLED);
        if ($raw === null || $raw === '') {
            return true;
        }

        return in_array(strtolower(trim($raw)), ['1', 'true', 'yes', 'on', 'enabled'], true);
    }

    public function defaultProvider(): string
    {
        $fromDb = $this->getString(self::KEY_DEFAULT_PROVIDER);
        $allowed = (array) config('whatsapp.providers', ['baileys', 'wasender']);
        if ($fromDb !== null && $fromDb !== '' && in_array($fromDb, $allowed, true)) {
            return $fromDb;
        }

        if ($this->wasenderPersonalAccessToken() !== '') {
            $configured = (string) config('whatsapp.default_provider', 'wasender');
            return $configured === 'baileys' && ! env('WHATSAPP_DEFAULT_PROVIDER') ? 'wasender' : $configured;
        }

        return (string) config('whatsapp.default_provider', 'baileys');
    }

    public function wasenderBaseUrl(): string
    {
        $fromDb = $this->getString(self::KEY_WASENDER_BASE_URL);
        if ($fromDb !== null && $fromDb !== '') {
            return rtrim($fromDb, '/');
        }

        return rtrim((string) config('whatsapp.wasender.base_url', 'https://www.wasenderapi.com'), '/');
    }

    public function wasenderPersonalAccessToken(): string
    {
        $fromDb = $this->getString(self::KEY_WASENDER_PAT);
        if ($fromDb !== null && $fromDb !== '') {
            return trim($fromDb);
        }

        return trim((string) config('whatsapp.wasender.personal_access_token', ''));
    }

    public function wasenderPatSource(): string
    {
        $fromDb = $this->getString(self::KEY_WASENDER_PAT);
        if ($fromDb !== null && $fromDb !== '') {
            return 'database';
        }
        if (trim((string) config('whatsapp.wasender.personal_access_token', '')) !== '') {
            return 'env';
        }

        return 'none';
    }

    public function wasenderAccountProtection(): bool
    {
        $raw = $this->getString(self::KEY_WASENDER_ACCOUNT_PROTECTION);
        if ($raw === null || $raw === '') {
            return (bool) config('whatsapp.wasender.account_protection', true);
        }

        return in_array(strtolower(trim($raw)), ['1', 'true', 'yes', 'on', 'enabled'], true);
    }

    public function wasenderMinIntervalSeconds(): int
    {
        $raw = $this->getString(self::KEY_WASENDER_MIN_INTERVAL);
        if ($raw !== null && is_numeric($raw)) {
            return max(1, (int) $raw);
        }

        return max(1, (int) config('whatsapp.wasender.campaign_min_interval_seconds', 5));
    }

    public function quietHoursEnabled(): bool
    {
        $raw = $this->getString(self::KEY_QUIET_HOURS_ENABLED);
        if ($raw === null || $raw === '') {
            return false;
        }

        return in_array(strtolower(trim($raw)), ['1', 'true', 'yes', 'on', 'enabled'], true);
    }

    public function quietHoursStart(): string
    {
        $raw = $this->getString(self::KEY_QUIET_HOURS_START);
        return ($raw !== null && preg_match('/^\d{2}:\d{2}$/', $raw)) ? $raw : '22:00';
    }

    public function quietHoursEnd(): string
    {
        $raw = $this->getString(self::KEY_QUIET_HOURS_END);
        return ($raw !== null && preg_match('/^\d{2}:\d{2}$/', $raw)) ? $raw : '08:00';
    }

    /**
     * If now falls inside configured quiet hours, return the next allowed Carbon timestamp.
     * Otherwise return null.
     */
    public function nextAllowedSendTime(?Carbon $now = null): ?Carbon
    {
        if (! $this->quietHoursEnabled()) {
            return null;
        }

        $current = ($now ?? Carbon::now())->copy();
        [$sh, $sm] = array_map('intval', explode(':', $this->quietHoursStart()));
        [$eh, $em] = array_map('intval', explode(':', $this->quietHoursEnd()));

        $startMinutes = $sh * 60 + $sm;
        $endMinutes = $eh * 60 + $em;
        $nowMinutes = $current->hour * 60 + $current->minute;

        if ($startMinutes === $endMinutes) {
            return null;
        }

        // Same-day window (e.g. 01:00 -> 07:00)
        if ($startMinutes < $endMinutes) {
            if ($nowMinutes >= $startMinutes && $nowMinutes < $endMinutes) {
                return $current->setTime($eh, $em, 0);
            }

            return null;
        }

        // Overnight window (e.g. 22:00 -> 08:00)
        if ($nowMinutes >= $startMinutes) {
            return $current->addDay()->setTime($eh, $em, 0);
        }
        if ($nowMinutes < $endMinutes) {
            return $current->setTime($eh, $em, 0);
        }

        return null;
    }

    /**
     * Save or update a SystemSetting row (encrypting secrets automatically).
     */
    public function set(string $key, string|bool|int|null $value, bool $isSecret = false): void
    {
        if (! Schema::hasTable('system_settings')) {
            return;
        }

        $stringValue = match (true) {
            is_bool($value) => $value ? '1' : '0',
            $value === null => '',
            default => trim((string) $value),
        };

        $storedValue = ($isSecret && $stringValue !== '')
            ? Crypt::encryptString($stringValue)
            : $stringValue;

        SystemSetting::updateOrCreate(
            ['setting_key' => $key],
            [
                'setting_value' => $storedValue,
                'group' => 'whatsapp',
                'is_secret' => $isSecret || SystemSetting::isSecretKey($key),
            ],
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function summaryForSuperAdmin(): array
    {
        $pat = $this->wasenderPersonalAccessToken();

        return [
            'global_enabled' => $this->isGlobalEnabled(),
            'default_provider' => $this->defaultProvider(),
            'wasender_base_url' => $this->wasenderBaseUrl(),
            'wasender_pat_configured' => $pat !== '',
            'wasender_pat_source' => $this->wasenderPatSource(),
            'wasender_pat_masked' => $pat !== '' ? $this->maskSecret($pat) : null,
            'wasender_account_protection' => $this->wasenderAccountProtection(),
            'wasender_campaign_min_interval_seconds' => $this->wasenderMinIntervalSeconds(),
            'quiet_hours_enabled' => $this->quietHoursEnabled(),
            'quiet_hours_start' => $this->quietHoursStart(),
            'quiet_hours_end' => $this->quietHoursEnd(),
            'app_url' => (string) config('app.url'),
            'app_url_is_local' => $this->isLocalAppUrl(),
        ];
    }

    public function isLocalAppUrl(): bool
    {
        $host = strtolower((string) parse_url((string) config('app.url'), PHP_URL_HOST));

        return $host === ''
            || in_array($host, ['localhost', '127.0.0.1', '0.0.0.0'], true)
            || str_ends_with($host, '.test')
            || str_ends_with($host, '.local');
    }

    private function maskSecret(string $value): string
    {
        $len = strlen($value);
        if ($len <= 8) {
            return '••••••••';
        }

        return substr($value, 0, 4) . '••••••••' . substr($value, -4);
    }

    private function getString(string $key): ?string
    {
        try {
            if (! Schema::hasTable('system_settings')) {
                return null;
            }

            return SystemSetting::getDecrypted($key);
        } catch (\Throwable) {
            return null;
        }
    }
}

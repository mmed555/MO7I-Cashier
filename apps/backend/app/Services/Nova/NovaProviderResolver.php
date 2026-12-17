<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Models\SystemSetting;
use App\Models\Tenant;

final class NovaProviderResolver
{
    public function __construct(
        private readonly NovaTenantSettingsService $tenantSettings,
    ) {}

    public function resolve(int $tenantId): NovaProviderConfig
    {
        $tenant = Tenant::find($tenantId);
        if ($tenant && $this->tenantSettings->tenantHasCompleteProvider($tenant)) {
            $settings = (array) $tenant->nova_settings;

            return new NovaProviderConfig(
                baseUrl: trim((string) $settings['base_url']),
                apiKey: (string) $this->tenantSettings->decryptedApiKey($settings),
                model: trim((string) $settings['model']),
                source: 'tenant',
            );
        }

        $baseUrl = SystemSetting::getDecrypted('nova_base_url', config('services.nova.base_url'));
        $apiKey = SystemSetting::getDecrypted('nova_api_key', config('services.nova.api_key'));
        $model = SystemSetting::getDecrypted('nova_model', config('services.nova.model'));

        $baseUrl = $baseUrl ? trim($baseUrl) : '';
        $model = $model ? trim($model) : '';
        $apiKey = $apiKey ? trim($apiKey) : '';

        if ($baseUrl !== '' && $model !== '' && $apiKey !== '') {
            return new NovaProviderConfig(
                baseUrl: $baseUrl,
                apiKey: $apiKey,
                model: $model,
                source: 'platform',
            );
        }

        throw new NovaProviderNotConfiguredException();
    }
}
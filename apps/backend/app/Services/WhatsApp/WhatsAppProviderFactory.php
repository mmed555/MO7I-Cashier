<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use App\Services\WhatsApp\Providers\LocalStubProvider;
use App\Services\WhatsApp\Providers\MetaCloudProvider;
use App\Services\WhatsApp\Providers\WasenderProvider;

class WhatsAppProviderFactory
{
    public function make(?string $provider): WhatsAppProvider
    {
        return match ($provider) {
            'wasender' => app(WasenderProvider::class),
            'meta_cloud' => app(MetaCloudProvider::class),
            default => app(LocalStubProvider::class),
        };
    }

    public function forSession(WhatsAppSession $session): WhatsAppProvider
    {
        return $this->make($session->provider);
    }
}

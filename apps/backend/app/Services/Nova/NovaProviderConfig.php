<?php

declare(strict_types=1);

namespace App\Services\Nova;

final readonly class NovaProviderConfig
{
    public function __construct(
        public string $baseUrl,
        public string $apiKey,
        public string $model,
        public string $source,
    ) {
    }

    public function chatCompletionsUrl(): string
    {
        return rtrim($this->baseUrl, '/').'/chat/completions';
    }
}
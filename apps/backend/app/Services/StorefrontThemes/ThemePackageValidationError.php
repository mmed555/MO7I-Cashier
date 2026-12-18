<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

final class ThemePackageValidationError
{
    public function __construct(
        public readonly string $code,
        public readonly string $message,
        public readonly ?string $path = null,
    ) {}

    /**
     * @return array{code: string, message: string, path?: string}
     */
    public function toArray(): array
    {
        $payload = [
            'code' => $this->code,
            'message' => $this->message,
        ];

        if ($this->path !== null && $this->path !== '') {
            $payload['path'] = $this->path;
        }

        return $payload;
    }
}

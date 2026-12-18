<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

final class ThemePackageValidationResult
{
    /**
     * @param  list<ThemePackageValidationError>  $errors
     * @param  array<string, mixed>|null  $manifest
     * @param  list<string>  $files
     */
    public function __construct(
        public readonly bool $ok,
        public readonly array $errors = [],
        public readonly ?array $manifest = null,
        public readonly array $files = [],
    ) {}

    /**
     * @param  list<ThemePackageValidationError>  $errors
     */
    public static function reject(array $errors): self
    {
        return new self(ok: false, errors: array_values($errors));
    }

    /**
     * @param  array<string, mixed>  $manifest
     * @param  list<string>  $files
     */
    public static function accept(array $manifest, array $files): self
    {
        return new self(ok: true, errors: [], manifest: $manifest, files: $files);
    }

    /**
     * @return array{
     *   ok: bool,
     *   errors: list<array{code: string, message: string, path?: string}>,
     *   manifest?: array<string, mixed>,
     *   files?: list<string>
     * }
     */
    public function toArray(): array
    {
        $payload = [
            'ok' => $this->ok,
            'errors' => array_map(
                static fn (ThemePackageValidationError $error): array => $error->toArray(),
                $this->errors,
            ),
        ];

        if ($this->ok) {
            $payload['manifest'] = $this->manifest ?? [];
            $payload['files'] = $this->files;
        }

        return $payload;
    }
}

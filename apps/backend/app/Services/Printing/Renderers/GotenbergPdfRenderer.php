<?php

declare(strict_types=1);

namespace App\Services\Printing\Renderers;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DTO\PdfRenderOptions;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class GotenbergPdfRenderer implements PdfRendererInterface
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly int $timeoutSeconds = 15,
    ) {}

    public function name(): string
    {
        return 'gotenberg';
    }

    public function render(string $html, PdfRenderOptions $options): string
    {
        if ($this->baseUrl === '') {
            throw new RuntimeException('Gotenberg URL is not configured.');
        }

        [$paperWidth, $paperHeight] = $options->dimensionsInches();

        $endpoint = rtrim($this->baseUrl, '/') . '/forms/chromium/convert/html';

        $response = Http::timeout($this->timeoutSeconds)
            ->connectTimeout(min(5, max(2, $this->timeoutSeconds)))
            ->attach('files', $html, 'index.html', ['Content-Type' => 'text/html; charset=utf-8'])
            ->post($endpoint, [
                'paperWidth' => (string) $paperWidth,
                'paperHeight' => (string) $paperHeight,
                'marginTop' => '0',
                'marginBottom' => '0',
                'marginLeft' => '0',
                'marginRight' => '0',
                'printBackground' => 'true',
                'preferCssPageSize' => $options->isThermal() ? 'false' : 'true',
                'emulatedMediaType' => 'print',
            ]);

        if (!$response->successful()) {
            throw new RuntimeException(
                'Gotenberg PDF conversion failed with status ' . $response->status()
            );
        }

        $body = $response->body();
        if (!str_starts_with($body, '%PDF-')) {
            throw new RuntimeException('Gotenberg returned an invalid PDF payload.');
        }

        return $body;
    }
}

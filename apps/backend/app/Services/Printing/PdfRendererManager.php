<?php

declare(strict_types=1);

namespace App\Services\Printing;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DTO\PdfRenderOptions;
use App\Services\Printing\Renderers\ChromiumPdfRenderer;
use App\Services\Printing\Renderers\GotenbergPdfRenderer;
use App\Services\Printing\Renderers\TcpdfPdfRenderer;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

final class PdfRendererManager implements PdfRendererInterface
{
    private string $lastUsedDriver = 'tcpdf';

    /** @var array<string, PdfRendererInterface> */
    private array $drivers;

    public function __construct()
    {
        $gotenbergUrl = (string) config('printing.gotenberg_url', 'http://127.0.0.1:3001');
        $gotenbergTimeout = (int) config('printing.gotenberg_timeout', 15);
        $chromiumBinary = (string) config('printing.chromium_binary', '');
        $defaultFont = (string) config('printing.default_font', 'dejavusans');

        $this->drivers = [
            'gotenberg' => new GotenbergPdfRenderer($gotenbergUrl, $gotenbergTimeout),
            'chromium' => new ChromiumPdfRenderer($chromiumBinary, max(15, $gotenbergTimeout)),
            'tcpdf' => new TcpdfPdfRenderer($defaultFont),
        ];
    }

    public function name(): string
    {
        return $this->activeDriver();
    }

    public function activeDriver(): string
    {
        return $this->lastUsedDriver;
    }

    public function render(string $html, PdfRenderOptions $options): string
    {
        $configured = strtolower((string) config('printing.driver', 'auto'));
        $fallbackEnabled = (bool) config('printing.fallback_enabled', true);

        $order = match ($configured) {
            'gotenberg' => $fallbackEnabled ? ['gotenberg', 'chromium', 'tcpdf'] : ['gotenberg'],
            'chromium' => $fallbackEnabled ? ['chromium', 'tcpdf'] : ['chromium'],
            'tcpdf' => ['tcpdf'],
            default => ['gotenberg', 'chromium', 'tcpdf'],
        };

        $errors = [];
        foreach ($order as $driverName) {
            if (!isset($this->drivers[$driverName])) {
                continue;
            }
            if ($driverName === 'chromium' && trim((string) config('printing.chromium_binary', '')) === '') {
                continue;
            }

            try {
                $binary = $this->drivers[$driverName]->render($html, $options);
                $this->lastUsedDriver = $driverName;

                return $binary;
            } catch (Throwable $e) {
                $errors[$driverName] = $e->getMessage();
                Log::info("PDF renderer [{$driverName}] unavailable, trying fallback", [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        throw new RuntimeException(
            'All configured PDF renderers failed: ' . json_encode($errors, JSON_UNESCAPED_UNICODE)
        );
    }
}

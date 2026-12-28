<?php

declare(strict_types=1);

namespace App\Services\Printing\Renderers;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DTO\PdfRenderOptions;
use RuntimeException;

final class ChromiumPdfRenderer implements PdfRendererInterface
{
    public function __construct(
        private readonly string $binaryPath,
        private readonly int $timeoutSeconds = 20,
    ) {}

    public function name(): string
    {
        return 'chromium';
    }

    public function render(string $html, PdfRenderOptions $options): string
    {
        if ($this->binaryPath === '' || !is_file($this->binaryPath) || !is_executable($this->binaryPath)) {
            throw new RuntimeException('Chromium binary is not configured or not executable.');
        }

        $tmpDir = sys_get_temp_dir();
        $htmlPath = tempnam($tmpDir, 'mo7i_html_') . '.html';
        $pdfPath = tempnam($tmpDir, 'mo7i_pdf_') . '.pdf';

        try {
            file_put_contents($htmlPath, $html);

            $cmd = [
                $this->binaryPath,
                '--headless=new',
                '--disable-gpu',
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--no-pdf-header-footer',
                '--print-to-pdf=' . $pdfPath,
                'file://' . $htmlPath,
            ];

            $descriptors = [
                0 => ['pipe', 'r'],
                1 => ['pipe', 'w'],
                2 => ['pipe', 'w'],
            ];

            $proc = proc_open($cmd, $descriptors, $pipes);
            if (!is_resource($proc)) {
                throw new RuntimeException('Failed to launch Chromium headless process.');
            }

            fclose($pipes[0]);
            stream_set_blocking($pipes[1], false);
            stream_set_blocking($pipes[2], false);

            $deadline = microtime(true) + max(5, $this->timeoutSeconds);
            while (true) {
                $status = proc_get_status($proc);
                if (!$status['running']) {
                    break;
                }
                if (microtime(true) >= $deadline) {
                    proc_terminate($proc, 9);
                    throw new RuntimeException('Chromium PDF generation timed out.');
                }
                usleep(50_000);
            }

            fclose($pipes[1]);
            $stderr = stream_get_contents($pipes[2]);
            fclose($pipes[2]);
            $exitCode = proc_close($proc);

            if ($exitCode !== 0 || !is_file($pdfPath)) {
                throw new RuntimeException('Chromium exited with code ' . $exitCode . ': ' . trim((string) $stderr));
            }

            $binary = file_get_contents($pdfPath);
            if (!is_string($binary) || !str_starts_with($binary, '%PDF-')) {
                throw new RuntimeException('Chromium produced an invalid PDF file.');
            }

            return $binary;
        } finally {
            @unlink($htmlPath);
            @unlink($pdfPath);
        }
    }
}

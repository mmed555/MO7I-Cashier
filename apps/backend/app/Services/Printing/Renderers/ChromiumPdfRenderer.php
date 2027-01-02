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

    /**
     * Build the hardened Chromium headless CLI command with JavaScript disabled
     * and all external/loopback network egress blocked.
     *
     * @return list<string>
     */
    public function buildCommand(string $htmlPath, string $pdfPath, string $userDataDir): array
    {
        return [
            $this->binaryPath,
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--disable-javascript',
            '--blink-settings=scriptEnabled=false',
            '--host-resolver-rules=MAP * ~NOTFOUND',
            '--proxy-server=http://127.0.0.1:0',
            '--proxy-bypass-list=<-loopback>',
            '--disable-extensions',
            '--disable-plugins',
            '--disable-background-networking',
            '--disable-sync',
            '--disable-default-apps',
            '--disable-component-update',
            '--no-first-run',
            '--mute-audio',
            '--block-new-web-contents',
            '--user-data-dir=' . $userDataDir,
            '--no-pdf-header-footer',
            '--print-to-pdf=' . $pdfPath,
            'file://' . $htmlPath,
        ];
    }

    public function render(string $html, PdfRenderOptions $options): string
    {
        if ($this->binaryPath === '' || !is_file($this->binaryPath) || !is_executable($this->binaryPath)) {
            throw new RuntimeException('Chromium binary is not configured or not executable.');
        }

        $workDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR)
            . DIRECTORY_SEPARATOR
            . 'mo7i_chromium_' . bin2hex(random_bytes(12));

        if (!mkdir($workDir, 0700, true) && !is_dir($workDir)) {
            throw new RuntimeException('Failed to create isolated Chromium temporary directory.');
        }

        $htmlPath = $workDir . DIRECTORY_SEPARATOR . 'index.html';
        $pdfPath = $workDir . DIRECTORY_SEPARATOR . 'output.pdf';
        $profileDir = $workDir . DIRECTORY_SEPARATOR . 'profile';
        mkdir($profileDir, 0700, true);

        try {
            file_put_contents($htmlPath, $html);
            @chmod($htmlPath, 0600);

            $cmd = $this->buildCommand($htmlPath, $pdfPath, $profileDir);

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
            $this->removeDirectoryRecursively($workDir);
        }
    }

    private function removeDirectoryRecursively(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }

        $items = @scandir($dir);
        if (is_array($items)) {
            foreach ($items as $item) {
                if ($item === '.' || $item === '..') {
                    continue;
                }
                $path = $dir . DIRECTORY_SEPARATOR . $item;
                if (is_dir($path) && !is_link($path)) {
                    $this->removeDirectoryRecursively($path);
                } else {
                    @unlink($path);
                }
            }
        }

        @rmdir($dir);
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Printing\Renderers;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DTO\PdfRenderOptions;
use App\Services\StorefrontThemes\ThemeSvgSanitizer;
use RuntimeException;
use TCPDF;

final class TcpdfPdfRenderer implements PdfRendererInterface
{
    private const MAX_EMBEDDED_SVG_BYTES = 512000;

    private readonly ThemeSvgSanitizer $svgSanitizer;

    public function __construct(
        private readonly string $defaultFont = 'dejavusans',
        ?ThemeSvgSanitizer $svgSanitizer = null,
    ) {
        $this->svgSanitizer = $svgSanitizer ?? new ThemeSvgSanitizer;
    }

    public function name(): string
    {
        return 'tcpdf';
    }

    public function render(string $html, PdfRenderOptions $options): string
    {
        [$wMm, $hMm] = $options->dimensionsMm();
        $orientation = (!$options->isThermal() && strtolower($options->orientation) === 'landscape') ? 'L' : 'P';

        $pdf = new TCPDF($orientation, 'mm', [$wMm, $hMm], true, 'UTF-8', false);
        $pdf->SetCreator('MO7I Cashier');
        $pdf->SetAuthor('MO7I Cashier');
        $pdf->SetTitle($options->title);
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(false);
        $pdf->setRTL($options->isRtl);

        $pdf->SetMargins(
            $options->marginLeftMm,
            $options->marginTopMm,
            $options->marginRightMm,
            true
        );
        $pdf->SetAutoPageBreak(!$options->isThermal(), max(4.0, $options->marginBottomMm));

        $font = $this->defaultFont !== '' ? $this->defaultFont : 'dejavusans';
        $baseFontSize = $options->isThermal()
            ? (strtolower($options->paperSize) === '58mm' ? 7.0 : 8.0)
            : 9.0;

        $pdf->SetFont($font, '', $baseFontSize);
        $pdf->setImageScale(1.25);

        $pdf->AddPage($orientation, [$wMm, $hMm]);

        /** @var list<string> $tempFiles */
        $tempFiles = [];

        try {
            // TCPDF handles HTML better when modern CSS variables / @page / script / SVG data URIs are normalized
            $tcpdfHtml = $this->prepareHtmlForTcpdf($html, $wMm, $options->isThermal(), $tempFiles);
            $pdf->writeHTML($tcpdfHtml, true, false, true, false, '');

            $binary = $pdf->Output('', 'S');
            if (!is_string($binary) || !str_starts_with($binary, '%PDF-')) {
                throw new RuntimeException('TCPDF failed to generate valid PDF output.');
            }

            return $binary;
        } finally {
            foreach ($tempFiles as $path) {
                if (is_file($path)) {
                    @unlink($path);
                }
            }
        }
    }

    /**
     * @param  list<string>  $tempFiles
     */
    private function prepareHtmlForTcpdf(string $html, float $pageWidthMm, bool $isThermal, array &$tempFiles): string
    {
        // Extract body inner HTML if full HTML document was supplied
        $body = $html;
        if (preg_match('/<body[^>]*>(.*)<\/body>/is', $html, $matches)) {
            $body = $matches[1];
        }

        // Convert strictly sanitized base64 SVG data URIs into temporary files; reject any unsafe or non-base64 SVG data URIs.
        $body = (string) preg_replace_callback(
            '/<img\b([^>]*?)src\s*=\s*(?:"\s*(data:image\/svg\+xml[^"]*)"|\'\s*(data:image\/svg\+xml[^\']*)\'|(data:image\/svg\+xml[^\s>]*))([^>]*)>/is',
            function (array $m) use ($pageWidthMm, $isThermal, &$tempFiles): string {
                $dataUri = ($m[2] ?? '') !== '' ? $m[2] : (($m[3] ?? '') !== '' ? $m[3] : ($m[4] ?? ''));
                $sanitizedSvg = $this->sanitizeSvgDataUri($dataUri);
                if ($sanitizedSvg === null) {
                    return '';
                }

                $tmp = tempnam(sys_get_temp_dir(), 'mo7i_svg_');
                if ($tmp === false) {
                    return '';
                }
                $svgPath = $tmp . '.svg';
                if (! @rename($tmp, $svgPath)) {
                    @unlink($tmp);

                    return '';
                }

                @chmod($svgPath, 0600);
                if (@file_put_contents($svgPath, $sanitizedSvg, LOCK_EX) === false) {
                    @unlink($svgPath);

                    return '';
                }

                $tempFiles[] = $svgPath;
                // Fallback cleanup if process exits abnormally before finally block runs.
                register_shutdown_function(static function () use ($svgPath): void {
                    if (is_file($svgPath)) {
                        @unlink($svgPath);
                    }
                });

                $allAttrs = $m[1] . ' ' . $m[5];
                $widthAttr = '';
                if (preg_match('/width\s*[:=]\s*["\']?(\d+)(?:px)?/i', $allAttrs, $wm)) {
                    $widthAttr = ' width="' . max(1, min(2000, (int) $wm[1])) . '"';
                } elseif ($isThermal) {
                    $widthAttr = ' width="' . (int) round(min(96, $pageWidthMm * 2.5)) . '"';
                }

                $escapedPath = htmlspecialchars($svgPath, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

                return '<img src="' . $escapedPath . '"' . $widthAttr . ' />';
            },
            $body
        );

        // Minimal inline stylesheet TCPDF understands reliably (avoid CSS vars/flex/grid)
        $safeStyle = '<style>
            table { border-collapse: collapse; width: 100%; }
            th, td { padding: 4px; vertical-align: top; }
            .doc-title { font-size: 13pt; font-weight: bold; color: #0f766e; }
            .store-name { font-size: 12pt; font-weight: bold; color: #0f172a; }
            .muted { color: #64748b; font-size: 8pt; }
            .section-title { font-size: 9pt; font-weight: bold; color: #0f766e; border-bottom: 1px solid #cbd5e1; }
            .items-table th { background-color: #0f766e; color: #ffffff; font-weight: bold; font-size: 8pt; border: 0.5px solid #0f766e; }
            .items-table td { border: 0.5px solid #e2e8f0; font-size: 8pt; }
            .totals-table td { border-bottom: 0.5px solid #e2e8f0; font-size: 8.5pt; }
            .grand-total td { background-color: #f0fdfa; font-weight: bold; font-size: 10pt; color: #0f766e; border-top: 1.5px solid #0f766e; border-bottom: 1.5px solid #0f766e; }
            .kpi-cell { border: 0.5px solid #cbd5e1; background-color: #f8fafc; text-align: center; }
            .text-center { text-align: center; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
            .mono { font-family: dejavusansmono; }
            .badge { background-color: #ccfbf1; color: #0f766e; font-size: 7.5pt; font-weight: bold; }
            .watermark { display: none; }
        </style>';

        return $safeStyle . $body;
    }

    /**
     * Strictly decode and sanitize a base64 SVG data URI via ThemeSvgSanitizer.
     * Rejects non-base64 SVG URIs, oversized payloads, invalid base64, and any non-allowlisted SVG content.
     */
    private function sanitizeSvgDataUri(string $dataUri): ?string
    {
        if (preg_match('/^data:image\/svg\+xml;base64,([A-Za-z0-9+\/=]+)$/i', trim($dataUri), $m) !== 1) {
            return null;
        }

        $svgXml = base64_decode($m[1], true);
        if (! is_string($svgXml) || $svgXml === '' || strlen($svgXml) > self::MAX_EMBEDDED_SVG_BYTES) {
            return null;
        }

        $result = $this->svgSanitizer->sanitize($svgXml);
        if (! ($result['ok'] ?? false) || ! isset($result['content']) || ! is_string($result['content'])) {
            return null;
        }

        return $result['content'];
    }
}

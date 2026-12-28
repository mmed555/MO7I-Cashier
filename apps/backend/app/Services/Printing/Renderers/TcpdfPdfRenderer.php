<?php

declare(strict_types=1);

namespace App\Services\Printing\Renderers;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DTO\PdfRenderOptions;
use RuntimeException;
use TCPDF;

final class TcpdfPdfRenderer implements PdfRendererInterface
{
    public function __construct(
        private readonly string $defaultFont = 'dejavusans',
    ) {}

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

        // TCPDF handles HTML better when modern CSS variables / @page / script / SVG data URIs are normalized
        $tcpdfHtml = $this->prepareHtmlForTcpdf($html, $pdf, $wMm, $options->isThermal());
        $pdf->writeHTML($tcpdfHtml, true, false, true, false, '');

        $binary = $pdf->Output('', 'S');
        if (!is_string($binary) || !str_starts_with($binary, '%PDF-')) {
            throw new RuntimeException('TCPDF failed to generate valid PDF output.');
        }

        return $binary;
    }

    private function prepareHtmlForTcpdf(string $html, TCPDF $pdf, float $pageWidthMm, bool $isThermal): string
    {
        // Extract body inner HTML if full HTML document was supplied
        $body = $html;
        if (preg_match('/<body[^>]*>(.*)<\/body>/is', $html, $matches)) {
            $body = $matches[1];
        }

        // Convert embedded SVG data URIs into inline TCPDF-friendly representation or keep PNG/JPEG data URIs
        $body = (string) preg_replace_callback(
            '/<img\b([^>]*?)src="data:image\/svg\+xml;base64,([A-Za-z0-9+\/=]+)"([^>]*)>/is',
            static function (array $m) use ($pageWidthMm, $isThermal): string {
                $svgXml = base64_decode($m[2], true);
                if ($svgXml === false || $svgXml === '') {
                    return '';
                }
                // Check if TCPDF can read SVG via temp file URI or @string
                $tmp = tempnam(sys_get_temp_dir(), 'mo7i_svg_');
                if ($tmp === false) {
                    return '';
                }
                $svgPath = $tmp . '.svg';
                @rename($tmp, $svgPath);
                @file_put_contents($svgPath, $svgXml);
                // Register for cleanup on shutdown
                register_shutdown_function(static function () use ($svgPath): void {
                    if (is_file($svgPath)) {
                        @unlink($svgPath);
                    }
                });

                $allAttrs = $m[1] . ' ' . $m[3];
                $widthAttr = '';
                if (preg_match('/width\s*[:=]\s*["\']?(\d+)(?:px)?/i', $allAttrs, $wm)) {
                    $widthAttr = ' width="' . (int) $wm[1] . '"';
                } elseif ($isThermal) {
                    $widthAttr = ' width="' . (int) round(min(96, $pageWidthMm * 2.5)) . '"';
                }

                return '<img src="' . $svgPath . '"' . $widthAttr . ' />';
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
}

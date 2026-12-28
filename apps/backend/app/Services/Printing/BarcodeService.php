<?php

declare(strict_types=1);

namespace App\Services\Printing;

use Picqer\Barcode\BarcodeGenerator;
use Picqer\Barcode\BarcodeGeneratorSVG;
use Throwable;

final class BarcodeService
{
    /**
     * Render a Code 128 barcode as an inline SVG data URI.
     */
    public function code128SvgDataUri(string $code, float $widthFactor = 1.6, float $height = 38.0): string
    {
        $clean = trim($code);
        if ($clean === '') {
            return '';
        }

        // Code 128B supports printable ASCII (0x20-0x7E)
        $ascii = preg_replace('/[^\x20-\x7E]/', '', $clean) ?? '';
        if ($ascii === '') {
            return '';
        }

        try {
            $generator = new BarcodeGeneratorSVG();
            $svg = $generator->getBarcode($ascii, BarcodeGenerator::TYPE_CODE_128, $widthFactor, $height, '#0f172a');

            return 'data:image/svg+xml;base64,' . base64_encode($svg);
        } catch (Throwable) {
            return '';
        }
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Printing;

use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;

final class ZatcaQrService
{
    /**
     * Encode ZATCA Phase 1 TLV payload into Base64 string.
     *
     * Tag 1: Seller name
     * Tag 2: VAT registration number
     * Tag 3: Timestamp (ISO 8601)
     * Tag 4: Invoice total (with VAT)
     * Tag 5: VAT amount
     */
    public function encodeTlv(
        string $sellerName,
        string $vatNumber,
        string $timestampIso,
        string $totalWithVat,
        string $vatAmount,
    ): string {
        $tlv = $this->tlvSegment(1, $sellerName)
            . $this->tlvSegment(2, $vatNumber)
            . $this->tlvSegment(3, $timestampIso)
            . $this->tlvSegment(4, $totalWithVat)
            . $this->tlvSegment(5, $vatAmount);

        return base64_encode($tlv);
    }

    /**
     * Render any UTF-8 content (e.g. Base64 ZATCA TLV or public URL) into an SVG data URI.
     */
    public function qrSvgDataUri(string $content, int $size = 120): string
    {
        $content = trim($content);
        if ($content === '') {
            return '';
        }

        $safeSize = max(48, min(320, $size));
        $renderer = new ImageRenderer(
            new RendererStyle($safeSize, 1),
            new SvgImageBackEnd(),
        );
        $writer = new Writer($renderer);
        $svg = $writer->writeString($content);

        return 'data:image/svg+xml;base64,' . base64_encode($svg);
    }

    private function tlvSegment(int $tag, string $value): string
    {
        $bytes = $value;
        $length = strlen($bytes);

        return chr($tag) . chr($length) . $bytes;
    }
}

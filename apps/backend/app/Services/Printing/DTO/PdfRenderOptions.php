<?php

declare(strict_types=1);

namespace App\Services\Printing\DTO;

final class PdfRenderOptions
{
    public function __construct(
        public readonly string $paperSize = 'A4',
        public readonly string $orientation = 'portrait',
        public readonly float $marginTopMm = 10.0,
        public readonly float $marginRightMm = 10.0,
        public readonly float $marginBottomMm = 10.0,
        public readonly float $marginLeftMm = 10.0,
        public readonly string $title = 'Document',
        public readonly ?float $estimatedHeightMm = null,
        public readonly bool $isRtl = true,
    ) {}

    /**
     * Return paper dimensions in millimeters [widthMm, heightMm] honoring orientation.
     *
     * @return array{0: float, 1: float}
     */
    public function dimensionsMm(): array
    {
        $size = strtoupper($this->paperSize);

        [$width, $height] = match ($size) {
            '58MM' => [58.0, $this->thermalHeightMm()],
            '80MM' => [80.0, $this->thermalHeightMm()],
            'A5' => [148.0, 210.0],
            default => [210.0, 297.0],
        };

        if ($this->isThermal()) {
            return [$width, $height];
        }

        if (strtolower($this->orientation) === 'landscape') {
            return [$height, $width];
        }

        return [$width, $height];
    }

    /**
     * Return paper dimensions in inches [widthIn, heightIn] for Chromium/Gotenberg.
     *
     * @return array{0: float, 1: float}
     */
    public function dimensionsInches(): array
    {
        [$wMm, $hMm] = $this->dimensionsMm();

        return [
            round($wMm / 25.4, 3),
            round($hMm / 25.4, 3),
        ];
    }

    public function isThermal(): bool
    {
        return in_array(strtolower($this->paperSize), ['58mm', '80mm'], true);
    }

    private function thermalHeightMm(): float
    {
        if ($this->estimatedHeightMm !== null && $this->estimatedHeightMm > 60) {
            return min(1200.0, round($this->estimatedHeightMm, 1));
        }

        return 220.0;
    }
}

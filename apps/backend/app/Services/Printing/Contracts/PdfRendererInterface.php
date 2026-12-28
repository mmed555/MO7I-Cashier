<?php

declare(strict_types=1);

namespace App\Services\Printing\Contracts;

use App\Services\Printing\DTO\PdfRenderOptions;

interface PdfRendererInterface
{
    /**
     * Render a complete HTML document into binary PDF bytes.
     */
    public function render(string $html, PdfRenderOptions $options): string;

    /**
     * Human-readable driver identifier (e.g. gotenberg, chromium, tcpdf).
     */
    public function name(): string;
}

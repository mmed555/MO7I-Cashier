<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | PDF Rendering Driver
    |--------------------------------------------------------------------------
    |
    | Supported: "auto", "gotenberg", "chromium", "tcpdf"
    | In "auto" mode the engine tries Gotenberg first, then Chromium CLI (when
    | configured), and finally TCPDF 6.11 so Arabic PDF rendering always works.
    |
    */
    'driver' => env('PDF_DRIVER', 'auto'),

    'fallback_enabled' => filter_var(env('PDF_FALLBACK_ENABLED', true), FILTER_VALIDATE_BOOL),

    'gotenberg_url' => rtrim((string) env('GOTENBERG_URL', 'http://127.0.0.1:3001'), '/'),

    'gotenberg_timeout' => (int) env('GOTENBERG_TIMEOUT', 15),

    'chromium_binary' => (string) env('CHROMIUM_BINARY', ''),

    'default_font' => (string) env('PDF_DEFAULT_FONT', 'dejavusans'),
];

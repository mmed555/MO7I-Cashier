<?php

declare(strict_types=1);

namespace App\Services\Printing;

final class CustomHtmlSanitizer
{
    /**
     * Strip dangerous tags, inline event handlers, javascript: URLs, and external image URLs.
     */
    public function sanitizeHtml(string $html): string
    {
        // Remove dangerous container elements including inner contents
        $html = (string) preg_replace(
            '/<(script|iframe|object|embed|applet|form|link|meta|base|style)\b[^>]*>.*?<\/\1>/is',
            '',
            $html
        );
        // Remove self-closing/unclosed dangerous tags
        $html = (string) preg_replace(
            '/<(script|iframe|object|embed|applet|form|input|button|select|textarea|link|meta|base|style)\b[^>]*\/?>/is',
            '',
            $html
        );
        // Remove HTML comments
        $html = (string) preg_replace('/<!--.*?-->/s', '', $html);
        // Strip inline event handlers like onclick="...", onload='...', onerror=...
        $html = (string) preg_replace('/\s+on[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $html);
        // Neutralize javascript: and vbscript: in href/src/xlink:href/action
        $html = (string) preg_replace(
            '/\b(href|src|action|formaction|xlink:href)\s*=\s*(["\']?)\s*(?:javascript|vbscript):[^"\'>\s]*\2/i',
            '$1="#"',
            $html
        );
        // Restrict <img src="..."> to data:image/... or safe relative/local paths (block http(s):// SSRF)
        $html = (string) preg_replace_callback(
            '/<img\b([^>]*)>/i',
            static function (array $matches): string {
                $attrs = $matches[1];
                $attrs = (string) preg_replace_callback(
                    '/\bsrc\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))/i',
                    static function (array $srcMatch): string {
                        $raw = trim((string) (($srcMatch[1] ?? '') !== '' ? $srcMatch[1] : (($srcMatch[2] ?? '') !== '' ? $srcMatch[2] : ($srcMatch[3] ?? ''))));
                        if ($raw === '') {
                            return 'src=""';
                        }
                        if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,/i', $raw)) {
                            return 'src="' . htmlspecialchars($raw, ENT_QUOTES, 'UTF-8') . '"';
                        }
                        if (str_starts_with($raw, '{{') && str_ends_with($raw, '}}')) {
                            return 'src="' . $raw . '"';
                        }
                        if (str_starts_with($raw, '/') && !str_starts_with($raw, '//')) {
                            return 'src="' . htmlspecialchars($raw, ENT_QUOTES, 'UTF-8') . '"';
                        }

                        return 'src=""';
                    },
                    $attrs
                );

                return '<img' . $attrs . '>';
            },
            $html
        );

        return $html;
    }

    /**
     * Sanitize custom CSS against @import, external url(), expression(), and </style> breakout.
     */
    public function sanitizeCss(?string $css): string
    {
        if ($css === null || trim($css) === '') {
            return '';
        }

        $clean = (string) preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', '', $css);
        $clean = (string) preg_replace('#</?\s*(?:style|script|iframe|object|embed|img|svg)[^>]*>#is', '', $clean);
        $clean = str_ireplace(['</style', '<script', '</script'], '', $clean);
        $clean = (string) preg_replace('/@import\b[^;]*;?/is', '', $clean);
        $clean = (string) preg_replace('/expression\s*\([^)]*\)/is', '', $clean);
        $clean = (string) preg_replace('/behavior\s*:[^;]*;?/is', '', $clean);
        $clean = (string) preg_replace('/-moz-binding\s*:[^;]*;?/is', '', $clean);
        $clean = (string) preg_replace('/javascript\s*:/is', '', $clean);
        // Strip external URLs (http, https, //) inside url(...)
        $clean = (string) preg_replace(
            '/url\s*\(\s*["\']?\s*(?:https?:)?\/\/[^)]*\)/is',
            'none',
            $clean
        );

        return trim($clean);
    }

    /**
     * Compile sanitized Mustache-like template HTML against document data.
     * Supports {{#if path}}...{{/if}}, {{#items}}...{{/items}}, {{#report_rows}}...{{/report_rows}}, and {{path}}.
     *
     * @param  array<string, mixed>  $data
     */
    public function compile(string $rawHtml, array $data): string
    {
        $html = $this->sanitizeHtml($rawHtml);

        // 1. Handle loops: {{#items}}...{{/items}} and {{#report_rows}}...{{/report_rows}}
        foreach (['items', 'report_rows', 'kpis'] as $loopKey) {
            $pattern = '/\{\{\#' . preg_quote($loopKey, '/') . '\}\}(.*?)\{\{\/' . preg_quote($loopKey, '/') . '\}\}/s';
            $html = (string) preg_replace_callback(
                $pattern,
                function (array $matches) use ($data, $loopKey): string {
                    $rows = $data[$loopKey] ?? [];
                    if (!is_array($rows) || $rows === []) {
                        return '';
                    }
                    $inner = $matches[1];
                    $out = '';
                    foreach ($rows as $row) {
                        if (!is_array($row)) {
                            continue;
                        }
                        $out .= $this->interpolateVariables($inner, $row, $data);
                    }

                    return $out;
                },
                $html
            );
        }

        // 2. Handle conditionals: {{#if path}}...{{/if}}
        $html = (string) preg_replace_callback(
            '/\{\{\#if\s+([a-zA-Z0-9_.]+)\}\}(.*?)\{\{\/if\}\}/s',
            function (array $matches) use ($data): string {
                $val = $this->resolvePath($data, $matches[1]);

                return $this->isTruthy($val) ? $matches[2] : '';
            },
            $html
        );

        // 3. Interpolate remaining top-level placeholders safely escaped with e()
        $html = $this->interpolateVariables($html, $data, $data);

        // 4. Re-run lightweight sanitization check to ensure injected strings never form scripts
        return $this->sanitizeHtml($html);
    }

    /**
     * @param  array<string, mixed>  $scope
     * @param  array<string, mixed>  $root
     */
    private function interpolateVariables(string $template, array $scope, array $root): string
    {
        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/',
            function (array $matches) use ($scope, $root): string {
                $key = $matches[1];
                $value = $this->resolvePath($scope, $key);
                if ($value === null && $scope !== $root) {
                    $value = $this->resolvePath($root, $key);
                }

                if ($value === null || is_array($value) || is_object($value)) {
                    return '';
                }

                if (is_bool($value)) {
                    return $value ? '1' : '';
                }

                $str = (string) $value;

                // Allow already-validated image data URIs in dedicated keys
                if (in_array($key, ['store.logo_data_uri', 'store.stamp_data_uri', 'store.signature_data_uri', 'codes.qr_data_uri', 'codes.barcode_data_uri'], true)) {
                    if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+$/', $str)) {
                        return $str;
                    }

                    return '';
                }

                return e($str);
            },
            $template
        );
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function resolvePath(array $data, string $path): mixed
    {
        $segments = explode('.', $path);
        $current = $data;

        foreach ($segments as $segment) {
            if (is_array($current) && array_key_exists($segment, $current)) {
                $current = $current[$segment];
            } else {
                return null;
            }
        }

        return $current;
    }

    private function isTruthy(mixed $value): bool
    {
        if ($value === null || $value === false || $value === '' || $value === 0 || $value === '0') {
            return false;
        }
        if (is_array($value)) {
            return count($value) > 0;
        }

        return true;
    }
}

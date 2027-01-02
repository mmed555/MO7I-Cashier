<?php

declare(strict_types=1);

namespace App\Services\Printing;

use DOMComment;
use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;

final class CustomHtmlSanitizer
{
    /**
     * Strict allowlist of safe structural, typography, list, table, and media HTML elements.
     *
     * @var array<string, true>
     */
    private const ALLOWED_TAGS = [
        'div' => true,
        'p' => true,
        'section' => true,
        'header' => true,
        'footer' => true,
        'main' => true,
        'article' => true,
        'aside' => true,
        'blockquote' => true,
        'hr' => true,
        'br' => true,
        'h1' => true,
        'h2' => true,
        'h3' => true,
        'h4' => true,
        'h5' => true,
        'h6' => true,
        'span' => true,
        'strong' => true,
        'b' => true,
        'em' => true,
        'i' => true,
        'u' => true,
        's' => true,
        'small' => true,
        'sub' => true,
        'sup' => true,
        'mark' => true,
        'code' => true,
        'pre' => true,
        'ul' => true,
        'ol' => true,
        'li' => true,
        'dl' => true,
        'dt' => true,
        'dd' => true,
        'table' => true,
        'thead' => true,
        'tbody' => true,
        'tfoot' => true,
        'tr' => true,
        'th' => true,
        'td' => true,
        'caption' => true,
        'colgroup' => true,
        'col' => true,
        'img' => true,
        'a' => true,
    ];

    /**
     * Global safe attributes allowed on any allowlisted HTML element.
     *
     * @var array<string, true>
     */
    private const GLOBAL_ALLOWED_ATTRS = [
        'class' => true,
        'id' => true,
        'dir' => true,
        'lang' => true,
        'align' => true,
        'valign' => true,
        'style' => true,
    ];

    /**
     * Tag-specific safe attributes.
     *
     * @var array<string, array<string, true>>
     */
    private const TAG_ALLOWED_ATTRS = [
        'img' => ['src' => true, 'alt' => true, 'width' => true, 'height' => true],
        'a' => ['href' => true],
        'table' => ['border' => true, 'cellpadding' => true, 'cellspacing' => true, 'width' => true],
        'td' => ['colspan' => true, 'rowspan' => true, 'width' => true, 'height' => true],
        'th' => ['colspan' => true, 'rowspan' => true, 'width' => true, 'height' => true, 'scope' => true],
        'col' => ['span' => true, 'width' => true],
        'colgroup' => ['span' => true, 'width' => true],
    ];

    /**
     * Strict allowlist of safe CSS properties for custom stylesheets and inline styles.
     *
     * @var array<string, true>
     */
    private const ALLOWED_CSS_PROPERTIES = [
        'color' => true,
        'background-color' => true,
        'background' => true,
        'opacity' => true,
        'font-family' => true,
        'font-size' => true,
        'font-weight' => true,
        'font-style' => true,
        'line-height' => true,
        'letter-spacing' => true,
        'word-spacing' => true,
        'text-align' => true,
        'text-decoration' => true,
        'text-transform' => true,
        'white-space' => true,
        'word-break' => true,
        'overflow-wrap' => true,
        'direction' => true,
        'unicode-bidi' => true,
        'vertical-align' => true,
        'margin' => true,
        'margin-top' => true,
        'margin-right' => true,
        'margin-bottom' => true,
        'margin-left' => true,
        'padding' => true,
        'padding-top' => true,
        'padding-right' => true,
        'padding-bottom' => true,
        'padding-left' => true,
        'width' => true,
        'min-width' => true,
        'max-width' => true,
        'height' => true,
        'min-height' => true,
        'max-height' => true,
        'box-sizing' => true,
        'border' => true,
        'border-top' => true,
        'border-right' => true,
        'border-bottom' => true,
        'border-left' => true,
        'border-width' => true,
        'border-style' => true,
        'border-color' => true,
        'border-radius' => true,
        'border-top-left-radius' => true,
        'border-top-right-radius' => true,
        'border-bottom-left-radius' => true,
        'border-bottom-right-radius' => true,
        'border-collapse' => true,
        'border-spacing' => true,
        'display' => true,
        'flex' => true,
        'flex-direction' => true,
        'flex-wrap' => true,
        'justify-content' => true,
        'align-items' => true,
        'gap' => true,
        'row-gap' => true,
        'column-gap' => true,
        'table-layout' => true,
        'list-style' => true,
        'list-style-type' => true,
        'overflow' => true,
        'visibility' => true,
        'page-break-before' => true,
        'page-break-after' => true,
        'page-break-inside' => true,
        'break-before' => true,
        'break-after' => true,
        'break-inside' => true,
    ];

    /**
     * Strict allowlist of CSS properties allowed inside @page blocks.
     *
     * @var array<string, true>
     */
    private const ALLOWED_PAGE_CSS_PROPERTIES = [
        'size' => true,
        'margin' => true,
        'margin-top' => true,
        'margin-right' => true,
        'margin-bottom' => true,
        'margin-left' => true,
    ];

    /**
     * Sanitize custom HTML using strict DOMDocument allowlist parsing.
     * Strips all non-allowlisted elements (including script, svg, iframe, object, embed, link, meta,
     * base, style, form, input, button), all comments, all event handlers, all non-data/external/file URLs,
     * and sanitizes inline style attributes with the strict CSS property/value allowlist.
     */
    public function sanitizeHtml(string $html): string
    {
        return $this->sanitizeHtmlWithTrustedImages($html, []);
    }

    /**
     * Sanitize custom CSS using strict structural parsing and property/value allowlisting.
     * Eliminates </style> breakout, @import, @font-face, CSS unicode backslash escapes,
     * comment-splitting, url(), expression(), behavior, -moz-binding, and javascript:/file:/http(s): URIs.
     */
    public function sanitizeCss(?string $css): string
    {
        if ($css === null || trim($css) === '') {
            return '';
        }

        // 1. Strip null bytes and control characters (preserve whitespace \t \n \r)
        $clean = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $css);

        // 2. Iteratively strip CSS comments and drop any unclosed comment tail
        do {
            $prev = $clean;
            $clean = (string) preg_replace('/\/\*.*?\*\//s', '', $clean);
        } while ($clean !== $prev);

        $unclosedComment = strpos($clean, '/*');
        if ($unclosedComment !== false) {
            $clean = substr($clean, 0, $unclosedComment);
        }
        $clean = str_replace('*/', '', $clean);

        // 3. Strip all backslashes (blocks CSS unicode escape obfuscation like \75\72\6c)
        //    and all HTML angle brackets (mathematically prevents </style><script> breakout)
        $clean = str_replace(['\\', '<', '>'], '', $clean);

        // 4. Parse top-level CSS rules & strictly allowlisted @page blocks
        $len = strlen($clean);
        $pos = 0;
        $outputBlocks = [];

        while ($pos < $len) {
            // Skip whitespace and stray semicolons
            while ($pos < $len && (ctype_space($clean[$pos]) || $clean[$pos] === ';')) {
                $pos++;
            }
            if ($pos >= $len) {
                break;
            }

            // Handle @-rules
            if ($clean[$pos] === '@') {
                $atStart = $pos;
                while ($pos < $len && $clean[$pos] !== '{' && $clean[$pos] !== ';') {
                    $pos++;
                }
                $atHeader = trim(substr($clean, $atStart, $pos - $atStart));

                if ($pos < $len && $clean[$pos] === ';') {
                    // Statement @-rule (@import, @charset, @namespace) -> discard completely
                    $pos++;
                    continue;
                }

                if ($pos < $len && $clean[$pos] === '{') {
                    $blockBody = $this->extractBalancedBlock($clean, $pos);
                    if (preg_match('/^@page(?:\s+(?::first|:left|:right))?$/i', $atHeader)) {
                        $safeDecls = $this->sanitizeDeclarationList($blockBody, true);
                        if ($safeDecls !== '') {
                            $outputBlocks[] = strtolower($atHeader) . ' { ' . $safeDecls . ' }';
                        }
                    }
                    // All other block @-rules (@font-face, @media, @keyframes, @supports) are discarded
                    continue;
                }

                break;
            }

            // Parse regular selector { declarations }
            $selStart = $pos;
            while ($pos < $len && $clean[$pos] !== '{' && $clean[$pos] !== '}' && $clean[$pos] !== ';') {
                $pos++;
            }

            if ($pos >= $len) {
                break;
            }

            if ($clean[$pos] !== '{') {
                // Stray declaration or closing brace outside a rule block -> skip token
                $pos++;
                continue;
            }

            $rawSelector = trim(substr($clean, $selStart, $pos - $selStart));
            $blockBody = $this->extractBalancedBlock($clean, $pos);

            $safeSelector = $this->sanitizeCssSelector($rawSelector);
            if ($safeSelector === '') {
                continue;
            }

            $safeDecls = $this->sanitizeDeclarationList($blockBody, false);
            if ($safeDecls !== '') {
                $outputBlocks[] = $safeSelector . ' { ' . $safeDecls . ' }';
            }
        }

        return implode("\n", $outputBlocks);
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
        $trustedImageMap = [];
        $trustedNonce = bin2hex(random_bytes(8));

        // 1. Handle loops: {{#items}}...{{/items}}, {{#report_rows}}...{{/report_rows}}, {{#kpis}}...{{/kpis}}
        foreach (['items', 'report_rows', 'kpis'] as $loopKey) {
            $pattern = '/\{\{\#' . preg_quote($loopKey, '/') . '\}\}(.*?)\{\{\/' . preg_quote($loopKey, '/') . '\}\}/s';
            $html = (string) preg_replace_callback(
                $pattern,
                function (array $matches) use ($data, $loopKey, &$trustedImageMap, $trustedNonce): string {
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
                        $out .= $this->interpolateVariables($inner, $row, $data, $trustedImageMap, $trustedNonce);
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
        $html = $this->interpolateVariables($html, $data, $data, $trustedImageMap, $trustedNonce);

        // 4. Re-run strict DOMDocument allowlist sanitization with Mustache directives disabled
        //    so interpolated data can never smuggle literal {{...}} placeholders or unsafe markup
        $sanitized = $this->sanitizeHtmlWithTrustedImages($html, $trustedImageMap, false);

        // 5. Substitute validated server-generated image tokens back into img[src]
        if ($trustedImageMap !== []) {
            foreach ($trustedImageMap as $token => $uri) {
                $sanitized = str_replace($token, htmlspecialchars($uri, ENT_QUOTES, 'UTF-8'), $sanitized);
            }
        }

        return $sanitized;
    }

    /**
     * @param  array<string, string>  $trustedImageTokens
     */
    private function sanitizeHtmlWithTrustedImages(
        string $html,
        array $trustedImageTokens,
        bool $allowMustache = true,
    ): string {
        if (trim($html) === '') {
            return '';
        }

        // Strip null bytes and dangerous control characters
        $clean = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $html);

        // Protect exact Mustache block directives as unique per-call DOM comments so libxml
        // does not foster-parent {{#items}}...{{/items}} outside <table>/<tbody>.
        $nonce = bin2hex(random_bytes(8));
        $mustacheTokens = [];
        $mustacheIdx = 0;

        $prepared = $allowMustache
            ? (string) preg_replace_callback(
                '/\{\{(?:#(?:items|report_rows|kpis|if\s+[a-zA-Z0-9_.]+)|\/(?:items|report_rows|kpis|if))\}\}/',
                static function (array $m) use ($nonce, &$mustacheTokens, &$mustacheIdx): string {
                    $marker = 'MO7I_MUSTACHE_' . $nonce . '_' . (++$mustacheIdx);
                    $mustacheTokens[$marker] = $m[0];

                    return '<!--' . $marker . '-->';
                },
                $clean
            )
            : $clean;

        $dom = new DOMDocument('1.0', 'UTF-8');
        $prevUseErrors = libxml_use_internal_errors(true);

        try {
            $wrapped = '<?xml encoding="UTF-8"><html><head><meta charset="UTF-8"></head><body><div id="mo7i-sanitizer-root">'
                . $prepared
                . '</div></body></html>';

            $dom->loadHTML($wrapped, LIBXML_HTML_NODEFDTD | LIBXML_NONET);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($prevUseErrors);
        }

        $root = $dom->getElementById('mo7i-sanitizer-root');
        if (!$root instanceof DOMElement) {
            return '';
        }

        $imgPlaceholderTokens = [];
        $this->sanitizeChildNodes($root, $mustacheTokens, $trustedImageTokens, $imgPlaceholderTokens, $nonce, $allowMustache);

        $serialized = '';
        foreach ($root->childNodes as $child) {
            $serialized .= (string) $dom->saveHTML($child);
        }

        // Restore ONLY exact per-call DOMComment Mustache markers (never user comments)
        if ($mustacheTokens !== []) {
            foreach ($mustacheTokens as $marker => $directive) {
                $serialized = str_replace('<!--' . $marker . '-->', $directive, $serialized);
            }
        }

        // Restore exact validated img[src] Mustache placeholders (preventing libxml %7B%7B percent-encoding)
        if ($imgPlaceholderTokens !== []) {
            foreach ($imgPlaceholderTokens as $token => $placeholder) {
                $serialized = str_replace($token, $placeholder, $serialized);
            }
        }

        return $serialized;
    }

    /**
     * Recursively enforce strict element & attribute allowlists on DOM children.
     *
     * @param  array<string, string>  $mustacheTokens
     * @param  array<string, string>  $trustedImageTokens
     * @param  array<string, string>  $imgPlaceholderTokens
     */
    private function sanitizeChildNodes(
        DOMNode $parent,
        array $mustacheTokens,
        array $trustedImageTokens,
        array &$imgPlaceholderTokens,
        string $nonce,
        bool $allowMustache,
    ): void {
        $children = [];
        foreach ($parent->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child instanceof DOMText) {
                continue;
            }

            if ($child instanceof DOMComment) {
                $marker = $child->data;
                if (!isset($mustacheTokens[$marker])) {
                    $parent->removeChild($child);
                }
                continue;
            }

            if (!$child instanceof DOMElement) {
                // Drop ProcessingInstructions, CDATA, EntityReferences, etc.
                $parent->removeChild($child);
                continue;
            }

            $tag = strtolower($child->tagName);
            if (!isset(self::ALLOWED_TAGS[$tag])) {
                // Remove non-allowlisted element AND its entire subtree
                $parent->removeChild($child);
                continue;
            }

            $this->sanitizeElementAttributes($child, $tag, $trustedImageTokens, $imgPlaceholderTokens, $nonce, $allowMustache);
            $this->sanitizeChildNodes($child, $mustacheTokens, $trustedImageTokens, $imgPlaceholderTokens, $nonce, $allowMustache);
        }
    }

    /**
     * @param  array<string, string>  $trustedImageTokens
     * @param  array<string, string>  $imgPlaceholderTokens
     */
    private function sanitizeElementAttributes(
        DOMElement $element,
        string $tag,
        array $trustedImageTokens,
        array &$imgPlaceholderTokens,
        string $nonce,
        bool $allowMustache,
    ): void {
        $tagAllowed = self::TAG_ALLOWED_ATTRS[$tag] ?? [];
        $attrs = [];
        if ($element->hasAttributes()) {
            foreach ($element->attributes as $attr) {
                $attrs[] = $attr->name;
            }
        }

        foreach ($attrs as $rawAttrName) {
            $attrName = strtolower($rawAttrName);

            // Always remove event handlers and any attribute not explicitly allowlisted
            if (
                str_starts_with($attrName, 'on')
                || (!isset(self::GLOBAL_ALLOWED_ATTRS[$attrName]) && !isset($tagAllowed[$attrName]))
            ) {
                $element->removeAttribute($rawAttrName);
                continue;
            }

            $rawValue = $element->getAttribute($rawAttrName);
            $safeValue = $this->sanitizeAttributeValue($tag, $attrName, $rawValue, $trustedImageTokens, $imgPlaceholderTokens, $nonce, $allowMustache);

            // Normalize attribute name casing by removing mixed-case duplicates
            if ($rawAttrName !== $attrName) {
                $element->removeAttribute($rawAttrName);
            }

            if ($safeValue === null) {
                $element->removeAttribute($attrName);
            } else {
                $element->setAttribute($attrName, $safeValue);
            }
        }
    }

    /**
     * Validate and sanitize an individual allowlisted attribute value.
     *
     * @param  array<string, string>  $trustedImageTokens
     * @param  array<string, string>  $imgPlaceholderTokens
     */
    private function sanitizeAttributeValue(
        string $tag,
        string $attrName,
        string $rawValue,
        array $trustedImageTokens,
        array &$imgPlaceholderTokens,
        string $nonce,
        bool $allowMustache,
    ): ?string {
        $value = trim((string) preg_replace('/[\x00-\x1F\x7F]/', '', $rawValue));
        if ($value === '') {
            return $attrName === 'alt' ? '' : null;
        }

        return match ($attrName) {
            'style' => ($cleanStyle = $this->sanitizeInlineStyle($value)) !== '' ? $cleanStyle : null,
            'src' => $tag === 'img' ? $this->sanitizeImgSrc($value, $trustedImageTokens, $imgPlaceholderTokens, $nonce, $allowMustache) : null,
            'href' => ($tag === 'a' && preg_match('/^#[a-zA-Z0-9_-]*$/', $value)) ? $value : null,
            'dir' => in_array(strtolower($value), ['rtl', 'ltr', 'auto'], true) ? strtolower($value) : null,
            'lang' => preg_match('/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/', $value) ? $value : null,
            'align' => in_array(strtolower($value), ['left', 'right', 'center', 'justify'], true) ? strtolower($value) : null,
            'valign' => in_array(strtolower($value), ['top', 'middle', 'bottom', 'baseline'], true) ? strtolower($value) : null,
            'scope' => in_array(strtolower($value), ['col', 'row', 'colgroup', 'rowgroup'], true) ? strtolower($value) : null,
            'colspan', 'rowspan', 'span', 'border', 'cellpadding', 'cellspacing' => preg_match('/^\d{1,3}$/', $value) ? $value : null,
            'width', 'height' => preg_match('/^\d{1,4}(?:\.\d{1,2})?(?:px|%|mm|cm|pt|em|rem)?$/i', $value) ? $value : null,
            'class', 'id' => preg_match('/^[a-zA-Z0-9_\-\s]{1,200}$/', $value) ? $value : null,
            'alt' => mb_substr($value, 0, 200),
            default => null,
        };
    }

    /**
     * Allow ONLY safe base64 raster data URIs, Mustache placeholders (pre-interpolation only),
     * or verified server-generated tokens in img[src].
     * Blocks http://, https://, //, file://, /relative/paths, javascript:, vbscript:, and user-supplied data:image/svg+xml.
     *
     * @param  array<string, string>  $trustedImageTokens
     * @param  array<string, string>  $imgPlaceholderTokens
     */
    private function sanitizeImgSrc(
        string $value,
        array $trustedImageTokens,
        array &$imgPlaceholderTokens,
        string $nonce,
        bool $allowMustache,
    ): ?string {
        if (isset($trustedImageTokens[$value])) {
            return $value;
        }

        if ($allowMustache && preg_match('/^\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}$/', $value, $m)) {
            $token = 'MO7I_IMG_VAR_' . $nonce . '_' . (count($imgPlaceholderTokens) + 1);
            $imgPlaceholderTokens[$token] = '{{' . $m[1] . '}}';

            return $token;
        }

        if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+\/=]+$/i', $value)) {
            return $value;
        }

        return null;
    }

    /**
     * Sanitize an inline style attribute value using the strict CSS declaration allowlist.
     */
    private function sanitizeInlineStyle(string $style): string
    {
        $clean = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $style);

        do {
            $prev = $clean;
            $clean = (string) preg_replace('/\/\*.*?\*\//s', '', $clean);
        } while ($clean !== $prev);

        $unclosedComment = strpos($clean, '/*');
        if ($unclosedComment !== false) {
            $clean = substr($clean, 0, $unclosedComment);
        }

        $clean = str_replace(['\\', '<', '>', '{', '}'], '', $clean);

        return $this->sanitizeDeclarationList($clean, false);
    }

    /**
     * Extract the content inside a balanced {...} block starting at $pos (which points to '{')
     * and advance $pos past the matching '}'.
     */
    private function extractBalancedBlock(string $css, int &$pos): string
    {
        $len = strlen($css);
        $depth = 0;
        $bodyStart = $pos + 1;

        while ($pos < $len) {
            $ch = $css[$pos];
            if ($ch === '{') {
                $depth++;
            } elseif ($ch === '}') {
                $depth--;
                if ($depth === 0) {
                    $body = substr($css, $bodyStart, $pos - $bodyStart);
                    $pos++;

                    return $body;
                }
            }
            $pos++;
        }

        // Unclosed block: consume to end safely
        return substr($css, $bodyStart);
    }

    /**
     * Validate a CSS selector list against safe characters and forbidden keywords.
     */
    private function sanitizeCssSelector(string $selector): string
    {
        $selector = trim((string) preg_replace('/\s+/', ' ', $selector));
        if ($selector === '' || strlen($selector) > 250) {
            return '';
        }

        // Reject any dangerous tokens or HTML/at-rule artifacts
        if (preg_match('/(?:@|url\s*\(|expression|javascript|vbscript|http:|https:|file:|<|>|\\\\|\{|\}|;|"|\\x27)/i', $selector)) {
            return '';
        }

        // Allow standard selectors including pseudo-classes like :nth-child(even)
        if (!preg_match('/^[a-zA-Z0-9\s._#,:+~*\-()]+$/', $selector)) {
            return '';
        }

        return $selector;
    }

    /**
     * Filter a semicolon-separated CSS declaration list through strict property & value allowlists.
     */
    private function sanitizeDeclarationList(string $rawDecls, bool $isPageRule): string
    {
        $allowedProps = $isPageRule ? self::ALLOWED_PAGE_CSS_PROPERTIES : self::ALLOWED_CSS_PROPERTIES;
        $parts = explode(';', $rawDecls);
        $safeDeclarations = [];

        foreach ($parts as $part) {
            $part = trim($part);
            if ($part === '' || !str_contains($part, ':')) {
                continue;
            }

            [$rawProp, $rawVal] = explode(':', $part, 2);
            $prop = strtolower(trim($rawProp));
            $val = trim((string) preg_replace('/\s+/', ' ', $rawVal));

            if ($prop === '' || $val === '' || !isset($allowedProps[$prop])) {
                continue;
            }

            if (!$this->isSafeCssValue($val)) {
                continue;
            }

            $safeDeclarations[] = $prop . ': ' . $val . ';';
        }

        return implode(' ', $safeDeclarations);
    }

    /**
     * Validate a CSS property value strictly against SSRF, script, escape, and tag-breakout vectors.
     */
    private function isSafeCssValue(string $value): bool
    {
        if (strlen($value) > 250) {
            return false;
        }

        // Reject all URL/external-loading/script/legacy-IE/breakout constructs
        if (preg_match(
            '/(?:url\s*\(|image-set\s*\(|image\s*\(|cross-fade\s*\(|element\s*\(|src\s*\(|@import|@font-face|expression\s*\(|behavior|binding|javascript|vbscript|data\s*:|https?\s*:|file\s*:|ftp\s*:|ws\s*:|wss\s*:|\/\/|[<>\\\\{}]|\/\*|\*\/)/i',
            $value
        )) {
            return false;
        }

        // Allow safe CSS tokens: letters (including Arabic font names), digits, colors, units, spaces, quotes, commas, !important
        return (bool) preg_match('/^[\p{L}\p{N}\s#%.,()+\-\/"\'!]+$/u', $value);
    }

    /**
     * @param  array<string, mixed>  $scope
     * @param  array<string, mixed>  $root
     * @param  array<string, string>  $trustedImageMap
     */
    private function interpolateVariables(
        string $template,
        array $scope,
        array $root,
        array &$trustedImageMap,
        string $trustedNonce,
    ): string {
        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/',
            function (array $matches) use ($scope, $root, &$trustedImageMap, $trustedNonce): string {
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

                $str = trim((string) $value);

                // Allow strictly validated raster image data URIs for store branding keys
                if (in_array($key, ['store.logo_data_uri', 'store.stamp_data_uri', 'store.signature_data_uri'], true)) {
                    if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+\/=]+$/i', $str)) {
                        return $str;
                    }

                    return '';
                }

                // Allow server-generated QR / barcode data URIs (raster or strictly verified static SVG)
                if (in_array($key, ['codes.qr_data_uri', 'codes.barcode_data_uri'], true)) {
                    if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+\/=]+$/i', $str)) {
                        return $str;
                    }

                    if ($this->isSafeStaticSvgDataUri($str)) {
                        $token = 'MO7I_TRUSTED_IMG_' . $trustedNonce . '_' . (count($trustedImageMap) + 1);
                        $trustedImageMap[$token] = $str;

                        return $token;
                    }

                    return '';
                }

                return e($str);
            },
            $template
        );
    }

    /**
     * Verify that a server-generated SVG data URI (e.g. ZATCA QR or Code128 barcode) contains
     * strictly static geometric SVG primitives with zero scripts, event handlers, processing instructions,
     * DOCTYPE/entities, foreign namespaces, or external references.
     */
    private function isSafeStaticSvgDataUri(string $uri): bool
    {
        if (!preg_match('/^data:image\/svg\+xml;base64,([A-Za-z0-9+\/=]+)$/i', $uri, $m)) {
            return false;
        }

        $decoded = base64_decode($m[1], true);
        if (!is_string($decoded) || trim($decoded) === '' || strlen($decoded) > 512000) {
            return false;
        }

        // Reject XML DOCTYPE/ENTITY declarations and any XML processing instructions
        // (only a single optional leading XML declaration at document start is permitted).
        $withoutXmlDecl = preg_replace('/^\s*<\?xml\s+[^<>?]*\?\x3E/i', '', $decoded, 1) ?? $decoded;
        if (preg_match('/<!(?:DOCTYPE|ENTITY)/i', $decoded) || str_contains($withoutXmlDecl, '<?')) {
            return false;
        }

        $svgDom = new DOMDocument();
        $prevErrors = libxml_use_internal_errors(true);

        try {
            $loaded = $svgDom->loadXML($decoded, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($prevErrors);
        }

        if (!$loaded || !$svgDom->documentElement || strtolower($svgDom->documentElement->localName) !== 'svg') {
            return false;
        }

        // Reject any root-level siblings other than the <svg> element (e.g., xml-stylesheet PIs, comments)
        foreach ($svgDom->childNodes as $topNode) {
            if ($topNode !== $svgDom->documentElement) {
                return false;
            }
        }

        return $this->isSafeSvgSubtree($svgDom->documentElement);
    }

    private function isSafeSvgSubtree(DOMNode $node): bool
    {
        $allowedSvgTags = [
            'svg' => true,
            'g' => true,
            'path' => true,
            'rect' => true,
            'circle' => true,
            'ellipse' => true,
            'polygon' => true,
            'polyline' => true,
            'line' => true,
            'defs' => true,
        ];

        $allowedSvgAttrs = [
            'version' => true,
            'width' => true,
            'height' => true,
            'viewbox' => true,
            'fill' => true,
            'stroke' => true,
            'stroke-width' => true,
            'stroke-linecap' => true,
            'stroke-linejoin' => true,
            'd' => true,
            'x' => true,
            'y' => true,
            'x1' => true,
            'y1' => true,
            'x2' => true,
            'y2' => true,
            'rx' => true,
            'ry' => true,
            'cx' => true,
            'cy' => true,
            'r' => true,
            'points' => true,
            'transform' => true,
            'id' => true,
            'shape-rendering' => true,
            'preserveaspectratio' => true,
        ];

        if ($node instanceof DOMText) {
            return trim($node->wholeText) === '';
        }

        if (!$node instanceof DOMElement) {
            return false;
        }

        if ($node->prefix !== '' || ($node->namespaceURI !== null && $node->namespaceURI !== 'http://www.w3.org/2000/svg')) {
            return false;
        }

        $name = strtolower($node->localName);
        if (!isset($allowedSvgTags[$name])) {
            return false;
        }

        if ($node->hasAttributes()) {
            foreach ($node->attributes as $attr) {
                $attrName = strtolower($attr->name);
                if (
                    $attr->prefix !== ''
                    || $attr->nodeName !== $attr->name
                    || str_starts_with($attrName, 'on')
                    || !isset($allowedSvgAttrs[$attrName])
                ) {
                    return false;
                }
                $attrVal = trim($attr->value);
                if (preg_match('/(?:url\s*\(|javascript\s*:|vbscript\s*:|https?\s*:|file\s*:|data\s*:)/i', $attrVal)) {
                    return false;
                }
            }
        }

        foreach ($node->childNodes as $child) {
            if (!$this->isSafeSvgSubtree($child)) {
                return false;
            }
        }

        return true;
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

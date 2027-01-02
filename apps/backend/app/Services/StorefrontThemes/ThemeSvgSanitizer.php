<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;

/**
 * Strict DOMDocument allowlist SVG gate for Storefront Theme Packages and PDF SVG inputs.
 *
 * Rejects the entire SVG on any disallowed element, attribute, namespace, XML entity/DTD,
 * processing instruction, comment, CDATA section, event handler, or external/scripted URI.
 * Re-serializes accepted SVGs canonically from the parsed DOM.
 */
final class ThemeSvgSanitizer
{
    private const MAX_SVG_BYTES = 5 * 1024 * 1024;

    private const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

    /** @var array<string, true> */
    private const ALLOWED_ELEMENTS = [
        'svg' => true,
        'g' => true,
        'path' => true,
        'rect' => true,
        'circle' => true,
        'ellipse' => true,
        'line' => true,
        'polyline' => true,
        'polygon' => true,
        'defs' => true,
        'lineargradient' => true,
        'radialgradient' => true,
        'stop' => true,
        'clippath' => true,
        'mask' => true,
        'pattern' => true,
        'title' => true,
        'desc' => true,
    ];

    /** @var array<string, true> */
    private const TEXT_ONLY_ELEMENTS = [
        'title' => true,
        'desc' => true,
    ];

    /** @var array<string, true> */
    private const ALLOWED_GLOBAL_ATTRS = [
        'id' => true,
        'class' => true,
        'role' => true,
        'aria-label' => true,
        'aria-hidden' => true,
        'fill' => true,
        'fill-opacity' => true,
        'fill-rule' => true,
        'clip-rule' => true,
        'clip-path' => true,
        'mask' => true,
        'opacity' => true,
        'stroke' => true,
        'stroke-opacity' => true,
        'stroke-width' => true,
        'stroke-linecap' => true,
        'stroke-linejoin' => true,
        'stroke-miterlimit' => true,
        'stroke-dasharray' => true,
        'stroke-dashoffset' => true,
        'transform' => true,
        'shape-rendering' => true,
        'vector-effect' => true,
    ];

    /** @var array<string, array<string, true>> */
    private const ALLOWED_ELEMENT_ATTRS = [
        'svg' => [
            'version' => true,
            'width' => true,
            'height' => true,
            'viewbox' => true,
            'preserveaspectratio' => true,
            'x' => true,
            'y' => true,
        ],
        'path' => ['d' => true, 'pathlength' => true],
        'rect' => ['x' => true, 'y' => true, 'width' => true, 'height' => true, 'rx' => true, 'ry' => true],
        'circle' => ['cx' => true, 'cy' => true, 'r' => true],
        'ellipse' => ['cx' => true, 'cy' => true, 'rx' => true, 'ry' => true],
        'line' => ['x1' => true, 'y1' => true, 'x2' => true, 'y2' => true],
        'polyline' => ['points' => true],
        'polygon' => ['points' => true],
        'lineargradient' => [
            'x1' => true,
            'y1' => true,
            'x2' => true,
            'y2' => true,
            'gradientunits' => true,
            'gradienttransform' => true,
            'spreadmethod' => true,
        ],
        'radialgradient' => [
            'cx' => true,
            'cy' => true,
            'r' => true,
            'fx' => true,
            'fy' => true,
            'fr' => true,
            'gradientunits' => true,
            'gradienttransform' => true,
            'spreadmethod' => true,
        ],
        'stop' => ['offset' => true, 'stop-color' => true, 'stop-opacity' => true],
        'clippath' => ['clippathunits' => true],
        'mask' => ['x' => true, 'y' => true, 'width' => true, 'height' => true, 'maskunits' => true, 'maskcontentunits' => true],
        'pattern' => [
            'x' => true,
            'y' => true,
            'width' => true,
            'height' => true,
            'viewbox' => true,
            'preserveaspectratio' => true,
            'patternunits' => true,
            'patterncontentunits' => true,
            'patterntransform' => true,
        ],
    ];

    /** @var array<string, true> */
    private const PAINT_OR_REF_ATTRS = [
        'fill' => true,
        'stroke' => true,
        'clip-path' => true,
        'mask' => true,
        'stop-color' => true,
    ];

    /**
     * Upload validation rejects SVG that contains unsafe or non-allowlisted constructs.
     * Callers receive a canonically re-serialized SVG in `content` when ok.
     *
     * @return array{ok: bool, content?: string, reason?: string}
     */
    public function sanitize(string $svg): array
    {
        if (str_contains($svg, "\0")) {
            return ['ok' => false, 'reason' => 'SVG contains null bytes.'];
        }

        // Strip optional UTF-8 BOM before checking leading declaration.
        $trimmed = ltrim($svg, "\xEF\xBB\xBF");
        $trimmed = trim($trimmed);

        if ($trimmed === '') {
            return ['ok' => false, 'reason' => 'SVG is empty.'];
        }

        if (strlen($trimmed) > self::MAX_SVG_BYTES) {
            return ['ok' => false, 'reason' => 'SVG exceeds maximum allowed size.'];
        }

        // Reject DTD / entity expansion vectors (XXE, Billion Laughs) before XML parsing.
        if (preg_match('/<!(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST)/i', $trimmed) === 1) {
            return ['ok' => false, 'reason' => 'SVG DTD or entity declarations are forbidden.'];
        }

        /* Permit at most one leading XML declaration; reject all other processing instructions
         * (e.g. xml-stylesheet) and embedded XML declarations. */
        $withoutLeadingXmlDecl = preg_replace('/^<\?xml\s+[^<>?]*\?\x3E/i', '', $trimmed, 1) ?? $trimmed;
        if (str_contains($withoutLeadingXmlDecl, '<?')) {
            return ['ok' => false, 'reason' => 'SVG processing instructions are forbidden.'];
        }

        // Reject XML comments and CDATA sections before parsing to avoid parser differentials.
        if (str_contains($withoutLeadingXmlDecl, '<!--') || stripos($withoutLeadingXmlDecl, '<![CDATA[') !== false) {
            return ['ok' => false, 'reason' => 'SVG comments and CDATA sections are forbidden.'];
        }

        $dom = new DOMDocument('1.0', 'UTF-8');
        $prevErrors = libxml_use_internal_errors(true);

        try {
            $loaded = $dom->loadXML($trimmed, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($prevErrors);
        }

        if (! $loaded || ! $dom->documentElement instanceof DOMElement) {
            return ['ok' => false, 'reason' => 'SVG is not well-formed XML.'];
        }

        $root = $dom->documentElement;
        if ($root->prefix !== '' || strtolower($root->localName) !== 'svg') {
            return ['ok' => false, 'reason' => 'SVG root element is missing.'];
        }

        if ($root->namespaceURI !== null && $root->namespaceURI !== self::SVG_NAMESPACE) {
            return ['ok' => false, 'reason' => 'SVG root element must use the SVG namespace.'];
        }

        // Reject any root-level sibling nodes (comments, PIs, trailing markup).
        foreach ($dom->childNodes as $topNode) {
            if ($topNode !== $root) {
                return ['ok' => false, 'reason' => 'SVG contains forbidden top-level XML nodes.'];
            }
        }

        $error = $this->validateNode($root, false);
        if ($error !== null) {
            return ['ok' => false, 'reason' => $error];
        }

        $canonical = $dom->saveXML($root);
        if (! is_string($canonical) || $canonical === '') {
            return ['ok' => false, 'reason' => 'SVG could not be serialized safely.'];
        }

        return ['ok' => true, 'content' => $canonical];
    }

    private function validateNode(DOMNode $node, bool $allowText): ?string
    {
        if ($node instanceof DOMText) {
            if (! $allowText && trim($node->wholeText) !== '') {
                return 'SVG contains unexpected text content outside title/desc elements.';
            }

            if (str_contains($node->wholeText, "\0")) {
                return 'SVG text content contains null bytes.';
            }

            return null;
        }

        if (! $node instanceof DOMElement) {
            return 'SVG contains a forbidden XML node type.';
        }

        if ($node->prefix !== '') {
            return sprintf('SVG element prefix "%s" is forbidden.', $node->prefix);
        }

        if ($node->namespaceURI !== null && $node->namespaceURI !== self::SVG_NAMESPACE) {
            return 'SVG contains an element from a non-SVG namespace.';
        }

        $tag = strtolower($node->localName);
        if (! isset(self::ALLOWED_ELEMENTS[$tag])) {
            return sprintf('SVG element <%s> is not allowed.', $node->localName);
        }

        if ($node->hasAttributes()) {
            $tagAttrs = self::ALLOWED_ELEMENT_ATTRS[$tag] ?? [];
            foreach ($node->attributes as $attr) {
                $attrError = $this->validateAttribute($tag, $attr->prefix, $attr->nodeName, $attr->name, $attr->value, $tagAttrs);
                if ($attrError !== null) {
                    return $attrError;
                }
            }
        }

        $childAllowText = isset(self::TEXT_ONLY_ELEMENTS[$tag]);
        foreach ($node->childNodes as $child) {
            if ($childAllowText && ! ($child instanceof DOMText)) {
                return sprintf('SVG <%s> element may contain plain text only.', $node->localName);
            }
            $childError = $this->validateNode($child, $childAllowText);
            if ($childError !== null) {
                return $childError;
            }
        }

        return null;
    }

    /**
     * @param  array<string, true>  $tagAttrs
     */
    private function validateAttribute(
        string $tag,
        string $prefix,
        string $nodeName,
        string $name,
        string $value,
        array $tagAttrs,
    ): ?string {
        // Reject all namespaced/prefixed attributes (e.g. xlink:href, xml:base, on* variants).
        if ($prefix !== '' || $nodeName !== $name) {
            return sprintf('SVG prefixed attribute "%s" is forbidden.', $nodeName);
        }

        $attrLower = strtolower($name);
        if (str_starts_with($attrLower, 'on')) {
            return sprintf('SVG event handler attribute "%s" is forbidden.', $name);
        }

        if (! isset(self::ALLOWED_GLOBAL_ATTRS[$attrLower]) && ! isset($tagAttrs[$attrLower])) {
            return sprintf('SVG attribute "%s" is not allowed on <%s>.', $name, $tag);
        }

        if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $value) === 1) {
            return sprintf('SVG attribute "%s" contains control characters.', $name);
        }

        // Collapse whitespace when checking for obfuscated schemes (e.g. "j a v a s c r i p t :").
        $compact = strtolower((string) preg_replace('/\s+/', '', $value));
        if (
            preg_match('/(?:javascript:|vbscript:|data:|https?:|file:|ftp:|ws:|wss:|\/\/|expression\(|behavior:|-moz-binding:)/i', $compact) === 1
        ) {
            return sprintf('SVG attribute "%s" contains a forbidden URI or expression.', $name);
        }

        // Reject any url() reference except pure local fragment identifiers url(#id).
        if (isset(self::PAINT_OR_REF_ATTRS[$attrLower]) || str_contains($compact, 'url(')) {
            if (preg_match('/url\s*\(/i', $value) === 1) {
                if (preg_match_all('/url\s*\(([^)]*)\)/i', $value, $matches) === false || $matches[1] === []) {
                    return sprintf('SVG attribute "%s" contains a malformed url() reference.', $name);
                }

                // Also ensure no unclosed url( remains after the last match.
                $stripped = preg_replace('/url\s*\([^)]*\)/i', '', $value) ?? '';
                if (stripos($stripped, 'url(') !== false) {
                    return sprintf('SVG attribute "%s" contains an unclosed url() reference.', $name);
                }

                foreach ($matches[1] as $rawTarget) {
                    $target = trim($rawTarget, " \t\n\r\"'");
                    if (preg_match('/^#[A-Za-z0-9_-]+$/', $target) !== 1) {
                        return sprintf('SVG attribute "%s" url() must reference a local #id only.', $name);
                    }
                }
            }
        }

        return null;
    }
}

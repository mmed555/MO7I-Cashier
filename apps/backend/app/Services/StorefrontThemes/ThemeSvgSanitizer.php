<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

/**
 * Minimal SVG gate for Storefront Theme Packages.
 * Strips known-dangerous constructs; rejects if residual risk remains.
 */
final class ThemeSvgSanitizer
{
    /**
     * Upload validation rejects SVG that contains unsafe constructs.
     * Callers that need a cleaned copy may still read `content` when ok.
     *
     * @return array{ok: bool, content?: string, reason?: string}
     */
    public function sanitize(string $svg): array
    {
        $trimmed = trim($svg);
        if ($trimmed === '') {
            return ['ok' => false, 'reason' => 'SVG is empty.'];
        }

        if (! preg_match('/<svg\b/i', $trimmed)) {
            return ['ok' => false, 'reason' => 'SVG root element is missing.'];
        }

        // Full-package reject on unsafe source SVG (do not silently accept after strip).
        if ($this->containsDanger($trimmed)) {
            return ['ok' => false, 'reason' => 'SVG contains scripted or otherwise unsafe content.'];
        }

        return ['ok' => true, 'content' => $trimmed];
    }

    private function containsDanger(string $svg): bool
    {
        if (preg_match('/<script\b/i', $svg) === 1) {
            return true;
        }

        if (preg_match('/\son[a-z]+\s*=/i', $svg) === 1) {
            return true;
        }

        if (preg_match('/javascript\s*:/i', $svg) === 1) {
            return true;
        }

        if (preg_match('/<foreignObject\b/i', $svg) === 1) {
            return true;
        }

        if (preg_match('/<(iframe|embed|object)\b/i', $svg) === 1) {
            return true;
        }

        return false;
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use InvalidArgumentException;

final class FeedbackContextSanitizer
{
    public const MAX_BYTES = 4096;

    /**
     * Strict allowlist of client diagnostic context keys.
     *
     * @var list<string>
     */
    private const ALLOWED_KEYS = [
        'source_path',
        'browser',
        'viewport',
        'locale',
        'app_version',
    ];

    /**
     * Patterns that must be redacted from context values.
     *
     * @var list<string>
     */
    private const SECRET_PATTERNS = [
        '/\bbearer\s+[a-z0-9._\-~+\/=]+/i',
        '/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/',
        '/\bsk-[A-Za-z0-9_-]{12,}/',
        '/\bgh[pousr]_[A-Za-z0-9]{12,}/',
        '/\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?token|authorization|cookie)\s*[:=]\s*[^\s,;]+/i',
    ];

    /**
     * Sanitize incoming context_json payload (array or JSON string).
     *
     * @return array<string, string>|null
     */
    public function sanitize(mixed $raw): ?array
    {
        if ($raw === null || $raw === '' || $raw === []) {
            return null;
        }

        if (is_string($raw)) {
            if (strlen($raw) > self::MAX_BYTES * 2) {
                throw new InvalidArgumentException('بيانات السياق التقني تتجاوز الحد المسموح (4KB).');
            }
            $decoded = json_decode($raw, true);
            if (! is_array($decoded)) {
                throw new InvalidArgumentException('تنسيق بيانات السياق التقني غير صالح.');
            }
            $data = $decoded;
        } elseif (is_array($raw)) {
            $data = $raw;
        } else {
            throw new InvalidArgumentException('تنسيق بيانات السياق التقني غير صالح.');
        }

        $sanitized = [];

        foreach (self::ALLOWED_KEYS as $key) {
            if (! array_key_exists($key, $data) || $data[$key] === null) {
                continue;
            }
            if (! is_scalar($data[$key])) {
                continue;
            }

            $value = trim((string) $data[$key]);
            if ($value === '') {
                continue;
            }

            if ($key === 'source_path') {
                $value = $this->stripQueryAndFragment($value);
            }

            $value = $this->redactSecrets($value);
            $maxLen = $key === 'source_path' ? 255 : 160;
            $sanitized[$key] = mb_substr($value, 0, $maxLen);
        }

        if ($sanitized === []) {
            return null;
        }

        $encoded = json_encode($sanitized, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false || strlen($encoded) > self::MAX_BYTES) {
            throw new InvalidArgumentException('بيانات السياق التقني تتجاوز الحد المسموح (4KB).');
        }

        return $sanitized;
    }

    private function stripQueryAndFragment(string $path): string
    {
        $stripped = preg_replace('/[?#].*$/', '', $path);
        $value = $stripped !== null ? trim($stripped) : '';

        if ($value === '') {
            return '/';
        }

        // If a full URL was accidentally supplied, keep only its path component.
        if (str_contains($value, '://')) {
            $parsedPath = parse_url($value, PHP_URL_PATH);
            $value = is_string($parsedPath) && $parsedPath !== '' ? $parsedPath : '/';
        }

        return str_starts_with($value, '/') ? $value : '/'.$value;
    }

    private function redactSecrets(string $value): string
    {
        $result = $value;
        foreach (self::SECRET_PATTERNS as $pattern) {
            $replaced = preg_replace($pattern, '[REDACTED]', $result);
            if ($replaced !== null) {
                $result = $replaced;
            }
        }

        return $result;
    }
}

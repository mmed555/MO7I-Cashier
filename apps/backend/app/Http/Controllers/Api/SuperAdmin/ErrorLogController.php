<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ErrorLogController extends Controller
{
    private const MAX_FILE_READ_BYTES = 5_242_880; // 5 MB tail cap per file

    private const LOG_HEADER_PATTERN = '/^\[(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:?\d{2}|Z)?)\]\s+([^\s.]+)\.([A-Za-z]+):\s?(.*)$/';

    public function index(Request $request): JsonResponse
    {
        $levelFilter = $request->filled('level')
            ? strtoupper(trim((string) $request->input('level')))
            : null;
        $searchFilter = $request->filled('search')
            ? mb_strtolower(trim((string) $request->input('search')))
            : null;
        $limit = max(1, min(500, $request->integer('limit', 100)));

        $files = $this->discoverLogFiles();
        $entries = [];

        foreach ($files as $filePath) {
            $parsedEntries = $this->parseLogFile($filePath);
            foreach ($parsedEntries as $entry) {
                $entries[] = $entry;
            }
        }

        usort($entries, function (array $first, array $second): int {
            $timeCompare = strcmp($second['timestamp'], $first['timestamp']);
            if ($timeCompare !== 0) {
                return $timeCompare;
            }

            return $second['_order'] <=> $first['_order'];
        });

        $results = [];
        foreach ($entries as $entry) {
            if ($levelFilter !== null && strtoupper($entry['level']) !== $levelFilter) {
                continue;
            }

            if ($searchFilter !== null) {
                $haystack = mb_strtolower(
                    $entry['level'].' '.$entry['environment'].' '.$entry['message'].' '.$entry['context']
                );
                if (! str_contains($haystack, $searchFilter)) {
                    continue;
                }
            }

            unset($entry['_order']);
            $results[] = $entry;

            if (count($results) >= $limit) {
                break;
            }
        }

        return response()->json($results);
    }

    public static function redactSecrets(string $content): string
    {
        if ($content === '') {
            return '';
        }

        $redacted = $content;

        // 1. DSN credentials (e.g. pgsql://user:pass@host, redis://:pass@host)
        $redacted = (string) preg_replace(
            '#([a-zA-Z][a-zA-Z0-9+.-]*://[^:/@\s]*:)([^@\s]+)(@)#',
            '$1[REDACTED]$3',
            $redacted
        );

        // 2. Bearer tokens
        $redacted = (string) preg_replace(
            '/\bBearer\s+[A-Za-z0-9\-._~+\/|]+=*/i',
            'Bearer [REDACTED]',
            $redacted
        );

        // 3. Authorization headers (quoted and unquoted)
        $redacted = (string) preg_replace(
            '/(["\']?authorization["\']?\s*(?::|=>|=)\s*["\'])(?:[^"\'\r\n]*)(["\'])/i',
            '$1[REDACTED]$2',
            $redacted
        );
        $redacted = (string) preg_replace(
            '/(\bauthorization\s*(?::|=>|=)\s*)(?!\[REDACTED\])[^\r\n,;\}\]]+/i',
            '$1[REDACTED]',
            $redacted
        );

        // 4. Quoted sensitive key-value pairs (JSON, PHP arrays, env)
        $sensitiveKeys = 'STRIPE_WEBHOOK_SECRET|PAYMOB_HMAC_SECRET|DB_PASSWORD|[a-z0-9_]*(?:password|passwd|pwd|secret|token|api_?key|private_key|hmac_secret|hmac|otp(?:_code)?|pin_code)';

        $redacted = (string) preg_replace(
            '/(["\'](?:'.$sensitiveKeys.')["\']\s*(?::|=>|=)\s*["\'])(?:[^"\'\r\n]*)(["\'])/i',
            '$1[REDACTED]$2',
            $redacted
        );

        // 5. Numeric values on sensitive keys (e.g. "otp": 123456)
        $redacted = (string) preg_replace(
            '/(["\'](?:'.$sensitiveKeys.')["\']\s*(?::|=>|=)\s*)(\d+)\b/i',
            '$1[REDACTED]',
            $redacted
        );

        // 6. Unquoted key=value or key: value sensitive pairs
        $redacted = (string) preg_replace(
            '/(\b(?:'.$sensitiveKeys.')\b(?:\s+code)?\s*(?::|=>|=)\s*)(?!\[REDACTED\])([^\s,;\'"\}\]\r\n]+)/i',
            '$1[REDACTED]',
            $redacted
        );

        // 7. Prose OTP / verification code mentions
        $redacted = (string) preg_replace(
            '/(\b(?:otp|verification\s+code|one[- ]time\s+password)\b(?:\s+(?:is|code))?\s*[:=]?\s+)(\d{4,8})\b/i',
            '$1[REDACTED]',
            $redacted
        );

        // 8. Standalone JWTs and known API key prefixes
        $redacted = (string) preg_replace(
            '/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/',
            '[REDACTED]',
            $redacted
        );
        $redacted = (string) preg_replace(
            '/\b(?:sk_live|sk_test|pk_live|rk_live|rk_test|whsec|ghp|gho|ghu|ghs|glpat)_[A-Za-z0-9_-]{8,}\b/',
            '[REDACTED]',
            $redacted
        );

        // 9. Credit card numbers (grouped 4-4-4-3/4, Amex 4-6-5, or contiguous 13-19 PANs)
        $redacted = (string) preg_replace(
            '/\b(?:\d{4}[- ]){3}\d{3,4}\b/',
            '[REDACTED]',
            $redacted
        );
        $redacted = (string) preg_replace(
            '/\b\d{4}[- ]\d{6}[- ]\d{5}\b/',
            '[REDACTED]',
            $redacted
        );
        $redacted = (string) preg_replace(
            '/\b(?:4\d{12}(?:\d{3})?(?:\d{3})?|5[1-5]\d{14}|2(?:2[2-9]\d|[3-6]\d{2}|7[01]\d|720)\d{12}|3[47]\d{13}|6(?:011|5\d{2})\d{12}|\d{15,19})\b/',
            '[REDACTED]',
            $redacted
        );

        // 10. Absolute filesystem paths exposing vendor/storage/apps trees
        $redacted = (string) preg_replace(
            '#(?:[A-Za-z]:)?(?:/|\\\\)(?:[^\s\'"\[\],)]+(?:/|\\\\))*?(?:vendor|storage|apps)(?:/|\\\\)[^\s\'"\[\],)]*#',
            '[REDACTED_PATH]',
            $redacted
        );

        return $redacted;
    }

    /**
     * @return array<int, string>
     */
    private function discoverLogFiles(): array
    {
        $pattern = storage_path('logs'.DIRECTORY_SEPARATOR.'laravel*.log');
        $matched = glob($pattern);

        if (! is_array($matched) || empty($matched)) {
            return [];
        }

        $files = array_values(array_filter($matched, 'is_file'));

        usort($files, function (string $first, string $second): int {
            $mtimeCompare = (@filemtime($second) ?: 0) <=> (@filemtime($first) ?: 0);
            if ($mtimeCompare !== 0) {
                return $mtimeCompare;
            }

            return strcmp($second, $first);
        });

        return $files;
    }

    /**
     * @return array<int, array{timestamp: string, level: string, environment: string, message: string, context: string, _order: int}>
     */
    private function parseLogFile(string $filePath): array
    {
        $handle = @fopen($filePath, 'rb');
        if ($handle === false) {
            return [];
        }

        try {
            $fileSize = filesize($filePath);
            if (is_int($fileSize) && $fileSize > self::MAX_FILE_READ_BYTES) {
                fseek($handle, $fileSize - self::MAX_FILE_READ_BYTES, SEEK_SET);
                // Discard partial first line after seeking mid-file
                fgets($handle);
            }

            $entries = [];
            $current = null;
            $order = 0;

            while (($line = fgets($handle)) !== false) {
                $trimmedLine = rtrim($line, "\r\n");

                if (preg_match(self::LOG_HEADER_PATTERN, $trimmedLine, $matches) === 1) {
                    if ($current !== null) {
                        $entries[] = $this->finalizeEntry($current);
                    }

                    $order++;
                    $current = [
                        'timestamp' => $matches[1],
                        'environment' => $matches[2],
                        'level' => strtoupper($matches[3]),
                        'headline' => $matches[4],
                        'extra_lines' => [],
                        '_order' => $order,
                    ];

                    continue;
                }

                if ($current !== null) {
                    $current['extra_lines'][] = $trimmedLine;
                }
            }

            if ($current !== null) {
                $entries[] = $this->finalizeEntry($current);
            }

            return $entries;
        } finally {
            fclose($handle);
        }
    }

    /**
     * @param  array{timestamp: string, environment: string, level: string, headline: string, extra_lines: array<int, string>, _order: int}  $raw
     * @return array{timestamp: string, level: string, environment: string, message: string, context: string, _order: int}
     */
    private function finalizeEntry(array $raw): array
    {
        $headline = trim($raw['headline']);
        $contextParts = [];

        if (preg_match('/^(.*?)\s+(\{(?:.*)\})\s*$/', $headline, $jsonMatches) === 1) {
            $message = trim($jsonMatches[1]);
            $contextParts[] = trim($jsonMatches[2]);
        } else {
            $message = $headline;
        }

        $extra = trim(implode("\n", $raw['extra_lines']));
        if ($extra !== '') {
            $contextParts[] = $extra;
        }

        $context = implode("\n", $contextParts);

        return [
            'timestamp' => $raw['timestamp'],
            'level' => $raw['level'],
            'environment' => $raw['environment'],
            'message' => self::redactSecrets($message),
            'context' => self::redactSecrets($context),
            '_order' => $raw['_order'],
        ];
    }
}

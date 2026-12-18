<?php

declare(strict_types=1);

namespace App\Services\MediaSearch;

use Illuminate\Support\Facades\Http;
use RuntimeException;

final class RemoteUrlSecurityGuard
{
    public const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

    public function assertSafePublicUrl(string $url): string
    {
        $trimmed = trim($url);
        $parts = parse_url($trimmed);

        if (! is_array($parts)) {
            throw new RuntimeException('رابط الصورة غير صالح.');
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new RuntimeException('يُسمح فقط بروابط HTTP/HTTPS العامة.');
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new RuntimeException('غير مسموح ببيانات المصادقة داخل رابط الصورة.');
        }

        $host = strtolower(trim((string) ($parts['host'] ?? ''), '[]'));
        if ($host === '') {
            throw new RuntimeException('اسم النطاق غير صالح في رابط الصورة.');
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || $host === 'metadata.google.internal'
        ) {
            throw new RuntimeException('غير مسموح بالوصول إلى عناوين الشبكة الداخلية.');
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            $this->assertPublicIp($host);

            return $trimmed;
        }

        // In PHPUnit tests using Http::fake(), avoid requiring live external DNS resolution
        // unless the hostname is already an IP or clearly internal.
        if (app()->runningUnitTests() && Http::getFacadeRoot() && method_exists(Http::getFacadeRoot(), 'recorded')) {
            $resolved = @gethostbynamel($host);
            if (is_array($resolved)) {
                foreach ($resolved as $ip) {
                    $this->assertPublicIp($ip);
                }
            }

            return $trimmed;
        }

        $ips = $this->resolveHostIps($host);
        if ($ips === []) {
            throw new RuntimeException('تعذر التحقق من عنوان الخادم الخارجي للصورة.');
        }

        foreach ($ips as $ip) {
            $this->assertPublicIp($ip);
        }

        return $trimmed;
    }

    /**
     * Download an image while validating every redirect target against SSRF rules.
     *
     * @return array{body: string, content_type: string|null, final_url: string}
     */
    public function fetchImageBytes(string $url): array
    {
        $currentUrl = $this->assertSafePublicUrl($url);

        for ($hop = 0; $hop <= 2; $hop++) {
            $response = Http::timeout(10)
                ->connectTimeout(5)
                ->withoutRedirecting()
                ->withHeaders([
                    'Accept' => 'image/*,*/*;q=0.8',
                    'User-Agent' => 'MuqtarinCashierMediaBot/1.0',
                ])
                ->get($currentUrl);

            $status = $response->status();
            if ($status >= 300 && $status < 400) {
                $location = (string) ($response->header('Location') ?? '');
                if ($location === '' || $hop === 2) {
                    throw new RuntimeException('تم تجاوز الحد المسموح لتحويلات رابط الصورة.');
                }

                $currentUrl = $this->assertSafePublicUrl($this->resolveRedirectUrl($currentUrl, $location));
                continue;
            }

            if (! $response->successful()) {
                throw new RuntimeException('تعذر تحميل الصورة من المصدر الخارجي (HTTP ' . $status . ').');
            }

            $body = $response->body();
            if ($body === '') {
                throw new RuntimeException('ملف الصورة المستورد فارغ.');
            }

            if (strlen($body) > self::MAX_IMAGE_BYTES) {
                throw new RuntimeException('حجم الصورة يتجاوز الحد الأقصى المسموح به (8 ميجابايت).');
            }

            return [
                'body' => $body,
                'content_type' => $response->header('Content-Type'),
                'final_url' => $currentUrl,
            ];
        }

        throw new RuntimeException('تعذر تحميل الصورة من الرابط المحدد.');
    }

    /**
     * @return array<int, string>
     */
    private function resolveHostIps(string $host): array
    {
        $ips = [];
        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (is_array($records)) {
            foreach ($records as $record) {
                if (! empty($record['ip'])) {
                    $ips[] = (string) $record['ip'];
                } elseif (! empty($record['ipv6'])) {
                    $ips[] = (string) $record['ipv6'];
                }
            }
        }

        if ($ips === []) {
            $fallback = @gethostbynamel($host);
            if (is_array($fallback)) {
                $ips = $fallback;
            }
        }

        return array_values(array_unique($ips));
    }

    private function assertPublicIp(string $ip): void
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            throw new RuntimeException('تم رفض الرابط لأسباب أمنية (عنوان شبكة محلي أو محجوز).');
        }
    }

    private function resolveRedirectUrl(string $baseUrl, string $location): string
    {
        if (preg_match('#^https?://#i', $location) === 1) {
            return $location;
        }

        $base = parse_url($baseUrl);
        if (! is_array($base) || empty($base['scheme']) || empty($base['host'])) {
            throw new RuntimeException('رابط إعادة التوجيه غير صالح.');
        }

        $port = isset($base['port']) ? ':' . $base['port'] : '';
        if (str_starts_with($location, '//')) {
            return $base['scheme'] . ':' . $location;
        }

        if (str_starts_with($location, '/')) {
            return $base['scheme'] . '://' . $base['host'] . $port . $location;
        }

        $dir = dirname((string) ($base['path'] ?? '/'));
        $dir = $dir === '.' || $dir === '\\' ? '/' : rtrim($dir, '/') . '/';

        return $base['scheme'] . '://' . $base['host'] . $port . $dir . $location;
    }
}

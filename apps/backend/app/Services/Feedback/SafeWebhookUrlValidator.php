<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use InvalidArgumentException;

final class SafeWebhookUrlValidator
{
    /**
     * @var callable(string): list<string>|null
     */
    private $dnsResolver;

    /**
     * @param  callable(string): list<string>|null  $dnsResolver
     */
    public function __construct(?callable $dnsResolver = null)
    {
        $this->dnsResolver = $dnsResolver;
    }

    /**
     * Validate outbound webhook URL against SSRF rules.
     *
     * @throws InvalidArgumentException
     */
    public function assertSafe(string $url, ?string $allowedHostsCsv = null): void
    {
        $trimmed = trim($url);
        if ($trimmed === '' || filter_var($trimmed, FILTER_VALIDATE_URL) === false) {
            throw new InvalidArgumentException('Invalid webhook URL.');
        }

        $parts = parse_url($trimmed);
        if (! is_array($parts)) {
            throw new InvalidArgumentException('Invalid webhook URL.');
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if ($scheme !== 'https') {
            throw new InvalidArgumentException('Webhook URL must use https://.');
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new InvalidArgumentException('Webhook URL must not include embedded credentials.');
        }

        $host = strtolower(rtrim((string) ($parts['host'] ?? ''), '.'));
        if ($host === '') {
            throw new InvalidArgumentException('Webhook URL host is missing.');
        }

        // Trim IPv6 brackets for validation.
        $bareHost = trim($host, '[]');

        if ($bareHost === 'localhost' || str_ends_with($bareHost, '.localhost') || str_ends_with($bareHost, '.local')) {
            throw new InvalidArgumentException('Webhook URL cannot target localhost.');
        }

        if (filter_var($bareHost, FILTER_VALIDATE_IP) !== false) {
            throw new InvalidArgumentException('Webhook URL cannot use a raw IP address.');
        }

        $allowedHosts = $this->parseAllowedHosts(
            $allowedHostsCsv ?? (string) config('services.orca.webhook_allowed_hosts', ''),
        );
        if ($allowedHosts !== [] && ! $this->hostMatchesAllowlist($bareHost, $allowedHosts)) {
            throw new InvalidArgumentException('Webhook URL host is not in ORCA_WEBHOOK_ALLOWED_HOSTS.');
        }

        $ips = $this->resolveIps($bareHost);
        if ($ips === []) {
            throw new InvalidArgumentException('Webhook URL host could not be resolved.');
        }

        foreach ($ips as $ip) {
            if (! $this->isPublicIp($ip)) {
                throw new InvalidArgumentException('Webhook URL resolves to a blocked private or reserved IP.');
            }
        }
    }

    public function isSafe(string $url, ?string $allowedHostsCsv = null): bool
    {
        try {
            $this->assertSafe($url, $allowedHostsCsv);

            return true;
        } catch (InvalidArgumentException) {
            return false;
        }
    }

    /**
     * @return list<string>
     */
    private function parseAllowedHosts(string $csv): array
    {
        if (trim($csv) === '') {
            return [];
        }

        $hosts = [];
        foreach (explode(',', $csv) as $item) {
            $h = strtolower(trim($item));
            if ($h !== '') {
                $hosts[] = $h;
            }
        }

        return $hosts;
    }

    /**
     * @param  list<string>  $allowedHosts
     */
    private function hostMatchesAllowlist(string $host, array $allowedHosts): bool
    {
        foreach ($allowedHosts as $pattern) {
            if (str_starts_with($pattern, '*.')) {
                $suffix = substr($pattern, 1); // ".example.com"
                if (str_ends_with($host, $suffix) && strlen($host) > strlen($suffix)) {
                    return true;
                }
            } elseif ($host === $pattern) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return list<string>
     */
    private function resolveIps(string $host): array
    {
        if ($this->dnsResolver !== null) {
            return array_values(array_unique(array_filter(
                ($this->dnsResolver)($host),
                static fn (mixed $ip): bool => is_string($ip) && $ip !== '',
            )));
        }

        $ips = [];

        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (is_array($records)) {
            foreach ($records as $record) {
                if (! empty($record['ip']) && is_string($record['ip'])) {
                    $ips[] = $record['ip'];
                }
                if (! empty($record['ipv6']) && is_string($record['ipv6'])) {
                    $ips[] = $record['ipv6'];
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

    private function isPublicIp(string $ip): bool
    {
        // Explicitly reject cloud metadata endpoint.
        if ($ip === '169.254.169.254') {
            return false;
        }

        return filter_var(
            $ip,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE,
        ) !== false;
    }
}

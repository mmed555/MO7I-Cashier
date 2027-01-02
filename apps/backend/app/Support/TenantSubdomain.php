<?php

declare(strict_types=1);

namespace App\Support;

final class TenantSubdomain
{
    public const RESERVED_SUBDOMAINS = [
        'www',
        'api',
        'admin',
        'super-admin',
        'superadmin',
        'app',
        'auth',
        'billing',
        'cashier',
        'cdn',
        'docs',
        'ftp',
        'help',
        'login',
        'mail',
        'mo7i',
        'muqtaren',
        'ns1',
        'ns2',
        'pay',
        'payments',
        'portal',
        'pos',
        'root',
        'smtp',
        'staging',
        'static',
        'status',
        'support',
        'system',
        'webhook',
        'webhooks',
    ];

    public static function normalize(string $subdomain): string
    {
        return strtolower(trim($subdomain));
    }

    public static function isReserved(string $subdomain): bool
    {
        return in_array(self::normalize($subdomain), self::RESERVED_SUBDOMAINS, true);
    }

    public static function isValidLabel(string $subdomain): bool
    {
        $normalized = self::normalize($subdomain);

        if ($normalized === '' || strlen($normalized) > 63) {
            return false;
        }

        if (self::isReserved($normalized)) {
            return false;
        }

        return preg_match('/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/', $normalized) === 1;
    }
}

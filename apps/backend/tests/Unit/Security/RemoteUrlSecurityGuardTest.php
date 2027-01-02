<?php

declare(strict_types=1);

namespace Tests\Unit\Security;

use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use GuzzleHttp\Psr7\Utils;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

final class RemoteUrlSecurityGuardTest extends TestCase
{
    public function test_pins_validated_public_ipv4_and_ipv6_in_curl_resolve_options(): void
    {
        $guard = new RemoteUrlSecurityGuard(static fn (string $host): array => match ($host) {
            'cdn.example.com' => ['93.184.216.34'],
            'ipv6.example.com' => ['2606:2800:220:1:248:1893:25c8:1946'],
            default => [],
        });

        $v4Target = $guard->resolveAndAssertSafeUrl('https://cdn.example.com/images/product.png');
        $this->assertSame('93.184.216.34', $v4Target['ip']);
        $this->assertSame(443, $v4Target['port']);

        $v4Curl = $guard->buildCurlOptionsForTarget($v4Target);
        $this->assertSame(['cdn.example.com:443:93.184.216.34'], $v4Curl[CURLOPT_RESOLVE]);
        $this->assertFalse($v4Curl[CURLOPT_FOLLOWLOCATION]);
        $this->assertSame(0, $v4Curl[CURLOPT_MAXREDIRS]);
        $this->assertSame(RemoteUrlSecurityGuard::MAX_IMAGE_BYTES, $v4Curl[CURLOPT_MAXFILESIZE]);
        $this->assertIsCallable($v4Curl[CURLOPT_PROGRESSFUNCTION]);

        $v6Target = $guard->resolveAndAssertSafeUrl('http://ipv6.example.com:8080/logo.webp');
        $v6Curl = $guard->buildCurlOptionsForTarget($v6Target);
        $this->assertSame(['ipv6.example.com:8080:[2606:2800:220:1:248:1893:25c8:1946]'], $v6Curl[CURLOPT_RESOLVE]);
    }

    public function test_rejects_dns_rebinding_when_any_resolved_record_is_private_or_cgnat(): void
    {
        $rebindGuard = new RemoteUrlSecurityGuard(static fn (): array => ['93.184.216.34', '127.0.0.1']);
        try {
            $rebindGuard->resolveAndAssertSafeUrl('https://rebind.example.com/a.png');
            $this->fail('Expected RuntimeException for mixed public/loopback DNS response.');
        } catch (RuntimeException) {
            $this->addToAssertionCount(1);
        }

        $cgnatGuard = new RemoteUrlSecurityGuard(static fn (): array => ['100.64.0.1']);
        try {
            $cgnatGuard->resolveAndAssertSafeUrl('https://cgnat.example.com/a.png');
            $this->fail('Expected RuntimeException for RFC 6598 CGNAT IP.');
        } catch (RuntimeException) {
            $this->addToAssertionCount(1);
        }

        $mappedGuard = new RemoteUrlSecurityGuard(static fn (): array => ['::ffff:100.100.100.200']);
        $this->expectException(RuntimeException::class);
        $mappedGuard->resolveAndAssertSafeUrl('https://meta.example.com/a.png');
    }

    public function test_curl_progress_callback_aborts_when_download_exceeds_limit(): void
    {
        $guard = new RemoteUrlSecurityGuard(static fn (): array => ['93.184.216.34']);
        $target = $guard->resolveAndAssertSafeUrl('https://cdn.example.com/big.png');
        $options = $guard->buildCurlOptionsForTarget($target, 1024);

        $progress = $options[CURLOPT_PROGRESSFUNCTION];
        $this->assertSame(0, $progress(null, 1024, 512, 0, 0));
        $this->assertSame(1, $progress(null, 0, 1025, 0, 0));
        $this->assertSame(1, $progress(null, 2048, 0, 0, 0));
    }

    public function test_read_stream_bounded_rejects_oversized_response_without_content_length(): void
    {
        $guard = new RemoteUrlSecurityGuard();
        $stream = Utils::streamFor(str_repeat('A', 2048));

        $this->expectException(RuntimeException::class);
        $guard->readStreamBounded($stream, 1024);
    }

    public function test_fetch_image_bytes_validates_every_redirect_hop_and_rejects_oversized_stream(): void
    {
        Http::fake([
            'https://public.example.com/start.png' => Http::response('', 302, [
                'Location' => 'http://127.0.0.1/secret.png',
            ]),
            'https://public.example.com/huge.png' => Http::response(str_repeat('B', 2048), 200, [
                'Content-Type' => 'image/png',
            ]),
        ]);

        $guard = new RemoteUrlSecurityGuard(static fn (string $host): array => match ($host) {
            'public.example.com' => ['93.184.216.34'],
            default => [],
        });

        try {
            $guard->fetchImageBytes('https://public.example.com/start.png');
            $this->fail('Expected redirect to loopback IP to be rejected.');
        } catch (RuntimeException) {
            $this->addToAssertionCount(1);
        }

        $this->expectException(RuntimeException::class);
        $guard->fetchImageBytes('https://public.example.com/huge.png', 1024);
    }
}

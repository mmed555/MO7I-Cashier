<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Services\Printing\Renderers\TcpdfPdfRenderer;
use App\Services\StorefrontThemes\StorefrontThemePackageValidator;
use App\Services\StorefrontThemes\StorefrontThemePackageZipper;
use App\Services\StorefrontThemes\ThemeSvgSanitizer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use ZipArchive;

final class SvgSanitizerTest extends TestCase
{
    private ThemeSvgSanitizer $sanitizer;

    private string $referenceRoot;

    private string $workDir;

    protected function setUp(): void
    {
        parent::setUp();

        $this->sanitizer = new ThemeSvgSanitizer;
        $this->referenceRoot = dirname(__DIR__, 5).'/resources/storefront-themes/muqtaren-classic';
        $this->workDir = sys_get_temp_dir().'/mo7i-svg-sec-'.bin2hex(random_bytes(4));
        mkdir($this->workDir, 0775, true);
    }

    protected function tearDown(): void
    {
        if (is_dir($this->workDir)) {
            $iterator = new \RecursiveIteratorIterator(
                new \RecursiveDirectoryIterator($this->workDir, \RecursiveDirectoryIterator::SKIP_DOTS),
                \RecursiveIteratorIterator::CHILD_FIRST,
            );
            foreach ($iterator as $item) {
                if ($item->isDir()) {
                    @rmdir($item->getPathname());
                } else {
                    @unlink($item->getPathname());
                }
            }
            @rmdir($this->workDir);
        }

        parent::tearDown();
    }

    public function test_accepts_reference_hero_svg_and_valid_static_geometry(): void
    {
        $heroSvg = (string) file_get_contents($this->referenceRoot.'/assets/hero-placeholder.svg');
        $result = $this->sanitizer->sanitize($heroSvg);

        $this->assertTrue($result['ok'], $result['reason'] ?? 'expected ok');
        $this->assertArrayHasKey('content', $result);
        $this->assertStringStartsWith('<svg', $result['content']);
        $this->assertStringContainsString('url(#g)', $result['content']);

        $withXmlDecl = '<?xml version="1.0" encoding="UTF-8"?>'
            .'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">'
            .'<title>Icon</title><desc>Static icon</desc>'
            .'<g fill="#0f766e"><path d="M0 0 L64 64"/><circle cx="32" cy="32" r="10"/></g>'
            .'</svg>';

        $xmlResult = $this->sanitizer->sanitize($withXmlDecl);
        $this->assertTrue($xmlResult['ok'], $xmlResult['reason'] ?? 'expected ok');
        $this->assertStringStartsWith('<svg', $xmlResult['content']);
    }

    #[DataProvider('maliciousSvgProvider')]
    public function test_rejects_malicious_svg_bypass_vectors(string $payload): void
    {
        $result = $this->sanitizer->sanitize($payload);

        $this->assertFalse($result['ok'], 'Expected SVG payload to be rejected: '.$payload);
        $this->assertArrayNotHasKey('content', $result);
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function maliciousSvgProvider(): array
    {
        return [
            'empty' => ['   '],
            'missing_root' => ['<div>not svg</div>'],
            'null_byte' => ["<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"1\" height=\"1\"/></svg>\0"],
            'script_tag' => ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
            'foreign_object' => ['<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></body></foreignObject></svg>'],
            'animate_tag' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"><animate attributeName="x" from="0" to="10" dur="1s"/></rect></svg>'],
            'animate_transform' => ['<svg xmlns="http://www.w3.org/2000/svg"><animateTransform attributeName="transform" type="rotate"/></svg>'],
            'set_tag' => ['<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="fill" to="red"/></svg>'],
            'use_xlink_href' => ['<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="https://evil.example/x.svg#i"/></svg>'],
            'image_external_href' => ['<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/track.png" width="1" height="1"/></svg>'],
            'anchor_javascript' => ['<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>'],
            'event_handler_onload' => ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>'],
            'event_handler_child' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" onclick="alert(1)"/></svg>'],
            'style_tag' => ['<svg xmlns="http://www.w3.org/2000/svg"><style>rect{fill:url(https://evil.example/x)}</style><rect width="10" height="10"/></svg>'],
            'inline_style_attr' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" style="fill:url(https://evil.example/x)"/></svg>'],
            'external_url_in_fill' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" fill="url(https://evil.example/a.svg#g)"/></svg>'],
            'data_url_in_fill' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" fill="url(data:image/svg+xml;base64,PHN2Zz4=)"/></svg>'],
            'entity_encoded_js' => ['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" aria-label="&#106;avascript:alert(1)"/></svg>'],
            'doctype_xxe' => ['<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><title>&xxe;</title></svg>'],
            'billion_laughs' => ['<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><svg xmlns="http://www.w3.org/2000/svg"><title>&lol2;</title></svg>'],
            'xml_stylesheet_pi' => ['<?xml-stylesheet type="text/xsl" href="https://evil.example/xss.xsl"?><svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'],
            'xml_comment' => ['<svg xmlns="http://www.w3.org/2000/svg"><!-- comment --><rect width="10" height="10"/></svg>'],
            'cdata_section' => ['<svg xmlns="http://www.w3.org/2000/svg"><title><![CDATA[x]]></title></svg>'],
            'foreign_namespace' => ['<svg xmlns="http://www.w3.org/1999/xhtml"><rect width="10" height="10"/></svg>'],
            'prefixed_attr' => ['<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink"><rect x:href="http://evil.example" width="10" height="10"/></svg>'],
            'iframe_element' => ['<svg xmlns="http://www.w3.org/2000/svg"><iframe src="https://evil.example"/></svg>'],
        ];
    }

    public function test_theme_css_validator_blocks_comment_escape_and_function_bypasses(): void
    {
        $config = require dirname(__DIR__, 3).'/config/storefront_themes.php';
        $validator = new StorefrontThemePackageValidator($config);

        $cases = [
            'comment_split_import' => ['@im/**/port "https://evil.example/x.css";', 'css_external_import'],
            'hex_escaped_import' => ['@\\69 mport "https://evil.example/x.css";', 'css_external_import'],
            'comment_split_url' => ['.a{background:u/**/rl(https://evil.example/x.png);}', 'css_external_url'],
            'hex_escaped_url' => ['.a{background:\\75 rl(https://evil.example/x.png);}', 'css_external_url'],
            'comment_split_expression' => ['.a{width:expre/**/ssion(alert(1));}', 'css_unsafe_expression'],
            'moz_binding' => ['.a{-moz-binding: url(./x.xml);}', 'css_unsafe_expression'],
            'image_set' => ['.a{background:image-set(url(./a.png) 1x);}', 'css_external_url'],
            'data_uri' => ['.a{background:url("data:image/svg+xml,<svg onload=alert(1)>");}', 'css_external_url'],
            'traversal_url' => ['.a{background:url(../../secret.png);}', 'css_external_url'],
            'absolute_root_url' => ['.a{background:url(/etc/passwd);}', 'css_external_url'],
            'style_breakout' => ['.a{color:red}</style><script>alert(1)</script>', 'css_unsafe_markup'],
        ];

        foreach ($cases as $label => [$css, $expectedCode]) {
            $zipPath = $this->makeZipWithCss($css, $label);
            $result = $validator->validate($zipPath);
            $codes = array_map(static fn ($e) => $e->code, $result->errors);

            $this->assertFalse($result->ok, "Expected CSS case '{$label}' to fail validation.");
            $this->assertContains($expectedCode, $codes, "CSS case '{$label}' missing code {$expectedCode}: ".json_encode($codes));
        }

        // Valid reference theme package (with url(./hero-placeholder.svg) and var(--theme-surface)) must still pass.
        $refZip = $this->workDir.'/reference.zip';
        (new StorefrontThemePackageZipper)->zipReferencePackage($refZip, $this->referenceRoot);
        $refResult = $validator->validate($refZip, ['require_preview_cover' => true]);
        $this->assertTrue($refResult->ok, json_encode($refResult->toArray(), JSON_UNESCAPED_UNICODE) ?: 'reject');
    }

    public function test_theme_validator_preserves_zip_bomb_guards(): void
    {
        $config = require dirname(__DIR__, 3).'/config/storefront_themes.php';
        $validator = new StorefrontThemePackageValidator($config);

        $manyZip = $this->workDir.'/many.zip';
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($manyZip, ZipArchive::CREATE | ZipArchive::OVERWRITE));
        for ($i = 0; $i < 205; $i++) {
            $zip->addFromString("assets/f_{$i}.css", 'body{}');
        }
        $zip->close();

        $result = $validator->validate($manyZip);
        $codes = array_map(static fn ($e) => $e->code, $result->errors);
        $this->assertFalse($result->ok);
        $this->assertContains('zip_too_many_entries', $codes);

        // Highly compressible payload triggering zip_bomb_ratio.
        $bombZip = $this->workDir.'/bomb.zip';
        $bomb = new ZipArchive;
        $this->assertTrue($bomb->open($bombZip, ZipArchive::CREATE | ZipArchive::OVERWRITE));
        $bomb->addFromString('theme.json', '{}');
        $bomb->addFromString('locales/ar.json', '{}');
        $bomb->addFromString('assets/bomb.css', str_repeat(' ', 2 * 1024 * 1024));
        $bomb->close();

        $bombResult = $validator->validate($bombZip);
        $bombCodes = array_map(static fn ($e) => $e->code, $bombResult->errors);
        $this->assertFalse($bombResult->ok);
        $this->assertContains('zip_bomb_ratio', $bombCodes);
    }

    public function test_tcpdf_renderer_rejects_malicious_svg_data_uris_and_sanitizes_safe_ones(): void
    {
        $renderer = new TcpdfPdfRenderer;
        $method = new ReflectionMethod($renderer, 'prepareHtmlForTcpdf');
        $method->setAccessible(true);

        $tempFiles = [];
        try {
            $malicious = base64_encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
            $animate = base64_encode('<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="x" from="0" to="1"/></svg>');
            $xxe = base64_encode('<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"/>');

            $dirtyHtml = '<body>'
                .'<img src="data:image/svg+xml;base64,'.$malicious.'" width="80" />'
                ."<img src='data:image/svg+xml;base64,{$animate}' />"
                .'<img src=data:image/svg+xml;base64,'.$xxe.' />'
                .'<img src="data:image/svg+xml,<svg onload=alert(1)></svg>" />'
                .'</body>';

            $cleanOut = $method->invokeArgs($renderer, [$dirtyHtml, 80.0, true, &$tempFiles]);
            $this->assertIsString($cleanOut);
            $this->assertSame([], $tempFiles, 'No temp SVG files may be written for rejected SVG data URIs.');
            $this->assertStringNotContainsString('<img', $cleanOut);

            // Safe static SVG is canonically re-serialized and written to a 0600 temp file.
            $safeSvg = base64_encode('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#0f766e"/></svg>');
            $safeHtml = '<body><img src="data:image/svg+xml;base64,'.$safeSvg.'" width="96" /></body>';

            $safeOut = $method->invokeArgs($renderer, [$safeHtml, 80.0, true, &$tempFiles]);
            $this->assertCount(1, $tempFiles);
            $this->assertFileExists($tempFiles[0]);
            $this->assertStringContainsString('<img src="', $safeOut);

            $written = (string) file_get_contents($tempFiles[0]);
            $this->assertStringStartsWith('<svg', $written);
            $this->assertStringContainsString('#0f766e', $written);
        } finally {
            foreach ($tempFiles as $file) {
                if (is_file($file)) {
                    @unlink($file);
                }
            }
        }
    }

    private function makeZipWithCss(string $css, string $label): string
    {
        $dir = $this->workDir.'/css-'.$label;
        $this->copyTree($this->referenceRoot, $dir);
        file_put_contents($dir.'/assets/theme.css', $css);
        $zipPath = $dir.'.zip';
        (new StorefrontThemePackageZipper)->zipDirectory($dir, $zipPath);

        return $zipPath;
    }

    private function copyTree(string $src, string $dst): void
    {
        mkdir($dst, 0775, true);
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($src, \RecursiveDirectoryIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
        );

        foreach ($iterator as $item) {
            $target = $dst.substr($item->getPathname(), strlen($src));
            if ($item->isDir()) {
                if (! is_dir($target)) {
                    mkdir($target, 0775, true);
                }
            } else {
                $parent = dirname($target);
                if (! is_dir($parent)) {
                    mkdir($parent, 0775, true);
                }
                copy($item->getPathname(), $target);
            }
        }
    }
}

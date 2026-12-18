<?php

declare(strict_types=1);

namespace Tests\Unit\StorefrontThemes;

use App\Services\StorefrontThemes\StorefrontThemePackageValidator;
use App\Services\StorefrontThemes\StorefrontThemePackageZipper;
use App\Services\StorefrontThemes\ThemePackageValidationResult;
use PHPUnit\Framework\TestCase;
use ZipArchive;

final class StorefrontThemePackageValidatorTest extends TestCase
{
    private string $referenceRoot;

    private string $workDir;

    /** @var list<string> */
    private array $tempFiles = [];

    protected function setUp(): void
    {
        parent::setUp();

        $this->referenceRoot = dirname(__DIR__, 5).'/resources/storefront-themes/muqtaren-classic';
        $this->assertDirectoryExists($this->referenceRoot);

        $this->workDir = sys_get_temp_dir().'/mo7i-theme-pkg-'.bin2hex(random_bytes(4));
        mkdir($this->workDir, 0775, true);
    }

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }

        $this->deleteTree($this->workDir);

        parent::tearDown();
    }

    public function test_accepts_reference_package_zip(): void
    {
        $zipPath = (new StorefrontThemePackageZipper)->zipReferencePackage(
            $this->workDir.'/muqtaren-classic.zip',
            $this->referenceRoot,
        );
        $this->tempFiles[] = $zipPath;

        $result = $this->validator()->validate($zipPath, ['require_preview_cover' => true]);

        $this->assertTrue($result->ok, json_encode($result->toArray(), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) ?: 'reject');
        $this->assertSame([], $result->errors);
        $this->assertSame('muqtaren-classic', $result->manifest['handle'] ?? null);
        $this->assertContains('theme.json', $result->files);
        $this->assertContains('locales/ar.json', $result->files);
        $this->assertContains('templates/index.json', $result->files);
    }

    public function test_rejects_oversized_zip(): void
    {
        $zipPath = $this->copyReferenceZip();
        $validator = $this->validator(['max_zip_bytes' => 100]);

        $result = $validator->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'zip_too_large');
    }

    public function test_rejects_oversized_file_entry(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            file_put_contents($dir.'/assets/huge.css', str_repeat('a', 200));
        });

        $result = $this->validator(['max_file_bytes' => 50])->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'file_too_large');
    }

    public function test_rejects_path_traversal(): void
    {
        $zipPath = $this->workDir.'/traversal.zip';
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true);
        $zip->addFromString('theme.json', '{}');
        $zip->addFromString('../evil.js', 'alert(1)');
        $zip->addFromString('locales/ar.json', '{}');
        $zip->close();
        $this->tempFiles[] = $zipPath;

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'path_traversal');
    }

    public function test_rejects_forbidden_extensions(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            file_put_contents($dir.'/assets/hack.js', 'console.log(1)');
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'forbidden_extension');
    }

    public function test_rejects_bad_svg(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            file_put_contents(
                $dir.'/assets/bad.svg',
                '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
            );
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'bad_svg');
    }

    public function test_rejects_external_css_url_and_import(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            file_put_contents(
                $dir.'/assets/theme.css',
                "@import url('https://evil.example/x.css');\n.hero{background:url(https://evil.example/a.png);}",
            );
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $codes = array_map(static fn ($e) => $e->code, $result->errors);
        $this->assertContains('css_external_import', $codes);
        $this->assertContains('css_external_url', $codes);
    }

    public function test_rejects_missing_theme_json(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            unlink($dir.'/theme.json');
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'missing_theme_json');
    }

    public function test_rejects_missing_index_template(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            $manifest = json_decode((string) file_get_contents($dir.'/theme.json'), true, 512, JSON_THROW_ON_ERROR);
            unset($manifest['templates']['index']);
            $manifest['templates']['product'] = 'templates/product.json';
            file_put_contents($dir.'/theme.json', json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            file_put_contents($dir.'/templates/product.json', '[]');
            unlink($dir.'/templates/index.json');
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'missing_index_template');
    }

    public function test_rejects_missing_ar_locale(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            unlink($dir.'/locales/ar.json');
        });

        $result = $this->validator()->validate($zipPath);

        $this->assertFalse($result->ok);
        $this->assertContainsCode($result, 'missing_ar_locale');
    }

    public function test_full_package_reject_returns_structured_error_list_without_partial_accept(): void
    {
        $zipPath = $this->mutateReferenceZip(function (string $dir): void {
            file_put_contents($dir.'/assets/evil.js', '1');
            file_put_contents(
                $dir.'/assets/theme.css',
                'body{background:url(https://cdn.example/x.png);}',
            );
            unlink($dir.'/locales/ar.json');
        });

        $result = $this->validator()->validate($zipPath);
        $payload = $result->toArray();

        $this->assertFalse($payload['ok']);
        $this->assertNotEmpty($payload['errors']);
        $this->assertArrayNotHasKey('manifest', $payload);
        $this->assertArrayNotHasKey('files', $payload);

        foreach ($payload['errors'] as $error) {
            $this->assertArrayHasKey('code', $error);
            $this->assertArrayHasKey('message', $error);
        }
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function validator(array $overrides = []): StorefrontThemePackageValidator
    {
        $config = require dirname(__DIR__, 3).'/config/storefront_themes.php';

        return new StorefrontThemePackageValidator(array_merge($config, $overrides));
    }

    private function copyReferenceZip(): string
    {
        $zipPath = (new StorefrontThemePackageZipper)->zipReferencePackage(
            $this->workDir.'/ref-'.bin2hex(random_bytes(3)).'.zip',
            $this->referenceRoot,
        );
        $this->tempFiles[] = $zipPath;

        return $zipPath;
    }

    /**
     * @param  callable(string): void  $mutator
     */
    private function mutateReferenceZip(callable $mutator): string
    {
        $dir = $this->workDir.'/pkg-'.bin2hex(random_bytes(3));
        $this->copyTree($this->referenceRoot, $dir);
        $mutator($dir);

        $zipPath = (new StorefrontThemePackageZipper)->zipDirectory($dir, $dir.'.zip');
        $this->tempFiles[] = $zipPath;

        return $zipPath;
    }

    /**
     * @param  ThemePackageValidationResult  $result
     */
    private function assertContainsCode(object $result, string $code): void
    {
        $codes = array_map(static fn ($error) => $error->code, $result->errors);
        $this->assertContains(
            $code,
            $codes,
            'Expected error code '.$code.' in '.json_encode($result->toArray(), JSON_UNESCAPED_UNICODE),
        );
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

    private function deleteTree(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \RecursiveDirectoryIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );

        foreach ($iterator as $item) {
            if ($item->isDir()) {
                @rmdir($item->getPathname());
            } else {
                @unlink($item->getPathname());
            }
        }

        @rmdir($dir);
    }
}

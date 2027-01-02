<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use App\Services\Printing\CustomHtmlSanitizer;
use App\Services\Printing\DocumentDataBuilder;
use App\Services\Printing\InvoiceTemplateRenderer;
use App\Services\Printing\Renderers\ChromiumPdfRenderer;
use App\Services\Printing\TemplateConfigSchema;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\View;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PdfSanitizerSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function createTenant(string $slug): Tenant
    {
        return Tenant::create([
            'name' => 'متجر ' . $slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'مالك ' . $slug,
            'email' => $slug . '@example.com',
            'phone' => '0551234567',
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
        ]);
    }

    public function test_css_sanitizer_blocks_nested_style_breakout_and_ssrf_constructs(): void
    {
        $sanitizer = app(CustomHtmlSanitizer::class);

        $maliciousCss = implode("\n", [
            '</st@import;yle><scr@import;ipt>alert("xss")</script>',
            '@import url("http://169.254.169.254/latest/meta-data/");',
            '@font-face { font-family: "leak"; src: url("http://127.0.0.1:8101/secret"); }',
            'body { color: #0f172a; font-size: 12px; background: \\75\\72\\6c(http://169.254.169.254/escaped); }',
            '.leak { background-image: u/**/rl("file:///etc/passwd"); behavior: url(xss.htc); -moz-binding: url(xss.xml); }',
            '.expr { width: expression(alert(1)); background: url("javascript:alert(2)"); }',
            '.total { font-weight: 700; text-align: right; border-top: 1px solid #cbd5e1; }',
        ]);

        $clean = $sanitizer->sanitizeCss($maliciousCss);

        $this->assertStringNotContainsString('<', $clean);
        $this->assertStringNotContainsString('>', $clean);
        $this->assertStringNotContainsString('</style', strtolower($clean));
        $this->assertStringNotContainsString('<script', strtolower($clean));
        $this->assertStringNotContainsString('@import', strtolower($clean));
        $this->assertStringNotContainsString('@font-face', strtolower($clean));
        $this->assertStringNotContainsString('url(', strtolower($clean));
        $this->assertStringNotContainsString('169.254.169.254', $clean);
        $this->assertStringNotContainsString('127.0.0.1', $clean);
        $this->assertStringNotContainsString('file://', strtolower($clean));
        $this->assertStringNotContainsString('/etc/passwd', $clean);
        $this->assertStringNotContainsString('expression', strtolower($clean));
        $this->assertStringNotContainsString('behavior', strtolower($clean));
        $this->assertStringNotContainsString('-moz-binding', strtolower($clean));
        $this->assertStringNotContainsString('javascript', strtolower($clean));

        // Legitimate safe invoice styling must remain intact
        $this->assertStringContainsString('color: #0f172a', $clean);
        $this->assertStringContainsString('font-weight: 700', $clean);
    }

    public function test_html_sanitizer_blocks_svg_comment_obfuscation_event_handlers_and_non_data_uris(): void
    {
        $sanitizer = app(CustomHtmlSanitizer::class);

        $safeRasterDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
        $svgPayloadUri = 'data:image/svg+xml;base64,' . base64_encode('<svg onload="alert(1)"></svg>');

        // 1. Standalone parser-confusion & dangerous payloads must yield zero executable markup
        foreach ([
            '<!----><script>alert("comment-prefix")</script>',
            '<scr<!-- -->ipt>alert("comment-split")</scr<!-- -->ipt>',
            '<sc<script>ript>alert("nested")</script>',
            '<svg onload="fetch(\'http://169.254.169.254/svg\')"><script>alert(1)</script></svg>',
            '<embed src="http://169.254.169.254/embed">',
        ] as $obfuscated) {
            $out = strtolower($sanitizer->sanitizeHtml($obfuscated));
            $this->assertStringNotContainsString('<script', $out);
            $this->assertStringNotContainsString('<svg', $out);
            $this->assertStringNotContainsString('<embed', $out);
            $this->assertStringNotContainsString('onload', $out);
            $this->assertStringNotContainsString('169.254.169.254', $out);
        }

        // 2. Mixed valid + malicious invoice HTML must strip all dangerous tags/attributes/URIs while preserving valid content
        $maliciousHtml = '<div class="invoice" onclick="alert(1)" onMouseOver=alert(2) style="color: #111111; background: url(http://169.254.169.254/css-ssrf);">'
            . '<svg onload="fetch(\'http://169.254.169.254/svg\')"><script>alert(1)</script></svg>'
            . '<!----><script>alert("comment-prefix")</script>'
            . '<iframe src="http://127.0.0.1:8101/api"></iframe>'
            . '<object data="file:///etc/passwd"></object>'
            . '<embed src="http://169.254.169.254/embed"></embed>'
            . '<link rel="stylesheet" href="http://169.254.169.254/leak.css">'
            . '<meta http-equiv="refresh" content="0;url=http://169.254.169.254/meta">'
            . '<base href="file:///etc/">'
            . '<style>body{background:url(http://169.254.169.254/inline-style)}</style>'
            . '<form action="http://169.254.169.254/form"><input value="x"><button>go</button></form>'
            . '<img src="http://169.254.169.254/img.png" onerror=alert(3) />'
            . '<img src="file:///etc/passwd" />'
            . '<img src="/etc/passwd" />'
            . '<img src="' . $svgPayloadUri . '" />'
            . '<img src="' . $safeRasterDataUri . '" alt="safe-logo" />'
            . '<img src="{{codes.qr_data_uri}}" alt="zatca-qr" />'
            . '<a href="javascript:alert(4)">js</a>'
            . '<a href="file:///etc/passwd">file</a>'
            . '<a href="http://127.0.0.1:8101/secret">http</a>'
            . '<h2>{{store.name}}</h2>'
            . '<table><tbody>{{#items}}<tr><td>{{name}}</td></tr>{{/items}}</tbody></table>'
            . '</div>';

        $sanitizedRaw = $sanitizer->sanitizeHtml($maliciousHtml);
        $this->assertStringNotContainsString('<svg', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<script', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<iframe', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<object', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<embed', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<link', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<meta', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<base', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<style', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<form', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<input', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('<button', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('onload', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('onclick', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('onmouseover', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('onerror', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('169.254.169.254', $sanitizedRaw);
        $this->assertStringNotContainsString('127.0.0.1', $sanitizedRaw);
        $this->assertStringNotContainsString('file://', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('/etc/passwd', $sanitizedRaw);
        $this->assertStringNotContainsString('javascript:', strtolower($sanitizedRaw));
        $this->assertStringNotContainsString('image/svg+xml', strtolower($sanitizedRaw));
        $this->assertStringContainsString($safeRasterDataUri, $sanitizedRaw);
        $this->assertStringContainsString('color: #111111;', $sanitizedRaw);

        // Compile with legitimate data including server-generated safe ZATCA QR SVG data URI
        $serverQrSvg = 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#fff"/></svg>');
        $compiled = $sanitizer->compile($maliciousHtml, [
            'store' => ['name' => '<b>Safe Store</b>'],
            'items' => [['name' => 'منتج آمن']],
            'codes' => ['qr_data_uri' => $serverQrSvg],
        ]);

        $this->assertStringNotContainsString('<svg', strtolower($compiled));
        $this->assertStringNotContainsString('<script', strtolower($compiled));
        $this->assertStringNotContainsString('169.254.169.254', $compiled);
        $this->assertStringNotContainsString('/etc/passwd', $compiled);
        $this->assertStringContainsString('&lt;b&gt;Safe Store&lt;/b&gt;', $compiled);
        $this->assertStringContainsString('منتج آمن', $compiled);
        $this->assertStringContainsString($safeRasterDataUri, $compiled);
        $this->assertStringContainsString($serverQrSvg, $compiled);
    }

    public function test_document_blade_view_resanitizes_custom_css_at_sink(): void
    {
        $tenant = $this->createTenant('blade-sink');
        $config = TemplateConfigSchema::defaultsFor('sales_invoice', 'A4');
        $data = app(DocumentDataBuilder::class)->buildSample('sales_invoice', $tenant->id, $config);

        $html = View::make('printing.document', [
            'template' => [
                'document_type' => 'sales_invoice',
                'name' => 'Test',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'classic',
                'language_mode' => 'ar',
            ],
            'config' => $config,
            'data' => $data,
            'isRtl' => true,
            'isThermal' => false,
            'customCss' => 'body { color: #222222; background: url(file:///etc/passwd); } </st@import;yle><scr@import;ipt>alert(1)</script>',
        ])->render();

        $this->assertStringNotContainsString('<script', strtolower($html));
        $this->assertStringNotContainsString('file:///etc/passwd', strtolower($html));
        $this->assertStringContainsString('color: #222222', $html);
    }

    public function test_preview_pdf_and_preview_html_enforce_store_manager_rbac_and_throttling(): void
    {
        config(['printing.driver' => 'tcpdf']);
        $tenant = $this->createTenant('preview-rbac');
        app()->instance('current_tenant_id', $tenant->id);
        EnsureTenantDefaultsService::ensure($tenant);

        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier User',
            'email' => 'cashier-preview@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        $driver = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Driver User',
            'email' => 'driver-preview@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'driver',
            'is_active' => true,
        ]);

        $limitedRole = Role::create([
            'tenant_id' => $tenant->id,
            'name_ar' => 'مشاهد فقط',
            'name_en' => 'Viewer Only',
            'is_active' => true,
        ]);

        $limitedManager = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Limited Manager',
            'email' => 'limited-mgr@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'role_id' => $limitedRole->id,
            'is_active' => true,
        ]);

        $manager = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Full Manager',
            'email' => 'full-mgr@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $payload = [
            'document_type' => 'sales_invoice',
            'paper_size' => 'A4',
            'layout_key' => 'modern',
            'name' => 'Preview Check',
        ];

        // Cashier denied
        Sanctum::actingAs($cashier);
        $this->postJson('/api/invoice-templates/preview-pdf', $payload)->assertForbidden();
        $this->postJson('/api/invoice-templates/preview-html', $payload)->assertForbidden();

        // Driver denied
        Sanctum::actingAs($driver);
        $this->postJson('/api/invoice-templates/preview-pdf', $payload)->assertForbidden();

        // Manager without settings_general permission denied
        Sanctum::actingAs($limitedManager);
        $this->postJson('/api/invoice-templates/preview-pdf', $payload)->assertForbidden();

        // Authorized store manager succeeds
        Sanctum::actingAs($manager);
        $res = $this->postJson('/api/invoice-templates/preview-pdf', $payload)->assertOk();
        $this->assertStringStartsWith('%PDF-', $res->getContent());
        $this->postJson('/api/invoice-templates/preview-html', $payload)->assertOk();

        // Verify throttle middleware is registered on preview-pdf route
        $route = collect(Route::getRoutes()->getRoutes())->first(
            fn ($r) => $r->uri() === 'api/invoice-templates/preview-pdf' && in_array('POST', $r->methods(), true)
        );
        $this->assertNotNull($route);
        $middlewares = $route->gatherMiddleware();
        $this->assertContains('store_manager', $middlewares);
        $this->assertContains('can_action:settings_general', $middlewares);
        $this->assertTrue(
            collect($middlewares)->contains(fn (string $m) => str_starts_with($m, 'throttle:')),
            'Expected throttle middleware on POST /api/invoice-templates/preview-pdf'
        );
    }

    public function test_chromium_renderer_and_gotenberg_compose_enforce_js_and_egress_isolation(): void
    {
        $renderer = new ChromiumPdfRenderer('/usr/bin/chromium', 20);
        $this->assertTrue(
            method_exists($renderer, 'buildCommand'),
            'ChromiumPdfRenderer must expose buildCommand() for verifiable hardened CLI flags.'
        );

        $cmd = $renderer->buildCommand('/tmp/test/index.html', '/tmp/test/out.pdf', '/tmp/test/profile');
        $this->assertContains('--disable-javascript', $cmd);
        $this->assertContains('--blink-settings=scriptEnabled=false', $cmd);
        $this->assertContains('--host-resolver-rules=MAP * ~NOTFOUND', $cmd);
        $this->assertContains('--proxy-server=http://127.0.0.1:0', $cmd);
        $this->assertContains('--proxy-bypass-list=<-loopback>', $cmd);
        $this->assertNotContains('--allow-file-access-from-files', $cmd);
        $this->assertNotContains('--disable-web-security', $cmd);

        $deployDir = getenv('MO7I_DEPLOY_DIR') ?: base_path('../../deploy');
        $composePath = rtrim((string) $deployDir, '/') . '/gotenberg-compose.yml';
        $this->assertFileExists($composePath);
        $compose = (string) file_get_contents($composePath);

        $this->assertStringContainsString('gotenberg/gotenberg:8.29', $compose);
        $this->assertStringContainsString('--chromium-disable-javascript=true', $compose);
        $this->assertStringContainsString('--chromium-allow-list=', $compose);
        $this->assertStringContainsString('--chromium-deny-list=(?i)', $compose);
        $this->assertStringContainsString('gotenberg-proxy:', $compose);
        $this->assertStringContainsString('127.0.0.1:3001:3000', $compose);
        $this->assertStringContainsString('internal: true', $compose);

        // Verify gotenberg service itself does NOT declare a `ports:` key on its internal-only network
        $gotenbergBlock = strstr($compose, 'gotenberg-proxy:', true) ?: '';
        $this->assertDoesNotMatchRegularExpression('/^\s+ports\s*:/m', $gotenbergBlock);

        // Verify report/pdf route is also throttled
        $reportRoute = collect(Route::getRoutes()->getRoutes())->first(
            fn ($r) => $r->uri() === 'api/print/report/pdf' && in_array('POST', $r->methods(), true)
        );
        $this->assertNotNull($reportRoute);
        $this->assertTrue(
            collect($reportRoute->gatherMiddleware())->contains(fn (string $m) => str_starts_with($m, 'throttle:')),
            'Expected throttle middleware on POST /api/print/report/pdf'
        );
    }

    public function test_report_column_align_cannot_inject_css_in_document_blade(): void
    {
        $tenant = $this->createTenant('align-ssrf');
        $config = TemplateConfigSchema::defaultsFor('financial_report', 'A4');
        $data = app(DocumentDataBuilder::class)->buildSample('financial_report', $tenant->id, $config);

        $data['is_report'] = true;
        $data['report_columns'] = [
            ['key' => 'name', 'label' => 'البند', 'align' => 'left; background-image: url(http://169.254.169.254/latest/meta-data/)'],
            ['key' => 'val', 'label' => 'القيمة', 'align' => 'center'],
        ];
        $data['report_rows'] = [
            ['name' => 'مبيعات', 'val' => '100'],
        ];
        $data['report_sections'] = [
            [
                'title' => 'قسم إضافي',
                'columns' => [
                    ['key' => 'k', 'label' => 'مفتاح', 'align' => 'right; background: url(file:///etc/passwd)'],
                ],
                'rows' => [
                    ['k' => 'قيمة'],
                ],
            ],
        ];

        foreach ([false, true] as $isThermal) {
            $html = View::make('printing.document', [
                'template' => [
                    'document_type' => 'financial_report',
                    'name' => 'Report Test',
                    'paper_size' => $isThermal ? '80mm' : 'A4',
                    'orientation' => 'portrait',
                    'layout_key' => 'classic',
                    'language_mode' => 'ar',
                ],
                'config' => $config,
                'data' => $data,
                'isRtl' => true,
                'isThermal' => $isThermal,
                'customCss' => '',
            ])->render();

            $this->assertStringNotContainsString('169.254.169.254', $html);
            $this->assertStringNotContainsString('file:///etc/passwd', $html);
            $this->assertStringNotContainsString('background-image:', $html);
            $this->assertStringContainsString('text-align: center;', $html);
        }
    }

    public function test_custom_html_renderer_validates_paper_size_and_text_color_at_style_sink(): void
    {
        $renderer = app(InvoiceTemplateRenderer::class);
        $html = $renderer->renderHtml([
            'document_type' => 'sales_invoice',
            'name' => 'Custom HTML Sink Test',
            'paper_size' => 'A4; } </style><script>alert("paper")</script><style>',
            'orientation' => 'portrait',
            'layout_key' => 'custom_html',
            'language_mode' => 'ar',
            'config_json' => [
                'branding' => [
                    'text_color' => '#000; } </style><script>alert("color")</script><style>',
                    'font_size_base' => 999,
                ],
                'page' => [
                    'margin_top_mm' => 999,
                ],
            ],
            'custom_html' => '<div><h1>{{store.name}}</h1></div>',
            'custom_css' => 'h1 { color: #123456; }',
        ], [
            'store' => ['name' => 'متجر محصّن'],
            'document' => ['number' => 'INV-SEC-1'],
        ]);

        $this->assertStringNotContainsString('<script', strtolower($html));
        $this->assertStringNotContainsString('alert(', $html);
        $this->assertStringContainsString('size: A4 portrait;', $html);
        $this->assertStringContainsString('color: #0f172a;', $html);
        $this->assertStringContainsString('font-size: 24px;', $html);
        $this->assertStringContainsString('h1 { color: #123456; }', $html);
    }

    public function test_svg_validator_rejects_pi_and_prefixed_attrs_and_compile_strips_interpolated_mustache(): void
    {
        $sanitizer = app(CustomHtmlSanitizer::class);

        $piSvg = 'data:image/svg+xml;base64,' . base64_encode('<?xml-stylesheet type="text/xsl" href="http://169.254.169.254/leak.xsl"?><svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
        $prefixedSvg = 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink"><rect x:id="bad" width="10" height="10"/></svg>');
        $foreignNsSvg = 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/1999/xhtml"><rect width="10" height="10"/></svg>');

        foreach ([$piSvg, $prefixedSvg, $foreignNsSvg] as $badSvg) {
            $out = $sanitizer->compile('<img src="{{codes.qr_data_uri}}" alt="qr" />', [
                'codes' => ['qr_data_uri' => $badSvg],
            ]);
            $this->assertStringNotContainsString('data:image/svg+xml', $out);
            $this->assertStringNotContainsString('169.254.169.254', $out);
        }

        // Interpolated data containing literal {{...}} inside img[src] must NOT survive Step 4 sanitization
        $smuggled = $sanitizer->compile('<img src="{{store.name}}" alt="test" />', [
            'store' => ['name' => '{{codes.qr_data_uri}}'],
        ]);
        $this->assertStringNotContainsString('{{codes.qr_data_uri}}', $smuggled);
        $this->assertStringNotContainsString('src=', $smuggled);
    }
}

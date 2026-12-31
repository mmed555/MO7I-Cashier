<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\InvoiceTemplate;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Printing\CustomHtmlSanitizer;
use App\Services\Printing\ZatcaQrService;
use Database\Seeders\InvoiceTemplatePresetSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvoiceTemplatesAndPdfTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantWithManager(string $slug): array
    {
        $tenant = Tenant::create([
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
            'theme_settings' => [
                'tax_number' => '310123456700003',
                'commercial_register' => '1010123456',
                'address' => 'الرياض - حي العليا',
                'receipt_footer' => 'شكراً لتسوقكم معنا',
            ],
        ]);

        $user = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Manager ' . $slug,
            'email' => 'manager-' . $slug . '@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        return [$tenant, $user];
    }

    private function createInvoice(Tenant $tenant, User $user, string $invoiceNo): SalesInvoice
    {
        app()->instance('current_tenant_id', $tenant->id);

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenant->id,
            'invoice_no' => $invoiceNo,
            'cashier_id' => $user->id,
            'client_name' => 'عميل اختبار',
            'client_phone' => '0500001122',
            'subtotal' => 100.00,
            'discount_amount' => 0.00,
            'tax_amount' => 15.00,
            'total_net' => 115.00,
            'paid_amount' => 115.00,
            'remaining_amount' => 0.00,
            'payment_method' => 'cash',
            'status' => 'completed',
            'print_count' => 0,
        ]);

        SalesInvoiceItem::create([
            'invoice_id' => $invoice->id,
            'product_name' => 'منتج تجريبي عربي',
            'unit_price' => 50.00,
            'quantity' => 2,
            'discount_amount' => 0.00,
            'total_price' => 100.00,
        ]);

        return $invoice;
    }

    public function test_store_profile_partial_updates_preserve_sibling_groups_and_hide_stamp_publicly(): void
    {
        [$tenant, $user] = $this->createTenantWithManager('alpha-store');
        Sanctum::actingAs($user);

        // Save branding & logos
        $this->patchJson('/api/store/settings', [
            'store_profile' => [
                'store_name_en' => 'Alpha Store',
                'tagline' => 'أفضل تجربة تسوق',
                'primary_color' => '#123456',
                'logos' => [
                    'logo_primary' => '/api/media/tenants/' . $tenant->id . '/logos/main.png',
                    'official_stamp' => '/api/media/tenants/' . $tenant->id . '/stamps/stamp.png',
                    'signature_image' => '/api/media/tenants/' . $tenant->id . '/stamps/sig.png',
                ],
                'policies' => [
                    'privacy_policy' => 'سياسة خصوصية مخصصة',
                    'return_policy' => 'استرجاع خلال 14 يوماً',
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('data.store_profile.store_name_en', 'Alpha Store')
            ->assertJsonPath('data.store_profile.logos.official_stamp', '/api/media/tenants/' . $tenant->id . '/stamps/stamp.png');

        // Partial update for contact only MUST NOT wipe logos or policies
        $this->patchJson('/api/store/settings', [
            'store_profile' => [
                'contact' => [
                    'support_email' => 'support@alpha.test',
                    'social' => [
                        'instagram' => 'https://instagram.com/alpha',
                    ],
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('data.store_profile.store_name_en', 'Alpha Store')
            ->assertJsonPath('data.store_profile.logos.logo_primary', '/api/media/tenants/' . $tenant->id . '/logos/main.png')
            ->assertJsonPath('data.store_profile.policies.privacy_policy', 'سياسة خصوصية مخصصة')
            ->assertJsonPath('data.store_profile.contact.support_email', 'support@alpha.test')
            ->assertJsonPath('data.store_profile.contact.social.instagram', 'https://instagram.com/alpha');

        $tenant->refresh();
        $this->assertSame('/api/media/tenants/' . $tenant->id . '/logos/main.png', $tenant->theme_settings['logo_url'] ?? null);

        // Unauthenticated storefront MUST expose public info & policies, NEVER official_stamp/signature_image
        $storefront = $this->getJson('/api/public/storefront?tenant=' . $tenant->slug)
            ->assertOk()
            ->assertJsonPath('data.store.store_name_en', 'Alpha Store')
            ->assertJsonPath('data.store.policies.privacy_policy', 'سياسة خصوصية مخصصة')
            ->assertJsonPath('data.store.contact.support_email', 'support@alpha.test')
            ->assertJsonPath('data.store.logos.logo_primary', '/api/media/tenants/' . $tenant->id . '/logos/main.png');

        $this->assertArrayNotHasKey('official_stamp', $storefront->json('data.store.logos'));
        $this->assertArrayNotHasKey('signature_image', $storefront->json('data.store.logos'));
        $this->assertArrayNotHasKey('invoice_prefs', $storefront->json('data.store'));
    }

    public function test_preset_seeder_is_idempotent_and_covers_all_document_types(): void
    {
        $this->seed(InvoiceTemplatePresetSeeder::class);
        $countFirst = InvoiceTemplate::systemPresets()->count();

        $this->seed(InvoiceTemplatePresetSeeder::class);
        $countSecond = InvoiceTemplate::systemPresets()->count();

        $this->assertSame($countFirst, $countSecond);
        $this->assertGreaterThanOrEqual(count(InvoiceTemplate::DOCUMENT_TYPES), $countFirst);

        foreach (InvoiceTemplate::DOCUMENT_TYPES as $type) {
            $this->assertTrue(
                InvoiceTemplate::systemPresets()->where('document_type', $type)->exists(),
                "Missing system preset for {$type}"
            );
        }
    }

    public function test_template_crud_clone_default_and_tenant_isolation(): void
    {
        $this->seed(InvoiceTemplatePresetSeeder::class);
        [$tenantA, $userA] = $this->createTenantWithManager('tenant-a');
        [$tenantB, $userB] = $this->createTenantWithManager('tenant-b');

        $preset = InvoiceTemplate::systemPresets()
            ->where('document_type', 'sales_invoice')
            ->firstOrFail();

        Sanctum::actingAs($userA);

        // Cannot directly modify or delete system presets
        $this->patchJson("/api/invoice-templates/{$preset->id}", ['name' => 'Hacked'])->assertForbidden();
        $this->deleteJson("/api/invoice-templates/{$preset->id}")->assertForbidden();

        // Clone preset into Tenant A
        $cloneRes = $this->postJson("/api/invoice-templates/{$preset->id}/clone", [
            'name' => 'قالب مبيعات خاص أ',
        ])->assertCreated()
            ->assertJsonPath('data.is_system_preset', false)
            ->assertJsonPath('data.tenant_id', $tenantA->id);

        $templateAId = (int) $cloneRes->json('data.id');

        // Set as default
        $this->postJson("/api/invoice-templates/{$templateAId}/set-default")
            ->assertOk()
            ->assertJsonPath('data.is_default', true);

        // Create second template for Tenant A and make it default -> unsets first
        $secondRes = $this->postJson('/api/invoice-templates', [
            'document_type' => 'sales_invoice',
            'name' => 'قالب ثاني أ',
            'paper_size' => 'A5',
            'orientation' => 'portrait',
            'layout_key' => 'modern',
            'language_mode' => 'ar',
        ])->assertCreated();
        $secondId = (int) $secondRes->json('data.id');

        $this->postJson("/api/invoice-templates/{$secondId}/set-default")->assertOk();
        $this->assertFalse(InvoiceTemplate::find($templateAId)->is_default);
        $this->assertTrue(InvoiceTemplate::find($secondId)->is_default);

        // Tenant B cannot view, update, or delete Tenant A's templates
        Sanctum::actingAs($userB);
        $this->getJson("/api/invoice-templates/{$templateAId}")->assertNotFound();
        $this->patchJson("/api/invoice-templates/{$templateAId}", ['name' => 'Cross tenant'])->assertNotFound();
        $this->deleteJson("/api/invoice-templates/{$templateAId}")->assertNotFound();
    }

    public function test_zatca_tlv_encoding_contains_all_five_tags(): void
    {
        $service = app(ZatcaQrService::class);
        $b64 = $service->encodeTlv('متجر النخبة', '310123456700003', '2026-12-28T10:00:00Z', '115.00', '15.00');
        $raw = base64_decode($b64, true);

        $this->assertNotFalse($raw);

        $tags = [];
        $offset = 0;
        $len = strlen($raw);
        while ($offset < $len) {
            $tag = ord($raw[$offset]);
            $valueLen = ord($raw[$offset + 1]);
            $tags[$tag] = substr($raw, $offset + 2, $valueLen);
            $offset += 2 + $valueLen;
        }

        $this->assertSame('متجر النخبة', $tags[1]);
        $this->assertSame('310123456700003', $tags[2]);
        $this->assertSame('2026-12-28T10:00:00Z', $tags[3]);
        $this->assertSame('115.00', $tags[4]);
        $this->assertSame('15.00', $tags[5]);

        $svgUri = $service->qrSvgDataUri($b64, 96);
        $this->assertStringStartsWith('data:image/svg+xml;base64,', $svgUri);
    }

    public function test_custom_html_sanitizer_blocks_xss_and_remote_ssrf_images(): void
    {
        $sanitizer = app(CustomHtmlSanitizer::class);

        $maliciousHtml = '<div onclick="alert(1)"><script>alert(2)</script>'
            . '<iframe src="https://evil.test"></iframe>'
            . '<img src="https://evil.test/track.png" />'
            . '<a href="javascript:alert(3)">click</a>'
            . '<p>{{store.name}}</p>'
            . '{{#items}}<span>{{name}}</span>{{/items}}'
            . '</div>';

        $maliciousCss = '@import url("https://evil.test/x.css"); body { color: red; background: url(https://evil.test/bg.png); } </style><script>bad()</script>';

        $data = [
            'store' => ['name' => '<b>Safe Store</b>'],
            'items' => [['name' => 'صنف ١']],
        ];

        $html = $sanitizer->compile($maliciousHtml, $data);
        $css = $sanitizer->sanitizeCss($maliciousCss);

        $this->assertStringNotContainsString('<script', $html);
        $this->assertStringNotContainsString('<iframe', $html);
        $this->assertStringNotContainsString('onclick=', $html);
        $this->assertStringNotContainsString('javascript:', $html);
        $this->assertStringNotContainsString('evil.test', $html);
        $this->assertStringContainsString('&lt;b&gt;Safe Store&lt;/b&gt;', $html);
        $this->assertStringContainsString('صنف ١', $html);

        $this->assertStringNotContainsString('@import', $css);
        $this->assertStringNotContainsString('evil.test', $css);
        $this->assertStringNotContainsString('</style>', $css);
        $this->assertStringNotContainsString('<script', $css);
    }

    public function test_real_pdf_endpoints_stream_valid_pdf_binaries_and_public_token_works(): void
    {
        config(['printing.driver' => 'tcpdf']);
        $this->seed(InvoiceTemplatePresetSeeder::class);

        [$tenant, $user] = $this->createTenantWithManager('pdf-store');
        $invoice = $this->createInvoice($tenant, $user, 'INV-PDF-1001');

        $this->assertNotEmpty($invoice->public_token);

        Sanctum::actingAs($user);

        // 1. Authenticated Sales Invoice PDF
        $pdfRes = $this->get("/api/print/sales_invoice/{$invoice->id}/pdf?download=1");
        $pdfRes->assertOk();
        $pdfRes->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringContainsString('attachment', (string) $pdfRes->headers->get('Content-Disposition'));
        $this->assertStringStartsWith('%PDF-', $pdfRes->getContent());

        // Print count incremented
        $this->assertSame(1, (int) $invoice->fresh()->print_count);

        // 2. Thermal POS receipt PDF
        $posRes = $this->get("/api/print/pos_receipt/{$invoice->id}/pdf");
        $posRes->assertOk();
        $this->assertStringStartsWith('%PDF-', $posRes->getContent());
        $this->assertSame(2, (int) $invoice->fresh()->print_count);

        // 3. Report PDF
        $reportRes = $this->postJson('/api/print/report/pdf', [
            'document_type' => 'financial_report',
            'title' => 'تقرير المبيعات الشهري',
            'kpis' => [['label' => 'إجمالي المبيعات', 'value' => '1,150.00 ر.س']],
            'columns' => ['البند', 'القيمة'],
            'rows' => [['مبيعات نقدية', '1,150.00']],
        ]);
        $reportRes->assertOk();
        $this->assertStringStartsWith('%PDF-', $reportRes->getContent());

        // 4. Draft preview PDF
        $previewRes = $this->postJson('/api/invoice-templates/preview-pdf', [
            'document_type' => 'sales_invoice',
            'paper_size' => 'A4',
            'layout_key' => 'modern',
            'name' => 'Draft preview',
        ]);
        $previewRes->assertOk();
        $this->assertStringStartsWith('%PDF-', $previewRes->getContent());

        // 5. Public unauthenticated PDF endpoint (for WhatsApp links)
        $this->app['auth']->forgetGuards();
        $this->get('/api/public/invoices/' . Str::random(40) . '.pdf')->assertNotFound();

        $publicRes = $this->get("/api/public/invoices/{$invoice->public_token}.pdf");
        $publicRes->assertOk();
        $publicRes->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', $publicRes->getContent());
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\FeedbackAttachment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Feedback\FeedbackAttachmentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductFeedbackAttachmentsAndContextTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Minimal valid 1x1 PNG (works with or without GD installed).
     */
    private const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    private function asBearer(string $token): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders([
            'Authorization' => 'Bearer '.$token,
        ]);
    }

    private function createTenant(string $slug): Tenant
    {
        return Tenant::create([
            'name' => 'Store '.$slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'Owner '.$slug,
            'email' => $slug.'@example.com',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'is_demo' => false,
            'subscription_status' => 'active',
            'plan_id' => 1,
        ]);
    }

    private function createUser(Tenant $tenant, string $type = 'admin'): User
    {
        return User::create([
            'tenant_id' => $type === 'super_admin' ? null : $tenant->id,
            'name' => 'User '.$type,
            'email' => $type.'-'.uniqid().'@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => $type,
            'platform_role' => $type === 'super_admin' ? 'owner' : null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    public function test_upload_valid_png_serves_with_hardened_headers_and_enforces_access_control(): void
    {
        Storage::fake(FeedbackAttachmentService::DISK);

        $tenantA = $this->createTenant('att-alpha');
        $tenantB = $this->createTenant('att-beta');
        $userA = $this->createUser($tenantA);
        $userB = $this->createUser($tenantB);
        $superAdmin = $this->createUser($tenantA, 'super_admin');

        $tokenA = $userA->createToken('web')->plainTextToken;
        $tokenB = $userB->createToken('web')->plainTextToken;
        $tokenAdmin = $superAdmin->createToken('web')->plainTextToken;

        $pngFile = UploadedFile::fake()->createWithContent(
            'screen shot?.png',
            base64_decode(self::TINY_PNG_BASE64, true),
        );

        $res = $this->asBearer($tokenA)->post('/api/feedbacks', [
            'type' => 'bug',
            'severity' => 'major',
            'impact_area' => 'pos',
            'title' => 'Receipt crash with image',
            'description' => 'Screenshot attached.',
            'attachments' => [$pngFile],
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $feedbackId = (int) $res->json('id');
        $attachments = $res->json('attachments');
        $this->assertCount(1, $attachments);
        $attId = (int) $attachments[0]['id'];
        $this->assertArrayNotHasKey('path', $attachments[0]);
        $this->assertArrayNotHasKey('disk', $attachments[0]);
        $storedPath = (string) FeedbackAttachment::findOrFail($attId)->path;
        $this->assertStringStartsWith('feedback-attachments/', $storedPath);
        $this->assertStringEndsWith('.png', $storedPath);
        Storage::disk(FeedbackAttachmentService::DISK)->assertExists($storedPath);

        // Owner can download with hardened security headers.
        $dl = $this->asBearer($tokenA)
            ->get("/api/feedbacks/{$feedbackId}/attachments/{$attId}")
            ->assertStatus(200);
        $this->assertSame('nosniff', $dl->headers->get('X-Content-Type-Options'));
        $this->assertSame('sandbox', $dl->headers->get('Content-Security-Policy'));
        $this->assertStringContainsString('private', (string) $dl->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-store', (string) $dl->headers->get('Cache-Control'));

        // SuperAdmin can download.
        $this->asBearer($tokenAdmin)
            ->get("/api/feedbacks/{$feedbackId}/attachments/{$attId}")
            ->assertStatus(200);

        // Another tenant receives 404.
        $this->asBearer($tokenB)
            ->get("/api/feedbacks/{$feedbackId}/attachments/{$attId}")
            ->assertStatus(404);
    }

    public function test_rejects_svg_disguised_images_and_too_many_attachments(): void
    {
        Storage::fake(FeedbackAttachmentService::DISK);

        $tenant = $this->createTenant('att-reject');
        $user = $this->createUser($tenant);
        $token = $user->createToken('web')->plainTextToken;

        // Disguised SVG payload named evil.png
        $evilSvg = UploadedFile::fake()->createWithContent(
            'evil.png',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        );

        $this->asBearer($token)->post('/api/feedbacks', [
            'type' => 'bug',
            'title' => 'SVG attack',
            'description' => 'Should be rejected.',
            'attachments' => [$evilSvg],
        ], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJson(['code' => 'INVALID_ATTACHMENT']);

        // Native .svg extension
        $rawSvg = UploadedFile::fake()->createWithContent(
            'logo.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
        );
        $this->asBearer($token)->post('/api/feedbacks', [
            'type' => 'bug',
            'title' => 'Raw SVG',
            'description' => 'Should be rejected.',
            'attachments' => [$rawSvg],
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // More than 3 files rejected
        $png = fn (string $name) => UploadedFile::fake()->createWithContent(
            $name,
            base64_decode(self::TINY_PNG_BASE64, true),
        );
        $this->asBearer($token)->post('/api/feedbacks', [
            'type' => 'bug',
            'title' => 'Too many files',
            'description' => 'Four images.',
            'attachments' => [$png('1.png'), $png('2.png'), $png('3.png'), $png('4.png')],
        ], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_context_json_allowlist_strips_query_redacts_secrets_and_caps_size(): void
    {
        $tenant = $this->createTenant('ctx-tenant');
        $user = $this->createUser($tenant);
        $token = $user->createToken('web')->plainTextToken;

        $res = $this->asBearer($token)->postJson('/api/feedbacks', [
            'type' => 'improvement',
            'title' => 'Sanitize context test',
            'description' => 'Check strict allowlist.',
            'context_json' => [
                'source_path' => '/admin/sales?token=secret123#section',
                'browser' => 'Chrome 130 Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.sig',
                'viewport' => '1440x900',
                'locale' => 'ar-EG',
                'app_version' => '1.2.3',
                'injected_key' => 'MUST_BE_DROPPED',
                'api_key' => 'sk-1234567890abcdef',
            ],
        ])->assertStatus(201);

        $ctx = $res->json('context_json');
        $this->assertSame('/admin/sales', $ctx['source_path']);
        $this->assertStringNotContainsString('secret123', json_encode($ctx));
        $this->assertStringNotContainsString('eyJhbGci', json_encode($ctx));
        $this->assertStringContainsString('[REDACTED]', $ctx['browser']);
        $this->assertArrayNotHasKey('injected_key', $ctx);
        $this->assertArrayNotHasKey('api_key', $ctx);

        // Oversized context_json (>4KB) is rejected.
        $this->asBearer($token)->postJson('/api/feedbacks', [
            'type' => 'bug',
            'title' => 'Huge context',
            'description' => 'Oversized payload.',
            'context_json' => json_encode(['browser' => str_repeat('a', 9000)]),
        ])->assertStatus(422)
            ->assertJson(['code' => 'INVALID_CONTEXT_JSON']);
    }
}

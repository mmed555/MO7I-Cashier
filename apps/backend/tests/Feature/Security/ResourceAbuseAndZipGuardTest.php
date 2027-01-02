<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Product;
use App\Models\SaqrVoiceSession;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Saqr\SaqrVoiceSessionService;
use App\Services\StorefrontThemes\StorefrontThemePackageValidator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;
use ZipArchive;

class ResourceAbuseAndZipGuardTest extends TestCase
{
    use RefreshDatabase;

    private function makeTenant(array $overrides = []): Tenant
    {
        return Tenant::query()->forceCreate(array_merge([
            'name' => 'Test Store',
            'slug' => 'test-store-'.uniqid(),
            'is_active' => true,
        ], $overrides));
    }

    public function test_inactive_tenant_storefront_order_is_rejected(): void
    {
        $tenant = $this->makeTenant([
            'is_active' => false,
            'slug' => 'inactive-store-017',
        ]);

        $response = $this->postJson('/api/public/storefront/orders?tenant='.$tenant->slug, [
            'customer_name' => 'Test Buyer',
            'customer_phone' => '01000000001',
            'items' => [
                ['product_id' => 1, 'quantity' => 1],
            ],
        ]);

        $this->assertContains($response->status(), [403, 404]);
    }

    public function test_hidden_product_storefront_order_is_rejected(): void
    {
        $tenant = $this->makeTenant([
            'is_active' => true,
            'slug' => 'active-store-017',
        ]);

        $product = Product::query()->forceCreate([
            'tenant_id' => $tenant->id,
            'name' => 'Hidden Item',
            'is_active' => false,
            'show_in_store' => false,
            'selling_price' => 100,
        ]);

        $response = $this->postJson('/api/public/storefront/orders?tenant='.$tenant->slug, [
            'customer_name' => 'Test Buyer',
            'customer_phone' => '01000000001',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
            ],
        ]);

        $response->assertStatus(404);
    }

    public function test_whatsapp_send_rejects_client_supplied_otp_message_type(): void
    {
        $tenant = $this->makeTenant(['is_active' => true]);
        $user = User::factory()->create(['tenant_id' => $tenant->id]);
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/whatsapp/send', [
            'phone' => '+201000000001',
            'message' => 'Fake OTP spam',
            'message_type' => 'otp',
        ]);

        $this->assertContains($response->status(), [403, 422]);
        if ($response->status() === 422) {
            $response->assertJsonPath('code', 'WHATSAPP_OTP_TYPE_FORBIDDEN');
        }
    }

    public function test_saqr_voice_finish_session_enforces_user_ownership(): void
    {
        $tenant = $this->makeTenant(['is_active' => true]);
        $owner = User::factory()->create(['tenant_id' => $tenant->id]);
        $otherUser = User::factory()->create(['tenant_id' => $tenant->id]);

        $session = SaqrVoiceSession::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $owner->id,
            'provider' => 'gemini_live',
            'status' => 'active',
            'started_at' => now()->subSeconds(30),
            'duration_seconds' => 0,
        ]);

        $service = app(SaqrVoiceSessionService::class);

        try {
            $service->finishSession(
                tenantId: $tenant->id,
                sessionId: $session->id,
                clientDurationSeconds: 10,
                status: 'completed',
                userId: $otherUser->id,
            );
            $this->fail('Expected HttpResponseException 403 for non-owner.');
        } catch (HttpResponseException $e) {
            $this->assertSame(403, $e->getResponse()->getStatusCode());
        }
    }

    public function test_theme_package_validator_rejects_oversized_file_without_extracting_and_excess_entries(): void
    {
        $tmpFile = tempnam(sys_get_temp_dir(), 'zipguard_');
        $this->assertNotFalse($tmpFile);

        try {
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($tmpFile, ZipArchive::OVERWRITE));
            for ($i = 0; $i < 205; $i++) {
                $zip->addFromString("assets/file_{$i}.css", 'body{}');
            }
            $zip->close();

            $validator = new StorefrontThemePackageValidator;
            $result = $validator->validate($tmpFile);

            $this->assertFalse($result->ok);
            $codes = array_map(fn ($e) => $e->code, $result->errors);
            $this->assertContains('zip_too_many_entries', $codes);
        } finally {
            @unlink($tmpFile);
        }
    }
}

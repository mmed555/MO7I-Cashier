<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ImageSearchLog;
use App\Models\SharedProductMedia;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\User;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductImageSearchTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private User $admin;

    private User $superAdmin;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        Cache::flush();

        $this->seed(SubscriptionPlanSeeder::class);

        $starterPlan = SubscriptionPlan::where('slug', 'starter')->firstOrFail();

        $this->tenant = Tenant::create([
            'name' => 'سوبر ماركت النور',
            'domain' => 'alnoor.mo7i.test',
            'slug' => 'alnoor',
            'owner_name' => 'Noor Owner',
            'email' => 'owner@alnoor.test',
            'phone' => '0500000001',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => $starterPlan->id,
            'subscription_plan' => 'starter',
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->admin = User::create([
            'name' => 'Store Admin',
            'email' => 'admin@alnoor.test',
            'password' => bcrypt('password123'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->superAdmin = User::create([
            'name' => 'Platform Owner',
            'email' => 'super@mo7i.test',
            'password' => bcrypt('password123'),
            'tenant_id' => null,
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'is_active' => true,
        ]);
    }

    public function test_waterfall_searches_shared_library_open_food_facts_and_cached_serper(): void
    {
        // Seed 1 Arabic item in shared library (normalized أ -> ا, ة -> ه)
        SharedProductMedia::create([
            'barcode' => '6281007001111',
            'normalized_name' => 'مكرونه الملكه كيس',
            'title' => 'مكرونة الملكة كيس',
            'unit_name' => 'كيس',
            'image_url' => '/api/media/tenants/99/products/shared-pasta.png',
            'thumbnail_url' => '/api/media/tenants/99/products/shared-pasta_thumb.png',
            'width' => 600,
            'height' => 600,
            'source' => 'shared_catalog',
            'source_hash' => hash('sha256', 'shared-pasta'),
            'usage_count' => 4,
            'last_used_at' => now(),
        ]);

        SystemSetting::updateOrCreate(
            ['setting_key' => 'serper_api_key'],
            [
                'setting_value' => Crypt::encryptString('serper-platform-secret'),
                'group' => 'media_search',
                'is_secret' => true,
            ],
        );

        Http::fake([
            'world.openfoodfacts.org/*' => Http::response([
                'products' => [[
                    'product_name_ar' => 'مكرونة سباغيتي',
                    'image_front_url' => 'https://images.openfoodfacts.org/pasta.jpg',
                    'image_front_small_url' => 'https://images.openfoodfacts.org/pasta_sm.jpg',
                ]],
            ], 200),
            'google.serper.dev/images' => Http::response([
                'images' => [
                    [
                        'title' => 'مكرونة الملكة عبوة عالية الدقة',
                        'imageUrl' => 'https://cdn.example.test/pasta-hd.jpg',
                        'thumbnailUrl' => 'https://cdn.example.test/pasta-hd-thumb.jpg',
                        'imageWidth' => 900,
                        'imageHeight' => 900,
                        'domain' => 'example.test',
                    ],
                    [
                        'title' => 'مكرونة دقة منخفضة',
                        'imageUrl' => 'https://cdn.example.test/pasta-tiny.jpg',
                        'thumbnailUrl' => 'https://cdn.example.test/pasta-tiny.jpg',
                        'imageWidth' => 150,
                        'imageHeight' => 150,
                        'domain' => 'example.test',
                    ],
                ],
            ], 200),
        ]);

        // First search: hits shared_library, open_food_facts, and serper (uncached -> consumes 1 platform credit)
        $res1 = $this->actingAs($this->admin)->getJson('/api/media/search?q=مكرونة+الملكة&packshot=1');
        $res1->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.quota.key_source', 'platform')
            ->assertJsonPath('data.quota.used', 1)
            ->assertJsonPath('data.quota.limit', 30)
            ->assertJsonPath('data.quota.remaining', 29);

        $sources = $res1->json('data.sources_used');
        $this->assertContains('shared_library', $sources);
        $this->assertContains('open_food_facts', $sources);
        $this->assertContains('serper', $sources);

        $results = $res1->json('data.results');
        $lowResItem = collect($results)->firstWhere('url', 'https://cdn.example.test/pasta-tiny.jpg');
        $this->assertNotNull($lowResItem);
        $this->assertTrue($lowResItem['is_low_res']);
        // Low-res items should sort after full-res items
        $this->assertSame('https://cdn.example.test/pasta-tiny.jpg', end($results)['url']);

        // Second identical search: Serper comes from 24h cache -> quota stays at 1!
        $res2 = $this->actingAs($this->admin)->getJson('/api/media/search?q=مكرونة+الملكة&packshot=1');
        $res2->assertOk()
            ->assertJsonPath('data.quota.used', 1)
            ->assertJsonPath('data.quota.remaining', 29);

        Http::assertSent(fn ($request) => str_contains($request->url(), 'google.serper.dev/images'));
        $serperHits = collect(Http::recorded())
            ->filter(fn (array $pair) => str_contains($pair[0]->url(), 'google.serper.dev/images'))
            ->count();
        $this->assertSame(1, $serperHits);
    }

    public function test_shared_library_with_at_least_six_results_skips_serper_unless_forced(): void
    {
        for ($i = 1; $i <= 6; $i++) {
            SharedProductMedia::create([
                'normalized_name' => 'بيبسي علبة',
                'title' => "بيبسي علبة {$i}",
                'unit_name' => 'علبة',
                'image_url' => "/api/media/tenants/5/products/pepsi-{$i}.png",
                'thumbnail_url' => "/api/media/tenants/5/products/pepsi-{$i}.png",
                'width' => 500,
                'height' => 500,
                'source' => 'shared_catalog',
                'source_hash' => hash('sha256', "pepsi-{$i}"),
                'usage_count' => $i,
                'last_used_at' => now(),
            ]);
        }

        SystemSetting::updateOrCreate(
            ['setting_key' => 'serper_api_key'],
            ['setting_value' => Crypt::encryptString('serper-platform-secret'), 'group' => 'media_search', 'is_secret' => true],
        );

        Http::fake([
            'world.openfoodfacts.org/*' => Http::response(['products' => []], 200),
            'google.serper.dev/images' => Http::response([
                'images' => [[
                    'title' => 'Pepsi Web',
                    'imageUrl' => 'https://cdn.example.test/pepsi-web.jpg',
                    'imageWidth' => 800,
                    'imageHeight' => 800,
                ]],
            ], 200),
        ]);

        // Without force_web: Serper is skipped
        $res = $this->actingAs($this->admin)->getJson('/api/media/search?q=بيبسي&unit=علبة');
        $res->assertOk()
            ->assertJsonPath('data.quota.used', 0);
        $this->assertNotContains('serper', $res->json('data.sources_used'));

        // With force_web=1: Serper runs
        $resForce = $this->actingAs($this->admin)->getJson('/api/media/search?q=بيبسي&unit=علبة&force_web=1');
        $resForce->assertOk()
            ->assertJsonPath('data.quota.used', 1);
        $this->assertContains('serper', $resForce->json('data.sources_used'));
    }

    public function test_plan_quota_blocks_uncached_platform_serper_while_byok_bypasses_quota(): void
    {
        // Restrict tenant quota to 1 via TenantOverride
        TenantOverride::create([
            'tenant_id' => $this->tenant->id,
            'key' => 'image_search_monthly_requests',
            'value' => '1',
            'reason' => 'Test quota limit',
        ]);

        SystemSetting::updateOrCreate(
            ['setting_key' => 'serper_api_key'],
            ['setting_value' => Crypt::encryptString('serper-platform-key'), 'group' => 'media_search', 'is_secret' => true],
        );

        Http::fake([
            'world.openfoodfacts.org/*' => Http::response(['products' => []], 200),
            'google.serper.dev/images' => Http::response([
                'images' => [[
                    'title' => 'Product Image',
                    'imageUrl' => 'https://cdn.example.test/item.jpg',
                    'imageWidth' => 600,
                    'imageHeight' => 600,
                ]],
            ], 200),
        ]);

        // Request 1 uses the single quota slot
        $this->actingAs($this->admin)
            ->getJson('/api/media/search?q=شاي+ليبتون')
            ->assertOk()
            ->assertJsonPath('data.quota.limit_reached', true)
            ->assertJsonPath('data.quota.remaining', 0);

        // Request 2 (new query) is blocked from hitting platform Serper
        $blocked = $this->actingAs($this->admin)
            ->getJson('/api/media/search?q=قهوة+نسكافيه')
            ->assertOk()
            ->assertJsonPath('data.web_search_skipped_reason', 'QUOTA_EXCEEDED')
            ->assertJsonPath('data.quota.limit_reached', true);
        $this->assertNotContains('serper', $blocked->json('data.sources_used'));

        // Tenant saves their own BYOK Serper key via StoreSettingsController
        $saveRes = $this->actingAs($this->admin)->patchJson('/api/store/settings', [
            'currency' => 'SAR',
            'serper_api_key' => 'my-store-serper-secret-9876',
        ]);
        $saveRes->assertOk()
            ->assertJsonPath('data.media_search.serper_api_key_configured', true)
            ->assertJsonPath('data.media_search.serper_api_key', '••••9876');

        // Confirm encrypted in DB
        $this->tenant->refresh();
        $this->assertArrayHasKey('serper_api_key_encrypted', $this->tenant->media_search_settings);
        $this->assertSame(
            'my-store-serper-secret-9876',
            Crypt::decryptString($this->tenant->media_search_settings['serper_api_key_encrypted']),
        );

        // Now uncached search succeeds using tenant key and ignores platform quota
        $byokRes = $this->actingAs($this->admin)
            ->getJson('/api/media/search?q=قهوة+نسكافيه')
            ->assertOk()
            ->assertJsonPath('data.quota.key_source', 'tenant')
            ->assertJsonPath('data.quota.limit_reached', false)
            ->assertJsonPath('data.web_search_skipped_reason', null);
        $this->assertContains('serper', $byokRes->json('data.sources_used'));

        // Clearing BYOK key restores platform quota tracking
        $this->actingAs($this->admin)->patchJson('/api/store/settings', [
            'currency' => 'SAR',
            'clear_serper_key' => true,
        ])->assertOk()->assertJsonPath('data.media_search.serper_api_key_configured', false);
    }

    public function test_super_admin_system_settings_encrypts_and_masks_platform_serper_key(): void
    {
        $res = $this->actingAs($this->superAdmin)->postJson('/api/settings', [
            'group' => 'media_search',
            'settings' => [
                'serper_api_key' => 'platform-serper-key-abcd',
            ],
        ]);

        $res->assertOk()
            ->assertJsonPath('settings.serper_api_key', '••••abcd');

        $this->actingAs($this->superAdmin)
            ->getJson('/api/settings?group=media_search')
            ->assertOk()
            ->assertJsonPath('serper_api_key', '••••abcd');

        $this->assertSame(
            'platform-serper-key-abcd',
            SystemSetting::getDecrypted('serper_api_key'),
        );
    }

    public function test_import_from_url_enforces_ssrf_mime_and_indexes_into_shared_catalog(): void
    {
        // 1. SSRF checks: loopback, cloud metadata, and local file scheme rejected with 422
        $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => 'http://127.0.0.1/internal.png',
        ])->assertStatus(422)->assertJsonPath('code', 'MEDIA_IMPORT_REJECTED');

        $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => 'http://169.254.169.254/latest/meta-data',
        ])->assertStatus(422)->assertJsonPath('code', 'MEDIA_IMPORT_REJECTED');

        $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => 'file:///etc/passwd',
        ])->assertStatus(422);

        // 2. Non-image HTML payload rejected with 422
        Http::fake([
            'cdn.example.test/not-an-image' => Http::response('<html><body>Nope</body></html>', 200, [
                'Content-Type' => 'text/html',
            ]),
            'cdn.example.test/valid-juice.png' => Http::response($this->makeValidPngBytes(), 200, [
                'Content-Type' => 'image/png',
            ]),
        ]);

        $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => 'https://cdn.example.test/not-an-image',
        ])->assertStatus(422)->assertJsonPath('code', 'UNSUPPORTED_MEDIA_TYPE');

        // 3. Valid remote image saved into tenant directory & recorded in shared_product_media
        $importRes = $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => 'https://cdn.example.test/valid-juice.png',
            'folder' => 'products',
            'product_name' => 'عصير المراعي برتقال',
            'unit_name' => 'كرتونة',
            'barcode' => '6281007009999',
            'source' => 'serper',
        ]);

        $importRes->assertStatus(201)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.mime_type', 'image/png');
        $this->assertGreaterThanOrEqual(1, (int) $importRes->json('data.width'));
        $this->assertGreaterThanOrEqual(1, (int) $importRes->json('data.height'));

        $storedUrl = (string) $importRes->json('data.url');
        $storedPath = (string) $importRes->json('data.path');
        $this->assertStringStartsWith("/api/media/tenants/{$this->tenant->id}/products/", $storedUrl);
        Storage::disk('public')->assertExists($storedPath);

        $this->assertDatabaseHas('shared_product_media', [
            'barcode' => '6281007009999',
            'title' => 'عصير المراعي برتقال',
            'unit_name' => 'كرتونة',
            'image_url' => $storedUrl,
            'usage_count' => 1,
        ]);

        // 4. Local shared image import copies safely into requesting tenant's folder & bumps usage_count
        $copyRes = $this->actingAs($this->admin)->postJson('/api/media/import-from-url', [
            'url' => $storedUrl,
            'folder' => 'products',
            'product_name' => 'عصير المراعي برتقال',
            'unit_name' => 'كرتونة',
            'barcode' => '6281007009999',
            'source' => 'shared_library',
        ]);
        $copyRes->assertStatus(201);
        $this->assertNotSame($storedUrl, $copyRes->json('data.url'));
    }

    private function makeValidPngBytes(): string
    {
        if (function_exists('imagecreatetruecolor')) {
            $img = imagecreatetruecolor(4, 4);
            ob_start();
            imagepng($img);
            $bytes = ob_get_clean();
            imagedestroy($img);
            if (is_string($bytes) && $bytes !== '') {
                return $bytes;
            }
        }

        // Minimal 1x1 transparent PNG fallback
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        ) ?: '';
    }
}

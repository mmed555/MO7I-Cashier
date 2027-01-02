<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Http\Controllers\Api\SuperAdmin\SaqrSettingsTestController;
use App\Models\PushSubscription;
use App\Models\SystemSetting;
use App\Services\Nova\NovaProviderConfig;
use App\Services\Nova\NovaTenantSettingsService;
use App\Services\Nova\OpenAiCompatibleClient;
use App\Services\Printing\DocumentDataBuilder;
use App\Services\WebPushService;
use App\Services\WhatsApp\Providers\WasenderProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use ReflectionMethod;
use RuntimeException;
use Tests\TestCase;

final class SsrfAndStorageScopeTest extends TestCase
{
    use RefreshDatabase;
    public function test_nova_tenant_settings_rejects_http_and_loopback_base_url(): void
    {
        $service = new NovaTenantSettingsService();

        $this->expectException(RuntimeException::class);
        $service->mergeUpdate(null, ['base_url' => 'http://127.0.0.1:8080/v1']);
    }

    public function test_openai_compatible_client_rejects_private_ip_base_url(): void
    {
        Http::fake();
        $client = new OpenAiCompatibleClient();
        $config = new NovaProviderConfig(
            baseUrl: 'https://127.0.0.1/v1',
            model: 'gpt-4o-mini',
            apiKey: 'sk-test-123',
            source: 'tenant',
        );

        $this->expectException(RuntimeException::class);
        $client->chatCompletion($config, [['role' => 'user', 'content' => 'hi']]);
    }

    public function test_webpush_rejects_non_allowlisted_host(): void
    {
        Http::fake();
        config()->set('services.webpush.public_key', base64_encode(str_repeat('a', 65)));
        config()->set('services.webpush.private_key', base64_encode(str_repeat('b', 32)));

        $service = new WebPushService();
        $sub = new PushSubscription([
            'endpoint' => 'https://attacker.example.com/push',
            'p256dh' => '',
            'auth' => '',
            'is_active' => true,
        ]);

        $res = $service->sendToSubscription($sub, ['title' => 'test']);
        $this->assertFalse($res['ok']);
        $this->assertSame('endpoint_host_not_allowed', $res['error']);
        Http::assertNothingSent();
    }

    public function test_document_data_builder_blocks_cross_tenant_and_unscoped_paths(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('tenants/2/logo.png', 'secret-other-tenant-bytes');
        Storage::disk('public')->put('tenants/1/logo.png', 'own-tenant-bytes');
        Storage::disk('public')->put('misc/secret.png', 'unscoped-bytes');

        $builder = app(DocumentDataBuilder::class);
        $method = new ReflectionMethod($builder, 'localImageToDataUri');
        $method->setAccessible(true);

        $this->assertSame('', $method->invoke($builder, 'tenants/2/logo.png', 1));
        $this->assertSame('', $method->invoke($builder, 'misc/secret.png', 1));
        $this->assertStringStartsWith('data:image/png;base64,', $method->invoke($builder, 'tenants/1/logo.png', 1));
    }

    public function test_wasender_test_credentials_refuses_stored_pat_with_custom_base_url(): void
    {
        Http::fake();
        $config = $this->createMock(\App\Services\WhatsApp\WhatsAppConfigService::class);
        $config->method('wasenderBaseUrl')->willReturn('https://www.wasenderapi.com');
        $config->method('wasenderPersonalAccessToken')->willReturn('secret-platform-pat');

        $provider = new WasenderProvider($config);
        $res = $provider->testCredentials(null, null, 'https://evil.example.com');

        $this->assertFalse($res['success']);
        $this->assertSame(422, $res['status']);
        Http::assertNothingSent();
    }

    public function test_saqr_test_text_refuses_stored_key_with_custom_base_url(): void
    {
        Http::fake();
        SystemSetting::updateOrCreate(['setting_key' => 'nova_base_url'], ['setting_value' => 'https://api.openai.com/v1']);
        SystemSetting::updateOrCreate(['setting_key' => 'nova_model'], ['setting_value' => 'gpt-4o-mini']);
        SystemSetting::updateOrCreate(['setting_key' => 'nova_api_key'], ['setting_value' => \Illuminate\Support\Facades\Crypt::encryptString('sk-platform-secret'), 'is_secret' => true]);

        $controller = app(SaqrSettingsTestController::class);
        $request = Request::create('/api/super-admin/saqr/test-text', 'POST', [
            'base_url' => 'https://attacker.example.com/v1',
            'api_key' => '',
        ]);

        $response = $controller->testText($request);
        $this->assertSame(422, $response->getStatusCode());
        Http::assertNothingSent();
    }
}

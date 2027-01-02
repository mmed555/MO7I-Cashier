<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\CustomerFeedback;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FeedbackExposureTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_feedbacks_does_not_expose_tenant_secrets_slugs_or_user_emails(): void
    {
        $tenant = Tenant::create([
            'name' => 'Victim Store',
            'slug' => 'secret-tenant-slug',
            'subdomain' => 'secret-tenant-sub',
            'nova_settings' => [
                'api_key_encrypted' => 'enc_super_secret_key',
                'base_url' => 'https://internal.nova.test',
            ],
            'whatsapp_settings' => [
                'token' => 'wa_secret_token',
            ],
            'stripe_customer_id' => 'cus_victim_999',
            'stripe_subscription_id' => 'sub_victim_999',
            'paymob_order_id' => 'paymob_victim_999',
        ]);

        $owner = User::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => 'Store Owner',
            'email' => 'ceo@victim-tenant.test',
        ]);

        $feedback = CustomerFeedback::create([
            'tenant_id' => $tenant->id,
            'user_id' => $owner->id,
            'type' => 'suggestion',
            'title' => 'Add dark mode',
            'description' => 'Would love a dark mode option.',
            'status' => 'pending',
            'votes_count' => 1,
        ]);

        // ADR-0035: private merchant feedback routes require authentication (fail-closed 401).
        $this->getJson('/api/feedbacks')->assertStatus(401);
        $this->getJson("/api/feedbacks/{$feedback->id}")->assertStatus(401);

        // Authenticated merchant reads must still never leak tenant secrets, slugs, or emails.
        $token = $owner->createToken('web')->plainTextToken;
        $indexResponse = $this->withToken($token)->getJson('/api/feedbacks');
        $indexResponse->assertOk();
        $indexRaw = $indexResponse->getContent();

        $secrets = [
            'secret-tenant-slug',
            'secret-tenant-sub',
            'enc_super_secret_key',
            'internal.nova.test',
            'wa_secret_token',
            'cus_victim_999',
            'sub_victim_999',
            'paymob_victim_999',
            'ceo@victim-tenant.test',
        ];

        foreach ($secrets as $secret) {
            $this->assertStringNotContainsString($secret, $indexRaw);
        }

        $showResponse = $this->withToken($token)->getJson("/api/feedbacks/{$feedback->id}");
        $showResponse->assertOk();
        $showRaw = $showResponse->getContent();

        foreach ($secrets as $secret) {
            $this->assertStringNotContainsString($secret, $showRaw);
        }

        // Unauthenticated public board returns 404 for private feedback and zero PII/secrets for public feedback.
        $this->getJson("/api/public/feedbacks/{$feedback->id}")->assertStatus(404);

        $feedback->update(['visibility' => 'public', 'status' => 'triaged']);
        $publicIndexRaw = $this->getJson('/api/public/feedbacks')->assertOk()->getContent();
        $publicShowRaw = $this->getJson("/api/public/feedbacks/{$feedback->id}")->assertOk()->getContent();

        foreach ($secrets as $secret) {
            $this->assertStringNotContainsString($secret, $publicIndexRaw);
            $this->assertStringNotContainsString($secret, $publicShowRaw);
        }

        $serializedTenant = $tenant->fresh()->toArray();
        $this->assertArrayNotHasKey('nova_settings', $serializedTenant);
        $this->assertArrayNotHasKey('whatsapp_settings', $serializedTenant);
        $this->assertArrayNotHasKey('stripe_customer_id', $serializedTenant);
        $this->assertArrayNotHasKey('stripe_subscription_id', $serializedTenant);
        $this->assertArrayNotHasKey('paymob_order_id', $serializedTenant);
    }
}

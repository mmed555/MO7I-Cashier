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
        $tenant = Tenant::factory()->create([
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

        $indexResponse = $this->getJson('/api/feedbacks');
        $indexResponse->assertOk();
        $indexRaw = $indexResponse->getContent();

        foreach ([
            'secret-tenant-slug',
            'secret-tenant-sub',
            'enc_super_secret_key',
            'internal.nova.test',
            'wa_secret_token',
            'cus_victim_999',
            'sub_victim_999',
            'paymob_victim_999',
            'ceo@victim-tenant.test',
        ] as $secret) {
            $this->assertStringNotContainsString($secret, $indexRaw);
        }

        $showResponse = $this->getJson("/api/feedbacks/{$feedback->id}");
        $showResponse->assertOk();
        $showRaw = $showResponse->getContent();

        foreach ([
            'secret-tenant-slug',
            'enc_super_secret_key',
            'cus_victim_999',
            'paymob_victim_999',
            'ceo@victim-tenant.test',
        ] as $secret) {
            $this->assertStringNotContainsString($secret, $showRaw);
        }

        $serializedTenant = $tenant->fresh()->toArray();
        $this->assertArrayNotHasKey('nova_settings', $serializedTenant);
        $this->assertArrayNotHasKey('whatsapp_settings', $serializedTenant);
        $this->assertArrayNotHasKey('stripe_customer_id', $serializedTenant);
        $this->assertArrayNotHasKey('stripe_subscription_id', $serializedTenant);
        $this->assertArrayNotHasKey('paymob_order_id', $serializedTenant);
    }
}

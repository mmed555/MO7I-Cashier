<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\PushSubscription;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class PushSubscriptionIsolationTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $userA;
    private User $userB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenantA = Tenant::create([
            'name' => 'Push Store A',
            'slug' => 'push-store-a',
            'is_active' => true,
        ]);

        $this->tenantB = Tenant::create([
            'name' => 'Push Store B',
            'slug' => 'push-store-b',
            'is_active' => true,
        ]);

        $this->userA = User::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'User A',
            'email' => 'push-user-a@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        $this->userB = User::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'User B',
            'email' => 'push-user-b@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'owner',
            'is_active' => true,
        ]);
    }

    public function test_same_endpoint_from_tenant_a_does_not_hijack_tenant_b_subscription(): void
    {
        $sharedEndpoint = 'https://fcm.googleapis.com/fcm/send/shared-pos-device-token-123';
        $hash = hash('sha256', $sharedEndpoint);

        // Tenant B subscribes first
        app()->instance('current_tenant_id', $this->tenantB->id);
        Sanctum::actingAs($this->userB);

        $this->postJson('/api/notifications/push-subscriptions', [
            'endpoint' => $sharedEndpoint,
            'keys' => [
                'p256dh' => 'tenant-b-p256dh-key',
                'auth' => 'tenant-b-auth-key',
            ],
            'device_label' => 'Store B Terminal',
        ])->assertCreated();

        $subB = PushSubscription::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantB->id)
            ->where('user_id', $this->userB->id)
            ->where('endpoint_hash', $hash)
            ->firstOrFail();

        // Tenant A registers the exact same push endpoint
        app()->instance('current_tenant_id', $this->tenantA->id);
        Sanctum::actingAs($this->userA);

        $this->postJson('/api/notifications/push-subscriptions', [
            'endpoint' => $sharedEndpoint,
            'keys' => [
                'p256dh' => 'tenant-a-p256dh-key',
                'auth' => 'tenant-a-auth-key',
            ],
            'device_label' => 'Store A Terminal',
        ])->assertCreated();

        // Tenant B's subscription record must remain completely unchanged
        $subB->refresh();
        $this->assertSame($this->tenantB->id, (int) $subB->tenant_id);
        $this->assertSame($this->userB->id, (int) $subB->user_id);
        $this->assertSame('tenant-b-p256dh-key', $subB->p256dh);
        $this->assertSame('tenant-b-auth-key', $subB->auth);
        $this->assertSame('Store B Terminal', $subB->device_label);
        $this->assertTrue($subB->is_active);

        // Tenant A gets its own separate subscription row
        $subA = PushSubscription::withoutGlobalScopes()
            ->where('tenant_id', $this->tenantA->id)
            ->where('user_id', $this->userA->id)
            ->where('endpoint_hash', $hash)
            ->firstOrFail();

        $this->assertNotSame($subB->id, $subA->id);
        $this->assertSame('tenant-a-p256dh-key', $subA->p256dh);
        $this->assertSame(2, PushSubscription::withoutGlobalScopes()->where('endpoint_hash', $hash)->count());
    }

    public function test_same_endpoint_from_second_user_in_same_tenant_does_not_overwrite_first_user(): void
    {
        $secondUserA = User::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'Second User A',
            'email' => 'push-user-a2@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        $sharedEndpoint = 'https://fcm.googleapis.com/fcm/send/shared-shift-device-456';
        $hash = hash('sha256', $sharedEndpoint);

        app()->instance('current_tenant_id', $this->tenantA->id);

        Sanctum::actingAs($this->userA);
        $this->postJson('/api/notifications/push-subscriptions', [
            'endpoint' => $sharedEndpoint,
            'keys' => [
                'p256dh' => 'user-a1-p256dh',
                'auth' => 'user-a1-auth',
            ],
        ])->assertCreated();

        Sanctum::actingAs($secondUserA);
        $this->postJson('/api/notifications/push-subscriptions', [
            'endpoint' => $sharedEndpoint,
            'keys' => [
                'p256dh' => 'user-a2-p256dh',
                'auth' => 'user-a2-auth',
            ],
        ])->assertCreated();

        $rows = PushSubscription::withoutGlobalScopes()->where('endpoint_hash', $hash)->get();
        $this->assertCount(2, $rows);
        $this->assertSame('user-a1-p256dh', $rows->firstWhere('user_id', $this->userA->id)?->p256dh);
        $this->assertSame('user-a2-p256dh', $rows->firstWhere('user_id', $secondUserA->id)?->p256dh);
    }

    public function test_push_subscription_model_is_scoped_by_belongs_to_tenant(): void
    {
        PushSubscription::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenantA->id,
            'user_id' => $this->userA->id,
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/a-only',
            'endpoint_hash' => hash('sha256', 'https://fcm.googleapis.com/fcm/send/a-only'),
            'p256dh' => 'k1',
            'auth' => 'a1',
            'is_active' => true,
        ]);

        PushSubscription::withoutGlobalScopes()->create([
            'tenant_id' => $this->tenantB->id,
            'user_id' => $this->userB->id,
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/b-only',
            'endpoint_hash' => hash('sha256', 'https://fcm.googleapis.com/fcm/send/b-only'),
            'p256dh' => 'k2',
            'auth' => 'a2',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenantA->id);

        $visible = PushSubscription::query()->get();
        $this->assertCount(1, $visible);
        $this->assertSame($this->tenantA->id, (int) $visible->first()->tenant_id);
    }
}

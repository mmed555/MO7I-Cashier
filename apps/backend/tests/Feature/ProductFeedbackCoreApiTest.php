<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\FeedbackEffort;
use App\Enums\FeedbackSeverity;
use App\Enums\FeedbackStatus;
use App\Enums\FeedbackType;
use App\Models\AppNotification;
use App\Models\CustomerFeedback;
use App\Models\FeedbackAttachment;
use App\Models\FeedbackUpdate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Feedback\FeedbackPriorityCalculator;
use App\Services\Feedback\FeedbackTransitionException;
use App\Services\Feedback\FeedbackTransitionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ProductFeedbackCoreApiTest extends TestCase
{
    use RefreshDatabase;

    private function asBearer(string $token, array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders(array_merge([
            'Authorization' => 'Bearer '.$token,
        ], $headers));
    }

    private function asGuest(array $headers = []): self
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('current_tenant');
        $this->app->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null, 'tenant.current' => null]);

        return $this->flushHeaders()->withHeaders($headers);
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

    private function createTenantUser(Tenant $tenant, string $suffix = ''): User
    {
        return User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Merchant '.$tenant->slug.$suffix,
            'email' => 'merchant-'.$tenant->slug.$suffix.'-'.uniqid().'@example.com',
            'password' => Hash::make('secret1234'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);
    }

    private function createSuperAdmin(string $role = 'owner'): User
    {
        return User::create([
            'name' => 'Super '.$role,
            'email' => 'super-'.uniqid().'@mo7i.app',
            'password' => Hash::make('secret1234'),
            'user_type' => 'super_admin',
            'platform_role' => $role,
            'tenant_id' => null,
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);
    }

    public function test_unauthenticated_feedback_endpoints_fail_closed(): void
    {
        $this->asGuest()->getJson('/api/feedbacks')->assertStatus(401);
        $this->asGuest()->getJson('/api/feedbacks/1')->assertStatus(401);
        $this->asGuest()->postJson('/api/feedbacks', [
            'type' => 'bug',
            'title' => 'Unauth attempt',
            'description' => 'Should be blocked.',
        ])->assertStatus(401);
        $this->asGuest()->postJson('/api/feedbacks/1/vote')->assertStatus(401);
    }

    public function test_tenant_id_cannot_be_spoofed_via_body_or_slug_header_and_idor_is_blocked(): void
    {
        $tenantA = $this->createTenant('alpha-fb');
        $tenantB = $this->createTenant('beta-fb');
        $userA = $this->createTenantUser($tenantA);
        $userB = $this->createTenantUser($tenantB);
        $tokenA = $userA->createToken('web')->plainTextToken;
        $tokenB = $userB->createToken('web')->plainTextToken;

        // Phase 8 IdentifyTenant rejects mismatched X-Tenant-Slug header outright (403).
        $this->asBearer($tokenA, ['X-Tenant-Slug' => $tenantB->slug])
            ->postJson('/api/feedbacks', [
                'type' => 'feature',
                'title' => 'Header spoof attempt',
                'description' => 'Should be rejected by IdentifyTenant.',
            ])
            ->assertStatus(403);

        // Even with matching host/headers, body tenant_id/visibility/status cannot be spoofed.
        $res = $this->asBearer($tokenA)
            ->postJson('/api/feedbacks', [
                'tenant_id' => $tenantB->id,
                'visibility' => 'public',
                'status' => 'shipped',
                'type' => 'feature',
                'title' => 'Spoof attempt',
                'description' => 'Trying to spoof tenant and visibility.',
            ])
            ->assertStatus(201);

        $id = (int) $res->json('id');
        $this->assertSame($tenantA->id, $res->json('tenant_id'));
        $this->assertSame('private', $res->json('visibility'));
        $this->assertSame('pending', $res->json('status'));
        $this->assertSame('feature_request', $res->json('type'));

        // Tenant B cannot view or vote on Tenant A's private feedback (404).
        $this->asBearer($tokenB)->getJson("/api/feedbacks/{$id}")->assertStatus(404);
        $this->asBearer($tokenB)->postJson("/api/feedbacks/{$id}/vote")->assertStatus(404);
    }

    public function test_priority_calculator_avoids_zero_score_and_handles_null_effort(): void
    {
        $calc = new FeedbackPriorityCalculator();

        // New blocker with 0 votes (reach = max(1, 0) = 1) and null effort (divisor = 2.0) => 5 * 1 / 2 = 2.50
        $this->assertSame(2.5, $calc->calculate(FeedbackSeverity::BLOCKER, 0, null, FeedbackType::BUG));
        // Blocker with 4 unique tenants and XS effort (0.5) => 5 * 4 / 0.5 = 40.00
        $this->assertSame(40.0, $calc->calculate('blocker', 4, FeedbackEffort::XS, 'bug'));
        // Feature request ignores severity weight (uses 2.0), 3 tenants, M effort (2.0) => 3.00
        $this->assertSame(3.0, $calc->calculate('blocker', 3, 'm', FeedbackType::FEATURE_REQUEST));
    }

    public function test_state_machine_enforces_transitions_actor_roles_and_duplicate_cycle_guard(): void
    {
        $tenant = $this->createTenant('sm-tenant');
        $user = $this->createTenantUser($tenant);
        $superAdmin = $this->createSuperAdmin();
        $tokenAdmin = $superAdmin->createToken('web')->plainTextToken;

        $a = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Item A',
            'description' => 'Desc A',
            'status' => 'pending',
            'visibility' => 'private',
        ]);
        $b = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'type' => 'bug',
            'title' => 'Item B',
            'description' => 'Desc B',
            'status' => 'triaged',
            'visibility' => 'private',
        ]);

        // Direct pending -> in_progress rejected.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$a->id}", ['status' => 'in_progress'])
            ->assertStatus(422)
            ->assertJson(['code' => 'INVALID_FEEDBACK_TRANSITION']);

        // Self-duplicate rejected.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$a->id}", [
                'status' => 'duplicate',
                'duplicate_of_id' => $a->id,
            ])
            ->assertStatus(422)
            ->assertJson(['code' => 'DUPLICATE_SELF_REFERENCE']);

        // Duplicate missing target rejected.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$a->id}", [
                'status' => 'duplicate',
            ])
            ->assertStatus(422)
            ->assertJson(['code' => 'DUPLICATE_TARGET_REQUIRED']);

        // Valid duplicate A -> B.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$a->id}", [
                'status' => 'duplicate',
                'duplicate_of_id' => $b->id,
            ])
            ->assertStatus(200)
            ->assertJson(['status' => 'duplicate', 'duplicate_of_id' => $b->id]);

        // Agent cannot reopen terminal state (duplicate -> triaged).
        $service = app(FeedbackTransitionService::class);
        try {
            $service->transition(
                feedbackId: $a->id,
                toStatus: FeedbackStatus::TRIAGED,
                actorRole: FeedbackTransitionService::ACTOR_ORCA_AGENT,
            );
            $this->fail('Expected orca_agent reopen to be rejected.');
        } catch (FeedbackTransitionException $e) {
            $this->assertSame(403, $e->statusCode);
        }

        // Duplicate B -> A would create a cycle / target is duplicate.
        try {
            $service->transition(
                feedbackId: $b->id,
                toStatus: FeedbackStatus::DUPLICATE,
                actorRole: FeedbackTransitionService::ACTOR_SUPER_ADMIN,
                duplicateOfId: $a->id,
            );
            $this->fail('Expected duplicate of duplicate / cycle to be rejected.');
        } catch (FeedbackTransitionException $e) {
            $this->assertSame(422, $e->statusCode);
        }

        // SuperAdmin can explicitly reopen duplicate -> triaged.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$a->id}", ['status' => 'triaged'])
            ->assertStatus(200)
            ->assertJson(['status' => 'triaged', 'duplicate_of_id' => null]);
    }

    public function test_public_endpoints_strip_pii_hide_private_items_and_hide_private_duplicate_targets(): void
    {
        $tenantA = $this->createTenant('pub-alpha');
        $tenantB = $this->createTenant('pub-beta');
        $userA = $this->createTenantUser($tenantA, '-1');
        $userA2 = $this->createTenantUser($tenantA, '-2');
        $userB = $this->createTenantUser($tenantB);
        $superAdmin = $this->createSuperAdmin();

        $tokenA = $userA->createToken('web')->plainTextToken;
        $tokenA2 = $userA2->createToken('web')->plainTextToken;
        $tokenB = $userB->createToken('web')->plainTextToken;
        $tokenAdmin = $superAdmin->createToken('web')->plainTextToken;

        $privateTarget = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'user_id' => $userA->id,
            'type' => 'bug',
            'title' => 'Private internal bug',
            'description' => 'Secret store details.',
            'status' => 'triaged',
            'visibility' => 'private',
        ]);

        $publicItem = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'user_id' => $userA->id,
            'type' => 'bug',
            'title' => 'Receipt discount rounding',
            'description' => 'Public bug description with safe details.',
            'status' => 'duplicate',
            'visibility' => 'public',
            'severity' => 'major',
            'duplicate_of_id' => $privateTarget->id,
            'priority_score' => 1.50,
        ]);

        // Add internal note and public update.
        $this->asBearer($tokenAdmin)
            ->postJson("/api/super-admin/feedbacks/{$publicItem->id}/updates", [
                'body' => 'TOP SECRET INTERNAL NOTE',
                'visibility' => 'internal_note',
            ])
            ->assertStatus(201);

        $this->asBearer($tokenAdmin)
            ->postJson("/api/super-admin/feedbacks/{$publicItem->id}/updates", [
                'body' => 'We confirmed this issue and scheduled a fix.',
                'visibility' => 'public',
            ])
            ->assertStatus(201);

        // Two users from Tenant A + one user from Tenant B vote => votes=3, unique_tenants=2.
        $initialScore = (float) $publicItem->priority_score;
        $this->asBearer($tokenA)->postJson("/api/feedbacks/{$publicItem->id}/vote")->assertStatus(200);
        $this->asBearer($tokenA2)->postJson("/api/feedbacks/{$publicItem->id}/vote")->assertStatus(200);
        $voteRes = $this->asBearer($tokenB)->postJson("/api/feedbacks/{$publicItem->id}/vote")
            ->assertStatus(200)
            ->assertJson([
                'voted' => true,
                'votes_count' => 3,
                'unique_tenants_count' => 2,
            ]);
        $newScore = (float) $voteRes->json('priority_score');
        $this->assertNotSame($initialScore, $newScore);
        $this->assertSame(3.0, $newScore); // major(3) * 2 tenants / null(2.0) = 3.00

        // Unauthenticated public list returns ONLY public item and zero PII.
        $listRes = $this->asGuest()->getJson('/api/public/feedbacks')->assertStatus(200);
        $items = $listRes->json('data');
        $this->assertCount(1, $items);
        $row = $items[0];
        $this->assertSame($publicItem->id, $row['id']);
        $this->assertNull($row['duplicate_of_public_id']); // Private target hidden.
        $this->assertSame(3, $row['votes_count']);
        $this->assertSame(2, $row['unique_tenants_count']);

        foreach (['user_id', 'tenant_id', 'name', 'email', 'phone', 'store_slug', 'context_json', 'admin_reply', 'attachments', 'internal_note'] as $forbidden) {
            $this->assertArrayNotHasKey($forbidden, $row);
        }

        // Private item detail returns 404 on public endpoint.
        $this->asGuest()->getJson("/api/public/feedbacks/{$privateTarget->id}")->assertStatus(404);

        // Public detail includes ONLY public_updates, never internal_note.
        $detailRes = $this->asGuest()->getJson("/api/public/feedbacks/{$publicItem->id}")->assertStatus(200);
        $updates = $detailRes->json('data.public_updates');
        $this->assertCount(1, $updates);
        $this->assertStringNotContainsString('TOP SECRET', json_encode($detailRes->json()));

        // Merchant view also excludes internal_note.
        $merchantRes = $this->asBearer($tokenA)->getJson("/api/feedbacks/{$publicItem->id}")->assertStatus(200);
        $this->assertStringNotContainsString('TOP SECRET', json_encode($merchantRes->json()));

        // Verify internal_note did NOT create a notification; public update created exactly 1.
        $notifs = AppNotification::query()
            ->where('user_id', $userA->id)
            ->where('type', 'feedback.public_reply')
            ->get();
        $this->assertCount(1, $notifs);
        $this->assertStringNotContainsString('TOP SECRET', $notifs->first()->body);

        // Visibility change is audited.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$privateTarget->id}", ['visibility' => 'public'])
            ->assertStatus(200)
            ->assertJson(['visibility' => 'public']);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'feedback.visibility_changed',
            'target_id' => (string) $privateTarget->id,
        ]);

        // External ref rejects javascript:/http: URLs.
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$publicItem->id}", ['external_ref' => 'javascript:alert(1)'])
            ->assertStatus(422);
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$publicItem->id}", ['external_ref' => 'http://insecure.example/1'])
            ->assertStatus(422);
        $this->asBearer($tokenAdmin)
            ->patchJson("/api/super-admin/feedbacks/{$publicItem->id}", ['external_ref' => 'https://github.com/mmed555/MO7I-Cashier/issues/99'])
            ->assertStatus(200);
    }

    public function test_tenant_resource_hides_internal_fields_cross_tenant_duplicate_and_attachment_paths(): void
    {
        $tenantA = $this->createTenant('res-alpha');
        $tenantB = $this->createTenant('res-beta');
        $userA = $this->createTenantUser($tenantA);
        $userB = $this->createTenantUser($tenantB);
        $tokenA = $userA->createToken('web')->plainTextToken;
        $tokenB = $userB->createToken('web')->plainTextToken;

        $privateB = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenantB->id,
            'user_id' => $userB->id,
            'type' => 'bug',
            'title' => 'Tenant B secret issue',
            'description' => 'Must not leak to Tenant A.',
            'status' => 'triaged',
            'visibility' => 'private',
            'severity' => 'major',
            'priority_score' => 1.50,
        ]);

        $itemA = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'user_id' => $userA->id,
            'type' => 'bug',
            'title' => 'Tenant A item',
            'description' => 'Linked to Tenant B private duplicate.',
            'status' => 'duplicate',
            'visibility' => 'private',
            'severity' => 'major',
            'effort' => 's',
            'priority_score' => 3.00,
            'duplicate_of_id' => $privateB->id,
            'external_ref' => 'https://internal.example/secret-ticket',
            'webhook_status' => 'failed',
            'webhook_attempts' => 2,
            'webhook_last_error' => 'HTTP 500 internal error',
            'status_updated_by_type' => 'super_admin',
        ]);

        FeedbackAttachment::create([
            'feedback_id' => $itemA->id,
            'disk' => 'local',
            'path' => 'feedback-attachments/secret-uuid.png',
            'original_name' => 'proof.png',
            'mime_type' => 'image/png',
            'size_bytes' => 1024,
        ]);

        $res = $this->asBearer($tokenA)->getJson("/api/feedbacks/{$itemA->id}")->assertOk();
        $data = $res->json();

        // Cross-tenant private duplicate target must be masked to null.
        $this->assertNull($data['duplicate_of_id']);
        $this->assertNull($data['duplicate_of']);

        // Internal operational fields must never leak to merchant responses.
        foreach (['external_ref', 'webhook_status', 'webhook_attempts', 'webhook_last_error', 'webhook_last_sent_at', 'status_updated_by_type', 'effort'] as $hiddenKey) {
            $this->assertArrayNotHasKey($hiddenKey, $data);
        }

        // Attachment disk/path must never leak.
        $this->assertArrayNotHasKey('disk', $data['attachments'][0]);
        $this->assertArrayNotHasKey('path', $data['attachments'][0]);
        $this->assertStringNotContainsString('secret-uuid.png', $res->getContent());
        $this->assertStringNotContainsString('Tenant B secret issue', $res->getContent());

        // Voting by Tenant B on a public item changes priority_score from initial value.
        $publicBug = CustomerFeedback::withoutGlobalScopes()->create([
            'tenant_id' => $tenantA->id,
            'user_id' => $userA->id,
            'type' => 'bug',
            'title' => 'Public score progression',
            'description' => 'Testing score update.',
            'status' => 'triaged',
            'visibility' => 'public',
            'severity' => 'blocker',
            'effort' => 's',
            'priority_score' => 5.00, // 5 * 1 / 1 = 5.00
            'votes_count' => 0,
            'unique_tenants_count' => 0,
        ]);

        $this->asBearer($tokenA)->postJson("/api/feedbacks/{$publicBug->id}/vote")->assertOk();
        $secondVote = $this->asBearer($tokenB)->postJson("/api/feedbacks/{$publicBug->id}/vote")->assertOk();
        $this->assertSame(2, $secondVote->json('unique_tenants_count'));
        $this->assertSame(10.0, (float) $secondVote->json('priority_score')); // 5 * 2 / 1 = 10.00
    }

    public function test_feedback_submit_rate_limit_returns_429(): void
    {
        $tenant = $this->createTenant('rl-alpha');
        $user = $this->createTenantUser($tenant);
        $token = $user->createToken('web')->plainTextToken;

        for ($i = 1; $i <= 5; $i++) {
            $this->asBearer($token)->postJson('/api/feedbacks', [
                'type' => 'improvement',
                'title' => "Idea {$i}",
                'description' => 'Testing hourly rate limit.',
            ])->assertStatus(201);
        }

        $this->asBearer($token)->postJson('/api/feedbacks', [
            'type' => 'improvement',
            'title' => 'Idea 6 blocked',
            'description' => 'Should hit 429.',
        ])->assertStatus(429);
    }
}

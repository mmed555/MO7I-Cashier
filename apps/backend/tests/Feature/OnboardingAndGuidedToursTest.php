<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ActionPermission;
use App\Models\GuidedTour;
use App\Models\GuidedTourStep;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Models\UserOnboardingState;
use App\Models\UserTourProgress;
use App\Models\Warehouse;
use App\Support\DefaultGuidedTours;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OnboardingAndGuidedToursTest extends TestCase
{
    use RefreshDatabase;

    private function asBearer(string $token): self
    {
        $this->app['auth']->forgetGuards();

        return $this->flushHeaders()->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ]);
    }

    private function ensureStarterPlan(): SubscriptionPlan
    {
        return SubscriptionPlan::firstOrCreate(
            ['slug' => 'starter'],
            [
                'name' => 'Starter',
                'description' => 'باقة البداية',
                'monthly_price' => 99.00,
                'yearly_price' => 990.00,
                'currency' => 'SAR',
                'trial_days' => 14,
                'max_employees' => 5,
                'max_branches' => 1,
                'max_products' => 500,
                'is_active' => true,
                'features_json' => ['pos' => true],
            ]
        );
    }

    /**
     * @return array{token: string, user: User, tenant: Tenant}
     */
    private function signupNewStore(string $email, string $storeName): array
    {
        $this->ensureStarterPlan();

        $res = $this->postJson('/api/auth/signup-trial', [
            'owner_name' => 'مالك متجر اختباري',
            'email' => $email,
            'password' => 'SecurePass1',
            'password_confirmation' => 'SecurePass1',
            'store_name' => $storeName,
            'plan_slug' => 'starter',
            'currency' => 'SAR',
        ]);

        $res->assertStatus(201);

        $user = User::where('email', $email)->firstOrFail();
        $tenant = Tenant::findOrFail($user->tenant_id);

        return [
            'token' => (string) $res->json('token'),
            'user' => $user,
            'tenant' => $tenant,
        ];
    }

    public function test_onboarding_wizard_persists_progress_deferral_warehouse_and_completion(): void
    {
        ['token' => $token, 'tenant' => $tenant] = $this->signupNewStore(
            'wizard-owner@example.test',
            'سوبر ماركت البركة'
        );

        // 1. Initial onboarding status
        $status = $this->asBearer($token)->getJson('/api/store/onboarding-status');
        $status->assertOk()
            ->assertJsonPath('completed', false)
            ->assertJsonPath('owner_name', 'مالك متجر اختباري')
            ->assertJsonPath('store_name', 'سوبر ماركت البركة')
            ->assertJsonPath('state.status', 'not_started')
            ->assertJsonPath('state.current_step', 0);

        // 2. Save step 1 & draft then reload (resume check)
        $step1 = $this->asBearer($token)->patchJson('/api/store/onboarding', [
            'store_name' => 'سوبر ماركت البركة الحديث',
            'business_type' => 'supermarket',
            'subdomain' => 'albaraka-modern',
            'current_step' => 2,
            'draft_payload' => ['sample_note' => 'step1-saved'],
        ]);
        $step1->assertOk()
            ->assertJsonPath('state.current_step', 2)
            ->assertJsonPath('state.status', 'in_progress')
            ->assertJsonPath('business_type', 'supermarket');

        // Reload onboarding status: resumes at step 2 with persisted draft
        $resumed = $this->asBearer($token)->getJson('/api/store/onboarding-status');
        $resumed->assertOk()
            ->assertJsonPath('store_name', 'سوبر ماركت البركة الحديث')
            ->assertJsonPath('subdomain', 'albaraka-modern')
            ->assertJsonPath('state.current_step', 2)
            ->assertJsonPath('state.draft_payload.sample_note', 'step1-saved');

        // 3. Defer onboarding ("استكمال لاحقاً")
        $deferred = $this->asBearer($token)->patchJson('/api/store/onboarding', [
            'defer' => true,
            'current_step' => 2,
        ]);
        $deferred->assertOk()
            ->assertJsonPath('completed', false)
            ->assertJsonPath('state.deferred', true)
            ->assertJsonPath('state.status', 'deferred');

        // Bootstrap reflects deferred onboarding
        $bootstrap = $this->asBearer($token)->getJson('/api/tours/bootstrap');
        $bootstrap->assertOk()
            ->assertJsonPath('data.onboarding.completed', false)
            ->assertJsonPath('data.onboarding.deferred', true)
            ->assertJsonPath('data.onboarding.current_step', 2);

        // 4. Rename primary warehouse + set VAT + complete onboarding
        $complete = $this->asBearer($token)->patchJson('/api/store/onboarding', [
            'currency' => 'EGP',
            'vat_rate' => 14,
            'vat_mode' => 'exclusive',
            'warehouse_name' => 'مخزن الفرع الرئيسي - البركة',
            'complete' => true,
        ]);
        $complete->assertOk()
            ->assertJsonPath('completed', true)
            ->assertJsonPath('currency', 'EGP')
            ->assertJsonPath('vat_rate', 14)
            ->assertJsonPath('vat_mode', 'exclusive')
            ->assertJsonPath('warehouse.name', 'مخزن الفرع الرئيسي - البركة')
            ->assertJsonPath('state.status', 'completed')
            ->assertJsonPath('state.completion_percent', 100);

        $tenant->refresh();
        $this->assertNotNull($tenant->onboarding_completed_at);

        $this->assertDatabaseHas('warehouses', [
            'tenant_id' => $tenant->id,
            'name' => 'مخزن الفرع الرئيسي - البركة',
        ]);
    }

    public function test_tour_skip_complete_replay_and_version_bump_flow(): void
    {
        DefaultGuidedTours::seed(false);

        ['token' => $ownerToken, 'user' => $owner] = $this->signupNewStore(
            'tours-owner@example.test',
            'متجر الجولات'
        );

        // 1. First visit bootstrap: admin_dashboard has should_auto_launch = true
        $boot1 = $this->asBearer($ownerToken)->getJson('/api/tours/bootstrap');
        $boot1->assertOk();
        $dashboardTour = collect($boot1->json('data.tours'))->firstWhere('tour_key', 'admin_dashboard');
        $this->assertNotNull($dashboardTour);
        $this->assertTrue($dashboardTour['should_auto_launch']);
        $this->assertFalse($dashboardTour['needs_update']);
        $this->assertSame('/audio/tours/admin_dashboard/dashboard_kpis.mp3', $dashboardTour['steps'][0]['audio_url']);

        // 2. Skip admin_dashboard -> saved in DB and will not auto-launch again
        $skipRes = $this->asBearer($ownerToken)->postJson('/api/tours/admin_dashboard/progress', [
            'event' => 'skipped',
            'step_index' => 1,
        ]);
        $skipRes->assertOk()
            ->assertJsonPath('data.status', 'skipped')
            ->assertJsonPath('data.seen_version', 1);

        $boot2 = $this->asBearer($ownerToken)->getJson('/api/tours/bootstrap');
        $dashboardTour2 = collect($boot2->json('data.tours'))->firstWhere('tour_key', 'admin_dashboard');
        $this->assertFalse($dashboardTour2['should_auto_launch']);
        $this->assertSame('skipped', $dashboardTour2['progress']['status']);

        // 3. Complete POS tour then manually replay it
        $this->asBearer($ownerToken)->postJson('/api/tours/admin_pos/progress', [
            'event' => 'started',
            'step_index' => 0,
        ])->assertOk();

        $this->asBearer($ownerToken)->postJson('/api/tours/admin_pos/progress', [
            'event' => 'completed',
            'step_index' => 4,
        ])->assertOk()->assertJsonPath('data.status', 'completed');

        $replay = $this->asBearer($ownerToken)->postJson('/api/tours/admin_pos/progress', [
            'event' => 'replayed',
            'step_index' => 0,
        ]);
        $replay->assertOk()
            ->assertJsonPath('data.replayed_count', 1)
            ->assertJsonPath('data.status', 'completed');

        // 4. SuperAdmin owner bumps version of admin_pos (v1 -> v2)
        $superOwner = User::create([
            'name' => 'Platform Owner',
            'email' => 'sa-owner@example.test',
            'password' => bcrypt('password123'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'tenant_id' => null,
            'is_active' => true,
        ]);
        $saOwnerToken = $superOwner->createToken('sa-owner')->plainTextToken;

        $superSupport = User::create([
            'name' => 'Platform Support',
            'email' => 'sa-support@example.test',
            'password' => bcrypt('password123'),
            'user_type' => 'super_admin',
            'platform_role' => 'support',
            'tenant_id' => null,
            'is_active' => true,
        ]);
        $saSupportToken = $superSupport->createToken('sa-support')->plainTextToken;

        $posTourModel = GuidedTour::where('tour_key', 'admin_pos')->firstOrFail();

        // Support can read analytics but cannot bump version
        $supportList = $this->asBearer($saSupportToken)->getJson('/api/super-admin/tours');
        $supportList->assertOk();
        $posAnalytics = collect($supportList->json('data'))->firstWhere('tour_key', 'admin_pos')['analytics'];
        $this->assertSame(1, $posAnalytics['unique_users']);
        $this->assertSame(1, $posAnalytics['completed_count']);
        $this->assertEquals(100.0, $posAnalytics['completion_rate']);

        $this->asBearer($saSupportToken)
            ->postJson("/api/super-admin/tours/{$posTourModel->id}/bump-version")
            ->assertStatus(403);

        // Owner bumps version -> v2
        $bump = $this->asBearer($saOwnerToken)
            ->postJson("/api/super-admin/tours/{$posTourModel->id}/bump-version");
        $bump->assertOk()->assertJsonPath('data.version', 2);

        // Previously completed user now sees needs_update = true for admin_pos
        $bootAfterBump = $this->asBearer($ownerToken)->getJson('/api/tours/bootstrap');
        $posTourAfterBump = collect($bootAfterBump->json('data.tours'))->firstWhere('tour_key', 'admin_pos');
        $this->assertSame(2, $posTourAfterBump['version']);
        $this->assertTrue($posTourAfterBump['needs_update']);
    }

    public function test_role_and_action_permission_filtering_protects_tours_and_steps(): void
    {
        DefaultGuidedTours::seed(false);

        ['tenant' => $tenant] = $this->signupNewStore(
            'perm-owner@example.test',
            'متجر الصلاحيات'
        );

        $restrictedRole = Role::create([
            'tenant_id' => $tenant->id,
            'name_ar' => 'كاشير محدود',
            'name_en' => 'Restricted Cashier',
            'is_active' => true,
        ]);

        ActionPermission::create([
            'tenant_id' => $tenant->id,
            'role_id' => $restrictedRole->id,
            'action_code' => 'apply_custom_discount',
            'is_allowed' => false,
        ]);

        // Add an action-gated step to admin_pos
        $posTour = GuidedTour::where('tour_key', 'admin_pos')->firstOrFail();
        GuidedTourStep::create([
            'guided_tour_id' => $posTour->id,
            'step_key' => 'pos_secret_discount',
            'step_order' => 99,
            'title' => 'الخصم اليدوي الخاص',
            'description' => 'متاح فقط لمن يملك صلاحية الخصم المخصص.',
            'target_selector' => 'pos-discount-special',
            'placement' => 'top',
            'is_interactive' => false,
            'required_action' => 'apply_custom_discount',
        ]);

        $cashier = User::create([
            'name' => 'كاشير اختباري',
            'email' => 'cashier-perm@example.test',
            'password' => bcrypt('password123'),
            'user_type' => 'cashier',
            'tenant_id' => $tenant->id,
            'is_active' => true,
        ]);

        \App\Models\Employee::create([
            'tenant_id' => $tenant->id,
            'user_id' => $cashier->id,
            'code' => 'EMP-TOUR-01',
            'name' => 'كاشير اختباري',
            'username' => 'cashier_tour_01',
            'base_salary' => 3000,
            'role_id' => $restrictedRole->id,
            'status' => 'active',
        ]);
        $cashierToken = $cashier->createToken('cashier')->plainTextToken;

        $boot = $this->asBearer($cashierToken)->getJson('/api/tours/bootstrap');
        $boot->assertOk();

        $tourKeys = collect($boot->json('data.tours'))->pluck('tour_key')->all();
        $this->assertContains('admin_pos', $tourKeys);
        $this->assertContains('admin_sales', $tourKeys);
        $this->assertNotContains('admin_settings', $tourKeys);
        $this->assertNotContains('admin_reports', $tourKeys);
        $this->assertNotContains('admin_treasury', $tourKeys);

        // Action-gated step is filtered out from admin_pos for restricted cashier
        $posPayload = collect($boot->json('data.tours'))->firstWhere('tour_key', 'admin_pos');
        $stepKeys = collect($posPayload['steps'])->pluck('step_key')->all();
        $this->assertNotContains('pos_secret_discount', $stepKeys);

        // Cashier cannot record progress on an admin-only tour
        $this->asBearer($cashierToken)
            ->postJson('/api/tours/admin_settings/progress', ['event' => 'completed'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'TOUR_ACCESS_DENIED');

        // Cashier cannot access /api/store/onboarding update (blocked by store_manager middleware)
        $this->asBearer($cashierToken)
            ->patchJson('/api/store/onboarding', ['store_name' => 'Hack Store'])
            ->assertStatus(403);
    }

    public function test_tenant_scope_isolates_onboarding_and_tour_progress_between_tenants(): void
    {
        DefaultGuidedTours::seed(false);

        ['token' => $tokenA, 'user' => $userA, 'tenant' => $tenantA] = $this->signupNewStore(
            'tenant-a@example.test',
            'متجر ألف'
        );
        ['token' => $tokenB, 'user' => $userB, 'tenant' => $tenantB] = $this->signupNewStore(
            'tenant-b@example.test',
            'متجر باء'
        );

        $this->asBearer($tokenA)->patchJson('/api/store/onboarding', [
            'current_step' => 3,
            'draft_payload' => ['secret' => 'tenant-a-only'],
        ])->assertOk();

        $this->asBearer($tokenA)->postJson('/api/tours/admin_dashboard/progress', [
            'event' => 'completed',
            'step_index' => 4,
        ])->assertOk();

        // Tenant B sees clean state, completely isolated from Tenant A
        $statusB = $this->asBearer($tokenB)->getJson('/api/store/onboarding-status');
        $statusB->assertOk()
            ->assertJsonPath('store_name', 'متجر باء')
            ->assertJsonPath('state.current_step', 0)
            ->assertJsonPath('state.draft_payload', []);

        $bootB = $this->asBearer($tokenB)->getJson('/api/tours/bootstrap');
        $bootB->assertOk();
        $dashB = collect($bootB->json('data.tours'))->firstWhere('tour_key', 'admin_dashboard');
        $this->assertNull($dashB['progress']);
        $this->assertTrue($dashB['is_new']);

        // Direct Eloquent TenantScope check with current_tenant_id bound to Tenant B
        app()->instance('current_tenant_id', $tenantB->id);
        try {
            $this->assertSame(0, UserTourProgress::query()->where('user_id', $userA->id)->count());
            $this->assertSame(0, UserOnboardingState::query()->where('user_id', $userA->id)->count());
        } finally {
            app()->forgetInstance('current_tenant_id');
        }
    }

    public function test_super_admin_owner_can_create_edit_toggle_and_delete_tours(): void
    {
        $owner = User::create([
            'name' => 'Super Owner',
            'email' => 'crud-owner@example.test',
            'password' => bcrypt('password123'),
            'user_type' => 'super_admin',
            'platform_role' => 'owner',
            'tenant_id' => null,
            'is_active' => true,
        ]);
        $token = $owner->createToken('sa')->plainTextToken;

        $created = $this->asBearer($token)->postJson('/api/super-admin/tours', [
            'tour_key' => 'custom_demo_tour',
            'title' => 'جولة مخصصة للتجربة',
            'description' => 'وصف الجولة المخصصة',
            'route_pattern' => '/admin/promotions',
            'is_active' => true,
            'auto_launch' => false,
            'target_roles' => ['admin', 'owner'],
            'steps' => [
                [
                    'step_key' => 'promo_1',
                    'step_order' => 1,
                    'title' => 'الخطوة الأولى',
                    'description' => 'شرح الخطوة الأولى',
                    'why_it_matters' => 'مهمة للعملاء',
                    'action_hint' => 'اضغط هنا',
                    'target_selector' => 'promo-header',
                    'placement' => 'bottom',
                    'is_interactive' => false,
                ],
            ],
        ]);
        $created->assertStatus(201)->assertJsonPath('data.tour_key', 'custom_demo_tour');
        $tourId = (int) $created->json('data.id');

        $this->asBearer($token)->putJson("/api/super-admin/tours/{$tourId}", [
            'title' => 'جولة العروض المحدّثة',
            'auto_launch' => true,
            'steps' => [
                [
                    'step_key' => 'promo_1',
                    'step_order' => 1,
                    'title' => 'خطوة محدّثة',
                    'description' => 'وصف محدّث',
                    'target_selector' => 'promo-header',
                    'placement' => 'top',
                    'is_interactive' => true,
                    'audio_url' => '/audio/tours/custom_demo_tour/promo_1.mp3',
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('data.title', 'جولة العروض المحدّثة')
            ->assertJsonPath('data.auto_launch', true)
            ->assertJsonPath('data.steps.0.audio_url', '/audio/tours/custom_demo_tour/promo_1.mp3');

        $this->asBearer($token)->postJson("/api/super-admin/tours/{$tourId}/toggle")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->asBearer($token)->deleteJson("/api/super-admin/tours/{$tourId}")
            ->assertOk();

        $this->assertDatabaseMissing('guided_tours', ['id' => $tourId]);
    }

    public function test_bootstrap_automatically_backfills_missing_audio_urls_on_upgraded_databases(): void
    {
        DefaultGuidedTours::seed(false);

        // Simulate a production DB upgraded from PR #198 where tours existed before audio_url was added
        GuidedTourStep::query()->update(['audio_url' => null]);

        ['token' => $token] = $this->signupNewStore(
            'audio-backfill@example.test',
            'سوبر ماركت الصوت'
        );

        $response = $this->asBearer($token)
            ->getJson('/api/tours/bootstrap')
            ->assertOk();

        $tours = collect($response->json('data.tours'));
        $dashboardTour = $tours->firstWhere('tour_key', 'admin_dashboard');

        $this->assertNotNull($dashboardTour);
        $this->assertSame(
            '/audio/tours/admin_dashboard/dashboard_kpis.mp3',
            $dashboardTour['steps'][0]['audio_url'] ?? null
        );
        $this->assertSame(
            '/audio/tours/admin_dashboard/dashboard_low_stock.mp3',
            collect($dashboardTour['steps'])->firstWhere('step_key', 'dashboard_low_stock')['audio_url'] ?? null
        );

        // Confirm DB rows were persisted and no default step remains without audio
        $this->assertSame(0, GuidedTourStep::query()->whereNull('audio_url')->count());
    }
}

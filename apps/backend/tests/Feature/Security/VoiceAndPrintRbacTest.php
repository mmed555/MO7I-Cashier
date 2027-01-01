<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Saqr\SaqrVoicePlanGate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Mockery;
use Tests\TestCase;

class VoiceAndPrintRbacTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private User $cashier;
    private User $driver;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'RBAC Voice Print Store',
            'slug' => 'rbac-voice-print-store',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $cashierRole = Role::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Cashier',
            'name_en' => 'Cashier',
            'is_active' => true,
            'permissions' => ['sales_create_invoice'],
        ]);

        $driverRole = Role::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Driver',
            'name_en' => 'Driver',
            'is_active' => true,
            'permissions' => [],
        ]);

        $this->cashier = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Cashier User',
            'email' => 'cashier-rbac@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'cashier',
            'role_id' => $cashierRole->id,
            'is_active' => true,
        ]);

        $this->driver = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Driver User',
            'email' => 'driver-rbac@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'delivery',
            'role_id' => $driverRole->id,
            'is_active' => true,
        ]);

        $planGate = Mockery::mock(SaqrVoicePlanGate::class);
        $planGate->shouldReceive('status')->andReturn([
            'feature_enabled' => true,
            'monthly_limit_seconds' => 3600,
            'used_seconds' => 0,
            'remaining_seconds' => 3600,
        ]);
        $this->app->instance(SaqrVoicePlanGate::class, $planGate);
    }

    public function test_cashier_cannot_execute_restricted_saqr_voice_tools(): void
    {
        Sanctum::actingAs($this->cashier);

        foreach (['treasury_balance', 'sales_summary', 'customer_debts', 'anomalies'] as $action) {
            $this->postJson('/api/saqr/voice/tool', ['action' => $action])
                ->assertStatus(403)
                ->assertJsonPath('code', 'ACTION_PERMISSION_DENIED');
        }
    }

    public function test_driver_cannot_execute_restricted_saqr_voice_tools(): void
    {
        Sanctum::actingAs($this->driver);

        $this->postJson('/api/saqr/voice/tool', ['action' => 'treasury_balance'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACTION_PERMISSION_DENIED');

        $this->postJson('/api/saqr/voice/tool', ['action' => 'sales_summary'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACTION_PERMISSION_DENIED');
    }

    public function test_cashier_and_driver_cannot_print_restricted_document_pdfs(): void
    {
        foreach ([$this->cashier, $this->driver] as $user) {
            Sanctum::actingAs($user);

            foreach (['purchase_invoice', 'purchase_return', 'z_report', 'quotation', 'maintenance_receipt'] as $docType) {
                $this->getJson("/api/print/{$docType}/1/pdf")
                    ->assertStatus(403)
                    ->assertJsonPath('code', 'ACTION_PERMISSION_DENIED');
            }

            $this->postJson('/api/print/report/pdf', [
                'document_type' => 'z_report',
                'title' => 'Unauthorized Z-Report',
            ])->assertStatus(403)
                ->assertJsonPath('code', 'ACTION_PERMISSION_DENIED');
        }
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Customer;
use App\Models\MaintenanceTicket;
use App\Models\Product;
use App\Models\ProductWarranty;
use App\Models\Tenant;
use App\Models\User;
use App\Models\WarrantyPolicy;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PublicWarrantyTrackingTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenantA;
    private Tenant $tenantB;
    private User $staffA;
    private Customer $customerA;
    private Product $productA;
    private MaintenanceTicket $ticketA;
    private ProductWarranty $warrantyA;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenantA = Tenant::create([
            'name' => 'Alpha Repair Hub',
            'slug' => 'alpha-repair',
            'subdomain' => 'alpha-repair',
            'owner_name' => 'Owner A',
            'email' => 'alpha@repair.test',
            'phone' => '0501111111',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenantB = Tenant::create([
            'name' => 'Beta Repair Hub',
            'slug' => 'beta-repair',
            'subdomain' => 'beta-repair',
            'owner_name' => 'Owner B',
            'email' => 'beta@repair.test',
            'phone' => '0502222222',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->staffA = User::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'Alpha Tech',
            'email' => 'tech@alpha.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenantA->id);

        $this->customerA = Customer::create([
            'tenant_id' => $this->tenantA->id,
            'code' => 'C-SEC-001',
            'name' => 'Sensitive Customer Name',
            'phone_1' => '0501234567',
            'national_id' => '1099887766',
        ]);

        $this->productA = Product::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'iPhone 15 Pro Max Screen',
            'barcode' => 'IP15PM-SCR-001',
            'price' => 1200.00,
            'purchase_price' => 420.25,
            'selling_price' => 1200.00,
            'stock_quantity' => 5,
            'min_stock_level' => 1,
            'unit' => 'piece',
            'is_taxable' => true,
            'is_active' => true,
        ]);

        $this->ticketA = MaintenanceTicket::create([
            'tenant_id' => $this->tenantA->id,
            'ticket_number' => 'MT-20261231-0001',
            'customer_id' => $this->customerA->id,
            'customer_name' => $this->customerA->name,
            'customer_phone' => '0501234567',
            'device_type' => 'smartphone',
            'brand' => 'Apple',
            'model' => 'iPhone 15 Pro Max',
            'serial_number' => 'SN-SECRET-998877',
            'passcode' => '998877',
            'reported_fault' => 'Cracked display',
            'diagnosis_notes' => 'Internal board note confidential',
            'status' => 'ready_for_pickup',
            'cost_estimate' => 950.00,
            'labor_cost' => 250.00,
            'total_price' => 950.00,
            'warranty_duration_days' => 90,
            'warranty_expires_at' => Carbon::today()->addDays(90),
        ]);

        $policyA = WarrantyPolicy::create([
            'tenant_id' => $this->tenantA->id,
            'name' => '90 Day Screen Warranty',
            'code' => 'WAR-90',
            'duration_days' => 90,
            'coverage_type' => 'full',
            'is_active' => true,
        ]);

        $this->warrantyA = ProductWarranty::create([
            'tenant_id' => $this->tenantA->id,
            'warranty_policy_id' => $policyA->id,
            'product_id' => $this->productA->id,
            'customer_id' => $this->customerA->id,
            'maintenance_ticket_id' => $this->ticketA->id,
            'serial_number' => 'MT-20261231-0001',
            'invoice_barcode' => 'INV-SEC-0001',
            'product_name' => 'iPhone 15 Pro Max Screen',
            'customer_name' => $this->customerA->name,
            'customer_phone' => '0501234567',
            'start_date' => Carbon::today()->subDays(5)->toDateString(),
            'end_date' => Carbon::today()->addDays(85)->toDateString(),
            'status' => 'active',
        ]);

        app()->forgetInstance('current_tenant_id');
    }

    public function test_unauthenticated_warranty_check_without_tenant_context_is_rejected(): void
    {
        $response = $this->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=4567');

        $response->assertForbidden()
            ->assertJsonPath('code', 'TENANT_CONTEXT_REQUIRED');
        $response->assertDontSee('998877');
        $response->assertDontSee('1099887766');
        $response->assertDontSee('0501234567');
        $response->assertDontSee('420.25');
    }

    public function test_unauthenticated_warranty_check_requires_phone_last4_and_blocks_wrong_phone(): void
    {
        // Missing phone_last4 rejected with 422
        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001')
            ->assertStatus(422)
            ->assertJsonPath('code', 'PHONE_VERIFICATION_REQUIRED');

        // Wrong phone_last4 returns uniform found=false with no data
        $wrongPhone = $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=0000');

        $wrongPhone->assertOk()
            ->assertJsonPath('found', false)
            ->assertJsonPath('is_valid', false)
            ->assertJsonPath('data', null);
        $wrongPhone->assertDontSee('998877');
        $wrongPhone->assertDontSee('1099887766');
    }

    public function test_unauthenticated_warranty_check_cannot_query_cross_tenant_even_with_valid_phone(): void
    {
        $response = $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=4567');

        $response->assertOk()
            ->assertJsonPath('found', false)
            ->assertJsonPath('data', null);
        $response->assertDontSee('998877');
        $response->assertDontSee('1099887766');
    }

    public function test_unauthenticated_warranty_check_returns_strict_minimal_dto_without_pii_passcode_or_cost(): void
    {
        $response = $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=4567');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('found', true)
            ->assertJsonPath('is_valid', true)
            ->assertJsonPath('status', 'active')
            ->assertJsonPath('data.product_name', 'iPhone 15 Pro Max Screen')
            ->assertJsonPath('data.serial_number_masked', '****0001');

        $raw = (string) $response->getContent();
        $this->assertStringNotContainsString('998877', $raw);
        $this->assertStringNotContainsString('1099887766', $raw);
        $this->assertStringNotContainsString('0501234567', $raw);
        $this->assertStringNotContainsString('420.25', $raw);
        $this->assertStringNotContainsString('Sensitive Customer Name', $raw);
        $this->assertStringNotContainsString('passcode', $raw);
        $this->assertStringNotContainsString('national_id', $raw);
        $this->assertStringNotContainsString('purchase_price', $raw);
        $this->assertStringNotContainsString('tenant_id', $raw);
        $this->assertArrayNotHasKey('ticket', $response->json('data'));
        $this->assertArrayNotHasKey('customer', $response->json('data'));
        $this->assertArrayNotHasKey('product', $response->json('data'));
    }

    public function test_authenticated_staff_warranty_check_still_never_leaks_passcode_national_id_or_purchase_cost(): void
    {
        Sanctum::actingAs($this->staffA);

        $response = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/warranties/check?query=MT-20261231-0001');

        $response->assertOk()
            ->assertJsonPath('found', true)
            ->assertJsonPath('is_valid', true)
            ->assertJsonPath('data.serial_number', 'MT-20261231-0001')
            ->assertJsonPath('data.product_name', 'iPhone 15 Pro Max Screen');

        $raw = (string) $response->getContent();
        $this->assertStringNotContainsString('998877', $raw);
        $this->assertStringNotContainsString('1099887766', $raw);
        $this->assertStringNotContainsString('420.25', $raw);
        $this->assertStringNotContainsString('passcode', $raw);
        $this->assertStringNotContainsString('national_id', $raw);
        $this->assertStringNotContainsString('purchase_price', $raw);
    }

    public function test_unauthenticated_ticket_track_requires_tenant_and_phone_verification_and_masks_serial(): void
    {
        // Without tenant context -> 403
        $this->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertForbidden()
            ->assertJsonPath('code', 'TENANT_CONTEXT_REQUIRED');

        // Cross-tenant -> 404
        $this->withHeader('X-Tenant-Slug', $this->tenantB->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertNotFound();

        // Missing phone_last4 -> 422
        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001')
            ->assertStatus(422)
            ->assertJsonPath('code', 'PHONE_VERIFICATION_REQUIRED');

        // Wrong phone_last4 -> uniform 404
        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=0000')
            ->assertNotFound();

        // Correct tenant + phone_last4 -> 200 minimal DTO without PII/passcode/full serial
        $ok = $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567');

        $ok->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.ticket_number', 'MT-20261231-0001')
            ->assertJsonPath('data.brand', 'Apple')
            ->assertJsonPath('data.model', 'iPhone 15 Pro Max')
            ->assertJsonPath('data.is_ready', true)
            ->assertJsonPath('data.serial_number_masked', '****8877');

        $raw = (string) $ok->getContent();
        $this->assertStringNotContainsString('998877', $raw);
        $this->assertStringNotContainsString('SN-SECRET-998877', $raw);
        $this->assertStringNotContainsString('0501234567', $raw);
        $this->assertStringNotContainsString('Sensitive Customer Name', $raw);
        $this->assertStringNotContainsString('Internal board note confidential', $raw);
    }

    public function test_passcode_is_hidden_by_default_on_maintenance_ticket_serialization(): void
    {
        $serialized = $this->ticketA->toArray();
        $this->assertArrayNotHasKey('passcode', $serialized);
    }

    public function test_public_warranty_check_enforces_rate_limiting(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
                ->getJson('/api/warranties/check?query=NON_EXISTENT_' . $i . '&phone_last4=0000')
                ->assertOk();
        }

        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=NON_EXISTENT_11&phone_last4=0000')
            ->assertStatus(429);
    }

    public function test_public_ticket_tracking_enforces_rate_limiting(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
                ->getJson('/api/maintenance-tickets/track/MT-MISSING-' . $i . '?phone_last4=0000')
                ->assertNotFound();
        }

        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-MISSING-11?phone_last4=0000')
            ->assertStatus(429);
    }

    public function test_ticket_fallback_warranty_check_enforces_phone_last4_and_minimal_dto(): void
    {
        app()->instance('current_tenant_id', $this->tenantA->id);
        MaintenanceTicket::create([
            'tenant_id' => $this->tenantA->id,
            'ticket_number' => 'MT-20261231-0099',
            'customer_name' => 'Fallback Private Customer',
            'customer_phone' => '0507778899',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'XPS 15',
            'serial_number' => 'DELL-XPS-554433',
            'passcode' => '776655',
            'reported_fault' => 'Fan noise',
            'status' => 'delivered',
            'warranty_duration_days' => 30,
            'warranty_expires_at' => Carbon::today()->addDays(20),
        ]);
        app()->forgetInstance('current_tenant_id');

        // Wrong phone_last4 -> uniform found=false
        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0099&phone_last4=1111')
            ->assertOk()
            ->assertJsonPath('found', false);

        // Correct phone_last4 -> minimal DTO without customer_name, passcode, or full serial
        $ok = $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0099&phone_last4=8899');

        $ok->assertOk()
            ->assertJsonPath('found', true)
            ->assertJsonPath('is_valid', true)
            ->assertJsonPath('data.source', 'maintenance_ticket')
            ->assertJsonPath('data.serial_number_masked', '****4433');

        $raw = (string) $ok->getContent();
        $this->assertStringNotContainsString('Fallback Private Customer', $raw);
        $this->assertStringNotContainsString('776655', $raw);
        $this->assertStringNotContainsString('DELL-XPS-554433', $raw);
        $this->assertStringNotContainsString('0507778899', $raw);
    }

    public function test_passcode_is_omitted_from_ticket_index_but_visible_on_authorized_show(): void
    {
        Sanctum::actingAs($this->staffA);

        $index = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/maintenance-tickets')
            ->assertOk();
        $this->assertArrayNotHasKey('passcode', $index->json('data.0'));

        $show = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/maintenance-tickets/' . $this->ticketA->id)
            ->assertOk();
        $show->assertJsonPath('data.passcode', '998877');

        // Warranty index & show must also omit passcode
        $wIndex = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/warranties')
            ->assertOk();
        $this->assertStringNotContainsString('998877', (string) $wIndex->getContent());

        $wShow = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/warranties/' . $this->warrantyA->id)
            ->assertOk();
        $this->assertStringNotContainsString('"passcode"', (string) $wShow->getContent());
        $this->assertArrayNotHasKey('passcode', $wShow->json('data.ticket') ?? []);
    }

    public function test_low_privilege_cashier_cannot_bypass_phone_last4_or_read_diagnosis_notes(): void
    {
        $cashierRole = \App\Models\Role::create([
            'tenant_id' => $this->tenantA->id,
            'name_ar' => 'كاشير',
            'name_en' => 'Cashier',
            'is_active' => true,
        ]);

        $cashier = User::create([
            'tenant_id' => $this->tenantA->id,
            'role_id' => $cashierRole->id,
            'name' => 'Store Cashier',
            'email' => 'cashier@alpha.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        Sanctum::actingAs($cashier);

        // Without phone_last4 -> rejected with 422 (cannot get staff view)
        $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/warranties/check?query=MT-20261231-0001')
            ->assertStatus(422)
            ->assertJsonPath('code', 'PHONE_VERIFICATION_REQUIRED');

        $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001')
            ->assertStatus(422)
            ->assertJsonPath('code', 'PHONE_VERIFICATION_REQUIRED');

        // Even with phone_last4 -> receives public minimal DTO only (no diagnosis_notes / customer_name / full serial)
        $track = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertOk();
        $this->assertStringNotContainsString('Internal board note confidential', (string) $track->getContent());
        $this->assertStringNotContainsString('Sensitive Customer Name', (string) $track->getContent());
    }

    public function test_inactive_authenticated_user_is_rejected_before_warranty_or_ticket_lookup(): void
    {
        $inactiveAdmin = User::create([
            'tenant_id' => $this->tenantA->id,
            'name' => 'Inactive Admin',
            'email' => 'inactive@alpha.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'admin',
            'is_active' => false,
        ]);

        Sanctum::actingAs($inactiveAdmin);

        $warrantyRes = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/warranties/check?query=MT-20261231-0001')
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');
        $warrantyRes->assertDontSee('998877');
        $warrantyRes->assertDontSee('1099887766');
        $warrantyRes->assertDontSee('Sensitive Customer Name');

        $trackRes = $this->withHeader('X-Tenant-ID', (string) $this->tenantA->id)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');
        $trackRes->assertDontSee('998877');
        $trackRes->assertDontSee('Internal board note confidential');
    }

    public function test_cross_tenant_authenticated_user_is_rejected_before_warranty_or_ticket_lookup(): void
    {
        $tenantBAdmin = User::create([
            'tenant_id' => $this->tenantB->id,
            'name' => 'Beta Admin',
            'email' => 'admin@beta.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($tenantBAdmin);

        $warrantyRes = $this->flushHeaders()
            ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');
        $warrantyRes->assertDontSee('998877');
        $warrantyRes->assertDontSee('1099887766');
        $warrantyRes->assertDontSee('Sensitive Customer Name');

        $trackRes = $this->flushHeaders()
            ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertStatus(403)
            ->assertJsonPath('code', 'TENANT_MISMATCH');
        $trackRes->assertDontSee('998877');
        $trackRes->assertDontSee('Internal board note confidential');
    }

    public function test_impersonation_session_is_strictly_bound_to_impersonated_tenant(): void
    {
        $superAdmin = User::create([
            'tenant_id' => null,
            'name' => 'Platform Support',
            'email' => 'support@platform.test',
            'password' => Hash::make('Password123!'),
            'user_type' => 'super_admin',
            'platform_role' => 'support',
            'is_active' => true,
        ]);

        $token = $superAdmin->createToken('imp-b', ['impersonation']);
        \App\Models\ImpersonationSession::create([
            'actor_id' => $superAdmin->id,
            'tenant_id' => $this->tenantB->id,
            'token_id' => $token->accessToken->id,
            'started_at' => Carbon::now(),
            'expires_at' => Carbon::now()->addMinutes(30),
        ]);

        // Impersonating Tenant B cannot read Tenant A's warranty
        $this->withToken($token->plainTextToken)
            ->getJson('/api/warranties/check?query=MT-20261231-0001')
            ->assertOk()
            ->assertJsonPath('found', false);
    }

    public function test_array_phone_last4_returns_422_not_500_on_track(): void
    {
        $this->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4[]=4567')
            ->assertStatus(422);
    }

    public function test_per_ticket_brute_force_limit_triggers_429_across_rotating_ips(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "198.51.100.{$i}"])
                ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
                ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=000' . $i)
                ->assertNotFound();
        }

        // 6th attempt from a brand-new IP is blocked with 429 TOO_MANY_ATTEMPTS even with correct phone_last4
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.99'])
            ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/maintenance-tickets/track/MT-20261231-0001?phone_last4=4567')
            ->assertStatus(429)
            ->assertJsonPath('code', 'TOO_MANY_ATTEMPTS');

        // Same per-query lockout on warranties/check across rotating IPs
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "203.0.113.{$i}"])
                ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
                ->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=000' . $i)
                ->assertOk()
                ->assertJsonPath('found', false);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.99'])
            ->withHeader('X-Tenant-Slug', $this->tenantA->slug)
            ->getJson('/api/warranties/check?query=MT-20261231-0001&phone_last4=4567')
            ->assertStatus(429)
            ->assertJsonPath('code', 'TOO_MANY_ATTEMPTS');
    }

    public function test_arabic_indic_digits_short_phones_and_host_subdomain_resolution(): void
    {
        app()->instance('current_tenant_id', $this->tenantA->id);

        MaintenanceTicket::create([
            'tenant_id' => $this->tenantA->id,
            'ticket_number' => 'MT-ARABIC-0001',
            'customer_name' => 'Arabic Digits Customer',
            'customer_phone' => '٠٥٠١٢٣٤٥٦٧',
            'device_type' => 'smartphone',
            'brand' => 'Samsung',
            'model' => 'S25',
            'serial_number' => 'عربي-١٢٣٤٥٦',
            'reported_fault' => 'Battery',
            'status' => 'received',
        ]);

        MaintenanceTicket::create([
            'tenant_id' => $this->tenantA->id,
            'ticket_number' => 'MT-SHORT-0001',
            'customer_name' => 'Short Phone Customer',
            'customer_phone' => '123',
            'device_type' => 'smartphone',
            'brand' => 'Samsung',
            'model' => 'S25',
            'reported_fault' => 'Port',
            'status' => 'received',
        ]);

        app()->forgetInstance('current_tenant_id');

        // Arabic-Indic phone_last4 via Host subdomain resolution (production Nginx path)
        $res = $this->getJson('http://alpha-repair.muqtaren.com/api/maintenance-tickets/track/MT-ARABIC-0001?phone_last4=' . urlencode('٤٥٦٧'));

        $res->assertOk()
            ->assertJsonPath('data.ticket_number', 'MT-ARABIC-0001')
            ->assertJsonPath('data.serial_number_masked', '****٣٤٥٦');

        // Short stored phone (< 4 digits) fails closed
        $this->getJson('http://alpha-repair.muqtaren.com/api/maintenance-tickets/track/MT-SHORT-0001?phone_last4=0123')
            ->assertNotFound();
    }
}

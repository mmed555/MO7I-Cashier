<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\MaintenancePartUsed;
use App\Models\MaintenanceTicket;
use App\Models\Product;
use App\Models\ProductWarranty;
use App\Models\StockTransaction;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Models\WarrantyPolicy;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MaintenanceAndWarrantyTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $user;
    protected User $otherUser;
    protected Customer $customer;
    protected Warehouse $warehouse;
    protected Product $sparePartProduct;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Tech Care Store',
            'slug' => 'tech-care',
            'owner_name' => 'Eng. Ahmed',
            'email' => 'ahmed@techcare.test',
            'phone' => '0501112233',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Rival Repair Store',
            'slug' => 'rival-repair',
            'owner_name' => 'Eng. Khaled',
            'email' => 'khaled@rival.test',
            'phone' => '0509998877',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Tech Care Admin',
            'email' => 'admin@techcare.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->otherUser = User::create([
            'tenant_id' => $this->otherTenant->id,
            'name' => 'Rival Admin',
            'email' => 'admin@rival.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');

        $this->customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-001',
            'name' => 'Mohammed Ali',
            'phone_1' => '0551234567',
        ]);

        $this->warehouse = Warehouse::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'WH-MAIN',
            'name' => 'Main Repair Depot',
            'status' => 'active',
        ]);

        $this->sparePartProduct = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Original iPhone 14 Battery',
            'barcode' => 'BATT-IP14-001',
            'price' => 250.00,
            'purchase_price' => 120.00,
            'unit' => 'piece',
        ]);

        // Seed 10 batteries in warehouse
        WarehouseInventory::create([
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->sparePartProduct->id,
            'quantity' => 10.00,
            'reserved_quantity' => 0.00,
        ]);
    }

    public function test_can_intake_device_and_generate_ticket_number(): void
    {
        $response = $this->postJson('/api/maintenance-tickets', [
            'customer_name' => 'Mohammed Ali',
            'customer_phone' => '0551234567',
            'device_type' => 'smartphone',
            'brand' => 'Apple',
            'model' => 'iPhone 14 Pro Max',
            'serial_number' => 'IMEI356789123456789',
            'color' => 'Space Black',
            'passcode' => '1234',
            'accessories_received' => ['original_box', 'silicone_case'],
            'physical_condition_notes' => 'Minor scratch on bezel, back glass intact',
            'reported_fault' => 'Battery degrades rapidly and phone shuts down at 20%',
            'cost_estimate' => 300.00,
            'labor_cost' => 80.00,
            'paid_amount' => 50.00,
            'warranty_duration_days' => 90,
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'received')
            ->assertJsonPath('data.brand', 'Apple')
            ->assertJsonPath('data.model', 'iPhone 14 Pro Max')
            ->assertJsonPath('data.payment_status', 'partial');

        $ticketNumber = $response->json('data.ticket_number');
        $this->assertStringStartsWith('MT-' . Carbon::today()->format('Ymd') . '-', $ticketNumber);

        $this->assertDatabaseHas('maintenance_tickets', [
            'tenant_id' => $this->tenant->id,
            'ticket_number' => $ticketNumber,
            'serial_number' => 'IMEI356789123456789',
            'labor_cost' => 80.00,
        ]);
    }

    public function test_workflow_state_transitions(): void
    {
        $ticket = MaintenanceTicket::create([
            'tenant_id' => $this->tenant->id,
            'ticket_number' => 'MT-20261123-0001',
            'customer_name' => 'Omar Salim',
            'customer_phone' => '0559988776',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'XPS 15',
            'reported_fault' => 'Overheating and fans making loud noise',
            'status' => 'received',
            'labor_cost' => 100.00,
            'total_price' => 100.00,
        ]);

        // 1. Advance to diagnosing
        $res1 = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'diagnosing',
            'diagnosis_notes' => 'Heatsink full of dust and thermal paste dried up',
        ]);
        $res1->assertStatus(200)
            ->assertJsonPath('data.status', 'diagnosing')
            ->assertJsonPath('data.diagnosis_notes', 'Heatsink full of dust and thermal paste dried up');

        // 2. Advance to quoted
        $res2 = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'quoted',
        ]);
        $res2->assertStatus(200)->assertJsonPath('data.status', 'quoted');

        // 3. Invalid transition from quoted directly to delivered should fail
        $resInvalid = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'delivered',
        ]);
        $resInvalid->assertStatus(422)
            ->assertJsonPath('success', false);

        // 4. Advance to approved
        $res3 = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'approved',
        ]);
        $res3->assertStatus(200)->assertJsonPath('data.status', 'approved');

        // 5. Advance to in_progress
        $res4 = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'in_progress',
        ]);
        $res4->assertStatus(200)->assertJsonPath('data.status', 'in_progress');

        // 6. Advance to ready_for_pickup
        $res5 = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'ready_for_pickup',
        ]);
        $res5->assertStatus(200)
            ->assertJsonPath('data.status', 'ready_for_pickup');
        $this->assertNotNull($ticket->fresh()->completed_at);
    }

    public function test_spare_parts_used_and_inventory_stock_deduction_on_completion(): void
    {
        $ticket = MaintenanceTicket::create([
            'tenant_id' => $this->tenant->id,
            'ticket_number' => 'MT-20261123-0002',
            'customer_name' => 'Fahad Nasser',
            'customer_phone' => '0553334444',
            'device_type' => 'smartphone',
            'brand' => 'Apple',
            'model' => 'iPhone 14',
            'reported_fault' => 'Damaged battery',
            'status' => 'in_progress',
            'labor_cost' => 50.00,
            'total_price' => 50.00,
            'warranty_duration_days' => 60,
        ]);

        // Add battery spare part linked to warehouse inventory
        $partRes = $this->postJson("/api/maintenance-tickets/{$ticket->id}/parts", [
            'part_name' => 'Original iPhone 14 Battery Replacement',
            'product_id' => $this->sparePartProduct->id,
            'warehouse_id' => $this->warehouse->id,
            'quantity' => 1.00,
            'unit_cost' => 120.00,
            'unit_price' => 250.00,
        ]);

        $partRes->assertStatus(201)
            ->assertJsonPath('success', true);

        // Before completion: part is attached, total price updated to 50 (labor) + 250 (battery) = 300, stock not deducted yet
        $this->assertEquals(300.00, (float) $ticket->fresh()->total_price);
        $this->assertEquals(120.00, (float) $ticket->fresh()->parts_cost);

        $invBefore = WarehouseInventory::where('warehouse_id', $this->warehouse->id)
            ->where('product_id', $this->sparePartProduct->id)
            ->first();
        $this->assertEquals(10.00, (float) $invBefore->quantity);

        // Complete job by moving to ready_for_pickup
        $completeRes = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'ready_for_pickup',
        ]);
        $completeRes->assertStatus(200);

        // Verify warehouse stock is decremented from 10 to 9
        $invAfter = WarehouseInventory::where('warehouse_id', $this->warehouse->id)
            ->where('product_id', $this->sparePartProduct->id)
            ->first();
        $this->assertEquals(9.00, (float) $invAfter->quantity);

        // Verify StockTransaction was recorded
        $this->assertDatabaseHas('stock_transactions', [
            'tenant_id' => $this->tenant->id,
            'warehouse_id' => $this->warehouse->id,
            'product_id' => $this->sparePartProduct->id,
            'type' => 'out',
            'quantity' => 1.00,
            'reference_type' => 'maintenance_ticket',
            'reference_id' => $ticket->id,
        ]);

        // Verify delivery triggers warranty issuance
        $deliverRes = $this->postJson("/api/maintenance-tickets/{$ticket->id}/status", [
            'status' => 'delivered',
            'paid_amount' => 300.00,
        ]);
        $deliverRes->assertStatus(200)
            ->assertJsonPath('data.status', 'delivered')
            ->assertJsonPath('data.payment_status', 'paid');

        // Check ProductWarranty was auto-created
        $this->assertDatabaseHas('product_warranties', [
            'tenant_id' => $this->tenant->id,
            'maintenance_ticket_id' => $ticket->id,
            'status' => 'active',
        ]);
    }

    public function test_warranty_check_by_serial_number_and_invoice_barcode(): void
    {
        // 1. Create a policy
        $policy = WarrantyPolicy::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Standard Repair 60-Day Warranty',
            'code' => 'WAR-60',
            'duration_days' => 60,
            'coverage_type' => 'full',
            'terms_conditions' => 'Covers all defects in parts and labor.',
            'is_active' => true,
        ]);

        // 2. Create active warranty
        ProductWarranty::create([
            'tenant_id' => $this->tenant->id,
            'warranty_policy_id' => $policy->id,
            'serial_number' => 'SN-IPHONE-998877',
            'invoice_barcode' => 'INV-2026-00456',
            'product_name' => 'iPhone 13 Screen & Battery',
            'customer_name' => 'Tariq Ziyad',
            'customer_phone' => '0501239999',
            'start_date' => Carbon::today()->subDays(10)->toDateString(),
            'end_date' => Carbon::today()->addDays(50)->toDateString(),
            'status' => 'active',
        ]);

        // Check by serial number
        $checkBySerial = $this->getJson('/api/warranties/check?serial_number=SN-IPHONE-998877');
        $checkBySerial->assertStatus(200)
            ->assertJsonPath('found', true)
            ->assertJsonPath('is_valid', true)
            ->assertJsonPath('days_remaining', 50)
            ->assertJsonPath('data.serial_number', 'SN-IPHONE-998877');

        // Check by invoice barcode
        $checkByInvoice = $this->getJson('/api/warranties/check?invoice_barcode=INV-2026-00456');
        $checkByInvoice->assertStatus(200)
            ->assertJsonPath('found', true)
            ->assertJsonPath('is_valid', true);

        // Check non-existent serial
        $checkMissing = $this->getJson('/api/warranties/check?serial_number=NON_EXISTENT_123');
        $checkMissing->assertStatus(200)
            ->assertJsonPath('found', false)
            ->assertJsonPath('is_valid', false);
    }

    public function test_public_customer_tracking_portal(): void
    {
        $ticket = MaintenanceTicket::create([
            'tenant_id' => $this->tenant->id,
            'ticket_number' => 'MT-20261123-7777',
            'customer_name' => 'Sultan Mansour',
            'customer_phone' => '0555666777',
            'device_type' => 'tablet',
            'brand' => 'Apple',
            'model' => 'iPad Pro 11 M2',
            'serial_number' => 'DMPZ12345678',
            'reported_fault' => 'Screen glass shattered',
            'diagnosis_notes' => 'LCD and touch digitizer functional, only outer glass broken',
            'status' => 'ready_for_pickup',
            'cost_estimate' => 450.00,
            'labor_cost' => 150.00,
            'total_price' => 450.00,
            'warranty_duration_days' => 90,
        ]);

        $res = $this->getJson("/api/maintenance-tickets/track/{$ticket->ticket_number}");
        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.ticket_number', 'MT-20261123-7777')
            ->assertJsonPath('data.brand', 'Apple')
            ->assertJsonPath('data.model', 'iPad Pro 11 M2')
            ->assertJsonPath('data.is_ready', true)
            ->assertJsonPath('data.status', 'ready_for_pickup');
    }

    public function test_multi_tenant_isolation_for_maintenance_and_warranty(): void
    {
        // Ticket for Tenant 1
        $ticket1 = MaintenanceTicket::create([
            'tenant_id' => $this->tenant->id,
            'ticket_number' => 'MT-T1-0001',
            'customer_name' => 'Tenant 1 Customer',
            'customer_phone' => '0551111111',
            'device_type' => 'laptop',
            'brand' => 'HP',
            'model' => 'Spectre',
            'reported_fault' => 'No power',
            'status' => 'received',
        ]);

        // Ticket for Tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $ticket2 = MaintenanceTicket::create([
            'tenant_id' => $this->otherTenant->id,
            'ticket_number' => 'MT-T2-0001',
            'customer_name' => 'Tenant 2 Customer',
            'customer_phone' => '0552222222',
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad',
            'reported_fault' => 'No audio',
            'status' => 'received',
        ]);

        // As Tenant 1, listing tickets should only contain Tenant 1's ticket
        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
        $resTenant1 = $this->getJson('/api/maintenance-tickets');
        $resTenant1->assertStatus(200);
        $ticketNumbers1 = collect($resTenant1->json('data'))->pluck('ticket_number')->toArray();
        $this->assertContains('MT-T1-0001', $ticketNumbers1);
        $this->assertNotContains('MT-T2-0001', $ticketNumbers1);

        // Attempting to view Tenant 2 ticket while in Tenant 1 scope should 404
        $viewFail = $this->getJson("/api/maintenance-tickets/{$ticket2->id}");
        $viewFail->assertStatus(404);

        // As Tenant 2, listing tickets should only contain Tenant 2's ticket
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherUser, 'sanctum');
        $resTenant2 = $this->getJson('/api/maintenance-tickets');
        $resTenant2->assertStatus(200);
        $ticketNumbers2 = collect($resTenant2->json('data'))->pluck('ticket_number')->toArray();
        $this->assertContains('MT-T2-0001', $ticketNumbers2);
        $this->assertNotContains('MT-T1-0001', $ticketNumbers2);

        // Tenant 1 checking warranty by Tenant 2 ticket number should NOT find it
        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
        $resCheckCross = $this->getJson('/api/warranties/check?query=MT-T2-0001');
        $resCheckCross->assertStatus(200)
            ->assertJsonPath('found', false);
    }
}

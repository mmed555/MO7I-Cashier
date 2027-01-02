<?php

namespace Tests\Feature;

use App\Models\CourierSettlement;
use App\Models\DeliveryAgent;
use App\Models\DeliveryOrder;
use App\Models\Employee;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeliveryLogisticsTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected Safe $safe1;
    protected Safe $safe2;
    protected User $user1;
    protected User $user2;
    protected SalesInvoice $invoice1;
    protected SalesInvoice $invoice2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Al-Amal Market',
            'slug' => 'al-amal',
            'owner_name' => 'Amal Owner',
            'email' => 'amal@example.com',
            'phone' => '01011112222',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Al-Nour Store',
            'slug' => 'al-nour',
            'owner_name' => 'Nour Owner',
            'email' => 'nour@example.com',
            'phone' => '01033334444',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        // Tenant 1 Safe & User
        app()->instance('current_tenant_id', $this->tenant1->id);
        $this->safe1 = Safe::create([
            'code' => 'SAFE-MAIN-01',
            'name_ar' => 'الخزينة الرئيسية - الأمل',
            'name_en' => 'Main Safe - Amal',
            'type' => 'main_safe',
            'status' => 'active',
            'opening_balance' => 20000.00,
            'current_balance' => 20000.00,
            'allow_overdraft' => false,
        ]);

        $this->user1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Dispatcher Admin',
            'email' => 'dispatcher@alamal.com',
            'password' => bcrypt('password123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->user2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Nour Admin',
            'email' => 'dispatcher@alnour.com',
            'password' => bcrypt('password123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->actingAs($this->user1, 'sanctum');

        $this->invoice1 = SalesInvoice::create([
            'invoice_no' => 'INV-2026-0001',
            'invoice_type' => 'delivery',
            'status' => 'completed',
            'client_name' => 'Ahmed Mahmoud',
            'client_phone' => '01099887766',
            'subtotal' => 450.00,
            'delivery_fee' => 30.00,
            'total_net' => 480.00,
            'paid_amount' => 0.00,
            'remaining_amount' => 480.00,
        ]);

        // Tenant 2 Safe & Invoice
        app()->instance('current_tenant_id', $this->tenant2->id);
        $this->safe2 = Safe::create([
            'code' => 'SAFE-MAIN-02',
            'name_ar' => 'خزينة النور الفرعية',
            'name_en' => 'Branch Safe - Nour',
            'type' => 'main_safe',
            'status' => 'active',
            'opening_balance' => 10000.00,
            'current_balance' => 10000.00,
            'allow_overdraft' => false,
        ]);

        $this->invoice2 = SalesInvoice::create([
            'invoice_no' => 'INV-2026-0002',
            'invoice_type' => 'delivery',
            'status' => 'completed',
            'client_name' => 'Tamer Hassan',
            'client_phone' => '01122334455',
            'subtotal' => 700.00,
            'delivery_fee' => 40.00,
            'total_net' => 740.00,
            'paid_amount' => 0.00,
            'remaining_amount' => 740.00,
        ]);
    }

    /**
     * Test tenant isolation on delivery agents directory.
     */
    public function test_tenant_isolation_on_delivery_agents(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $agent1 = DeliveryAgent::create([
            'name' => 'Hassan Driver (Tenant 1)',
            'phone' => '01012345678',
            'vehicle_type' => 'motorcycle',
            'plate_number' => 'أ ب ج 1234',
            'status' => 'available',
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);
        $agent2 = DeliveryAgent::create([
            'name' => 'Samir Driver (Tenant 2)',
            'phone' => '01087654321',
            'vehicle_type' => 'car',
            'plate_number' => 'س ص ع 9876',
            'status' => 'available',
        ]);

        // Request under Tenant 1
        $res1 = $this->actingAs($this->user1, 'sanctum')->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->getJson('/api/delivery/agents');
        $res1->assertStatus(200);
        $res1->assertJsonFragment(['name' => 'Hassan Driver (Tenant 1)']);
        $res1->assertJsonMissing(['name' => 'Samir Driver (Tenant 2)']);

        // Request under Tenant 2
        $res2 = $this->actingAs($this->user2, 'sanctum')->withHeaders(['X-Tenant-ID' => $this->tenant2->id])->getJson('/api/delivery/agents');
        $res2->assertStatus(200);
        $res2->assertJsonFragment(['name' => 'Samir Driver (Tenant 2)']);
        $res2->assertJsonMissing(['name' => 'Hassan Driver (Tenant 1)']);
    }

    /**
     * Test creating a delivery agent linked to an employee.
     */
    public function test_create_and_update_delivery_agent(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $employee = Employee::create([
            'name' => 'Mahmoud Sayed',
            'phone' => '01055554444',
            'code' => 'EMP-DRV-01',
            'job_title' => 'مندوب توصيل',
            'status' => 'active',
        ]);

        $response = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/delivery/agents', [
            'name' => 'Mahmoud Sayed',
            'phone' => '01055554444',
            'vehicle_type' => 'motorcycle',
            'plate_number' => 'ق ر د 555',
            'employee_id' => $employee->id,
            'commission_rate' => 15.00,
            'status' => 'available',
            'notes' => 'سائق ممتاز سريع',
        ]);

        $response->assertStatus(201);
        $agentId = $response->json('data.id');

        $this->assertDatabaseHas('delivery_agents', [
            'id' => $agentId,
            'tenant_id' => $this->tenant1->id,
            'employee_id' => $employee->id,
            'name' => 'Mahmoud Sayed',
            'vehicle_type' => 'motorcycle',
            'current_cash_balance' => 0.00,
            'status' => 'available',
        ]);

        // Update agent status to offline
        $updateRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->putJson("/api/delivery/agents/{$agentId}", [
            'status' => 'offline',
            'plate_number' => 'ق ر د 556',
        ]);

        $updateRes->assertStatus(200);
        $this->assertEquals('offline', $updateRes->json('data.status'));
        $this->assertEquals('ق ر د 556', $updateRes->json('data.plate_number'));
    }

    /**
     * Test dispatch order creation from sales invoice and agent assignment.
     */
    public function test_create_and_assign_delivery_order(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $agent = DeliveryAgent::create([
            'name' => 'Karim Courier',
            'phone' => '01234567890',
            'vehicle_type' => 'motorcycle',
            'status' => 'available',
        ]);

        // 1. Create order
        $createRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson('/api/delivery/orders', [
            'invoice_id' => $this->invoice1->id,
            'customer_name' => 'Ahmed Mahmoud',
            'customer_phone' => '01099887766',
            'customer_address' => 'التجمع الخامس - شارع التسعين - عمارة 15',
            'latitude' => 30.0131000,
            'longitude' => 31.4289000,
            'delivery_fee' => 30.00,
            'order_amount' => 450.00,
            'total_to_collect' => 480.00,
        ]);

        $createRes->assertStatus(201);
        $orderId = $createRes->json('data.id');
        $this->assertEquals('pending', $createRes->json('data.status'));
        $this->assertStringStartsWith('DEL-', $createRes->json('data.delivery_order_number'));

        // 2. Assign agent (Dispatch)
        $assignRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->postJson("/api/delivery/orders/{$orderId}/assign", [
            'delivery_agent_id' => $agent->id,
        ]);

        $assignRes->assertStatus(200);
        $this->assertEquals('dispatched', $assignRes->json('data.status'));
        $this->assertEquals($agent->id, $assignRes->json('data.delivery_agent_id'));

        // Agent status should now be on_delivery
        $agent->refresh();
        $this->assertEquals('on_delivery', $agent->status);
    }

    /**
     * Test full delivery status state machine and cash collection on delivered.
     */
    public function test_delivery_lifecycle_and_cash_collection(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $agent = DeliveryAgent::create([
            'name' => 'Youssef Fast',
            'phone' => '01000112233',
            'vehicle_type' => 'bicycle',
            'status' => 'available',
            'current_cash_balance' => 0.00,
        ]);

        $order = DeliveryOrder::create([
            'delivery_order_number' => 'DEL-202611-0010',
            'invoice_id' => $this->invoice1->id,
            'delivery_agent_id' => $agent->id,
            'customer_name' => 'Omar Farouk',
            'customer_phone' => '01055556666',
            'customer_address' => 'مدينة نصر - الحي السابع',
            'latitude' => 30.0550,
            'longitude' => 31.3400,
            'order_amount' => 500.00,
            'delivery_fee' => 25.00,
            'total_to_collect' => 525.00,
            'cod_collected' => 0.00,
            'status' => 'dispatched',
            'dispatched_at' => now(),
        ]);

        $agent->update(['status' => 'on_delivery']);

        // 1. Move to in_transit
        $resTransit = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/delivery/orders/{$order->id}/status", [
                'status' => 'in_transit',
            ]);
        $resTransit->assertStatus(200);
        $this->assertEquals('in_transit', $resTransit->json('data.status'));

        // 2. Mark as delivered with COD collection
        $resDelivered = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/delivery/orders/{$order->id}/status", [
                'status' => 'delivered',
                'cod_collected' => 525.00,
            ]);

        $resDelivered->assertStatus(200);
        $this->assertEquals('delivered', $resDelivered->json('data.status'));
        $this->assertEquals('525.00', (string) $resDelivered->json('data.cod_collected'));

        // Check agent cash balance increased
        $agent->refresh();
        $this->assertEquals('525.00', (string) $agent->current_cash_balance);
        // Since no more active orders, agent status resets to available
        $this->assertEquals('available', $agent->status);
    }

    /**
     * Test courier cash handover & safe reconciliation.
     */
    public function test_courier_safe_settlement_reconciliation(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $agent = DeliveryAgent::create([
            'name' => 'Nader Courier',
            'phone' => '01077778888',
            'vehicle_type' => 'car',
            'status' => 'available',
            'current_cash_balance' => 1500.00, // Agent has 1500 EGP collected in cash
        ]);

        $safeInitialBalance = (float) $this->safe1->current_balance; // 20000.00

        // Settle 1200 EGP to Safe 1
        $settleRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson('/api/delivery/settlements', [
                'delivery_agent_id' => $agent->id,
                'safe_id' => $this->safe1->id,
                'amount' => 1200.00,
                'notes' => 'توريد نقدية أوردرات الصباح',
            ]);

        $settleRes->assertStatus(201);
        $settleData = $settleRes->json('data');

        $this->assertEquals('1200.00', (string) $settleData['amount']);
        $this->assertEquals('1500.00', (string) $settleData['agent_balance_before']);
        $this->assertEquals('300.00', (string) $settleData['agent_balance_after']);

        // Assert Agent balance deducted
        $agent->refresh();
        $this->assertEquals('300.00', (string) $agent->current_cash_balance);

        // Assert Safe balance increased
        $this->safe1->refresh();
        $this->assertEquals($safeInitialBalance + 1200.00, (float) $this->safe1->current_balance);

        // Assert SafeTransaction created
        $this->assertDatabaseHas('safe_transactions', [
            'safe_id' => $this->safe1->id,
            'type' => 'debit', // وارد إلى الخزينة
            'transaction_type' => 'courier_settlement',
            'amount' => 1200.00,
        ]);
    }

    /**
     * Test settlement fails if amount exceeds agent's current cash balance.
     */
    public function test_settlement_rejects_amount_greater_than_balance(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $agent = DeliveryAgent::create([
            'name' => 'Wael Courier',
            'phone' => '01033332222',
            'vehicle_type' => 'motorcycle',
            'status' => 'available',
            'current_cash_balance' => 300.00,
        ]);

        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson('/api/delivery/settlements', [
                'delivery_agent_id' => $agent->id,
                'safe_id' => $this->safe1->id,
                'amount' => 500.00, // More than 300
            ]);

        $res->assertStatus(422);
        $res->assertJsonFragment(['success' => false]);
    }

    /**
     * Test mobile driver orders view and 1-click status update.
     */
    public function test_mobile_driver_orders_and_quick_status_update(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        $driverEmp = \App\Models\Employee::create([
            'tenant_id' => $this->tenant1->id,
            'user_id' => $this->user1->id,
            'code' => 'DRV-TEST-01',
            'name' => 'Captain Ali',
            'phone' => '01066667777',
            'status' => 'active',
        ]);
        $agent = DeliveryAgent::create([
            'employee_id' => $driverEmp->id,
            'name' => 'Captain Ali',
            'phone' => '01066667777',
            'vehicle_type' => 'motorcycle',
            'status' => 'on_delivery',
            'current_cash_balance' => 0.00,
        ]);

        $order = DeliveryOrder::create([
            'delivery_order_number' => 'DEL-202611-0020',
            'invoice_id' => $this->invoice1->id,
            'delivery_agent_id' => $agent->id,
            'customer_name' => 'Mona Zaki',
            'customer_phone' => '01088889999',
            'customer_address' => 'المعادي - دجلة',
            'order_amount' => 300.00,
            'delivery_fee' => 20.00,
            'total_to_collect' => 320.00,
            'status' => 'dispatched',
            'dispatched_at' => now(),
        ]);

        // Get driver orders
        $driverOrdersRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->getJson("/api/delivery/driver/orders?delivery_agent_id={$agent->id}");

        $driverOrdersRes->assertStatus(200);
        $driverOrdersRes->assertJsonFragment(['delivery_order_number' => 'DEL-202611-0020']);

        // 1-Click driver status update to delivered
        $updateRes = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])
            ->postJson("/api/delivery/driver/orders/{$order->id}/status", [
                'status' => 'delivered',
                'cod_collected' => 320.00,
            ]);

        $updateRes->assertStatus(200);
        $this->assertEquals('delivered', $updateRes->json('data.status'));

        $agent->refresh();
        $this->assertEquals('320.00', (string) $agent->current_cash_balance);
    }

    /**
     * Test stats metrics endpoint.
     */
    public function test_delivery_stats_endpoint(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);
        DeliveryAgent::create([
            'name' => 'Agent One',
            'phone' => '01011110001',
            'vehicle_type' => 'motorcycle',
            'status' => 'available',
            'current_cash_balance' => 200.00,
        ]);
        DeliveryAgent::create([
            'name' => 'Agent Two',
            'phone' => '01011110002',
            'vehicle_type' => 'van',
            'status' => 'on_delivery',
            'current_cash_balance' => 450.00,
        ]);

        $res = $this->withHeaders(['X-Tenant-ID' => $this->tenant1->id])->getJson('/api/delivery/stats');
        $res->assertStatus(200);
        $res->assertJsonFragment([
            'total_agents' => 2,
            'available_agents' => 1,
            'on_delivery_agents' => 1,
            'total_cash_in_custody' => 650.00,
        ]);
    }
}

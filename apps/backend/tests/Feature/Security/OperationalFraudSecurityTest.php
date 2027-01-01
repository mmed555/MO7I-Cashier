<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Customer;
use App\Models\DeliveryAgent;
use App\Models\DeliveryOrder;
use App\Models\Employee;
use App\Models\LoyaltyPoint;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OperationalFraudSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantWithRole(string $roleNameEn): array
    {
        $tenant = Tenant::factory()->create();
        app()->instance('current_tenant_id', $tenant->id);

        $role = Role::create([
            'tenant_id' => $tenant->id,
            'name_ar' => $roleNameEn,
            'name_en' => $roleNameEn,
            'permissions' => ['actions' => []],
        ]);

        $user = User::factory()->create([
            'tenant_id' => $tenant->id,
            'role_id' => $role->id,
        ]);

        return [$tenant, $user, $role];
    }

    public function test_cashier_cannot_modify_customer_credit_balance_or_discount(): void
    {
        [$tenant, $cashier] = $this->createTenantWithRole('Cashier');

        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'name' => 'Test Customer',
            'phone_1' => '0500000001',
            'opening_balance' => 100,
            'balance_type' => 'debit',
            'current_balance' => 100,
            'discount_percentage' => 0,
        ]);

        Sanctum::actingAs($cashier);

        $response = $this->putJson("/api/customers/{$customer->id}", [
            'name' => 'Test Customer',
            'phone_1' => '0500000001',
            'opening_balance' => 5000,
            'balance_type' => 'credit',
            'discount_percentage' => 100,
        ]);

        $response->assertStatus(403);
        $this->assertEquals(100, (float) $customer->fresh()->current_balance);
        $this->assertEquals(0, (float) $customer->fresh()->discount_percentage);
    }

    public function test_wallet_collection_is_rejected_without_actual_wallet_debit(): void
    {
        [$tenant, $cashier] = $this->createTenantWithRole('Cashier');

        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'name' => 'Debt Customer',
            'phone_1' => '0500000002',
            'current_balance' => 500,
        ]);

        Sanctum::actingAs($cashier);

        $response = $this->postJson("/api/customers/{$customer->id}/collect", [
            'amount' => 500,
            'payment_method' => 'wallet',
        ]);

        $response->assertStatus(422);
        $this->assertEquals(500, (float) $customer->fresh()->current_balance);
    }

    public function test_driver_cannot_hijack_other_drivers_order_or_zero_cod_collected(): void
    {
        [$tenant, $driverA] = $this->createTenantWithRole('Delivery Driver');
        $driverB = User::factory()->create(['tenant_id' => $tenant->id]);

        $empA = Employee::create([
            'tenant_id' => $tenant->id,
            'user_id' => $driverA->id,
            'name' => 'Driver A',
            'phone' => '0500000011',
            'role_title' => 'Driver',
            'base_salary' => 3000,
        ]);
        $empB = Employee::create([
            'tenant_id' => $tenant->id,
            'user_id' => $driverB->id,
            'name' => 'Driver B',
            'phone' => '0500000012',
            'role_title' => 'Driver',
            'base_salary' => 3000,
        ]);

        $agentA = DeliveryAgent::create([
            'tenant_id' => $tenant->id,
            'employee_id' => $empA->id,
            'name' => 'Agent A',
            'phone' => '0500000011',
            'status' => 'available',
            'current_cash_balance' => 0,
        ]);
        $agentB = DeliveryAgent::create([
            'tenant_id' => $tenant->id,
            'employee_id' => $empB->id,
            'name' => 'Agent B',
            'phone' => '0500000012',
            'status' => 'on_delivery',
            'current_cash_balance' => 0,
        ]);

        $orderA = DeliveryOrder::create([
            'tenant_id' => $tenant->id,
            'delivery_order_number' => 'DLV-A-1',
            'delivery_agent_id' => $agentA->id,
            'customer_name' => 'Cust A',
            'customer_phone' => '0500000101',
            'delivery_address' => 'Address A',
            'status' => 'in_transit',
            'total_to_collect' => 1000,
        ]);
        $orderB = DeliveryOrder::create([
            'tenant_id' => $tenant->id,
            'delivery_order_number' => 'DLV-B-1',
            'delivery_agent_id' => $agentB->id,
            'customer_name' => 'Cust B',
            'customer_phone' => '0500000102',
            'delivery_address' => 'Address B',
            'status' => 'in_transit',
            'total_to_collect' => 2500,
        ]);

        Sanctum::actingAs($driverA);

        // Passing driver B's agent id should still only return driver A's orders
        $listResponse = $this->getJson("/api/delivery/driver/orders?delivery_agent_id={$agentB->id}");
        $listResponse->assertOk();
        $this->assertEquals($agentA->id, $listResponse->json('agent.id'));
        $orderIds = collect($listResponse->json('orders'))->pluck('id')->all();
        $this->assertContains($orderA->id, $orderIds);
        $this->assertNotContains($orderB->id, $orderIds);

        // Hijacking driver B's order status must return 403
        $hijackResponse = $this->postJson("/api/delivery/driver/orders/{$orderB->id}/status", [
            'status' => 'delivered',
            'cod_collected' => 0,
        ]);
        $hijackResponse->assertStatus(403);

        // Zeroing COD on own order must return 422
        $tamperResponse = $this->postJson("/api/delivery/driver/orders/{$orderA->id}/status", [
            'status' => 'delivered',
            'cod_collected' => 0,
        ]);
        $tamperResponse->assertStatus(422);
        $this->assertEquals('in_transit', $orderA->fresh()->status);
        $this->assertEquals(0, (float) $agentA->fresh()->current_cash_balance);
    }

    public function test_loyalty_earn_requires_valid_invoice_and_is_idempotent(): void
    {
        [$tenant, $cashier] = $this->createTenantWithRole('Cashier');

        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'name' => 'Loyalty Customer',
            'phone_1' => '0500000020',
            'loyalty_points' => 0,
        ]);

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenant->id,
            'invoice_no' => 'INV-LOY-001',
            'customer_id' => $customer->id,
            'user_id' => $cashier->id,
            'subtotal' => 200,
            'total_net' => 200,
            'paid_amount' => 200,
            'payment_method' => 'cash',
            'status' => 'completed',
        ]);

        Sanctum::actingAs($cashier);

        // Missing sales_invoice_id must fail validation (422)
        $noInvoice = $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'amount_spent' => 100000,
        ]);
        $noInvoice->assertStatus(422);

        // Valid invoice calculates points from invoice total_net (200 / 10 = 20 pts), ignoring amount_spent
        $valid = $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'sales_invoice_id' => $invoice->id,
            'amount_spent' => 999999,
        ]);
        $valid->assertStatus(201);
        $this->assertEquals(20, (int) $customer->fresh()->loyalty_points);

        // Duplicate earn for same invoice must be rejected (422)
        $duplicate = $this->postJson('/api/loyalty/earn', [
            'customer_id' => $customer->id,
            'sales_invoice_id' => $invoice->id,
        ]);
        $duplicate->assertStatus(422);
        $this->assertEquals(1, LoyaltyPoint::where('sales_invoice_id', $invoice->id)->count());
    }
}

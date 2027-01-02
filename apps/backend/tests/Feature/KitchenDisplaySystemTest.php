<?php

namespace Tests\Feature;

use App\Models\KitchenOrder;
use App\Models\KitchenOrderItem;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Tenant;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class KitchenDisplaySystemTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $user;
    protected User $otherUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Burger House Cairo',
            'slug' => 'burger-house',
            'owner_name' => 'Chef Ahmed',
            'email' => 'chef@burgerhouse.eg',
            'phone' => '01012345678',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Pizza Napoli',
            'slug' => 'pizza-napoli',
            'owner_name' => 'Mario',
            'email' => 'mario@napoli.eg',
            'phone' => '01099998888',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'name' => 'Chef Ahmed',
            'email' => 'chef@burgerhouse.eg',
            'password' => bcrypt('password'),
            'tenant_id' => $this->tenant->id,
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        $this->otherUser = User::create([
            'name' => 'Mario',
            'email' => 'mario@napoli.eg',
            'password' => bcrypt('password'),
            'tenant_id' => $this->otherTenant->id,
            'user_type' => 'owner',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');
    }

    public function test_can_create_kitchen_order_with_items_and_modifiers(): void
    {
        $response = $this->postJson('/api/kds/orders', [
            'order_number' => 'KDS-001',
            'order_type' => 'dine_in',
            'table_number' => 'T-05',
            'guest_count' => 3,
            'waiter_name' => 'عمر النادل',
            'priority' => 'urgent',
            'station' => 'kitchen',
            'target_prep_minutes' => 12,
            'notes' => 'طاولة عائلية مستعجلة',
            'items' => [
                [
                    'item_name' => 'دبل تشيز برجر',
                    'quantity' => 2,
                    'station' => 'grill',
                    'modifiers' => ['بدون مخلل', 'إكسترا شيدر'],
                    'notes' => 'تسوية Medium Well',
                ],
                [
                    'item_name' => 'بطاطس مقلية بالجبنة',
                    'quantity' => 1,
                    'station' => 'kitchen',
                    'modifiers' => ['صوص حار جانبي'],
                ],
            ],
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.order_number', 'KDS-001')
            ->assertJsonPath('data.table_number', 'T-05')
            ->assertJsonPath('data.priority', 'urgent')
            ->assertJsonPath('data.status', 'pending');

        $this->assertDatabaseHas('kitchen_orders', [
            'order_number' => 'KDS-001',
            'tenant_id' => $this->tenant->id,
            'table_number' => 'T-05',
            'status' => 'pending',
        ]);

        $this->assertDatabaseHas('kitchen_order_items', [
            'item_name' => 'دبل تشيز برجر',
            'station' => 'grill',
        ]);
    }

    public function test_can_create_kitchen_order_linked_to_sales_invoice(): void
    {
        $product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'سموذي ليمون ونعناع',
            'price' => 50.00,
            'category' => 'مشروبات',
        ]);

        $invoice = SalesInvoice::create([
            'invoice_no' => 'INV-2026-999',
            'invoice_type' => 'dine_in',
            'client_name' => 'أحمد العميل',
            'subtotal' => 100.00,
            'total_net' => 100.00,
            'paid_amount' => 100.00,
            'status' => 'completed',
        ]);

        SalesInvoiceItem::create([
            'invoice_id' => $invoice->id,
            'product_id' => $product->id,
            'product_name' => 'سموذي ليمون ونعناع',
            'quantity' => 2,
            'unit_price' => 50.00,
            'total_price' => 100.00,
        ]);

        $response = $this->postJson('/api/kds/orders', [
            'invoice_id' => $invoice->id,
            'station' => 'beverages',
            'table_number' => 'T-12',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.invoice_id', $invoice->id)
            ->assertJsonPath('data.table_number', 'T-12');

        $order = KitchenOrder::where('invoice_id', $invoice->id)->first();
        $this->assertNotNull($order);
        $this->assertCount(1, $order->items);
        $this->assertEquals('سموذي ليمون ونعناع', $order->items->first()->item_name);
    }

    public function test_list_active_kitchen_orders_and_station_filtering(): void
    {
        $orderGrill = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-GRILL',
            'status' => 'pending',
            'station' => 'grill',
            'priority' => 'normal',
        ]);

        $orderBeverage = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-BAR',
            'status' => 'preparing',
            'station' => 'beverages',
            'priority' => 'urgent',
        ]);

        $orderServed = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-DONE',
            'status' => 'served',
            'station' => 'kitchen',
        ]);

        // 1. Default active list (pending and preparing)
        $respActive = $this->getJson('/api/kds/orders?status=active');
        $respActive->assertStatus(200)
            ->assertJsonPath('count', 2);

        // 2. Filter by grill station
        $respGrill = $this->getJson('/api/kds/orders?station=grill');
        $respGrill->assertStatus(200)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.order_number', 'KDS-GRILL');

        // 3. Filter completed
        $respCompleted = $this->getJson('/api/kds/orders?status=completed');
        $respCompleted->assertStatus(200)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.order_number', 'KDS-DONE');
    }

    public function test_bump_order_lifecycle_stages_and_timestamps(): void
    {
        $order = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-BUMP-1',
            'status' => 'pending',
            'station' => 'kitchen',
        ]);

        $order->items()->create([
            'item_name' => 'بيتزا مارجريتا',
            'quantity' => 1,
            'status' => 'pending',
        ]);

        // Bump 1: pending -> preparing
        $bump1 = $this->postJson("/api/kds/orders/{$order->id}/bump");
        $bump1->assertStatus(200)
            ->assertJsonPath('data.status', 'preparing');
        $this->assertNotNull($order->fresh()->started_at);

        // Bump 2: preparing -> ready
        $bump2 = $this->postJson("/api/kds/orders/{$order->id}/bump");
        $bump2->assertStatus(200)
            ->assertJsonPath('data.status', 'ready');
        $this->assertNotNull($order->fresh()->ready_at);
        $this->assertEquals('ready', $order->fresh()->items->first()->status);

        // Bump 3: ready -> served
        $bump3 = $this->postJson("/api/kds/orders/{$order->id}/bump");
        $bump3->assertStatus(200)
            ->assertJsonPath('data.status', 'served');
        $this->assertNotNull($order->fresh()->served_at);

        // Bump 4: should fail gracefully as it's already served
        $bump4 = $this->postJson("/api/kds/orders/{$order->id}/bump");
        $bump4->assertStatus(422);
    }

    public function test_recall_order_to_previous_stage(): void
    {
        $order = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-RECALL',
            'status' => 'served',
            'station' => 'kitchen',
            'started_at' => Carbon::now()->subMinutes(15),
            'ready_at' => Carbon::now()->subMinutes(5),
            'served_at' => Carbon::now()->subMinute(),
        ]);

        // Recall from served back to ready
        $response = $this->postJson("/api/kds/orders/{$order->id}/recall");
        $response->assertStatus(200)
            ->assertJsonPath('data.status', 'ready');

        $this->assertNull($order->fresh()->served_at);

        // Recall from ready back to preparing
        $response2 = $this->postJson("/api/kds/orders/{$order->id}/recall");
        $response2->assertStatus(200)
            ->assertJsonPath('data.status', 'preparing');

        $this->assertNull($order->fresh()->ready_at);
    }

    public function test_update_item_status_and_auto_order_ready_when_all_items_ready(): void
    {
        $order = KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-ITEMS',
            'status' => 'preparing',
            'station' => 'kitchen',
        ]);

        $item1 = $order->items()->create([
            'item_name' => 'شوربة خضار',
            'quantity' => 1,
            'status' => 'preparing',
        ]);

        $item2 = $order->items()->create([
            'item_name' => 'ستيك ريب آي',
            'quantity' => 1,
            'status' => 'preparing',
        ]);

        // Fulfill item 1
        $this->putJson("/api/kds/items/{$item1->id}/status", [
            'status' => 'ready',
        ])->assertStatus(200);

        $this->assertEquals('preparing', $order->fresh()->status);

        // Fulfill item 2 -> all items ready! Order auto becomes ready
        $this->putJson("/api/kds/items/{$item2->id}/status", [
            'status' => 'ready',
        ])->assertStatus(200)
            ->assertJsonPath('order_status', 'ready');

        $this->assertEquals('ready', $order->fresh()->status);
        $this->assertNotNull($order->fresh()->ready_at);
    }

    public function test_kds_statistics_calculation_including_delayed_and_prep_averages(): void
    {
        // Freeze midday so subMinutes() never crosses the whereDate('created_at', today) boundary.
        Carbon::setTestNow(Carbon::parse('2026-06-15 12:00:00', config('app.timezone')));

        try {
            // 1. Normal active order
            KitchenOrder::create([
                'tenant_id' => $this->tenant->id,
                'order_number' => 'KDS-STAT-1',
                'status' => 'preparing',
                'station' => 'kitchen',
                'target_prep_minutes' => 20,
                'created_at' => Carbon::now()->subMinutes(5),
            ]);

            // 2. Delayed order (exceeded target minutes)
            KitchenOrder::create([
                'tenant_id' => $this->tenant->id,
                'order_number' => 'KDS-STAT-DELAY',
                'status' => 'preparing',
                'station' => 'kitchen',
                'target_prep_minutes' => 10,
                'created_at' => Carbon::now()->subMinutes(25),
            ]);

            // 3. Completed order today
            KitchenOrder::create([
                'tenant_id' => $this->tenant->id,
                'order_number' => 'KDS-STAT-DONE',
                'status' => 'served',
                'station' => 'kitchen',
                'created_at' => Carbon::now()->subMinutes(15),
                'ready_at' => Carbon::now()->subMinutes(5),
                'served_at' => Carbon::now(),
            ]);

            $response = $this->getJson('/api/kds/stats');
            $response->assertStatus(200)
                ->assertJsonPath('data.active_orders_count', 2)
                ->assertJsonPath('data.delayed_count', 1)
                ->assertJsonPath('data.completed_today_count', 1);

            $this->assertGreaterThan(0, $response->json('data.avg_prep_minutes'));
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_multi_tenancy_isolation_for_kds_orders(): void
    {
        // Create order for tenant 1
        KitchenOrder::create([
            'tenant_id' => $this->tenant->id,
            'order_number' => 'KDS-TENANT-1',
            'status' => 'pending',
            'station' => 'kitchen',
        ]);

        // Create order for tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        KitchenOrder::create([
            'tenant_id' => $this->otherTenant->id,
            'order_number' => 'KDS-TENANT-2',
            'status' => 'pending',
            'station' => 'kitchen',
        ]);
        app()->instance('current_tenant_id', $this->tenant->id);

        // Tenant 1 request
        $resp1 = $this->getJson('/api/kds/orders');
        $resp1->assertStatus(200)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.order_number', 'KDS-TENANT-1');

        // Switch to Tenant 2
        app()->instance('current_tenant_id', $this->otherTenant->id);
        $this->actingAs($this->otherUser, 'sanctum');

        $resp2 = $this->getJson('/api/kds/orders');
        $resp2->assertStatus(200)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.order_number', 'KDS-TENANT-2');
    }
}

<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SyncEventLog;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncAuthContractTest extends TestCase
{
    use RefreshDatabase;

    protected function authenticateUser(User $user): self
    {
        if (class_exists(\Laravel\Sanctum\Sanctum::class)) {
            \Laravel\Sanctum\Sanctum::actingAs($user);

            return $this;
        }

        return $this->actingAs($user);
    }

    protected function createTenant(string $slug): Tenant
    {
        return Tenant::create([
            'name' => 'Store ' . $slug,
            'slug' => $slug,
            'owner_name' => 'Owner ' . $slug,
            'email' => $slug . '@example.com',
            'phone' => '0100000001',
            'currency' => 'EGP',
            'is_active' => true,
            'plan_id' => 1,
        ]);
    }

    public function test_unauthenticated_sync_batch_is_rejected(): void
    {
        $response = $this->postJson('/api/sync/batch', [
            'terminal_id' => 'POS-01',
            'events' => [],
        ]);

        $response->assertStatus(401);
    }

    public function test_sync_batch_requires_resolved_tenant_without_fallback_to_tenant_one(): void
    {
        $this->createTenant('tenant-one');

        $userWithoutTenant = User::create([
            'tenant_id' => null,
            'name' => 'Orphan User',
            'email' => 'orphan@example.com',
            'password' => Hash::make('secret123'),
            'is_active' => true,
        ]);

        $eventId = (string) Str::uuid();

        $response = $this->authenticateUser($userWithoutTenant)->postJson('/api/sync/batch', [
            'terminal_id' => 'POS-ORPHAN',
            'events' => [
                [
                    'event_id' => $eventId,
                    'event_type' => 'invoice_created',
                    'payload' => ['grand_total' => 50],
                    'timestamp' => now()->toIso8601String(),
                ],
            ],
        ]);

        $response->assertStatus(403);
        $response->assertJson([
            'code' => 'TENANT_REQUIRED',
        ]);
    }

    public function test_sync_batch_rejects_cross_tenant_mismatch(): void
    {
        $tenant1 = $this->createTenant('store-alpha');
        $tenant2 = $this->createTenant('store-beta');

        $user1 = User::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Cashier Alpha',
            'email' => 'alpha@example.com',
            'password' => Hash::make('secret123'),
            'is_active' => true,
        ]);

        $response = $this->authenticateUser($user1)
            ->withHeaders(['X-Tenant-ID' => $tenant2->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-ALPHA-01',
                'events' => [],
            ]);

        $response->assertStatus(403);
        $response->assertJson([
            'code' => 'TENANT_MISMATCH',
        ]);
    }

    public function test_canonical_wire_format_syncs_invoice_idempotently_and_isolates_products(): void
    {
        $tenant1 = $this->createTenant('store-sync-1');
        $tenant2 = $this->createTenant('store-sync-2');

        $cashier1 = User::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Cashier Sync 1',
            'email' => 'sync1@example.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        \App\Models\RegisteredDevice::withoutGlobalScopes()->create([
            'tenant_id' => $tenant1->id,
            'user_id' => $cashier1->id,
            'device_name' => 'POS-DESK-01',
            'device_fingerprint' => 'mo7i-fp-desktop-01',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);

        app()->instance('current_tenant_id', $tenant1->id);
        $product1 = Product::create([
            'tenant_id' => $tenant1->id,
            'name' => 'Tenant 1 Coffee',
            'barcode' => 'BAR-SYNC-1',
            'price' => 25,
            'purchase_price' => 10,
            'selling_price' => 25,
            'stock_quantity' => 10,
            'min_stock_level' => 2,
            'unit' => 'piece',
            'is_taxable' => false,
        ]);

        app()->instance('current_tenant_id', $tenant2->id);
        $product2 = Product::create([
            'tenant_id' => $tenant2->id,
            'name' => 'Tenant 2 Tea',
            'barcode' => 'BAR-SYNC-2',
            'price' => 30,
            'purchase_price' => 12,
            'selling_price' => 30,
            'stock_quantity' => 20,
            'min_stock_level' => 2,
            'unit' => 'piece',
            'is_taxable' => false,
        ]);

        $eventId = (string) Str::uuid();

        $payload = [
            'terminal_id' => 'POS-DESK-01',
            'tenant_id' => $tenant1->id,
            'device_fingerprint' => 'mo7i-fp-desktop-01',
            'events' => [
                [
                    'event_id' => $eventId,
                    'tenant_id' => $tenant1->id,
                    'terminal_id' => 'POS-DESK-01',
                    'event_type' => 'invoice_created',
                    'timestamp' => now()->toIso8601String(),
                    'payload' => [
                        'clientUuid' => $eventId,
                        'invoiceNumber' => 'OFF-SYNC-001',
                        'subtotal' => 50,
                        'discountTotal' => 0,
                        'taxTotal' => 0,
                        'grandTotal' => 50,
                        'paidAmount' => 50,
                        'remainingAmount' => 0,
                        'paymentMethod' => 'cash',
                        'items' => [
                            [
                                'productId' => $product1->id,
                                'productName' => 'Tenant 1 Coffee',
                                'barcode' => 'BAR-SYNC-1',
                                'quantity' => 2,
                                'unitPrice' => 25,
                                'discount' => 0,
                                'total' => 50,
                            ],
                            [
                                // Cross-tenant product ID attempt must be ignored/isolated
                                'productId' => $product2->id,
                                'productName' => 'Tenant 2 Tea',
                                'barcode' => 'BAR-SYNC-2',
                                'quantity' => 5,
                                'unitPrice' => 30,
                                'discount' => 0,
                                'total' => 150,
                            ],
                        ],
                    ],
                ],
            ],
        ];

        $response = $this->authenticateUser($cashier1)
            ->withHeaders([
                'X-Tenant-ID' => $tenant1->id,
                'X-Device-Fingerprint' => 'mo7i-fp-desktop-01',
            ])
            ->postJson('/api/sync/batch', $payload);

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'processed_event_ids',
            'failed_event_ids',
            'synced_at',
        ]);
        $response->assertJson([
            'processed_event_ids' => [$eventId],
            'failed_event_ids' => [],
        ]);

        // Product 1 stock decremented by 2; Product 2 stock untouched
        $this->assertEquals(8, (int) Product::withoutGlobalScopes()->find($product1->id)->stock_quantity);
        $this->assertEquals(20, (int) Product::withoutGlobalScopes()->find($product2->id)->stock_quantity);

        $invoice = SalesInvoice::withoutGlobalScopes()->where('client_uuid', $eventId)->first();
        $this->assertNotNull($invoice);
        $this->assertEquals($tenant1->id, (int) $invoice->tenant_id);
        $this->assertEquals('OFF-SYNC-001', $invoice->invoice_no);
        $this->assertEquals(50.0, (float) $invoice->total_net);

        // Cross-tenant item must not link to Tenant 2 product
        $crossTenantItem = SalesInvoiceItem::where('invoice_id', $invoice->id)
            ->where('product_name', 'Tenant 2 Tea')
            ->first();
        $this->assertNotNull($crossTenantItem);
        $this->assertNull($crossTenantItem->product_id);

        // Idempotent replay does not double-decrement stock or duplicate log
        $replay = $this->authenticateUser($cashier1)
            ->withHeaders(['X-Tenant-ID' => $tenant1->id])
            ->postJson('/api/sync/batch', $payload);

        $replay->assertStatus(200);
        $replay->assertJson([
            'processed_event_ids' => [$eventId],
            'failed_event_ids' => [],
        ]);

        $this->assertEquals(8, (int) Product::withoutGlobalScopes()->find($product1->id)->stock_quantity);
        $this->assertEquals(1, SyncEventLog::withoutGlobalScopes()->where('event_id', $eventId)->count());
    }
}

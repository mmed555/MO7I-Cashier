<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\JournalEntry;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\RegisteredDevice;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SalesInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OfflineSyncSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantWithPlan(string $slug): Tenant
    {
        $plan = SubscriptionPlan::create([
            'name' => 'Pro ' . $slug,
            'slug' => 'pro-' . $slug,
            'monthly_price' => 199,
            'yearly_price' => 1990,
            'max_devices' => 5,
            'is_active' => true,
        ]);

        return Tenant::create([
            'name' => 'Store ' . $slug,
            'slug' => $slug,
            'subdomain' => $slug,
            'owner_name' => 'Owner ' . $slug,
            'email' => $slug . '@store.test',
            'currency' => 'SAR',
            'vat_rate' => 0,
            'vat_mode' => 'exclusive',
            'is_active' => true,
            'plan_id' => $plan->id,
        ]);
    }

    private function approveDevice(Tenant $tenant, User $user, string $fingerprint): RegisteredDevice
    {
        return RegisteredDevice::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'device_name' => 'Approved POS',
            'device_fingerprint' => $fingerprint,
            'platform' => 'desktop',
            'status' => 'approved',
            'is_approved' => true,
            'is_revoked' => false,
            'last_seen_at' => now(),
        ]);
    }

    public function test_driver_and_unauthorized_role_are_rejected_from_offline_sync(): void
    {
        $tenant = $this->createTenantWithPlan('sync-rbac');

        $driver = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Delivery Driver',
            'email' => 'driver@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'driver',
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $driver, 'fp-driver-01');

        $dummyEvents = [[
            'event_id' => (string) Str::uuid(),
            'event_type' => 'sale_created',
            'payload' => ['items' => []],
            'timestamp' => now()->toIso8601String(),
        ]];

        Sanctum::actingAs($driver);
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-DRV-1',
                'device_fingerprint' => 'fp-driver-01',
                'events' => $dummyEvents,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'SYNC_PERMISSION_DENIED');

        $noPosRole = Role::create([
            'tenant_id' => $tenant->id,
            'name_ar' => 'عارض فقط',
            'name_en' => 'Viewer Role',
            'is_active' => true,
        ]);
        $viewer = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Viewer User',
            'email' => 'viewer@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'role_id' => $noPosRole->id,
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $viewer, 'fp-viewer-01');

        Sanctum::actingAs($viewer);
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-VIEW-1',
                'device_fingerprint' => 'fp-viewer-01',
                'events' => $dummyEvents,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'SYNC_PERMISSION_DENIED');
    }

    public function test_missing_or_unknown_device_fingerprint_is_rejected_and_never_auto_approved(): void
    {
        $tenant = $this->createTenantWithPlan('sync-device');
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier',
            'email' => 'cashier-dev@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);

        $dummyEvents = [[
            'event_id' => (string) Str::uuid(),
            'event_type' => 'sale_created',
            'payload' => ['items' => []],
            'timestamp' => now()->toIso8601String(),
        ]];

        // 1. Missing device_fingerprint -> 403
        Sanctum::actingAs($cashier);
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-NO-FP',
                'events' => $dummyEvents,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'DEVICE_FINGERPRINT_REQUIRED');

        // 2. Unknown fingerprint -> registered as pending (is_approved=false), rejected with 403
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-ROGUE',
                'device_fingerprint' => 'fp-unknown-rogue-999',
                'events' => $dummyEvents,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'DEVICE_PENDING_APPROVAL');

        $device = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('device_fingerprint', 'fp-unknown-rogue-999')
            ->first();

        $this->assertNotNull($device);
        $this->assertFalse((bool) $device->is_approved);
        $this->assertSame('pending', $device->status);
    }

    public function test_offline_sync_ignores_client_conversion_factor_and_uses_db_product_unit_factor(): void
    {
        $tenant = $this->createTenantWithPlan('sync-factor');
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier Factor',
            'email' => 'cashier-factor@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $cashier, 'fp-factor-01');

        app()->instance('current_tenant_id', $tenant->id);
        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-FAC',
            'name' => 'Main Warehouse',
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Luxury Carton Item',
            'barcode' => 'CARTON-BASE',
            'price' => 50,
            'selling_price' => 50,
            'stock_quantity' => 100,
            'is_taxable' => false,
        ]);
        $cartonUnit = ProductUnit::create([
            'tenant_id' => $tenant->id,
            'product_id' => $product->id,
            'name' => 'Carton 24',
            'unit_type' => 'package',
            'factor' => 24,
            'selling_price' => 1000,
            'purchase_price' => 700,
            'barcode' => 'CARTON-24',
        ]);
        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 100,
        ]);

        $eventId = (string) Str::uuid();
        Sanctum::actingAs($cashier);
        $res = $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-FAC-1',
                'device_fingerprint' => 'fp-factor-01',
                'events' => [
                    [
                        'event_id' => $eventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'warehouse_id' => $warehouse->id,
                            'payment_method' => 'cash',
                            'subtotal' => 1000,
                            'grand_total' => 1000,
                            'paid_amount' => 1000,
                            'items' => [
                                [
                                    'product_id' => $product->id,
                                    'product_unit_id' => $cartonUnit->id,
                                    'quantity' => 1,
                                    'conversion_factor' => 0.001, // Tampered factor!
                                    'unit_price' => 1000,
                                    'total' => 1000,
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $res->assertStatus(200)
            ->assertJsonPath('processed_event_ids.0', $eventId)
            ->assertJsonCount(0, 'failed_event_ids');

        // Must deduct 24 units (100 - 24 = 76), NOT 0.001
        $this->assertEquals(76.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);
        $this->assertDatabaseHas('sales_invoice_items', [
            'product_id' => $product->id,
            'product_unit_id' => $cartonUnit->id,
            'conversion_factor' => 24,
            'base_quantity' => 24,
        ]);
    }

    public function test_offline_sync_rejects_price_tampering_recomputes_totals_binds_cashier_and_posts_safe_and_gl(): void
    {
        $tenant = $this->createTenantWithPlan('sync-fin');
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Real Cashier',
            'email' => 'real-cashier@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $victimCashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Victim Cashier',
            'email' => 'victim-cashier@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $cashier, 'fp-fin-01');

        app()->instance('current_tenant_id', $tenant->id);
        $warehouse = Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-FIN',
            'name' => 'Main Warehouse',
            'status' => 'active',
        ]);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Gold Watch',
            'barcode' => 'WATCH-1000',
            'price' => 1000,
            'selling_price' => 1000,
            'purchase_price' => 600,
            'stock_quantity' => 10,
            'is_taxable' => false,
        ]);
        WarehouseInventory::create([
            'tenant_id' => $tenant->id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'quantity' => 10,
        ]);
        $safe = Safe::create([
            'tenant_id' => $tenant->id,
            'name' => 'POS Drawer',
            'type' => 'pos_drawer',
            'currency_code' => 'SAR',
            'current_balance' => 100,
            'status' => 'active',
        ]);
        ChartOfAccount::create([
            'tenant_id' => $tenant->id,
            'code' => '1112',
            'name_ar' => 'درج الكاشير',
            'name_en' => 'POS Cash',
            'type' => 'asset',
            'nature' => 'debit',
            'current_balance' => 0,
        ]);
        ChartOfAccount::create([
            'tenant_id' => $tenant->id,
            'code' => '4101',
            'name_ar' => 'إيرادات المبيعات',
            'name_en' => 'Sales Revenue',
            'type' => 'revenue',
            'nature' => 'credit',
            'current_balance' => 0,
        ]);

        // 1. Price tampering (0.01 instead of 1000) MUST fail the event without creating invoice or deducting stock
        $tamperedEventId = (string) Str::uuid();
        Sanctum::actingAs($cashier);
        $tamperedRes = $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-FIN-1',
                'device_fingerprint' => 'fp-fin-01',
                'events' => [
                    [
                        'event_id' => $tamperedEventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'warehouse_id' => $warehouse->id,
                            'payment_method' => 'cash',
                            'cashier_id' => $victimCashier->id,
                            'subtotal' => 0.01,
                            'grand_total' => 0.01,
                            'paid_amount' => 0.01,
                            'items' => [
                                [
                                    'product_id' => $product->id,
                                    'quantity' => 1,
                                    'unit_price' => 0.01,
                                    'total' => 0.01,
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $tamperedRes->assertStatus(200)
            ->assertJsonCount(0, 'processed_event_ids')
            ->assertJsonCount(1, 'failed_event_ids');
        $this->assertSame(0, SalesInvoice::withoutGlobalScopes()->where('client_uuid', $tamperedEventId)->count());
        $this->assertEquals(10.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);

        // 2. Valid catalog price with forged grand_total (0.01) & forged cashier_id -> server recomputes total=1000, binds real cashier, posts Safe + GL
        $validEventId = (string) Str::uuid();
        $validRes = $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-FIN-1',
                'device_fingerprint' => 'fp-fin-01',
                'events' => [
                    [
                        'event_id' => $validEventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'warehouse_id' => $warehouse->id,
                            'payment_method' => 'cash',
                            'cashier_id' => $victimCashier->id, // Forged!
                            'subtotal' => 0.01, // Forged!
                            'grand_total' => 0.01, // Forged!
                            'paid_amount' => 1000,
                            'items' => [
                                [
                                    'product_id' => $product->id,
                                    'quantity' => 1,
                                    'unit_price' => 1000,
                                    'total' => 0.01, // Forged!
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $validRes->assertStatus(200)
            ->assertJsonPath('processed_event_ids.0', $validEventId)
            ->assertJsonCount(0, 'failed_event_ids');

        $invoice = SalesInvoice::withoutGlobalScopes()->where('client_uuid', $validEventId)->firstOrFail();
        $this->assertEquals(1000.0, (float) $invoice->total_net);
        $this->assertEquals(1000.0, (float) $invoice->subtotal);
        $this->assertSame($cashier->id, (int) $invoice->cashier_id);

        // Safe balance credited (+1000 => 1100) and GL entry posted
        $this->assertEquals(1100.0, (float) Safe::withoutGlobalScopes()->findOrFail($safe->id)->current_balance);
        $this->assertSame(1, SafeTransaction::withoutGlobalScopes()->where('source_document_type', 'SalesInvoice')->where('source_document_id', $invoice->id)->count());
        $this->assertSame(1, JournalEntry::withoutGlobalScopes()->where('source_document_type', 'SalesInvoice')->where('source_document_id', $invoice->id)->count());

        // 3. Replaying same event_id does NOT double-credit Safe or double-deduct stock
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-FIN-1',
                'device_fingerprint' => 'fp-fin-01',
                'events' => [
                    [
                        'event_id' => $validEventId,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'warehouse_id' => $warehouse->id,
                            'payment_method' => 'cash',
                            'items' => [
                                [
                                    'product_id' => $product->id,
                                    'quantity' => 1,
                                    'unit_price' => 1000,
                                ],
                            ],
                        ],
                    ],
                ],
            ])
            ->assertStatus(200)
            ->assertJsonPath('processed_event_ids.0', $validEventId);

        $this->assertEquals(9.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);
        $this->assertEquals(1100.0, (float) Safe::withoutGlobalScopes()->findOrFail($safe->id)->current_balance);
        $this->assertSame(1, SafeTransaction::withoutGlobalScopes()->where('source_document_type', 'SalesInvoice')->where('source_document_id', $invoice->id)->count());

        // 4. Verify price tampering audit log persisted EVEN AFTER transaction rollback
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'sync.price_tampering_rejected',
            'tenant_id' => $tenant->id,
            'actor_id' => $cashier->id,
        ]);
    }

    public function test_offline_sync_blocks_cash_underpayment_unverified_credit_and_empty_items(): void
    {
        $tenant = $this->createTenantWithPlan('sync-pay');
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier Pay',
            'email' => 'cashier-pay@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $cashier, 'fp-pay-01');

        app()->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Laptop',
            'price' => 1000,
            'selling_price' => 1000,
            'stock_quantity' => 5,
            'is_taxable' => false,
        ]);

        Sanctum::actingAs($cashier);

        $blacklistedCustomer = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-BL-1',
            'name' => 'Blacklisted Buyer',
            'phone_1' => '01099990001',
            'credit_limit' => 5000,
            'current_balance' => 100,
            'credit_status' => 'blacklisted',
            'is_active' => true,
        ]);
        $inactiveCustomer = Customer::create([
            'tenant_id' => $tenant->id,
            'code' => 'CUST-IN-1',
            'name' => 'Inactive Buyer',
            'phone_1' => '01099990002',
            'credit_limit' => 5000,
            'current_balance' => 50,
            'credit_status' => 'active',
            'is_active' => false,
        ]);

        // 1. Cash sale with paid_amount: 0 -> rejected (blocks cash skimming)
        $e1 = (string) Str::uuid();
        // 2. Credit sale without verified customer_id -> rejected
        $e2 = (string) Str::uuid();
        // 3. Empty items array -> rejected
        $e3 = (string) Str::uuid();
        // 4. Credit sale for blacklisted customer -> rejected
        $e4 = (string) Str::uuid();
        // 5. Credit sale for deactivated customer -> rejected
        $e5 = (string) Str::uuid();

        $res = $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-PAY-1',
                'device_fingerprint' => 'fp-pay-01',
                'events' => [
                    [
                        'event_id' => $e1,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'payment_method' => 'cash',
                            'paid_amount' => 0,
                            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
                        ],
                    ],
                    [
                        'event_id' => $e2,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'payment_method' => 'credit',
                            'paid_amount' => 0,
                            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
                        ],
                    ],
                    [
                        'event_id' => $e3,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'payment_method' => 'cash',
                            'grand_total' => 5000,
                            'items' => [],
                        ],
                    ],
                    [
                        'event_id' => $e4,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'payment_method' => 'credit',
                            'customer_id' => $blacklistedCustomer->id,
                            'paid_amount' => 0,
                            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
                        ],
                    ],
                    [
                        'event_id' => $e5,
                        'event_type' => 'invoice_created',
                        'timestamp' => now()->toIso8601String(),
                        'payload' => [
                            'payment_method' => 'credit',
                            'customer_id' => $inactiveCustomer->id,
                            'paid_amount' => 0,
                            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000]],
                        ],
                    ],
                ],
            ]);

        $res->assertStatus(200)
            ->assertJsonCount(0, 'processed_event_ids')
            ->assertJsonCount(5, 'failed_event_ids');

        $this->assertSame(0, SalesInvoice::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());
        $this->assertEquals(5.0, (float) Product::withoutGlobalScopes()->findOrFail($product->id)->stock_quantity);
        $this->assertEquals(100.0, (float) Customer::withoutGlobalScopes()->findOrFail($blacklistedCustomer->id)->current_balance);
        $this->assertEquals(50.0, (float) Customer::withoutGlobalScopes()->findOrFail($inactiveCustomer->id)->current_balance);
    }

    public function test_login_with_unknown_device_does_not_auto_approve_for_offline_sync(): void
    {
        $tenant = $this->createTenantWithPlan('sync-login-dev');
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier Login',
            'email' => 'cashier-login@store.test',
            'password' => Hash::make('secret1234'),
            'user_type' => 'cashier',
            'is_active' => true,
            'two_factor_enabled' => false,
            'two_factor_type' => 'none',
        ]);

        // Login with brand new rogue fingerprint
        $loginRes = $this->postJson('/api/auth/login', [
            'email' => $cashier->email,
            'password' => 'secret1234',
            'device_name' => 'Rogue Laptop',
            'device_fingerprint' => 'fp-login-rogue-1',
        ]);
        $loginRes->assertStatus(200);
        $token = (string) $loginRes->json('token');

        $device = RegisteredDevice::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('device_fingerprint', 'fp-login-rogue-1')
            ->firstOrFail();
        $this->assertFalse((bool) $device->is_approved);
        $this->assertSame('pending', $device->status);

        // Using that same fingerprint on /api/sync/batch MUST still fail with 403 DEVICE_PENDING_APPROVAL
        $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'X-Tenant-ID' => (string) $tenant->id,
        ])->postJson('/api/sync/batch', [
            'terminal_id' => 'POS-ROGUE',
            'device_fingerprint' => 'fp-login-rogue-1',
            'events' => [[
                'event_id' => (string) Str::uuid(),
                'event_type' => 'sale_created',
                'payload' => ['items' => []],
                'timestamp' => now()->toIso8601String(),
            ]],
        ])->assertStatus(403)->assertJsonPath('code', 'DEVICE_PENDING_APPROVAL');
    }

    public function test_inventory_ledger_ignores_untrusted_explicit_conversion_factor_when_unit_is_null(): void
    {
        $ledger = app(\App\Services\Inventory\InventoryLedgerService::class);
        $this->assertSame(1.0, $ledger->resolveConversionFactor(null, 0.001));
        $this->assertSame(1.0, $ledger->resolveConversionFactor(null, 999));
    }

    public function test_taxable_synced_sale_posts_output_vat_to_canonical_account_2120(): void
    {
        $tenant = $this->createTenantWithPlan('sync-vat');
        $tenant->update(['vat_rate' => 15, 'vat_mode' => 'exclusive']);
        $cashier = User::create([
            'tenant_id' => $tenant->id,
            'name' => 'Cashier VAT',
            'email' => 'cashier-vat@store.test',
            'password' => Hash::make('secret123'),
            'user_type' => 'cashier',
            'is_active' => true,
        ]);
        $this->approveDevice($tenant, $cashier, 'fp-vat-01');

        app()->instance('current_tenant_id', $tenant->id);
        $product = Product::create([
            'tenant_id' => $tenant->id,
            'name' => 'Taxable Item',
            'price' => 100,
            'selling_price' => 100,
            'stock_quantity' => 10,
            'is_taxable' => true,
        ]);
        ChartOfAccount::create([
            'tenant_id' => $tenant->id,
            'code' => '1112',
            'name_ar' => 'درج الكاشير',
            'name_en' => 'POS Cash',
            'type' => 'asset',
            'nature' => 'debit',
            'current_balance' => 0,
        ]);
        ChartOfAccount::create([
            'tenant_id' => $tenant->id,
            'code' => '4101',
            'name_ar' => 'المبيعات',
            'name_en' => 'Sales',
            'type' => 'revenue',
            'nature' => 'credit',
            'current_balance' => 0,
        ]);
        $vatAccount = ChartOfAccount::create([
            'tenant_id' => $tenant->id,
            'code' => '2120',
            'name_ar' => 'ضريبة القيمة المضافة المستحقة',
            'name_en' => 'Output VAT',
            'type' => 'liability',
            'nature' => 'credit',
            'current_balance' => 0,
        ]);

        $eventId = (string) Str::uuid();
        Sanctum::actingAs($cashier);
        $this->withHeaders(['X-Tenant-ID' => (string) $tenant->id])
            ->postJson('/api/sync/batch', [
                'terminal_id' => 'POS-VAT-1',
                'device_fingerprint' => 'fp-vat-01',
                'events' => [[
                    'event_id' => $eventId,
                    'event_type' => 'invoice_created',
                    'timestamp' => now()->toIso8601String(),
                    'payload' => [
                        'payment_method' => 'cash',
                        'paid_amount' => 115,
                        'items' => [[
                            'product_id' => $product->id,
                            'quantity' => 1,
                            'unit_price' => 100,
                        ]],
                    ],
                ]],
            ])
            ->assertStatus(200)
            ->assertJsonPath('processed_event_ids.0', $eventId);

        $this->assertEquals(15.0, (float) ChartOfAccount::withoutGlobalScopes()->findOrFail($vatAccount->id)->current_balance);
    }
}


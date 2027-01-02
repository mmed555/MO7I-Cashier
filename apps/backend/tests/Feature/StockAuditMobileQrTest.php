<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\DamagedGoods;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductUnit;
use App\Models\StockAudit;
use App\Models\StockAuditItem;
use App\Models\StockAuditMobileSession;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\Inventory\DocumentSequenceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class StockAuditMobileQrTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant1;
    protected Tenant $tenant2;
    protected User $manager1;
    protected User $manager2;
    protected Warehouse $wh1;
    protected Warehouse $wh1b;
    protected Warehouse $wh2;
    protected Product $prodA;
    protected Product $prodB;
    protected Product $prodTenant2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant1 = Tenant::create([
            'name' => 'Alpha Store',
            'slug' => 'alpha-store',
            'owner_name' => 'Alpha Owner',
            'email' => 'alpha@example.com',
            'phone' => '0500000001',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->tenant2 = Tenant::create([
            'name' => 'Beta Store',
            'slug' => 'beta-store',
            'owner_name' => 'Beta Owner',
            'email' => 'beta@example.com',
            'phone' => '0500000002',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->manager1 = User::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Manager Alpha',
            'email' => 'manager@alpha.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        $this->manager2 = User::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Manager Beta',
            'email' => 'manager@beta.com',
            'password' => Hash::make('secret123'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant1->id);

        $this->wh1 = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-A1',
            'name' => 'Main Alpha WH',
            'status' => 'active',
        ]);

        $this->wh1b = Warehouse::create([
            'tenant_id' => $this->tenant1->id,
            'code' => 'WH-A2',
            'name' => 'Branch Alpha WH',
            'status' => 'active',
        ]);

        $this->prodA = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Water Pack',
            'barcode' => 'WATER-001',
            'price' => 12.00,
            'purchase_price' => 8.00,
            'stock_quantity' => 50.00,
            'unit' => 'حبة',
            'min_stock_level' => 5.00,
        ]);

        $this->prodB = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'Juice Box',
            'barcode' => 'JUICE-002',
            'price' => 6.00,
            'purchase_price' => 4.00,
            'stock_quantity' => 20.00,
            'unit' => 'حبة',
            'min_stock_level' => 5.00,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->prodA->id,
            'quantity' => 50.00,
        ]);

        WarehouseInventory::create([
            'tenant_id' => $this->tenant1->id,
            'warehouse_id' => $this->wh1->id,
            'product_id' => $this->prodB->id,
            'quantity' => 20.00,
        ]);

        app()->instance('current_tenant_id', $this->tenant2->id);

        $this->wh2 = Warehouse::create([
            'tenant_id' => $this->tenant2->id,
            'code' => 'WH-B1',
            'name' => 'Main Beta WH',
            'status' => 'active',
        ]);

        $this->prodTenant2 = Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'Beta Oil',
            'barcode' => 'BETA-OIL-99',
            'price' => 20.00,
            'purchase_price' => 14.00,
            'stock_quantity' => 10.00,
            'unit' => 'حبة',
        ]);
    }

    protected function asManager(User $user, int $tenantId): self
    {
        return $this->actingAs($user, 'sanctum')
            ->withHeaders(['X-Tenant-ID' => $tenantId]);
    }

    protected function extractTokenFromUrl(string $url): string
    {
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        return (string) ($query['t'] ?? '');
    }

    public function test_qr_session_hash_only_storage_preview_and_single_use_claim(): void
    {
        $auditRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', [
                'warehouse_id' => $this->wh1->id,
                'type' => 'guided',
            ]);
        $auditRes->assertStatus(201);
        $auditId = $auditRes->json('data.id');

        $qrRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", [
                'ttl_minutes' => 30,
                'label' => 'جوال الموظف 1',
            ]);
        $qrRes->assertStatus(201);
        $rawToken = $this->extractTokenFromUrl($qrRes->json('data.url'));
        $this->assertNotEmpty($rawToken);
        $this->assertStringStartsWith('data:image/svg+xml', (string) $qrRes->json('data.qr_svg_data_uri'));

        $session = StockAuditMobileSession::withoutGlobalScopes()->findOrFail($qrRes->json('data.session.id'));
        $this->assertSame(hash('sha256', $rawToken), $session->token_hash);
        $this->assertNotSame($rawToken, $session->token_hash);

        // Preview does NOT consume token
        $previewRes = $this->getJson("/api/mobile-audit/preview?t={$rawToken}");
        $previewRes->assertStatus(200)
            ->assertJsonPath('data.warehouse_name', 'Main Alpha WH')
            ->assertJsonPath('data.requires_pin', false);

        $this->assertNull($session->fresh()->consumed_at);

        // First claim succeeds and consumes token atomically
        $claim1 = $this->postJson('/api/mobile-audit/claim', [
            'token' => $rawToken,
            'counter_name' => 'أحمد',
        ]);
        $claim1->assertStatus(200);
        $workingToken = (string) $claim1->json('data.session_token');
        $this->assertNotEmpty($workingToken);

        $session->refresh();
        $this->assertNotNull($session->consumed_at);
        $this->assertSame(hash('sha256', $workingToken), $session->session_token_hash);
        $this->assertNotSame($workingToken, $session->session_token_hash);

        // Second claim with same QR token is rejected (410)
        $claim2 = $this->postJson('/api/mobile-audit/claim', [
            'token' => $rawToken,
            'counter_name' => 'خالد',
        ]);
        $claim2->assertStatus(410)
            ->assertJsonPath('code', 'TOKEN_ALREADY_USED');
    }

    public function test_qr_pin_lockout_and_revoke_and_expiry(): void
    {
        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');

        // 1. PIN lockout after 5 wrong attempts
        $pinQr = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", [
                'ttl_minutes' => 30,
                'pin' => '4321',
            ]);
        $pinToken = $this->extractTokenFromUrl($pinQr->json('data.url'));

        for ($i = 1; $i <= 4; $i++) {
            $this->postJson('/api/mobile-audit/claim', ['token' => $pinToken, 'pin' => '9999'])
                ->assertStatus(403)
                ->assertJsonPath('code', 'INVALID_PIN');
        }
        $this->postJson('/api/mobile-audit/claim', ['token' => $pinToken, 'pin' => '9999'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PIN_LOCKED');

        // Even correct PIN fails after lockout
        $this->postJson('/api/mobile-audit/claim', ['token' => $pinToken, 'pin' => '4321'])
            ->assertStatus(410)
            ->assertJsonPath('code', 'TOKEN_REVOKED');

        // 2. Manager revoke invalidates active working session token
        $qr2 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 30]);
        $sid2 = $qr2->json('data.session.id');
        $raw2 = $this->extractTokenFromUrl($qr2->json('data.url'));
        $workToken = (string) $this->postJson('/api/mobile-audit/claim', ['token' => $raw2])
            ->assertStatus(200)
            ->json('data.session_token');

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions/{$sid2}/revoke")
            ->assertStatus(200);

        $this->withHeaders(['X-Audit-Session' => $workToken])
            ->getJson('/api/mobile-audit/session')
            ->assertStatus(401);

        // 3. Expired QR returns 410 TOKEN_EXPIRED
        $qr3 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 5]);
        $sid3 = $qr3->json('data.session.id');
        $raw3 = $this->extractTokenFromUrl($qr3->json('data.url'));

        StockAuditMobileSession::withoutGlobalScopes()
            ->whereKey($sid3)
            ->update(['expires_at' => now()->subMinute()]);

        $this->postJson('/api/mobile-audit/claim', ['token' => $raw3])
            ->assertStatus(410)
            ->assertJsonPath('code', 'TOKEN_EXPIRED');
    }

    public function test_blind_audit_secrecy_on_mobile_and_admin_default_show(): void
    {
        $startRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', [
                'warehouse_id' => $this->wh1->id,
                'type' => 'blind',
            ]);
        $startRes->assertStatus(201);
        $auditId = $startRes->json('data.id');

        // Blind starts with counted_items = 0 and null counted_quantity
        $this->assertSame(0, $startRes->json('data.counted_items'));
        $this->assertTrue($startRes->json('data.blind_masked'));
        $this->assertNull($startRes->json('data.items.0.system_quantity'));
        $this->assertNull($startRes->json('data.items.0.counted_quantity'));
        $this->assertNull($startRes->json('data.items.0.variance'));

        // Explicit reveal_blind=1 unlocks server-side for manager
        $revealRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/audits/{$auditId}?reveal_blind=1");
        $revealRes->assertStatus(200)
            ->assertJsonPath('data.blind_masked', false);
        $this->assertNotNull($revealRes->json('data.items.0.system_quantity'));

        // Mobile QR NEVER leaks system_quantity on blind audit even with ?reveal_blind=1
        $qrRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 30]);
        $rawToken = $this->extractTokenFromUrl($qrRes->json('data.url'));
        $sessionToken = (string) $this->postJson('/api/mobile-audit/claim', ['token' => $rawToken])
            ->json('data.session_token');

        $mobileSessionRes = $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->getJson('/api/mobile-audit/session?reveal_blind=1');
        $mobileSessionRes->assertStatus(200);
        $this->assertNull($mobileSessionRes->json('data.audit.items.0.system_quantity'));

        $mobileLookup = $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->getJson('/api/mobile-audit/lookup?code=WATER-001&reveal_blind=1');
        $mobileLookup->assertStatus(200);
        $this->assertNull($mobileLookup->json('data.system_quantity'));

        // Idempotent offline mutation guard
        $save1 = $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->postJson('/api/mobile-audit/items', [
                'items' => [
                    [
                        'product_id' => $this->prodA->id,
                        'counted_quantity' => 3,
                        'mode' => 'add',
                        'client_mutation_id' => 'mut-xyz-1',
                    ],
                ],
            ]);
        $save1->assertStatus(200);
        $this->assertEquals(3.0, (float) $save1->json('data.items.0.counted_quantity'));

        // Replaying the exact same mutation ID must NOT double-add
        $save2 = $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->postJson('/api/mobile-audit/items', [
                'items' => [
                    [
                        'product_id' => $this->prodA->id,
                        'counted_quantity' => 3,
                        'mode' => 'add',
                        'client_mutation_id' => 'mut-xyz-1',
                    ],
                ],
            ]);
        $save2->assertStatus(200);
        $this->assertEquals(3.0, (float) $save2->json('data.items.0.counted_quantity'));

        // Submit closes session and does NOT change warehouse stock (still 50)
        $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->postJson('/api/mobile-audit/submit')
            ->assertStatus(200);

        $invA = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->prodA->id)
            ->first();
        $this->assertEquals(50.0, (float) $invA->quantity);

        $this->withHeaders(['X-Audit-Session' => $sessionToken])
            ->getJson('/api/mobile-audit/session')
            ->assertStatus(401);
    }

    public function test_blind_uncounted_items_stay_null_and_skipped_on_complete(): void
    {
        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'blind'])
            ->json('data.id');

        // Count only prodA (50 -> 45); leave prodB uncounted (null)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [['product_id' => $this->prodA->id, 'counted_quantity' => 45]],
            ])
            ->assertStatus(200);

        // Policy 'zero' requires explicit confirm flag
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete", [
                'uncounted_policy' => 'zero',
            ])
            ->assertStatus(422)
            ->assertJsonPath('code', 'CONFIRM_ZERO_REQUIRED');

        // Default 'skip' adjusts prodA to 45 and leaves prodB untouched at 20
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete")
            ->assertStatus(200);

        $invA = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)->where('product_id', $this->prodA->id)->first();
        $invB = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)->where('product_id', $this->prodB->id)->first();

        $this->assertEquals(45.0, (float) $invA->quantity);
        $this->assertEquals(20.0, (float) $invB->quantity);
    }

    public function test_secondary_barcode_resolution_with_conversion_factor(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        $cartonUnit = ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $this->prodA->id,
            'name' => 'كرتون 12',
            'unit_type' => 'carton',
            'factor' => 12,
        ]);

        ProductBarcode::create([
            'tenant_id' => $this->tenant1->id,
            'product_unit_id' => $cartonUnit->id,
            'barcode' => 'CARTON-WATER-12',
            'type' => 'carton',
            'is_primary' => false,
        ]);

        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');

        $scanRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/scan", [
                'barcode' => 'CARTON-WATER-12',
                'mode' => 'increment',
                'quantity' => 2,
            ]);

        $scanRes->assertStatus(200)
            ->assertJsonPath('data.is_secondary', true);
        $this->assertEquals(12.0, (float) $scanRes->json('data.conversion_factor'));
        $this->assertEquals(24.0, (float) $scanRes->json('data.item.counted_quantity'));

        // Mobile lookup also resolves secondary barcode
        $qrRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 30]);
        $workToken = (string) $this->postJson('/api/mobile-audit/claim', [
            'token' => $this->extractTokenFromUrl($qrRes->json('data.url')),
        ])->json('data.session_token');

        $lookup = $this->withHeaders(['X-Audit-Session' => $workToken])
            ->getJson('/api/mobile-audit/lookup?code=CARTON-WATER-12');
        $lookup->assertStatus(200)
            ->assertJsonPath('data.is_secondary', true);
        $this->assertEquals(12.0, (float) $lookup->json('data.conversion_factor'));
    }

    public function test_inventory_ledger_syncs_catalog_stock_across_all_four_operations(): void
    {
        // 1. Adjust: set prodA in wh1 from 50 -> 60 (catalog becomes 60)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/adjust', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->prodA->id,
                'type' => 'adjust',
                'quantity' => 60,
            ])->assertStatus(200);
        $this->assertEquals(60.0, (float) $this->prodA->fresh()->stock_quantity);

        // 2. Transfer 15 from wh1 -> wh1b (catalog total stays 60)
        $trfId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $this->wh1->id,
                'to_warehouse_id' => $this->wh1b->id,
                'items' => [['product_id' => $this->prodA->id, 'quantity' => 15]],
            ])->assertStatus(201)->json('data.id');

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$trfId}/approve")->assertStatus(200);
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$trfId}/receive")->assertStatus(200);
        $this->assertEquals(60.0, (float) $this->prodA->fresh()->stock_quantity);

        // 3. Damaged goods: remove 5 from wh1 (catalog becomes 55)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/waste', [
                'warehouse_id' => $this->wh1->id,
                'product_id' => $this->prodA->id,
                'quantity' => 5,
                'cost_value' => 8,
                'reason' => 'damaged',
            ])->assertStatus(201);
        $this->assertEquals(55.0, (float) $this->prodA->fresh()->stock_quantity);

        // 4. Audit in wh1: prodA is 40, physical count 37 (-3) => catalog becomes 52
        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [['product_id' => $this->prodA->id, 'counted_quantity' => 37]],
            ])->assertStatus(200);
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete")->assertStatus(200);

        $this->assertEquals(52.0, (float) $this->prodA->fresh()->stock_quantity);
    }

    public function test_document_sequences_are_atomic_and_unique_per_tenant(): void
    {
        $seq = app(DocumentSequenceService::class);

        $a1 = $seq->nextNumber($this->tenant1->id, 'AUD');
        $a2 = $seq->nextNumber($this->tenant1->id, 'AUD');
        $b1 = $seq->nextNumber($this->tenant2->id, 'AUD');

        $this->assertNotSame($a1, $a2);
        $this->assertStringStartsWith('AUD-', $a1);
        $this->assertStringStartsWith('AUD-', $b1);
        $this->assertSame($a1, $b1); // independent sequence per tenant
    }

    public function test_transfer_receive_requires_approved_and_validates_partial_bounds(): void
    {
        $trfRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/transfers', [
                'from_warehouse_id' => $this->wh1->id,
                'to_warehouse_id' => $this->wh1b->id,
                'items' => [['product_id' => $this->prodA->id, 'quantity' => 10]],
            ]);
        $trfId = $trfRes->json('data.id');

        // Reject receiving directly from 'pending'
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$trfId}/receive")
            ->assertStatus(422);

        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$trfId}/approve")
            ->assertStatus(200);

        // Reject over-receiving beyond requested quantity
        $itemId = $trfRes->json('data.items.0.id');
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/transfers/{$trfId}/receive", [
                'items' => [['id' => $itemId, 'received_quantity' => 99]],
            ])
            ->assertStatus(422);
    }

    public function test_delta_reconciliation_preserves_live_movements_during_audit(): void
    {
        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');

        // Count prodA as 48 while live stock is 50 (delta = -2)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [['product_id' => $this->prodA->id, 'counted_quantity' => 48]],
            ])
            ->assertStatus(200);

        // Simulate a live POS sale of 5 units occurring AFTER counting (50 -> 45)
        WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->prodA->id)
            ->update(['quantity' => 45.00]);

        // Delta mode applies -2 onto live 45 => 43 (preserves the sale of 5!)
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete", [
                'reconcile_mode' => 'delta',
            ])
            ->assertStatus(200);

        $invA = WarehouseInventory::withoutGlobalScopes()
            ->where('warehouse_id', $this->wh1->id)
            ->where('product_id', $this->prodA->id)
            ->first();
        $this->assertEquals(43.0, (float) $invA->quantity);
    }

    public function test_quick_product_edit_auto_waste_csv_export_cancel_and_tenant_isolation(): void
    {
        $auditRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', [
                'warehouse_id' => $this->wh1->id,
                'type' => 'guided',
                'auto_create_waste' => true,
            ]);
        $auditId = $auditRes->json('data.id');

        // Set count 45 on prodA (snapshot 50 => variance -5)
        $updateRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/items", [
                'items' => [['product_id' => $this->prodA->id, 'counted_quantity' => 45]],
            ]);
        $itemA = collect($updateRes->json('data.items'))->firstWhere('product_id', $this->prodA->id);

        // Quick product edit changes purchase_price 8 -> 10 without clearing count
        $editRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->patchJson("/api/inventory/audits/{$auditId}/items/{$itemA['id']}/product", [
                'purchase_price' => 10.00,
                'name' => 'Water Pack Updated',
            ]);
        $editRes->assertStatus(200);
        $updatedItemA = collect($editRes->json('data.items'))->firstWhere('product_id', $this->prodA->id);
        $this->assertEquals(45.0, (float) $updatedItemA['counted_quantity']);
        $this->assertEquals(-50.0, (float) $updatedItemA['variance_value']);

        // CSV export contains UTF-8 BOM
        $csvRes = $this->asManager($this->manager1, $this->tenant1->id)
            ->get("/api/inventory/audits/{$auditId}/export");
        $csvRes->assertStatus(200);
        $content = $csvRes->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $content);
        $this->assertStringContainsString('Water Pack Updated', $content);

        // Complete creates linked damaged_goods record for shortage
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/complete", [
                'auto_create_waste' => true,
            ])->assertStatus(200);

        $waste = DamagedGoods::withoutGlobalScopes()
            ->where('source_audit_id', $auditId)
            ->where('product_id', $this->prodA->id)
            ->first();
        $this->assertNotNull($waste);
        $this->assertEquals(5.0, (float) $waste->quantity);
        $this->assertEquals(50.0, (float) $waste->total_cost);

        // Open another audit, generate QR, verify tenant isolation, then cancel revokes QR
        $audit2Id = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');

        $qr2 = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$audit2Id}/mobile-sessions", ['ttl_minutes' => 30]);
        $raw2 = $this->extractTokenFromUrl($qr2->json('data.url'));
        $work2 = (string) $this->postJson('/api/mobile-audit/claim', ['token' => $raw2])
            ->json('data.session_token');

        // Mobile session from Tenant 1 cannot lookup Tenant 2 product
        $this->withHeaders(['X-Audit-Session' => $work2])
            ->getJson('/api/mobile-audit/lookup?code=BETA-OIL-99')
            ->assertStatus(404);

        // Tenant 2 manager cannot access Tenant 1 audit
        $this->asManager($this->manager2, $this->tenant2->id)
            ->getJson("/api/inventory/audits/{$audit2Id}")
            ->assertStatus(404);

        // Cancelling audit2 immediately revokes mobile session
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$audit2Id}/cancel", ['reason' => 'Testing cancel'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'cancelled');

        $this->withHeaders(['X-Audit-Session' => $work2])
            ->getJson('/api/mobile-audit/session')
            ->assertStatus(401);
    }

    public function test_longer_ttl_carries_over_to_claimed_working_session_and_enforces_max(): void
    {
        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'guided'])
            ->json('data.id');

        // Exceeding 7 days (10080 minutes) fails validation
        $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", [
                'ttl_minutes' => 10081,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['ttl_minutes']);

        // 7-day QR keeps the claimed mobile working session alive for ~7 days
        $longQr = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", [
                'ttl_minutes' => 10080,
                'label' => 'جرد أسبوعي',
            ]);
        $longQr->assertStatus(201);
        $longToken = $this->extractTokenFromUrl($longQr->json('data.url'));

        $this->postJson('/api/mobile-audit/claim', ['token' => $longToken])
            ->assertStatus(200);

        $longSession = StockAuditMobileSession::withoutGlobalScopes()->findOrFail($longQr->json('data.session.id'));
        $this->assertNotNull($longSession->session_expires_at);
        $this->assertGreaterThan(now()->addMinutes(10020), $longSession->session_expires_at);

        // Short TTL (30 minutes) still receives minimum 4-hour working session
        $shortQr = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", [
                'ttl_minutes' => 30,
            ]);
        $shortQr->assertStatus(201);
        $shortToken = $this->extractTokenFromUrl($shortQr->json('data.url'));

        $this->postJson('/api/mobile-audit/claim', ['token' => $shortToken])
            ->assertStatus(200);

        $shortSession = StockAuditMobileSession::withoutGlobalScopes()->findOrFail($shortQr->json('data.session.id'));
        $this->assertNotNull($shortSession->session_expires_at);
        $this->assertGreaterThan(now()->addMinutes(230), $shortSession->session_expires_at);
        $this->assertLessThan(now()->addMinutes(250), $shortSession->session_expires_at);
    }

    public function test_mobile_lookup_and_session_return_sorted_product_units(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $this->prodA->id,
            'name' => 'كرتون',
            'unit_type' => 'carton',
            'factor' => 24,
            'barcode' => 'WATER-CTN-24',
        ]);

        ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $this->prodA->id,
            'name' => 'باكت',
            'unit_type' => 'pack',
            'factor' => 6,
            'barcode' => 'WATER-PK-6',
        ]);

        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'blind'])
            ->json('data.id');

        $qr = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 60]);
        $rawToken = $this->extractTokenFromUrl($qr->json('data.url'));
        $workingToken = (string) $this->postJson('/api/mobile-audit/claim', ['token' => $rawToken])
            ->json('data.session_token');

        // Exact lookup by carton barcode returns matched_unit_id and sorted units [base, pack x6, carton x24]
        $exactRes = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/lookup?code=WATER-CTN-24')
            ->assertStatus(200);

        $units = $exactRes->json('data.units');
        $this->assertCount(3, $units);
        $this->assertTrue($units[0]['is_base']);
        $this->assertSame('حبة', $units[0]['name']);
        $this->assertSame('باكت', $units[1]['name']);
        $this->assertEquals(6.0, (float) $units[1]['factor']);
        $this->assertSame('كرتون', $units[2]['name']);
        $this->assertEquals(24.0, (float) $units[2]['factor']);
        $this->assertSame($units[2]['unit_id'], $exactRes->json('data.matched_unit_id'));

        // Search lookup also includes units
        $searchRes = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/lookup?q=Water')
            ->assertStatus(200);
        $this->assertCount(3, $searchRes->json('data.0.units'));

        // Session items payload includes units so already-counted items can be edited by carton/pack
        $sessionRes = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/session')
            ->assertStatus(200);
        $itemA = collect($sessionRes->json('data.audit.items'))->firstWhere('product_id', $this->prodA->id);
        $this->assertNotNull($itemA);
        $this->assertCount(3, $itemA['product']['units']);
    }

    public function test_lookup_returns_products_without_barcode_by_arabic_sku_and_unit_barcode(): void
    {
        app()->instance('current_tenant_id', $this->tenant1->id);

        // Product without any barcode and WITHOUT a warehouse_inventory row (not in audit.items)
        $noBarcodeProduct = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'عبور لاند - جبنة فيتا أحمر 500 جم',
            'barcode' => null,
            'sku' => 'NOBAR-FETA-01',
            'price' => 45.00,
            'purchase_price' => 35.00,
            'stock_quantity' => 0.00,
            'unit' => 'علبة',
            'min_stock_level' => 2.00,
        ]);

        // Product whose barcode lives ONLY on product_units.barcode (no primary barcode, no product_barcodes row)
        $unitOnlyBarcodeProduct = Product::create([
            'tenant_id' => $this->tenant1->id,
            'name' => 'زيت طبخ نقي',
            'barcode' => null,
            'sku' => 'OIL-UNIT-99',
            'price' => 70.00,
            'purchase_price' => 55.00,
            'stock_quantity' => 10.00,
            'unit' => 'زجاجة',
            'min_stock_level' => 2.00,
        ]);

        ProductUnit::create([
            'tenant_id' => $this->tenant1->id,
            'product_id' => $unitOnlyBarcodeProduct->id,
            'name' => 'كرتون 6',
            'unit_type' => 'carton',
            'factor' => 6,
            'barcode' => 'UNIT-ONLY-OIL-6',
        ]);

        // Tenant 2 product with matching Arabic name (must never leak)
        app()->instance('current_tenant_id', $this->tenant2->id);
        Product::create([
            'tenant_id' => $this->tenant2->id,
            'name' => 'جبنة فيتا تجريبية',
            'barcode' => null,
            'sku' => 'T2-FETA-01',
            'price' => 50.00,
            'purchase_price' => 40.00,
            'stock_quantity' => 5.00,
            'unit' => 'علبة',
            'min_stock_level' => 1.00,
        ]);
        app()->instance('current_tenant_id', $this->tenant1->id);

        $auditId = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson('/api/inventory/audits', ['warehouse_id' => $this->wh1->id, 'type' => 'blind'])
            ->json('data.id');

        $qr = $this->asManager($this->manager1, $this->tenant1->id)
            ->postJson("/api/inventory/audits/{$auditId}/mobile-sessions", ['ttl_minutes' => 60]);
        $rawToken = $this->extractTokenFromUrl($qr->json('data.url'));
        $workingToken = (string) $this->postJson('/api/mobile-audit/claim', ['token' => $rawToken])
            ->json('data.session_token');

        // 1. Arabic variant + multi-token search in QR session mode finds barcode-less product & isolates tenant
        $qrArabic = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/lookup?q=' . urlencode('جبنه احمر'))
            ->assertStatus(200);

        $qrIds = collect($qrArabic->json('data'))->pluck('id')->all();
        $this->assertSame([$noBarcodeProduct->id], $qrIds);
        $this->assertNull($qrArabic->json('data.0.barcode'));
        $this->assertSame('NOBAR-FETA-01', $qrArabic->json('data.0.sku'));
        $this->assertNull($qrArabic->json('data.0.system_quantity'));

        // 2. SKU search in QR session mode (case-insensitive)
        $qrSku = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/lookup?q=nobar-feta-01')
            ->assertStatus(200);
        $this->assertSame([$noBarcodeProduct->id], collect($qrSku->json('data'))->pluck('id')->all());

        // 3. product_units.barcode search in QR session mode
        $qrUnitCode = $this->withHeaders(['X-Audit-Session' => $workingToken])
            ->getJson('/api/mobile-audit/lookup?q=unit-only-oil-6')
            ->assertStatus(200);
        $this->assertSame([$unitOnlyBarcodeProduct->id], collect($qrUnitCode->json('data'))->pluck('id')->all());

        // 4. Staff login mode lookup endpoint finds barcode-less & not-yet-in-audit products and keeps blind masking
        $staffArabic = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/audits/{$auditId}/lookup?q=" . urlencode('جبنه فيتا'))
            ->assertStatus(200);

        $staffIds = collect($staffArabic->json('data'))->pluck('id')->all();
        $this->assertSame([$noBarcodeProduct->id], $staffIds);
        $this->assertNull($staffArabic->json('data.0.system_quantity'));

        // 5. Staff login exact barcode lookup respects blind masking for existing item
        $staffExact = $this->asManager($this->manager1, $this->tenant1->id)
            ->getJson("/api/inventory/audits/{$auditId}/lookup?code=WATER-001")
            ->assertStatus(200);
        $this->assertSame($this->prodA->id, $staffExact->json('data.product.id'));
        $this->assertNull($staffExact->json('data.system_quantity'));
    }
}

<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\PriceQuotation;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PriceQuotationsTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;
    protected Tenant $otherTenant;
    protected User $user;
    protected Customer $customer;
    protected Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Store 1',
            'slug' => 'store1',
            'owner_name' => 'Owner',
            'email' => 'store1@example.com',
            'phone' => '1111111111',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->otherTenant = Tenant::create([
            'name' => 'Store 2',
            'slug' => 'store2',
            'owner_name' => 'Owner 2',
            'email' => 'store2@example.com',
            'phone' => '2222222222',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        $this->user = User::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Store 1 Admin',
            'email' => 'admin1@quotations.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);
        $this->actingAs($this->user, 'sanctum');

        $this->customer = Customer::create([
            'tenant_id' => $this->tenant->id,
            'code' => 'CUST-QUO-1',
            'name' => 'Modern Contracting Co',
            'phone_1' => '0501234567',
        ]);

        $this->product = Product::create([
            'tenant_id' => $this->tenant->id,
            'name' => 'Industrial Drill',
            'barcode' => 'DRL-900',
            'price' => 500.00,
            'purchase_price' => 350.00,
            'selling_price' => 500.00,
            'stock_quantity' => 10,
            'min_stock_level' => 2,
            'unit' => 'piece',
            'is_taxable' => true,
        ]);
    }

    public function test_can_create_quotation_with_items_and_calculate_totals(): void
    {
        // 2 drills @ 500 SAR = 1000 subtotal
        // 10% discount = 100 discount
        // 15% tax on 900 = 135 tax
        // Total = 1035
        $response = $this->postJson('/api/quotations', [
            'quote_number' => 'QUO-2026-0001',
            'customer_id' => $this->customer->id,
            'notes' => 'عرض سعر توريد معدات',
            'items' => [
                [
                    'product_id' => $this->product->id,
                    'product_name' => $this->product->name,
                    'quantity' => 2,
                    'unit_price' => 500.00,
                    'discount_rate' => 10.0,
                    'tax_rate' => 15.0,
                ],
            ],
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.quote_number', 'QUO-2026-0001')
            ->assertJsonPath('data.subtotal', '1000.00')
            ->assertJsonPath('data.discount_amount', '100.00')
            ->assertJsonPath('data.tax_amount', '135.00')
            ->assertJsonPath('data.total_amount', '1035.00');

        $this->assertDatabaseHas('price_quotations', [
            'tenant_id' => $this->tenant->id,
            'quote_number' => 'QUO-2026-0001',
            'status' => 'draft',
        ]);
    }

    public function test_can_update_quotation_and_status(): void
    {
        $quotation = PriceQuotation::create([
            'tenant_id' => $this->tenant->id,
            'quote_number' => 'QUO-100',
            'customer_id' => $this->customer->id,
            'status' => 'draft',
        ]);

        $response = $this->postJson("/api/quotations/{$quotation->id}/status", [
            'status' => 'sent',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'sent');

        $this->assertEquals('sent', $quotation->fresh()->status);
    }

    public function test_one_click_convert_quotation_to_sales_invoice(): void
    {
        // Create quotation with item
        $createRes = $this->postJson('/api/quotations', [
            'quote_number' => 'QUO-CONVERT-01',
            'customer_id' => $this->customer->id,
            'items' => [
                [
                    'product_id' => $this->product->id,
                    'product_name' => $this->product->name,
                    'quantity' => 3,
                    'unit_price' => 500.00,
                    'discount_rate' => 0,
                    'tax_rate' => 15.0,
                ],
            ],
        ]);

        $quotationId = $createRes->json('data.id');

        // Convert quotation
        $convertRes = $this->postJson("/api/quotations/{$quotationId}/convert");

        $convertRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.quote_number', 'QUO-CONVERT-01');

        $invoiceId = $convertRes->json('data.sales_invoice_id');
        $this->assertNotNull($invoiceId);

        // Verify quotation status is converted
        $freshQuo = PriceQuotation::find($quotationId);
        $this->assertEquals('converted', $freshQuo->status);
        $this->assertEquals($invoiceId, $freshQuo->converted_sales_invoice_id);

        // Verify sales invoice was created with line item
        $invoice = SalesInvoice::with('items')->find($invoiceId);
        $this->assertNotNull($invoice);
        $this->assertEquals('completed', $invoice->status);
        $this->assertEquals($this->customer->id, $invoice->customer_id);
        $this->assertCount(1, $invoice->items);
        $this->assertEquals('Industrial Drill', $invoice->items->first()->product_name);
        $this->assertEquals(3, $invoice->items->first()->quantity);

        // Attempting to convert again should fail with 422
        $secondConvert = $this->postJson("/api/quotations/{$quotationId}/convert");
        $secondConvert->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_cannot_edit_or_delete_converted_quotation(): void
    {
        $quotation = PriceQuotation::create([
            'tenant_id' => $this->tenant->id,
            'quote_number' => 'QUO-LOCKED',
            'customer_id' => $this->customer->id,
            'status' => 'converted',
        ]);

        $updateRes = $this->putJson("/api/quotations/{$quotation->id}", [
            'notes' => 'Attempt modify',
        ]);
        $updateRes->assertStatus(422);

        $deleteRes = $this->deleteJson("/api/quotations/{$quotation->id}");
        $deleteRes->assertStatus(422);
    }

    public function test_quotations_multi_tenant_isolation(): void
    {
        PriceQuotation::create([
            'tenant_id' => $this->tenant->id,
            'quote_number' => 'QUO-T1-01',
            'customer_name' => 'Customer T1',
            'status' => 'draft',
        ]);

        app()->instance('current_tenant_id', $this->otherTenant->id);
        PriceQuotation::create([
            'tenant_id' => $this->otherTenant->id,
            'quote_number' => 'QUO-T2-01',
            'customer_name' => 'Customer T2',
            'status' => 'draft',
        ]);

        // Tenant 1 should not see Tenant 2 quotation
        app()->instance('current_tenant_id', $this->tenant->id);
        $res = $this->getJson('/api/quotations');
        $res->assertStatus(200);
        $this->assertEquals(1, $res->json('data.total'));
        $this->assertEquals('QUO-T1-01', $res->json('data.data.0.quote_number'));
    }
}

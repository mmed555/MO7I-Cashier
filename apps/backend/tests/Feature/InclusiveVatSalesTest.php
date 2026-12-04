<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use App\Support\VatCalculator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InclusiveVatSalesTest extends TestCase
{
    use RefreshDatabase;

    public function test_vat_calculator_inclusive_extracts_tax_without_inflating_gross(): void
    {
        $breakdown = VatCalculator::breakdown(10.0, 15.0, 'inclusive');

        $this->assertSame(8.7, $breakdown['net']);
        $this->assertSame(1.3, $breakdown['tax']);
        $this->assertSame(10.0, $breakdown['gross']);
    }

    public function test_pos_sale_with_inclusive_vat_does_not_add_tax_on_top_or_create_credit(): void
    {
        $tenant = Tenant::create([
            'name' => 'متجر اختبار الضريبة',
            'subdomain' => 'vat-test-store',
            'currency' => 'SAR',
            'vat_rate' => 15,
            'vat_mode' => 'inclusive',
            'is_active' => true,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::create([
            'name' => 'مدير الاختبار',
            'email' => 'vat-manager-' . uniqid() . '@example.com',
            'password' => Hash::make('secret1234'),
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);
        $this->app->instance('current_tenant_id', $tenant->id);

        $response = $this->withHeader('X-Tenant-ID', (string) $tenant->id)
            ->postJson('/api/sales/invoices', [
                'payment_method' => 'cash',
                'paid_amount' => 10,
                'customer_name' => 'عميل نقدي يومي',
                'items' => [
                    [
                        'product_name' => 'منتج اختبار',
                        'quantity' => 1,
                        'unit_price' => 10,
                        'cost_price' => 7,
                    ],
                ],
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'success');

        $invoice = $response->json('data');
        $this->assertEquals(10, (float) $invoice['subtotal']);
        $this->assertEquals(1.3, (float) $invoice['tax_amount']);
        $this->assertEquals(10, (float) $invoice['total_net']);
        $this->assertEquals(10, (float) $invoice['paid_amount']);
        $this->assertEquals(0, (float) $invoice['remaining_amount']);
    }
}

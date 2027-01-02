<?php

declare(strict_types=1);

namespace Tests\Unit\Security;

use App\Models\Product;
use App\Models\Tenant;
use App\Rules\TenantExists;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Validator;
use RuntimeException;
use Tests\TestCase;

class BelongsToTenantGuardTest extends TestCase
{
    use RefreshDatabase;

    public function test_tenant_hidden_fields_exclude_internal_settings_and_billing_tokens(): void
    {
        $tenant = Tenant::create([
            'name' => 'Hidden Fields Store',
            'slug' => 'hidden-fields-store',
            'is_active' => true,
            'nova_settings' => ['api_key_encrypted' => 'secret-nova'],
            'whatsapp_settings' => ['token' => 'secret-wa'],
            'media_search_settings' => ['key' => 'secret-media'],
            'stripe_customer_id' => 'cus_secret123',
            'stripe_subscription_id' => 'sub_secret123',
            'paymob_order_id' => 'pm_secret123',
        ]);
        $tenant->setAttribute('domain_verification_token', 'dvt_secret123');

        $serialized = $tenant->toArray();

        foreach ([
            'nova_settings',
            'whatsapp_settings',
            'media_search_settings',
            'stripe_customer_id',
            'stripe_subscription_id',
            'paymob_order_id',
            'domain_verification_token',
            'last_fulfilled_checkout_at',
            'last_stripe_sub_event_at',
        ] as $field) {
            $this->assertArrayNotHasKey($field, $serialized, "Tenant serialized output leaked {$field}");
        }
    }

    public function test_belongs_to_tenant_assigns_current_tenant_and_blocks_cross_tenant_write(): void
    {
        $tenantA = Tenant::create(['name' => 'Tenant A', 'slug' => 'guard-a', 'is_active' => true]);
        $tenantB = Tenant::create(['name' => 'Tenant B', 'slug' => 'guard-b', 'is_active' => true]);

        app()->instance('current_tenant_id', $tenantA->id);

        $product = Product::create([
            'name' => 'Scoped Product',
            'price' => 10.00,
            'selling_price' => 10.00,
        ]);

        $this->assertSame($tenantA->id, (int) $product->tenant_id);

        $this->expectException(RuntimeException::class);

        Product::create([
            'tenant_id' => $tenantB->id,
            'name' => 'Forged Cross-Tenant Product',
            'price' => 10.00,
            'selling_price' => 10.00,
        ]);
    }

    public function test_tenant_exists_rule_rejects_foreign_tenant_ids_and_missing_context(): void
    {
        $tenantA = Tenant::create(['name' => 'Rule A', 'slug' => 'rule-a', 'is_active' => true]);
        $tenantB = Tenant::create(['name' => 'Rule B', 'slug' => 'rule-b', 'is_active' => true]);

        app()->instance('current_tenant_id', $tenantA->id);
        $productA = Product::create(['name' => 'Prod A', 'price' => 5.00, 'selling_price' => 5.00]);

        app()->instance('current_tenant_id', $tenantB->id);
        $productB = Product::create(['name' => 'Prod B', 'price' => 5.00, 'selling_price' => 5.00]);

        app()->instance('current_tenant_id', $tenantA->id);

        $valid = Validator::make(['product_id' => $productA->id], ['product_id' => [new TenantExists('products')]]);
        $this->assertFalse($valid->fails());

        $crossTenant = Validator::make(['product_id' => $productB->id], ['product_id' => [new TenantExists('products')]]);
        $this->assertTrue($crossTenant->fails());

        app()->forgetInstance('current_tenant_id');
        config(['tenant.current_id' => null]);

        $missingCtx = Validator::make(['product_id' => $productA->id], ['product_id' => [new TenantExists('products')]]);
        $this->assertTrue($missingCtx->fails());
    }
}

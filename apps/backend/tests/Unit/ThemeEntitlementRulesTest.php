<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\ThemeEntitlement;
use Tests\TestCase;

class ThemeEntitlementRulesTest extends TestCase
{
    public function test_subscription_entitlement_blocks_new_instances_when_expired(): void
    {
        $entitlement = new ThemeEntitlement([
            'pricing_model' => ThemeEntitlement::PRICING_SUBSCRIPTION,
            'status' => ThemeEntitlement::STATUS_EXPIRED,
        ]);

        $this->assertFalse($entitlement->allowsNewInstances());
        $this->assertFalse($entitlement->isUsable());
    }

    public function test_subscription_past_due_remains_usable_but_blocks_new_instances(): void
    {
        $entitlement = new ThemeEntitlement([
            'pricing_model' => ThemeEntitlement::PRICING_SUBSCRIPTION,
            'status' => ThemeEntitlement::STATUS_PAST_DUE,
        ]);

        $this->assertTrue($entitlement->isUsable());
        $this->assertFalse($entitlement->allowsNewInstances());
    }

    public function test_free_and_custom_entitlements_allow_instances_while_active(): void
    {
        $free = new ThemeEntitlement([
            'pricing_model' => ThemeEntitlement::PRICING_FREE,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
        ]);
        $custom = new ThemeEntitlement([
            'pricing_model' => ThemeEntitlement::PRICING_CUSTOM,
            'status' => ThemeEntitlement::STATUS_ACTIVE,
        ]);

        $this->assertTrue($free->allowsNewInstances());
        $this->assertTrue($custom->allowsNewInstances());
    }
}

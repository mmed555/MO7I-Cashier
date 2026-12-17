<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

trait NovaChatTestHelpers
{
    protected function seedPlatformNovaProvider(): void
    {
        config([
            'services.nova.base_url' => null,
            'services.nova.api_key' => null,
            'services.nova.model' => null,
        ]);

        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_base_url'],
            ['setting_value' => 'https://nova-mock.test/v1', 'group' => 'nova', 'is_secret' => false],
        );
        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_model'],
            ['setting_value' => 'gpt-test', 'group' => 'nova', 'is_secret' => false],
        );
        SystemSetting::updateOrCreate(
            ['setting_key' => 'nova_api_key'],
            ['setting_value' => Crypt::encryptString('sk-test-fake-key'), 'group' => 'nova', 'is_secret' => true],
        );
    }

    protected function enableNovaAiForTenant(Tenant $tenant): void
    {
        $enterprise = SubscriptionPlan::query()->firstOrCreate(
            ['slug' => 'enterprise'],
            [
                'name' => 'Enterprise',
                'description' => 'test enterprise',
                'monthly_price' => 599,
                'yearly_price' => 5990,
                'currency' => 'SAR',
                'trial_days' => 30,
                'max_employees' => 500,
                'max_branches' => 100,
                'max_products' => null,
                'max_warehouses' => null,
                'max_invoices' => null,
                'max_devices' => null,
                'sort_order' => 3,
                'is_active' => true,
                'features_json' => [
                    'ai' => true,
                    'nova_monthly_requests' => 1000,
                    'reports' => true,
                ],
            ],
        );

        if (! is_array($enterprise->features_json) || ! ($enterprise->features_json['ai'] ?? false)) {
            $enterprise->update([
                'features_json' => array_merge($enterprise->features_json ?? [], [
                    'ai' => true,
                    'nova_monthly_requests' => 1000,
                ]),
            ]);
        }

        $tenant->update([
            'plan_id' => $enterprise->id,
            'subscription_plan' => 'enterprise',
        ]);
    }

    protected function fakeNovaSalesSummaryChat(string $finalAssistantText): void
    {
        Http::fake([
            'nova-mock.test/*' => Http::sequence()
                ->push([
                    'choices' => [[
                        'message' => [
                            'role' => 'assistant',
                            'tool_calls' => [[
                                'id' => 'call_sales',
                                'type' => 'function',
                                'function' => [
                                    'name' => 'sales_summary',
                                    'arguments' => '{}',
                                ],
                            ]],
                        ],
                    ]],
                ], 200)
                ->push([
                    'choices' => [[
                        'message' => [
                            'role' => 'assistant',
                            'content' => $finalAssistantText,
                        ],
                    ]],
                ], 200),
        ]);
    }
}
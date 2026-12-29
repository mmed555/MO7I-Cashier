<?php

declare(strict_types=1);

namespace App\Services\Saqr;

use Illuminate\Support\Facades\Http;

/**
 * Synchronizes Saqr's system prompt and real-time Client Tools (query_store_data & navigate_to_page)
 * to an ElevenLabs Conversational AI Agent so live voice sessions fetch real store data and navigate screens.
 */
final class SaqrElevenLabsSyncService
{
    public const VALID_SCREENS = [
        'dashboard',
        'pos',
        'products',
        'inventory',
        'inventory_matrix',
        'inventory_transfers',
        'inventory_audits',
        'inventory_cycle_counts',
        'inventory_batches',
        'inventory_ledger',
        'inventory_waste',
        'inventory_warehouses',
        'sales',
        'sales_returns',
        'purchases',
        'suppliers',
        'customers',
        'treasury',
        'expenses',
        'shift_closing',
        'delivery',
        'reports_sales',
        'reports_inventory',
        'reports_pnl',
        'nova',
        'settings',
    ];

    public static function toolPolicyPrompt(): string
    {
        return implode("\n", [
            'قواعد صارمة لاستخدام الأدوات الحية:',
            '- لا تخمّن أو تؤلّف أبداً أي أرقام مبيعات أو أرباح أو مخزون أو نواقص أو أسعار أو أرصدة خزينة.',
            '- عند أي سؤال عن النواقص أو الجرد أو المبيعات أو الأرباح أو أكثر الأصناف مبيعاً أو الخزينة أو البضاعة الراكدة أو مديونيات العملاء أو التنبيهات أو سعر/كمية صنف: استدعِ أداة query_store_data فوراً وانطق النتائج الحقيقية التي ترجع منها بدقة واختصار.',
            '- عند طلب فتح أي شاشة أو الانتقال لصفحة (مثل الكاشير أو النواقص أو مصفوفة المستودعات أو التحويلات أو الجرد الفعلي أو الجرد الدوري ABC أو الدُفعات وتواريخ الصلاحية أو سجل حركات المخزون أو الهالك أو المنتجات أو المبيعات أو المشتريات أو الخزينة أو التقارير أو العملاء): استدعِ أداة navigate_to_page فوراً ولا تقل أبداً إنك فتحت الشاشة قبل استدعاء الأداة.',
            '- عند طلب مقارنة الرصيد بين الفروع استخدم screen=inventory_matrix، والتحويلات وإذن التحويل القابل للطباعة استخدم screen=inventory_transfers، والجرد الدوري وتحليل ABC استخدم screen=inventory_cycle_counts، وتواريخ الصلاحية والدُفعات وتحويلها لهالك استخدم screen=inventory_batches، وسجل حركات المخزون استخدم screen=inventory_ledger، والهالك والتالف استخدم screen=inventory_waste.',
            '- إذا طلب المستخدم مثلاً «طلعلي جرد النواقص» أو «افتح النواقص وقولي إيه اللي قرب يخلص»: استدعِ query_store_data مع action=low_stock واستدعِ أيضاً navigate_to_page مع screen=inventory أو inventory_audits.',
            '- تجنب الرموز والنجوم والتعداد النقطي في كلامك لأن الرد يُنطق صوتياً مباشرة.',
        ]);
    }

    public static function buildFullPrompt(string $basePrompt): string
    {
        $clean = trim($basePrompt);
        $policy = self::toolPolicyPrompt();

        if (str_contains($clean, 'query_store_data') && str_contains($clean, 'navigate_to_page')) {
            return $clean;
        }

        return $clean !== '' ? $clean . "\n\n" . $policy : $policy;
    }

    /**
     * Canonical client tool schemas for ElevenLabs /v1/convai/tools.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function elevenLabsToolConfigs(): array
    {
        return [
            [
                'type' => 'client',
                'name' => 'query_store_data',
                'description' => 'Fetch real live store data from MUQTARIN-Cashier database. ALWAYS call this tool whenever the user asks about sales, profits, low stock, inventory shortages, top selling products, treasury cash balance, dead stock, customer debts, operational anomalies, or a specific product price/quantity. NEVER invent or guess numbers.',
                'expects_response' => true,
                'response_timeout_secs' => 15,
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'action' => [
                            'type' => 'string',
                            'description' => 'Required query action: low_stock, sales_summary, top_products, treasury_balance, dead_stock, customer_debts, anomalies, or search_product.',
                        ],
                        'period' => [
                            'type' => 'string',
                            'description' => 'Optional period for sales_summary only: today, yesterday, week, or month. Defaults to today.',
                        ],
                        'query' => [
                            'type' => 'string',
                            'description' => 'Product name, barcode, or SKU when action is search_product.',
                        ],
                        'limit' => [
                            'type' => 'integer',
                            'description' => 'Maximum number of rows to return (1 to 15, default 6).',
                        ],
                    ],
                    'required' => ['action'],
                ],
            ],
            [
                'type' => 'client',
                'name' => 'navigate_to_page',
                'description' => 'Open a specific screen inside MUQTARIN-Cashier admin panel in the user browser. ALWAYS call this tool when the user asks to open, show, or navigate to a screen. Never claim a screen was opened without calling this tool.',
                'expects_response' => true,
                'response_timeout_secs' => 6,
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'screen' => [
                            'type' => 'string',
                            'description' => 'Target screen key: ' . implode(', ', self::VALID_SCREENS) . '.',
                        ],
                    ],
                    'required' => ['screen'],
                ],
            ],
        ];
    }

    /**
     * Tool definitions formatted for OpenAI Realtime WebRTC session creation.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function openAiRealtimeTools(): array
    {
        return array_map(static fn (array $cfg): array => [
            'type' => 'function',
            'name' => $cfg['name'],
            'description' => $cfg['description'],
            'parameters' => $cfg['parameters'],
        ], self::elevenLabsToolConfigs());
    }

    /**
     * Tool definitions formatted for Google Gemini Live bidiGenerateContentSetup.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function geminiLiveTools(): array
    {
        return [
            [
                'functionDeclarations' => array_map(static fn (array $cfg): array => [
                    'name' => $cfg['name'],
                    'description' => $cfg['description'],
                    'parameters' => [
                        'type' => 'OBJECT',
                        'properties' => array_map(static fn (array $prop): array => [
                            'type' => strtoupper((string) $prop['type']),
                            'description' => (string) $prop['description'],
                        ], $cfg['parameters']['properties']),
                        'required' => $cfg['parameters']['required'],
                    ],
                ], self::elevenLabsToolConfigs()),
            ],
        ];
    }

    /**
     * Synchronize tools and system prompt to the given ElevenLabs agent.
     *
     * @return array{
     *     success: bool,
     *     status: int,
     *     message: string,
     *     tool_ids?: array<int, string>,
     *     upstream_status?: int
     * }
     */
    public function syncAgent(
        string $apiKey,
        string $agentId,
        string $basePrompt,
        ?string $firstMessage = null,
    ): array {
        $headers = [
            'xi-api-key' => $apiKey,
            'Accept' => 'application/json',
        ];

        // 1. Discover existing workspace tools so we update instead of duplicating
        $existingByName = [];
        $listResp = Http::timeout(20)->withHeaders($headers)->get('https://api.elevenlabs.io/v1/convai/tools');
        if ($listResp->successful()) {
            $toolsList = $listResp->json('tools');
            if (is_array($toolsList)) {
                foreach ($toolsList as $t) {
                    $tId = (string) ($t['id'] ?? '');
                    $tName = (string) ($t['tool_config']['name'] ?? '');
                    if ($tId !== '' && $tName !== '') {
                        $existingByName[$tName] = $tId;
                    }
                }
            }
        }

        // 2. Create or update our 2 client tools
        $toolIds = [];
        foreach (self::elevenLabsToolConfigs() as $toolConfig) {
            $name = (string) $toolConfig['name'];
            if (isset($existingByName[$name])) {
                $toolId = $existingByName[$name];
                $resp = Http::timeout(20)
                    ->withHeaders($headers)
                    ->patch('https://api.elevenlabs.io/v1/convai/tools/' . rawurlencode($toolId), [
                        'tool_config' => $toolConfig,
                    ]);
                if (! $resp->successful()) {
                    return [
                        'success' => false,
                        'status' => 200,
                        'upstream_status' => $resp->status(),
                        'message' => "تعذر تحديث أداة {$name} في ElevenLabs (HTTP {$resp->status()}).",
                    ];
                }
                $toolIds[] = $toolId;
            } else {
                $resp = Http::timeout(20)
                    ->withHeaders($headers)
                    ->post('https://api.elevenlabs.io/v1/convai/tools', [
                        'tool_config' => $toolConfig,
                    ]);
                if (! $resp->successful()) {
                    return [
                        'success' => false,
                        'status' => 200,
                        'upstream_status' => $resp->status(),
                        'message' => "تعذر إنشاء أداة {$name} في ElevenLabs (HTTP {$resp->status()}).",
                    ];
                }
                $createdId = (string) ($resp->json('id') ?? '');
                if ($createdId !== '') {
                    $toolIds[] = $createdId;
                }
            }
        }

        // 3. Patch agent prompt + tool_ids
        $fullPrompt = self::buildFullPrompt($basePrompt);
        $agentConfig = [
            'prompt' => [
                'prompt' => $fullPrompt,
                'tool_ids' => $toolIds,
            ],
        ];
        if ($firstMessage !== null && trim($firstMessage) !== '') {
            $agentConfig['first_message'] = trim($firstMessage);
        }

        $patchResp = Http::timeout(20)
            ->withHeaders($headers)
            ->patch('https://api.elevenlabs.io/v1/convai/agents/' . rawurlencode($agentId), [
                'conversation_config' => [
                    'agent' => $agentConfig,
                ],
            ]);

        if (! $patchResp->successful()) {
            return [
                'success' => false,
                'status' => 200,
                'upstream_status' => $patchResp->status(),
                'message' => "تعذر تحديث وكيل ElevenLabs ({$agentId}) (HTTP {$patchResp->status()}).",
            ];
        }

        return [
            'success' => true,
            'status' => 200,
            'tool_ids' => $toolIds,
            'message' => 'تمت مزامنة التعليمات وأدوات بيانات المتجر والتنقل مع وكيل ElevenLabs بنجاح.',
        ];
    }
}

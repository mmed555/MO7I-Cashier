<?php

declare(strict_types=1);

namespace App\Services\Nova;

use Illuminate\Support\Str;
use RuntimeException;

final class NovaChatService
{
    private const int MAX_TOOL_ROUNDS = 3;

    public function __construct(
        private readonly NovaPlanGate $planGate,
        private readonly NovaProviderResolver $providerResolver,
        private readonly OpenAiCompatibleClient $client,
        private readonly NovaToolRegistry $toolRegistry,
    ) {}

    /**
     * @return array{
     *   response_text: string,
     *   query_type: string,
     *   suggested_actions: array<int, array<string, string>>,
     *   widget_data: array<string, mixed>|null,
     *   session_id: string,
     *   provider_source: string,
     * }
     */
    public function run(int $tenantId, string $prompt, ?string $sessionId = null): array
    {
        $this->planGate->assertChatAllowed($tenantId);

        $config = $this->providerResolver->resolve($tenantId);
        $sessionId = $sessionId ?: (string) Str::uuid();

        $systemPrompt = <<<'PROMPT'
أنت «نوفا»، المساعد الذكي العربي لنظام مقترن كاشير (نقطة بيع ومخزون ومبيعات).
استخدم أدوات الاستعلام عن بيانات المتجر عند أي سؤال يتعلق بالمبيعات، الأرباح، المخزون، الخزينة، الديون، أو التنبيهات.
لا تخمّن أرقاماً مالية أو كميات مخزون. إذا احتجت أرقاماً فاستدعِ الأداة المناسبة أولاً.
أجب بالعربية بأسلوب مهني وواضح مع تنسيق بسيط (نقاط أو عناوين قصيرة عند الحاجة).
PROMPT;

        $messages = [
            ['role' => 'system', 'content' => $systemPrompt],
            ['role' => 'user', 'content' => $prompt],
        ];

        $tools = $this->toolRegistry->openAiToolDefinitions();
        $queryType = 'general';
        $widgetData = null;
        $suggestedActions = [];
        $responseText = '';

        for ($round = 0; $round < self::MAX_TOOL_ROUNDS; $round++) {
            $assistantMessage = $this->client->chatCompletion($config, $messages, $tools);

            $toolCalls = $assistantMessage['tool_calls'] ?? null;
            if (! is_array($toolCalls) || $toolCalls === []) {
                $responseText = trim((string) ($assistantMessage['content'] ?? ''));
                if ($responseText === '') {
                    throw new RuntimeException('لم يُرجع مزود الذكاء الاصطناعي أي نص.');
                }
                break;
            }

            $messages[] = $assistantMessage;

            foreach ($toolCalls as $toolCall) {
                $fn = $toolCall['function'] ?? [];
                $toolName = (string) ($fn['name'] ?? '');
                $argsJson = (string) ($fn['arguments'] ?? '{}');
                $args = json_decode($argsJson, true);
                if (! is_array($args)) {
                    $args = [];
                }

                try {
                    $executed = $this->toolRegistry->execute($tenantId, $toolName, $args);
                } catch (\Throwable $e) {
                    $executed = [
                        'query_type' => 'general',
                        'data' => ['error' => $e->getMessage()],
                        'widget_data' => null,
                        'suggested_actions' => [],
                    ];
                }

                $queryType = $executed['query_type'];
                $widgetData = $executed['widget_data'];
                $suggestedActions = $executed['suggested_actions'];

                $messages[] = [
                    'role' => 'tool',
                    'tool_call_id' => (string) ($toolCall['id'] ?? Str::uuid()),
                    'content' => json_encode($executed['data'], JSON_UNESCAPED_UNICODE),
                ];
            }
        }

        if ($responseText === '' && isset($assistantMessage)) {
            $followUp = $this->client->chatCompletion($config, $messages, []);
            $responseText = trim((string) ($followUp['content'] ?? ''));
        }

        if ($responseText === '') {
            throw new RuntimeException('تعذر إكمال المحادثة مع مزود الذكاء الاصطناعي.');
        }

        return [
            'response_text' => $responseText,
            'query_type' => $queryType,
            'suggested_actions' => $suggestedActions,
            'widget_data' => $widgetData,
            'session_id' => $sessionId,
            'provider_source' => $config->source,
        ];
    }
}
<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\SystemSetting;
use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use App\Services\Saqr\SaqrElevenLabsSyncService;
use App\Services\Saqr\SaqrVoiceConfigService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * SuperAdmin connection tester for Saqr Live Voice AI and Text AI credentials.
 * Supports testing either unsaved form input OR the currently saved encrypted key in SystemSetting.
 */
final class SaqrSettingsTestController extends Controller
{
    public function __construct(
        private readonly SaqrVoiceConfigService $voiceConfig,
        private readonly SaqrElevenLabsSyncService $elevenLabsSync,
    ) {}

    public function syncElevenLabs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'api_key' => ['nullable', 'string', 'max:500'],
            'agent_id' => ['nullable', 'string', 'max:200'],
            'system_prompt' => ['nullable', 'string', 'max:4000'],
            'first_message' => ['nullable', 'string', 'max:400'],
        ]);

        $apiKey = $this->resolveApiKey($validated['api_key'] ?? null, $this->voiceConfig->elevenlabsApiKey());
        $agentId = trim((string) ($validated['agent_id'] ?? '')) ?: $this->voiceConfig->elevenlabsAgentId();
        $basePrompt = trim((string) ($validated['system_prompt'] ?? '')) ?: $this->voiceConfig->systemPrompt();
        $firstMessage = isset($validated['first_message']) && trim((string) $validated['first_message']) !== ''
            ? trim((string) $validated['first_message'])
            : null;

        if ($apiKey === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد مفتاح ElevenLabs API. أدخل المفتاح أو احفظه أولاً.',
            ], 422);
        }

        if ($agentId === '') {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال معرّف الوكيل (Agent ID) أولاً.',
            ], 422);
        }

        $startedAt = microtime(true);

        try {
            $result = $this->elevenLabsSync->syncAgent($apiKey, $agentId, $basePrompt, $firstMessage);
        } catch (ConnectionException) {
            return response()->json([
                'success' => false,
                'latency_ms' => $this->elapsedMs($startedAt),
                'message' => 'تعذر الاتصال بخوادم ElevenLabs للمزامنة. تحقق من اتصال الإنترنت.',
            ], 502);
        }

        $result['latency_ms'] = $this->elapsedMs($startedAt);

        return response()->json($result, $result['status'] ?? 200);
    }

    public function testVoice(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'provider' => ['required', 'string', 'in:gpt_live,eleven_realtime,gemini_live'],
            'api_key' => ['nullable', 'string', 'max:500'],
            'model' => ['nullable', 'string', 'max:200'],
            'voice' => ['nullable', 'string', 'max:64'],
            'agent_id' => ['nullable', 'string', 'max:200'],
        ]);

        $provider = (string) $validated['provider'];
        $startedAt = microtime(true);

        return match ($provider) {
            SaqrVoiceConfigService::PROVIDER_GEMINI_LIVE => $this->testGeminiLive($validated, $startedAt),
            SaqrVoiceConfigService::PROVIDER_GPT_LIVE => $this->testOpenAiRealtime($validated, $startedAt),
            SaqrVoiceConfigService::PROVIDER_ELEVEN_REALTIME => $this->testElevenLabsRealtime($validated, $startedAt),
            default => response()->json([
                'success' => false,
                'message' => 'مزود الصوت الحي غير مدعوم.',
            ], 422),
        };
    }

    public function testText(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'base_url' => ['nullable', 'string', 'max:500'],
            'model' => ['nullable', 'string', 'max:160'],
            'api_key' => ['nullable', 'string', 'max:500'],
        ]);

        $savedBaseUrl = rtrim(trim((string) (SystemSetting::getDecrypted('nova_base_url', config('services.nova.base_url')) ?? '')), '/');
        $providedBaseUrl = rtrim(trim((string) ($validated['base_url'] ?? '')), '/');
        $isCustomBaseUrl = $providedBaseUrl !== '' && strcasecmp($providedBaseUrl, $savedBaseUrl) !== 0;
        $baseUrl = $providedBaseUrl !== '' ? $providedBaseUrl : $savedBaseUrl;
        $model = trim((string) ($validated['model'] ?? ''));
        if ($model === '') {
            $model = trim((string) (SystemSetting::getDecrypted('nova_model', config('services.nova.model', 'gpt-4o-mini')) ?? 'gpt-4o-mini'));
        }

        if ($baseUrl === '') {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال عنوان API (Base URL) أولاً.',
            ], 422);
        }

        if (! $this->isSafeExternalHttpsUrl($baseUrl)) {
            return response()->json([
                'success' => false,
                'message' => 'يجب أن يكون عنوان API رابط HTTPS خارجي صالح وآمن.',
            ], 422);
        }

        try {
            app(RemoteUrlSecurityGuard::class)->assertSafePublicUrl($baseUrl);
        } catch (RuntimeException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        $providedKey = is_string($validated['api_key'] ?? null) ? trim((string) $validated['api_key']) : '';
        $isMaskedOrEmpty = $providedKey === '' || str_contains($providedKey, '••••') || preg_match('/^\*{4,}$/', $providedKey) === 1;
        if ($isCustomBaseUrl && $isMaskedOrEmpty) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن استخدام مفتاح API المحفوظ عند تغيير عنوان Base URL. يرجى إدخال مفتاح خاص بهذا الخادم.',
            ], 422);
        }

        $apiKey = $this->resolveApiKey(
            $validated['api_key'] ?? null,
            trim((string) (SystemSetting::getDecrypted('nova_api_key', config('services.nova.api_key')) ?? '')),
        );

        if ($model === '') {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال اسم الموديل أولاً.',
            ], 422);
        }

        if ($apiKey === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد مفتاح API للدردشة النصية. أدخل مفتاحاً أو احفظه أولاً.',
            ], 422);
        }

        $startedAt = microtime(true);
        $endpoint = rtrim($baseUrl, '/') . '/chat/completions';

        try {
            $http = Http::timeout(20)
                ->withoutRedirecting()
                ->withToken($apiKey)
                ->acceptJson();

            if (str_contains(strtolower($baseUrl), 'openrouter.ai')) {
                $http = $http->withHeaders([
                    'HTTP-Referer' => (string) config('app.url', 'https://cashier.muqtaren.com'),
                    'X-Title' => 'MUQTAREN Cashier - Saqr AI',
                ]);
            }

            $response = $http->post($endpoint, [
                    'model' => $model,
                    'messages' => [
                        ['role' => 'user', 'content' => 'أجب بكلمة واحدة فقط: متصل'],
                    ],
                    'max_tokens' => 16,
                    'temperature' => 0,
                ]);
        } catch (ConnectionException) {
            return response()->json([
                'success' => false,
                'latency_ms' => $this->elapsedMs($startedAt),
                'message' => 'تعذر الاتصال بخادم API. تأكد من صحة عنوان Base URL واتصال الخادم بالإنترنت.',
            ], 502);
        }

        $latencyMs = $this->elapsedMs($startedAt);

        if (! $response->successful()) {
            return response()->json([
                'success' => false,
                'latency_ms' => $latencyMs,
                'upstream_status' => $response->status(),
                'message' => $this->friendlyUpstreamError('الدردشة النصية', $response->status(), $this->extractUpstreamErrorMessage($response->json())),
            ], 200);
        }

        $reply = trim((string) data_get($response->json(), 'choices.0.message.content', ''));

        return response()->json([
            'success' => true,
            'latency_ms' => $latencyMs,
            'model' => $model,
            'reply_preview' => mb_substr($reply !== '' ? $reply : 'متصل', 0, 80),
            'message' => "تم الاتصال بنجاح بمزود الدردشة النصية ({$model}) خلال {$latencyMs}ms.",
        ]);
    }

    /**
     * @param array<string, mixed> $validated
     */
    private function testGeminiLive(array $validated, float $startedAt): JsonResponse
    {
        $apiKey = $this->resolveApiKey($validated['api_key'] ?? null, $this->voiceConfig->geminiApiKey());
        if ($apiKey === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد مفتاح Google Gemini API. الصق المفتاح أو احفظه أولاً.',
            ], 422);
        }

        $rawModel = trim((string) ($validated['model'] ?? ''));
        $model = $rawModel !== ''
            ? (str_starts_with($rawModel, 'models/') ? $rawModel : 'models/' . $rawModel)
            : $this->voiceConfig->geminiModel();
        $voice = trim((string) ($validated['voice'] ?? '')) ?: $this->voiceConfig->geminiVoice();

        try {
            $response = Http::timeout(20)
                ->acceptJson()
                ->post('https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=' . rawurlencode($apiKey), [
                    'uses' => 1,
                    'expireTime' => now()->addMinutes(2)->toIso8601String(),
                    'newSessionExpireTime' => now()->addMinute()->toIso8601String(),
                    'bidiGenerateContentSetup' => [
                        'model' => $model,
                        'generationConfig' => [
                            'responseModalities' => ['AUDIO'],
                            'speechConfig' => [
                                'voiceConfig' => [
                                    'prebuiltVoiceConfig' => [
                                        'voiceName' => $voice,
                                    ],
                                ],
                            ],
                        ],
                    ],
                ]);
        } catch (ConnectionException) {
            return response()->json([
                'success' => false,
                'latency_ms' => $this->elapsedMs($startedAt),
                'message' => 'تعذر الوصول إلى خوادم Google Gemini Live. حاول مجدداً بعد لحظات.',
            ], 502);
        }

        $latencyMs = $this->elapsedMs($startedAt);

        if (! $response->successful()) {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_GEMINI_LIVE,
                'latency_ms' => $latencyMs,
                'upstream_status' => $response->status(),
                'message' => $this->friendlyUpstreamError('Google Gemini Live', $response->status(), $this->extractUpstreamErrorMessage($response->json())),
            ], 200);
        }

        $tokenName = trim((string) ($response->json('name') ?? ''));
        if ($tokenName === '') {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_GEMINI_LIVE,
                'latency_ms' => $latencyMs,
                'message' => 'استجاب Gemini لكنه لم يُرجع رمز جلسة صوتية مؤقت صالح.',
            ], 200);
        }

        return response()->json([
            'success' => true,
            'provider' => SaqrVoiceConfigService::PROVIDER_GEMINI_LIVE,
            'model' => $model,
            'voice' => $voice,
            'latency_ms' => $latencyMs,
            'message' => "ممتاز! مفتاح Google Gemini Live وموديل {$model} يعملان بنجاح ({$latencyMs}ms).",
        ]);
    }

    /**
     * @param array<string, mixed> $validated
     */
    private function testOpenAiRealtime(array $validated, float $startedAt): JsonResponse
    {
        $apiKey = $this->resolveApiKey($validated['api_key'] ?? null, $this->voiceConfig->openaiApiKey());
        if ($apiKey === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد مفتاح OpenAI Realtime API. الصق المفتاح أو احفظه أولاً.',
            ], 422);
        }

        $model = trim((string) ($validated['model'] ?? '')) ?: $this->voiceConfig->openaiModel();
        $voice = trim((string) ($validated['voice'] ?? '')) ?: $this->voiceConfig->openaiVoice();

        try {
            $response = Http::timeout(20)
                ->withToken($apiKey)
                ->acceptJson()
                ->post('https://api.openai.com/v1/realtime/sessions', [
                    'model' => $model,
                    'voice' => $voice,
                    'modalities' => ['audio', 'text'],
                    'instructions' => 'اختبار اتصال صقر.',
                ]);
        } catch (ConnectionException) {
            return response()->json([
                'success' => false,
                'latency_ms' => $this->elapsedMs($startedAt),
                'message' => 'تعذر الوصول إلى خوادم OpenAI Realtime. حاول مجدداً بعد لحظات.',
            ], 502);
        }

        $latencyMs = $this->elapsedMs($startedAt);

        if (! $response->successful()) {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_GPT_LIVE,
                'latency_ms' => $latencyMs,
                'upstream_status' => $response->status(),
                'message' => $this->friendlyUpstreamError('OpenAI Realtime', $response->status(), $this->extractUpstreamErrorMessage($response->json())),
            ], 200);
        }

        $secret = trim((string) (data_get($response->json(), 'client_secret.value') ?? data_get($response->json(), 'value') ?? ''));
        if ($secret === '') {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_GPT_LIVE,
                'latency_ms' => $latencyMs,
                'message' => 'استجاب OpenAI لكنه لم يُرجع رمز جلسة WebRTC مؤقت صالح.',
            ], 200);
        }

        return response()->json([
            'success' => true,
            'provider' => SaqrVoiceConfigService::PROVIDER_GPT_LIVE,
            'model' => $model,
            'voice' => $voice,
            'latency_ms' => $latencyMs,
            'message' => "ممتاز! مفتاح OpenAI Realtime وموديل {$model} يعملان بنجاح ({$latencyMs}ms).",
        ]);
    }

    /**
     * @param array<string, mixed> $validated
     */
    private function testElevenLabsRealtime(array $validated, float $startedAt): JsonResponse
    {
        $apiKey = $this->resolveApiKey($validated['api_key'] ?? null, $this->voiceConfig->elevenlabsApiKey());
        $agentId = trim((string) ($validated['agent_id'] ?? '')) ?: $this->voiceConfig->elevenlabsAgentId();

        if ($apiKey === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد مفتاح ElevenLabs API. الصق المفتاح أو احفظه أولاً.',
            ], 422);
        }

        if ($agentId === '') {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال معرّف الوكيل الصوتي (Agent ID) من لوحة ElevenLabs أولاً.',
            ], 422);
        }

        try {
            $response = Http::timeout(20)
                ->withHeaders(['xi-api-key' => $apiKey])
                ->acceptJson()
                ->get('https://api.elevenlabs.io/v1/convai/conversation/get-signed-url', [
                    'agent_id' => $agentId,
                ]);
        } catch (ConnectionException) {
            return response()->json([
                'success' => false,
                'latency_ms' => $this->elapsedMs($startedAt),
                'message' => 'تعذر الوصول إلى خوادم ElevenLabs. حاول مجدداً بعد لحظات.',
            ], 502);
        }

        $latencyMs = $this->elapsedMs($startedAt);

        if (! $response->successful()) {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_ELEVEN_REALTIME,
                'latency_ms' => $latencyMs,
                'upstream_status' => $response->status(),
                'message' => $this->friendlyUpstreamError('ElevenLabs Realtime', $response->status(), $this->extractUpstreamErrorMessage($response->json())),
            ], 200);
        }

        $signedUrl = trim((string) ($response->json('signed_url') ?? ''));
        if ($signedUrl === '') {
            return response()->json([
                'success' => false,
                'provider' => SaqrVoiceConfigService::PROVIDER_ELEVEN_REALTIME,
                'latency_ms' => $latencyMs,
                'message' => 'استجاب ElevenLabs لكنه لم يُرجع رابط جلسة موقّع صالح.',
            ], 200);
        }

        return response()->json([
            'success' => true,
            'provider' => SaqrVoiceConfigService::PROVIDER_ELEVEN_REALTIME,
            'agent_id' => $agentId,
            'latency_ms' => $latencyMs,
            'message' => "ممتاز! مفتاح ElevenLabs ومعرّف الوكيل ({$agentId}) متصلان بنجاح ({$latencyMs}ms).",
        ]);
    }

    private function resolveApiKey(mixed $provided, string $savedFallback): string
    {
        $candidate = is_string($provided) ? trim($provided) : '';
        if ($candidate === '' || str_contains($candidate, '••••') || preg_match('/^\*{4,}$/', $candidate) === 1) {
            return trim($savedFallback);
        }

        return $candidate;
    }

    private function isSafeExternalHttpsUrl(string $url): bool
    {
        $parts = parse_url($url);
        if (! is_array($parts)) {
            return false;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower(trim((string) ($parts['host'] ?? '')));

        if ($scheme !== 'https' || $host === '') {
            return false;
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
        ) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return filter_var(
                $host,
                FILTER_VALIDATE_IP,
                FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
            ) !== false;
        }

        return str_contains($host, '.');
    }

    private function extractUpstreamErrorMessage(mixed $payload): string
    {
        if (! is_array($payload)) {
            return '';
        }

        $candidates = [
            data_get($payload, 'error.message'),
            data_get($payload, '0.error.message'),
            data_get($payload, 'detail.message'),
            data_get($payload, 'detail'),
            data_get($payload, 'message'),
            data_get($payload, '0.message'),
        ];

        foreach ($candidates as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '') {
                return mb_substr(trim($candidate), 0, 220);
            }
        }

        return '';
    }

    private function friendlyUpstreamError(string $providerName, int $status, string $detail): string
    {
        $base = match (true) {
            $status === 401 || $status === 403 => "رفض {$providerName} المفتاح (HTTP {$status}): تأكد من صحة مفتاح API وصلاحياته.",
            $status === 402 => "الرصيد المسبق (Prepay) فارغ أو الحساب يتطلب شحن رصيد لدى {$providerName} (HTTP 402): افتح لوحة الفوترة (Billing) لشحن الرصيد، أو استخدم مفتاحاً من مشروع غير مربوط بفوترة للتجربة المجانية.",
            $status === 404 => "العنصر غير موجود لدى {$providerName} (HTTP 404): راجع اسم الموديل أو معرّف الوكيل.",
            $status === 429 => "تجاوز {$providerName} حد الاستخدام أو لا يوجد رصيد كافٍ (HTTP 429).",
            $status >= 500 => "خادم {$providerName} يواجه عطلاً مؤقتاً (HTTP {$status}).",
            default => "فشل اختبار {$providerName} (HTTP {$status}).",
        };

        return $detail !== '' ? "{$base} ({$detail})" : $base;
    }

    private function elapsedMs(float $startedAt): int
    {
        return max(1, (int) round((microtime(true) - $startedAt) * 1000));
    }
}

<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Services\MediaSearch\RemoteUrlSecurityGuard;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class OpenAiCompatibleClient
{
    private const int TIMEOUT_SECONDS = 60;

    /**
     * @param  array<int, array<string, mixed>>  $messages
     * @param  array<int, array<string, mixed>>  $tools
     * @return array<string, mixed>
     */
    public function chatCompletion(
        NovaProviderConfig $config,
        array $messages,
        array $tools = [],
        string $toolChoice = 'auto',
    ): array {
        $payload = [
            'model' => $config->model,
            'messages' => $messages,
        ];

        if ($tools !== []) {
            $payload['tools'] = $tools;
            $payload['tool_choice'] = $toolChoice;
        }

        $targetUrl = $config->chatCompletionsUrl();
        $scheme = strtolower((string) (parse_url($targetUrl, PHP_URL_SCHEME) ?? ''));
        if ($scheme !== 'https') {
            throw new RuntimeException('يجب أن يستخدم عنوان مزود الذكاء الاصطناعي بروتوكول HTTPS الآمن.');
        }
        app(RemoteUrlSecurityGuard::class)->assertSafePublicUrl($targetUrl);

        try {
            $request = Http::timeout(self::TIMEOUT_SECONDS)
                ->withoutRedirecting()
                ->withToken($config->apiKey)
                ->acceptJson()
                ->asJson();

            if (str_contains(strtolower($config->baseUrl), 'openrouter.ai')) {
                $request = $request->withHeaders([
                    'HTTP-Referer' => (string) config('app.url', 'https://cashier.muqtaren.com'),
                    'X-Title' => 'MUQTAREN Cashier - Saqr AI',
                ]);
            }

            $response = $request
                ->post($targetUrl, $payload)
                ->throw();
        } catch (ConnectionException $e) {
            throw new RuntimeException('تعذر الاتصال بمزود الذكاء الاصطناعي. تحقق من عنوان الخادم والشبكة.', 0, $e);
        } catch (RequestException $e) {
            $status = $e->response?->status();
            $body = $e->response?->json('error.message')
                ?? $e->response?->json('0.error.message')
                ?? $e->response?->body();
            $snippet = is_string($body) ? mb_substr($body, 0, 200) : json_encode($body);

            throw new RuntimeException(
                "رفض مزود الذكاء الاصطناعي الطلب (HTTP {$status}): {$snippet}",
                (int) ($status ?? 502),
                $e,
            );
        }

        $json = $response->json();
        $message = $json['choices'][0]['message'] ?? null;
        if (! is_array($message)) {
            throw new RuntimeException('استجابة غير متوقعة من مزود الذكاء الاصطناعي.');
        }

        return $message;
    }
}
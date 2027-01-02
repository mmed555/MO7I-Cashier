<?php

declare(strict_types=1);

namespace App\Services\Saqr;

use App\Models\SaqrVoiceSession;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Http;

final class SaqrVoiceSessionService
{
    /**
     * Strict allowlist mapping known UI route paths / screen keys to trusted server-side labels.
     * Raw client input is never concatenated into system instructions.
     *
     * @var array<string, string>
     */
    public const ALLOWED_PAGE_CONTEXTS = [
        '/admin' => 'لوحة التحكم الرئيسية',
        'dashboard' => 'لوحة التحكم الرئيسية',
        '/admin/pos' => 'نقطة البيع (الكاشير)',
        'pos' => 'نقطة البيع (الكاشير)',
        '/admin/sales' => 'المبيعات',
        'sales' => 'المبيعات',
        '/admin/sales/invoices' => 'فواتير المبيعات',
        '/admin/sales/invoices/new' => 'إنشاء فاتورة مبيعات جديدة',
        '/admin/sales/held-invoices' => 'الفواتير المعلّقة',
        '/admin/sales/returns' => 'مرتجعات المبيعات',
        '/admin/sales/returns/new' => 'إنشاء مرتجع مبيعات',
        '/admin/sales/price-checker' => 'فحص الأسعار',
        '/admin/sales/shift-invoices' => 'فواتير الوردية',
        '/admin/products' => 'المنتجات',
        'products' => 'المنتجات',
        '/admin/products/new' => 'إضافة منتج جديد',
        '/admin/products/categories' => 'تصنيفات المنتجات',
        '/admin/products/brands' => 'العلامات التجارية',
        '/admin/products/barcodes' => 'الباركود',
        '/admin/products/bulk-media' => 'استيراد صور المنتجات',
        '/admin/products/catalog' => 'الكتالوج العام',
        '/admin/products/expiries' => 'تواريخ الصلاحية',
        '/admin/products/movement' => 'حركة الأصناف',
        '/admin/categories' => 'التصنيفات',
        'categories' => 'التصنيفات',
        '/admin/inventory' => 'المخزون',
        'inventory' => 'المخزون',
        '/admin/inventory/audits' => 'جرد المخزون',
        '/admin/inventory/batches' => 'دفعات المخزون',
        '/admin/inventory/cycle-counts' => 'الجرد الدوري',
        '/admin/inventory/ledger' => 'دفتر حركة المخزون',
        '/admin/inventory/matrix' => 'مصفوفة المخزون',
        '/admin/inventory/transfers' => 'تحويلات المخزون',
        '/admin/inventory/warehouses' => 'المخازن',
        '/admin/inventory/waste' => 'التالف والهالك',
        '/admin/purchases' => 'المشتريات',
        'purchases' => 'المشتريات',
        '/admin/purchases/invoices' => 'فواتير المشتريات',
        '/admin/purchases/invoices/new' => 'إنشاء فاتورة مشتريات',
        '/admin/purchases/returns' => 'مرتجعات المشتريات',
        '/admin/quotations' => 'عروض الأسعار',
        'quotations' => 'عروض الأسعار',
        '/admin/customers' => 'العملاء',
        'customers' => 'العملاء',
        '/admin/customers/new' => 'إضافة عميل جديد',
        '/admin/customers/analytics' => 'تحليلات العملاء',
        '/admin/customers/monthly-payments' => 'الدفعات الشهرية للعملاء',
        '/admin/suppliers' => 'الموردين',
        'suppliers' => 'الموردين',
        '/admin/suppliers/payments' => 'مدفوعات الموردين',
        '/admin/treasury' => 'الخزينة',
        'treasury' => 'الخزينة',
        '/admin/treasury/drawer-security' => 'أمان الدرج النقدي',
        '/admin/treasury/expenses' => 'المصروفات',
        '/admin/treasury/shift-closing' => 'إغلاق الوردية',
        '/admin/accounting' => 'المحاسبة',
        'accounting' => 'المحاسبة',
        '/admin/accounting/chart-of-accounts' => 'دليل الحسابات',
        '/admin/accounting/journal' => 'القيود اليومية',
        '/admin/accounting/statements' => 'القوائم المالية',
        '/admin/reports' => 'التقارير',
        'reports' => 'التقارير',
        '/admin/reports/sales' => 'تقارير المبيعات',
        '/admin/reports/purchases' => 'تقارير المشتريات',
        '/admin/reports/inventory' => 'تقارير المخزون',
        '/admin/reports/customers' => 'تقارير العملاء',
        '/admin/reports/suppliers' => 'تقارير الموردين',
        '/admin/reports/treasury' => 'تقارير الخزينة',
        '/admin/reports/employees' => 'تقارير الموظفين',
        '/admin/reports/couriers' => 'تقارير المندوبين',
        '/admin/reports/pnl' => 'تقرير الأرباح والخسائر',
        '/admin/reports/promotions' => 'تقارير العروض',
        '/admin/delivery' => 'التوصيل والطلبات',
        'delivery' => 'التوصيل والطلبات',
        '/admin/delivery/agents' => 'مندوبي التوصيل',
        '/admin/delivery/settlements' => 'تسويات التوصيل',
        '/admin/kds' => 'شاشة المطبخ',
        'kds' => 'شاشة المطبخ',
        '/admin/maintenance' => 'الصيانة',
        'maintenance' => 'الصيانة',
        '/admin/maintenance/new' => 'تذكرة صيانة جديدة',
        '/admin/maintenance/warranty' => 'الضمان',
        '/admin/loyalty' => 'برنامج الولاء',
        'loyalty' => 'برنامج الولاء',
        '/admin/coupons' => 'الكوبونات',
        'coupons' => 'الكوبونات',
        '/admin/promotions' => 'العروض والخصومات',
        'promotions' => 'العروض والخصومات',
        '/admin/digital-services' => 'الخدمات الرقمية',
        'digital-services' => 'الخدمات الرقمية',
        '/admin/employees' => 'الموظفين',
        'employees' => 'الموظفين',
        '/admin/employees/advances' => 'السلف',
        '/admin/employees/attendance' => 'الحضور والانصراف',
        '/admin/employees/leaves' => 'الإجازات',
        '/admin/employees/payroll' => 'الرواتب',
        '/admin/employees/shifts' => 'الورديات',
        '/admin/storefront/themes' => 'قوالب المتجر',
        '/admin/subscription' => 'الاشتراك',
        'subscription' => 'الاشتراك',
        '/admin/settings' => 'الإعدادات',
        'settings' => 'الإعدادات',
        '/admin/settings/invoice-templates' => 'قوالب الفواتير',
        '/admin/settings/permissions' => 'الصلاحيات',
        '/admin/settings/roles' => 'الأدوار',
        '/admin/settings/subscription' => 'إعدادات الاشتراك',
        '/admin/templates' => 'مركز القوالب',
        'templates' => 'مركز القوالب',
        '/admin/notifications' => 'الإشعارات',
        'notifications' => 'الإشعارات',
        '/admin/nova' => 'مساعد صقر',
        'nova' => 'مساعد صقر',
        '/admin/whatsapp' => 'واتساب',
        'whatsapp' => 'واتساب',
        '/admin/whatsapp/campaigns' => 'حملات واتساب',
        '/admin/whatsapp/inbox' => 'صندوق وارد واتساب',
        '/admin/whatsapp/logs' => 'سجلات واتساب',
        '/admin/whatsapp/settings' => 'إعدادات واتساب',
        '/admin/whatsapp/templates' => 'قوالب واتساب',
        '/super-admin' => 'لوحة السوبر أدمن',
        'super-admin' => 'لوحة السوبر أدمن',
    ];

    public function __construct(
        private readonly SaqrVoiceConfigService $config,
        private readonly SaqrVoicePlanGate $planGate,
    ) {}

    /**
     * Normalize and validate a client-supplied page_context against the strict allowlist.
     *
     * @return array{key: string, label: string}|null
     */
    public static function resolveAllowedPageContext(string $rawContext): ?array
    {
        $trimmed = trim($rawContext);
        if ($trimmed === '' || preg_match('/[\x00-\x1F\x7F\s]/', $trimmed) === 1) {
            return null;
        }

        $normalized = strtolower(rtrim($trimmed, '/'));
        if ($normalized === '') {
            return null;
        }

        if (isset(self::ALLOWED_PAGE_CONTEXTS[$normalized])) {
            return [
                'key' => $normalized,
                'label' => self::ALLOWED_PAGE_CONTEXTS[$normalized],
            ];
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    public function statusForTenant(int $tenantId): array
    {
        $enabled = $this->config->isEnabled();
        $configured = $this->config->isConfigured();
        $plan = $this->planGate->status($tenantId);

        return [
            'enabled' => $enabled,
            'configured' => $configured,
            'ready' => $enabled && $configured && $plan['allowed'],
            'provider' => $this->config->provider(),
            'provider_label' => $this->config->providerLabel(),
            'dialect' => $this->config->dialect(),
            'max_session_seconds' => $this->config->maxSessionSeconds(),
            'plan' => $plan,
        ];
    }

    /**
     * Status payload for direct Super Admin sessions (unrestricted platform-owner testing).
     *
     * @return array<string, mixed>
     */
    public function statusForSuperAdmin(): array
    {
        $enabled = $this->config->isEnabled();
        $configured = $this->config->isConfigured();

        return [
            'enabled' => $enabled,
            'configured' => $configured,
            'ready' => $enabled && $configured,
            'provider' => $this->config->provider(),
            'provider_label' => $this->config->providerLabel(),
            'dialect' => $this->config->dialect(),
            'max_session_seconds' => $this->config->maxSessionSeconds(),
            'plan' => $this->superAdminPlanStatus(),
        ];
    }

    /**
     * Start a new live voice session and mint provider-specific ephemeral credentials server-side.
     *
     * @return array<string, mixed>
     */
    public function startSession(?int $tenantId, ?int $userId, ?string $pageContext = null, bool $bypassPlanGate = false): array
    {
        if (! $this->config->isEnabled()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'المحادثة الصوتية الحية مع «صقر» غير مفعّلة حالياً من إعدادات المنصة.',
                'code' => 'SAQR_VOICE_DISABLED',
            ], 503));
        }

        if (! $this->config->isConfigured()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لم يتم إكمال إعداد مفتاح API لمزود الصوت الحي من لوحة السوبر أدمن بعد.',
                'code' => 'SAQR_VOICE_NOT_CONFIGURED',
            ], 503));
        }

        if (! $bypassPlanGate && $tenantId === null) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لم يتم تحديد المتجر الحالي.',
                'code' => 'TENANT_REQUIRED',
            ], 422));
        }

        $planStatus = $bypassPlanGate
            ? $this->superAdminPlanStatus()
            : $this->planGate->assertSessionAllowed((int) $tenantId);

        if (! $bypassPlanGate && $tenantId !== null) {
            $activeTenantCount = SaqrVoiceSession::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('status', 'active')
                ->count();
            if ($activeTenantCount >= 2) {
                throw new HttpResponseException(response()->json([
                    'success' => false,
                    'message' => 'تم الوصول للحد الأقصى من الجلسات الصوتية المتزامنة لهذا المتجر.',
                    'code' => 'SAQR_VOICE_CONCURRENT_LIMIT',
                ], 429));
            }

            if ($userId !== null) {
                $activeUserCount = SaqrVoiceSession::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('user_id', $userId)
                    ->where('status', 'active')
                    ->count();
                if ($activeUserCount >= 1) {
                    throw new HttpResponseException(response()->json([
                        'success' => false,
                        'message' => 'لديك جلسة صوتية نشطة بالفعل. يرجى إنهاؤها قبل بدء جلسة جديدة.',
                        'code' => 'SAQR_VOICE_USER_ACTIVE_SESSION',
                    ], 429));
                }
            }
        }

        $provider = $this->config->provider();
        $configMaxSeconds = $this->config->maxSessionSeconds();
        $effectiveMaxSeconds = $planStatus['remaining_seconds'] !== null
            ? max(15, min($configMaxSeconds, (int) $planStatus['remaining_seconds']))
            : $configMaxSeconds;

        $resolvedContext = null;
        if ($pageContext !== null && trim($pageContext) !== '') {
            $resolvedContext = self::resolveAllowedPageContext($pageContext);
            if ($resolvedContext === null) {
                throw new HttpResponseException(response()->json([
                    'success' => false,
                    'message' => 'سياق الصفحة المرسل غير صالح.',
                    'code' => 'INVALID_PAGE_CONTEXT',
                ], 422));
            }
        }

        $instructions = SaqrElevenLabsSyncService::buildFullPrompt($this->config->systemPrompt());
        if ($resolvedContext !== null) {
            $instructions .= "\nالصفحة الحالية للمستخدم داخل النظام: " . $resolvedContext['label'];
        }

        $connection = match ($provider) {
            SaqrVoiceConfigService::PROVIDER_GPT_LIVE => $this->mintOpenAiRealtimeSession($instructions),
            SaqrVoiceConfigService::PROVIDER_ELEVEN_REALTIME => $this->mintElevenLabsSignedUrl(),
            SaqrVoiceConfigService::PROVIDER_GEMINI_LIVE => $this->mintGeminiLiveToken($instructions),
            default => throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'مزود الصوت الحي غير مدعوم.',
                'code' => 'SAQR_VOICE_UNSUPPORTED_PROVIDER',
            ], 422)),
        };

        $sessionId = null;
        if ($tenantId !== null) {
            $session = SaqrVoiceSession::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'provider' => $provider,
                'model' => $this->config->activeModel() ?: null,
                'dialect' => $this->config->dialect(),
                'status' => 'active',
                'started_at' => now(),
                'duration_seconds' => 0,
                'metadata' => [
                    'page_context' => $resolvedContext['key'] ?? null,
                    'effective_max_seconds' => $effectiveMaxSeconds,
                    'super_admin_bypass' => $bypassPlanGate,
                ],
            ]);
            $sessionId = $session->id;
        }

        return [
            'session_id' => $sessionId,
            'provider' => $provider,
            'provider_label' => $this->config->providerLabel(),
            'dialect' => $this->config->dialect(),
            'max_session_seconds' => $effectiveMaxSeconds,
            'connection' => $connection,
            'plan' => $planStatus,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function superAdminPlanStatus(): array
    {
        return [
            'allowed' => true,
            'feature_enabled' => true,
            'monthly_minutes_limit' => null,
            'used_seconds' => 0,
            'used_minutes' => 0.0,
            'remaining_minutes' => null,
            'remaining_seconds' => null,
            'reason' => null,
        ];
    }

    /**
     * Close an active voice session and persist elapsed duration safely.
     *
     * @return array<string, mixed>
     */
    public function finishSession(
        int $tenantId,
        int $sessionId,
        ?int $clientDurationSeconds = null,
        string $status = 'completed',
        ?int $userId = null,
    ): array {
        $session = SaqrVoiceSession::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('id', $sessionId)
            ->first();

        if (! $session) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'جلسة الصوت غير موجودة.',
                'code' => 'SAQR_VOICE_SESSION_NOT_FOUND',
            ], 404));
        }

        if ($userId !== null && $session->user_id !== null && (int) $session->user_id !== $userId) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لا تملك صلاحية إنهاء جلسة صوتية لمستخدم آخر.',
                'code' => 'SAQR_VOICE_SESSION_FORBIDDEN',
            ], 403));
        }

        $normalizedStatus = in_array($status, ['completed', 'failed'], true) ? $status : 'completed';

        if ($session->status === 'active') {
            $serverElapsed = $session->started_at
                ? max(0, (int) $session->started_at->diffInSeconds(now()))
                : 0;
            $effectiveMax = (int) ($session->metadata['effective_max_seconds'] ?? $this->config->maxSessionSeconds());
            $hardCap = max(60, $effectiveMax + 30);

            $reported = $clientDurationSeconds !== null ? max(0, $clientDurationSeconds) : $serverElapsed;
            // Use the higher of client-reported and server elapsed (bounded by hardCap) so quota cannot be bypassed
            $finalSeconds = min($hardCap, max($serverElapsed, $reported));

            $session->update([
                'status' => $normalizedStatus,
                'ended_at' => now(),
                'duration_seconds' => $finalSeconds,
            ]);
        }

        return [
            'session_id' => $session->id,
            'status' => $session->status,
            'duration_seconds' => (int) $session->duration_seconds,
            'plan' => $this->planGate->status($tenantId),
        ];
    }

    /**
     * Mint an ephemeral OpenAI Realtime WebRTC session token (raw API key stays on server).
     *
     * @return array<string, mixed>
     */
    private function mintOpenAiRealtimeSession(string $instructions): array
    {
        $apiKey = $this->config->openaiApiKey();
        $model = $this->config->openaiModel();
        $voice = $this->config->openaiVoice();

        $response = Http::timeout(20)
            ->withToken($apiKey)
            ->acceptJson()
            ->post('https://api.openai.com/v1/realtime/sessions', [
                'model' => $model,
                'voice' => $voice,
                'instructions' => $instructions,
                'modalities' => ['audio', 'text'],
                'tools' => SaqrElevenLabsSyncService::openAiRealtimeTools(),
                'tool_choice' => 'auto',
            ]);

        if (! $response->successful()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'تعذر إنشاء جلسة OpenAI Realtime. تحقق من صحة مفتاح API واسم الموديل في إعدادات السوبر أدمن.',
                'code' => 'SAQR_VOICE_UPSTREAM_ERROR',
                'upstream_status' => $response->status(),
            ], 502));
        }

        $payload = $response->json();
        $clientSecret = (string) ($payload['client_secret']['value'] ?? $payload['value'] ?? '');
        if ($clientSecret === '') {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لم يرجع مزود OpenAI رمز جلسة مؤقت صالح.',
                'code' => 'SAQR_VOICE_UPSTREAM_INVALID',
            ], 502));
        }

        return [
            'transport' => 'webrtc',
            'sdp_url' => 'https://api.openai.com/v1/realtime?model=' . rawurlencode($model),
            'client_secret' => $clientSecret,
            'expires_at' => $payload['client_secret']['expires_at'] ?? null,
            'model' => $model,
            'voice' => $voice,
        ];
    }

    /**
     * Mint a signed ElevenLabs Conversational AI WebSocket URL (raw API key stays on server).
     *
     * @return array<string, mixed>
     */
    private function mintElevenLabsSignedUrl(): array
    {
        $apiKey = $this->config->elevenlabsApiKey();
        $agentId = $this->config->elevenlabsAgentId();

        $response = Http::timeout(20)
            ->withHeaders(['xi-api-key' => $apiKey])
            ->acceptJson()
            ->get('https://api.elevenlabs.io/v1/convai/conversation/get-signed-url', [
                'agent_id' => $agentId,
            ]);

        if (! $response->successful()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'تعذر إنشاء رابط جلسة ElevenLabs Realtime. تحقق من مفتاح API ومعرّف الوكيل (Agent ID).',
                'code' => 'SAQR_VOICE_UPSTREAM_ERROR',
                'upstream_status' => $response->status(),
            ], 502));
        }

        $signedUrl = (string) ($response->json('signed_url') ?? '');
        if ($signedUrl === '') {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لم يرجع ElevenLabs رابط اتصال موقّع صالح.',
                'code' => 'SAQR_VOICE_UPSTREAM_INVALID',
            ], 502));
        }

        return [
            'transport' => 'eleven_ws',
            'signed_url' => $signedUrl,
            'agent_id' => $agentId,
        ];
    }

    /**
     * Mint a short-lived Google Gemini Live ephemeral auth token (raw API key stays on server).
     *
     * @return array<string, mixed>
     */
    private function mintGeminiLiveToken(string $instructions): array
    {
        $apiKey = $this->config->geminiApiKey();
        $model = $this->config->geminiModel();
        $voice = $this->config->geminiVoice();

        $response = Http::timeout(20)
            ->acceptJson()
            ->post('https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=' . rawurlencode($apiKey), [
                'uses' => 1,
                'expireTime' => now()->addMinutes(5)->toIso8601String(),
                'newSessionExpireTime' => now()->addMinutes(2)->toIso8601String(),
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
                    'systemInstruction' => [
                        'parts' => [
                            ['text' => $instructions],
                        ],
                    ],
                    'inputAudioTranscription' => (object) [],
                    'outputAudioTranscription' => (object) [],
                    'tools' => SaqrElevenLabsSyncService::geminiLiveTools(),
                ],
            ]);

        if (! $response->successful()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'تعذر إنشاء رمز جلسة Gemini Live. تحقق من صحة مفتاح Gemini API واسم الموديل في إعدادات السوبر أدمن.',
                'code' => 'SAQR_VOICE_UPSTREAM_ERROR',
                'upstream_status' => $response->status(),
            ], 502));
        }

        $tokenName = (string) ($response->json('name') ?? '');
        if ($tokenName === '') {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'لم يرجع Gemini Live رمز جلسة مؤقت صالح.',
                'code' => 'SAQR_VOICE_UPSTREAM_INVALID',
            ], 502));
        }

        // Preserve "/" inside "auth_tokens/<id>" because BidiGenerateContentConstrained rejects "%2F"
        $encodedTokenPath = implode('/', array_map('rawurlencode', explode('/', $tokenName)));

        return [
            'transport' => 'gemini_ws',
            'auth_token' => $tokenName,
            'ws_url' => 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=' . $encodedTokenPath,
            'model' => $model,
            'voice' => $voice,
            'system_instruction' => $instructions,
            'setup_locked' => true,
        ];
    }
}

<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\AuditLogService;
use App\Services\WhatsApp\Providers\WasenderProvider;
use App\Services\WhatsApp\WhatsAppConfigService;
use App\Services\WhatsApp\WhatsAppPlanGate;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class WhatsAppController extends Controller
{
    public function __construct(
        private readonly WhatsAppConfigService $config,
        private readonly WhatsAppPlanGate $planGate,
        private readonly WhatsAppProviderFactory $providers,
        private readonly WasenderProvider $wasender,
        private readonly AuditLogService $auditLogService,
    ) {}

    public function overview(): JsonResponse
    {
        $monthStart = Carbon::now()->startOfMonth();

        $totals = [
            'total_sessions' => 0,
            'connected_sessions' => 0,
            'disconnected_sessions' => 0,
            'central_connected' => false,
            'messages_this_month' => 0,
            'sent_this_month' => 0,
            'delivered_this_month' => 0,
            'read_this_month' => 0,
            'failed_this_month' => 0,
        ];

        $topErrors = [];
        $tenantStats = [];

        if (Schema::hasTable('whatsapp_sessions')) {
            $totals['total_sessions'] = WhatsAppSession::withoutGlobalScopes()->count();
            $totals['connected_sessions'] = WhatsAppSession::withoutGlobalScopes()->where('status', 'connected')->count();
            $totals['disconnected_sessions'] = WhatsAppSession::withoutGlobalScopes()->where('status', '!=', 'connected')->count();
            $totals['central_connected'] = WhatsAppSession::withoutGlobalScopes()
                ->whereNull('tenant_id')
                ->where('status', 'connected')
                ->exists();
        }

        if (Schema::hasTable('whatsapp_message_logs')) {
            $monthLogs = WhatsAppMessageLog::withoutGlobalScopes()
                ->where('created_at', '>=', $monthStart);

            $totals['messages_this_month'] = (clone $monthLogs)->count();
            $totals['sent_this_month'] = (clone $monthLogs)->where('status', 'sent')->count();
            $totals['delivered_this_month'] = (clone $monthLogs)->whereIn('status', ['delivered', 'read'])->count();
            $totals['read_this_month'] = (clone $monthLogs)->where('status', 'read')->count();
            $totals['failed_this_month'] = (clone $monthLogs)->where('status', 'failed')->count();

            $topErrors = WhatsAppMessageLog::withoutGlobalScopes()
                ->where('status', 'failed')
                ->whereNotNull('error_message')
                ->where('created_at', '>=', $monthStart)
                ->select('error_message', DB::raw('COUNT(*) as occurrences'))
                ->groupBy('error_message')
                ->orderByDesc('occurrences')
                ->limit(5)
                ->get()
                ->map(fn ($row) => [
                    'error_message' => (string) $row->error_message,
                    'occurrences' => (int) $row->occurrences,
                ])
                ->all();
        }

        $tenants = Tenant::with('plan')->orderBy('name')->get(['id', 'name', 'slug', 'plan_id']);
        foreach ($tenants as $tenant) {
            $status = $this->planGate->status((int) $tenant->id, ignoreSuperAdminBypass: true);
            $failedCount = Schema::hasTable('whatsapp_message_logs')
                ? WhatsAppMessageLog::withoutGlobalScopes()
                    ->where('tenant_id', $tenant->id)
                    ->where('status', 'failed')
                    ->where('created_at', '>=', $monthStart)
                    ->count()
                : 0;
            $connectedCount = Schema::hasTable('whatsapp_sessions')
                ? WhatsAppSession::withoutGlobalScopes()
                    ->where('tenant_id', $tenant->id)
                    ->where('status', 'connected')
                    ->count()
                : 0;

            $tenantStats[] = [
                'tenant_id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'plan_name' => $tenant->plan?->name,
                'enabled' => $status['enabled'],
                'disabled_reason' => $status['disabled_reason'],
                'sessions_count' => $status['sessions_count'],
                'connected_sessions_count' => $connectedCount,
                'max_sessions' => $status['max_sessions'],
                'monthly_messages_used' => $status['monthly_messages_used'],
                'monthly_message_limit' => $status['monthly_message_limit'],
                'failed_this_month' => $failedCount,
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'config' => $this->config->summaryForSuperAdmin(),
                'totals' => $totals,
                'top_errors' => $topErrors,
                'tenants' => $tenantStats,
            ],
        ]);
    }

    public function getSettings(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->config->summaryForSuperAdmin(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'global_enabled' => 'nullable|boolean',
            'default_provider' => ['nullable', 'string', Rule::in(config('whatsapp.providers', ['baileys', 'wasender']))],
            'wasender_base_url' => 'nullable|url|max:255',
            'wasender_personal_access_token' => 'nullable|string|max:512',
            'clear_wasender_pat' => 'nullable|boolean',
            'wasender_account_protection' => 'nullable|boolean',
            'wasender_campaign_min_interval_seconds' => 'nullable|integer|min:1|max:60',
            'quiet_hours_enabled' => 'nullable|boolean',
            'quiet_hours_start' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'quiet_hours_end' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
        ]);

        if (array_key_exists('global_enabled', $validated)) {
            $this->config->set(WhatsAppConfigService::KEY_GLOBAL_ENABLED, (bool) $validated['global_enabled']);
        }
        if (array_key_exists('default_provider', $validated) && $validated['default_provider'] !== null) {
            $this->config->set(WhatsAppConfigService::KEY_DEFAULT_PROVIDER, $validated['default_provider']);
        }
        if (array_key_exists('wasender_base_url', $validated) && $validated['wasender_base_url'] !== null) {
            $this->config->set(WhatsAppConfigService::KEY_WASENDER_BASE_URL, rtrim($validated['wasender_base_url'], '/'));
        }
        if (! empty($validated['clear_wasender_pat'])) {
            $this->config->set(WhatsAppConfigService::KEY_WASENDER_PAT, '', isSecret: true);
        } elseif (isset($validated['wasender_personal_access_token'])) {
            $candidate = trim((string) $validated['wasender_personal_access_token']);
            if ($candidate !== '' && ! str_contains($candidate, '••••')) {
                $this->config->set(WhatsAppConfigService::KEY_WASENDER_PAT, $candidate, isSecret: true);
            }
        }
        if (array_key_exists('wasender_account_protection', $validated)) {
            $this->config->set(WhatsAppConfigService::KEY_WASENDER_ACCOUNT_PROTECTION, (bool) $validated['wasender_account_protection']);
        }
        if (array_key_exists('wasender_campaign_min_interval_seconds', $validated) && $validated['wasender_campaign_min_interval_seconds'] !== null) {
            $this->config->set(WhatsAppConfigService::KEY_WASENDER_MIN_INTERVAL, (int) $validated['wasender_campaign_min_interval_seconds']);
        }
        if (array_key_exists('quiet_hours_enabled', $validated)) {
            $this->config->set(WhatsAppConfigService::KEY_QUIET_HOURS_ENABLED, (bool) $validated['quiet_hours_enabled']);
        }
        if (array_key_exists('quiet_hours_start', $validated) && $validated['quiet_hours_start'] !== null) {
            $this->config->set(WhatsAppConfigService::KEY_QUIET_HOURS_START, $validated['quiet_hours_start']);
        }
        if (array_key_exists('quiet_hours_end', $validated) && $validated['quiet_hours_end'] !== null) {
            $this->config->set(WhatsAppConfigService::KEY_QUIET_HOURS_END, $validated['quiet_hours_end']);
        }

        $this->auditLogService->record(
            action: 'whatsapp_settings.updated',
            actor: $request->user(),
            targetType: 'system_settings',
            metadata: array_keys(array_filter($validated, fn ($v) => $v !== null)),
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'تم حفظ إعدادات الواتساب المركزية بنجاح',
            'data' => $this->config->summaryForSuperAdmin(),
        ]);
    }

    public function testSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'wasender_base_url' => 'nullable|url|max:255',
            'personal_access_token' => 'nullable|string|max:512',
            'session_api_key' => 'nullable|string|max:512',
        ]);

        $pat = isset($validated['personal_access_token']) ? trim($validated['personal_access_token']) : null;
        if ($pat !== null && str_contains($pat, '••••')) {
            $pat = null;
        }

        $result = $this->wasender->testCredentials(
            pat: $pat,
            sessionApiKey: $validated['session_api_key'] ?? null,
            baseUrl: $validated['wasender_base_url'] ?? null,
        );

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    public function toggleTenantAccess(Request $request, int $tenantId): JsonResponse
    {
        $tenant = Tenant::findOrFail($tenantId);
        $validated = $request->validate([
            'enabled' => 'required|boolean',
            'reason' => 'nullable|string|max:500',
        ]);

        $override = TenantOverride::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'key' => 'whatsapp_enabled',
            'value' => $validated['enabled'] ? 'true' : 'false',
            'reason' => $validated['reason'] ?? ($validated['enabled'] ? 'تفعيل من لوحة الواتساب المركزية' : 'إيقاف طارئ من لوحة الواتساب المركزية'),
            'created_by' => $request->user()?->id,
        ]);

        $this->auditLogService->record(
            action: $validated['enabled'] ? 'whatsapp_tenant.enabled' : 'whatsapp_tenant.disabled',
            actor: $request->user(),
            targetType: 'tenant_override',
            targetId: $override->id,
            tenantId: $tenant->id,
            metadata: ['enabled' => $validated['enabled'], 'reason' => $override->reason],
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => $validated['enabled']
                ? "تم تفعيل الواتساب للمتجر {$tenant->name}"
                : "تم إيقاف الواتساب للمتجر {$tenant->name}",
            'data' => $this->planGate->status($tenant->id, ignoreSuperAdminBypass: true),
        ]);
    }

    // ==========================================
    // CENTRAL PLATFORM SESSIONS (tenant_id = null)
    // Used for 2FA/OTP & SaaS Billing Notifications
    // ==========================================

    public function listCentralSessions(): JsonResponse
    {
        $sessions = WhatsAppSession::withoutGlobalScopes()
            ->whereNull('tenant_id')
            ->withCount(['logs'])
            ->orderByDesc('is_default')
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $sessions,
        ]);
    }

    public function storeCentralSession(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'session_name' => 'required|string|max:100',
            'phone_number' => 'nullable|string|max:30',
            'provider' => ['nullable', 'string', Rule::in(config('whatsapp.providers', ['baileys', 'wasender']))],
            'is_default' => 'nullable|boolean',
            'api_key' => 'nullable|string|max:512',
            'webhook_secret' => 'nullable|string|max:512',
        ]);

        $provider = $validated['provider'] ?? $this->config->defaultProvider();
        $byoApiKey = isset($validated['api_key']) ? trim($validated['api_key']) : '';
        $byoWebhookSecret = isset($validated['webhook_secret']) ? trim($validated['webhook_secret']) : '';

        $normalizedPhone = ! empty($validated['phone_number'])
            ? PhoneNormalizer::toE164($validated['phone_number'], null)
            : null;

        if ($provider === 'wasender' && $byoApiKey === '' && empty($normalizedPhone)) {
            return response()->json([
                'success' => false,
                'message' => 'رقم الهاتف مطلوب لإنشاء جلسة مركزية عبر PAT، أو أدخل مفتاح Session API Key مباشرة.',
            ], 422);
        }

        $providerMeta = null;
        if ($provider === 'wasender' && $byoApiKey !== '') {
            $providerMeta = [
                'api_key' => Crypt::encryptString($byoApiKey),
                'webhook_secret' => $byoWebhookSecret !== '' ? Crypt::encryptString($byoWebhookSecret) : null,
                'is_byo_key' => true,
            ];
        }

        $isDefault = (bool) ($validated['is_default'] ?? true);

        $session = WhatsAppSession::withoutEvents(fn () => WhatsAppSession::withoutGlobalScopes()->create([
            'tenant_id' => null,
            'session_name' => $validated['session_name'],
            'phone_number' => $normalizedPhone,
            'provider' => $provider,
            'provider_meta' => $providerMeta,
            'status' => 'disconnected',
            'is_default' => $isDefault,
        ]));

        try {
            $session = $this->providers->forSession($session)->provision($session);
        } catch (WhatsAppProviderException $e) {
            $session->delete();

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        if ($isDefault) {
            WhatsAppSession::withoutGlobalScopes()
                ->whereNull('tenant_id')
                ->where('id', '!=', $session->id)
                ->update(['is_default' => false]);
        }

        $this->auditLogService->record(
            action: 'whatsapp_central_session.created',
            actor: $request->user(),
            targetType: 'whatsapp_session',
            targetId: $session->id,
            metadata: ['provider' => $provider, 'is_byo_key' => $byoApiKey !== ''],
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء الجلسة المركزية للمنصة بنجاح',
            'data' => $session,
        ], 201);
    }

    public function generateCentralQr(int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        try {
            $result = $this->providers->forSession($session)->generateQr($session);
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء رمز QR للجلسة المركزية بنجاح',
            'data' => [
                'session_id' => $session->id,
                'qr_code' => $result['qr_code'],
                'status' => $result['status'],
            ],
        ]);
    }

    public function syncCentralSessionStatus(int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        try {
            $result = $this->providers->forSession($session)->checkStatus($session);
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث حالة الجلسة المركزية',
            'data' => $session->fresh(),
            'remote' => $result,
        ]);
    }

    public function disconnectCentralSession(int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        try {
            $this->providers->forSession($session)->disconnect($session);
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم فصل الجلسة المركزية',
            'data' => $session->fresh(),
        ]);
    }

    public function destroyCentralSession(Request $request, int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        try {
            $this->providers->forSession($session)->delete($session);
        } catch (WhatsAppProviderException $e) {
            if (! $request->boolean('force')) {
                return response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
            }
        }

        $session->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الجلسة المركزية بنجاح',
        ]);
    }

    public function centralSessionWebhookInfo(int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        return response()->json([
            'success' => true,
            'data' => $session->buildWebhookInfo(),
        ]);
    }

    public function updateCentralSessionWebhookSecret(Request $request, int $id): JsonResponse
    {
        $session = $this->findCentralSession($id);

        $validated = $request->validate([
            'webhook_secret' => 'nullable|string|max:512',
        ]);

        $session->saveWebhookSecret((string) ($validated['webhook_secret'] ?? ''));

        $this->auditLogService->record(
            action: 'whatsapp_central_session.webhook_secret_updated',
            actor: $request->user(),
            targetType: 'whatsapp_session',
            targetId: $session->id,
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث Webhook Secret للجلسة المركزية بنجاح',
            'data' => $session->fresh()->buildWebhookInfo(),
        ]);
    }

    public function testCentralSend(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => 'required|string|max:30',
            'message' => 'nullable|string|max:1000',
            'session_id' => 'nullable|integer',
        ]);

        $phone = PhoneNormalizer::toE164($validated['phone'], null);
        if ($phone === '') {
            return response()->json([
                'success' => false,
                'message' => 'رقم الهاتف غير صالح.',
            ], 422);
        }

        $query = WhatsAppSession::withoutGlobalScopes()
            ->whereNull('tenant_id')
            ->where('status', 'connected')
            ->orderByDesc('is_default')
            ->orderByDesc('last_active_at');

        $session = ! empty($validated['session_id'])
            ? (clone $query)->where('id', (int) $validated['session_id'])->first()
            : $query->first();

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة مركزية متصلة للإرسال التجريبي.',
            ], 422);
        }

        $body = trim((string) ($validated['message'] ?? 'رسالة اختبار من لوحة تحكم المنصة (Super Admin WhatsApp).'));

        try {
            $dispatch = $this->providers->forSession($session)->sendText($session, $phone, $body);
        } catch (WhatsAppProviderException $e) {
            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => null,
                'session_id' => $session->id,
                'recipient_phone' => $phone,
                'message_body' => $body,
                'message_type' => 'custom',
                'status' => 'failed',
                'error_message' => $e->getMessage(),
                'sent_at' => Carbon::now(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        $log = WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => null,
            'session_id' => $session->id,
            'recipient_phone' => $phone,
            'message_body' => $body,
            'message_type' => 'custom',
            'status' => $dispatch['status'],
            'external_message_id' => $dispatch['external_message_id'],
            'sent_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "تم إرسال رسالة الاختبار المركزية إلى {$phone}",
            'data' => $log,
        ], 201);
    }

    private function findCentralSession(int $id): WhatsAppSession
    {
        return WhatsAppSession::withoutGlobalScopes()
            ->whereNull('tenant_id')
            ->findOrFail($id);
    }
}

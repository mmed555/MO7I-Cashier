<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\DispatchWhatsAppCampaignJob;
use App\Jobs\SendUnifiedWhatsAppJob;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Services\WhatsApp\WhatsAppAntiBanGuard;
use App\Services\WhatsApp\WhatsAppConfigService;
use App\Services\WhatsApp\WhatsAppMessageComposer;
use App\Services\WhatsApp\WhatsAppPlanGate;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\CurrencyHelper;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class WhatsAppController extends Controller
{
    public function __construct(
        private readonly WhatsAppProviderFactory $providers,
        private readonly WhatsAppConfigService $config,
        private readonly WhatsAppPlanGate $planGate,
        private readonly WhatsAppMessageComposer $composer,
        private readonly WhatsAppAntiBanGuard $antiBan,
    ) {}

    // ==========================================
    // 0. CONFIGURATION STATUS
    // ==========================================

    public function configStatus(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);

        $appUrl = (string) config('app.url');
        $accountProtection = $this->config->wasenderAccountProtection();
        $minInterval = $this->config->wasenderMinIntervalSeconds();

        return response()->json([
            'success' => true,
            'data' => [
                'default_provider' => $this->config->defaultProvider(),
                'wasender_pat_configured' => $this->config->wasenderPersonalAccessToken() !== '',
                'wasender_account_protection' => $accountProtection,
                'recommended_rate_limit_per_minute' => $accountProtection ? (int) floor(60 / $minInterval) : 30,
                'quiet_hours_enabled' => $this->config->quietHoursEnabled(),
                'quiet_hours_start' => $this->config->quietHoursStart(),
                'quiet_hours_end' => $this->config->quietHoursEnd(),
                'app_url' => $appUrl,
                'app_url_is_local' => $this->config->isLocalAppUrl(),
                'plan_status' => $this->planGate->status($tenantId),
            ],
        ]);
    }

    // ==========================================
    // 1. SESSIONS & QR PAIRING
    // ==========================================

    public function listSessions(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);

        $sessions = WhatsAppSession::withCount(['campaigns', 'logs'])
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(function (WhatsAppSession $session) use ($tenantId) {
                $arr = $session->toArray();
                $arr['role'] = WhatsAppAntiBanGuard::roleOf($session);
                $arr['usage'] = $this->antiBan->checkRateLimit($session, $tenantId);

                return $arr;
            });

        return response()->json([
            'success' => true,
            'data' => $sessions,
        ]);
    }

    public function storeSession(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertCanCreateSession($tenantId);

        $validated = $request->validate([
            'session_name' => 'required|string|max:100',
            'phone_number' => 'nullable|string|max:30',
            'provider' => ['nullable', 'string', Rule::in(config('whatsapp.providers', ['baileys']))],
            'is_default' => 'nullable|boolean',
            'api_key' => 'nullable|string|max:512',
            'access_token' => 'nullable|string|max:1024',
            'phone_number_id' => 'nullable|string|max:120',
            'webhook_secret' => 'nullable|string|max:512',
        ]);

        $provider = $validated['provider'] ?? $this->config->defaultProvider();
        $byoApiKey = isset($validated['api_key']) ? trim($validated['api_key']) : '';
        $byoWebhookSecret = isset($validated['webhook_secret']) ? trim($validated['webhook_secret']) : '';
        $metaAccessToken = isset($validated['access_token']) ? trim($validated['access_token']) : $byoApiKey;
        $metaPhoneNumberId = isset($validated['phone_number_id']) ? trim($validated['phone_number_id']) : '';

        $normalizedPhone = ! empty($validated['phone_number'])
            ? PhoneNormalizer::toE164($validated['phone_number'], $tenantId)
            : null;

        if ($provider === 'wasender' && $byoApiKey === '' && empty($normalizedPhone)) {
            return response()->json([
                'success' => false,
                'message' => 'رقم الهاتف مطلوب لإنشاء جلسة WasenderAPI جديدة، أو أدخل مفتاح API الخاص بجلسة جاهزة.',
            ], 422);
        }

        if ($provider === 'meta_cloud' && ($metaPhoneNumberId === '' || $metaAccessToken === '')) {
            return response()->json([
                'success' => false,
                'message' => 'معرّف الرقم (Phone Number ID) ومفتاح الوصول الدائم (Access Token) مطلوبان لمزوّد Meta Cloud API.',
            ], 422);
        }

        $providerMeta = null;
        if ($provider === 'wasender' && $byoApiKey !== '') {
            $providerMeta = [
                'api_key' => Crypt::encryptString($byoApiKey),
                'webhook_secret' => $byoWebhookSecret !== '' ? Crypt::encryptString($byoWebhookSecret) : null,
                'is_byo_key' => true,
            ];
        } elseif ($provider === 'meta_cloud') {
            $providerMeta = [
                'phone_number_id' => $metaPhoneNumberId,
                'access_token' => Crypt::encryptString($metaAccessToken),
                'webhook_secret' => $byoWebhookSecret !== '' ? Crypt::encryptString($byoWebhookSecret) : null,
            ];
        }

        $isDefault = (bool) ($validated['is_default'] ?? false);

        $session = WhatsAppSession::create([
            'session_name' => $validated['session_name'],
            'phone_number' => $normalizedPhone,
            'provider' => $provider,
            'provider_meta' => $providerMeta,
            'status' => 'disconnected',
            'is_default' => $isDefault,
        ]);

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
            WhatsAppSession::where('id', '!=', $session->id)->update(['is_default' => false]);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء جلسة الواتساب بنجاح',
            'data' => $session,
        ], 201);
    }

    public function syncSessionStatus(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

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
            'message' => 'تم تحديث حالة الجلسة بنجاح',
            'data' => $session->fresh(),
            'remote_status' => $result['remote_status'],
        ]);
    }

    public function generateQr(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        try {
            $qr = $this->providers->forSession($session)->generateQr($session);
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم توليد رمز الاستجابة السريعة (QR Code) للاقتران',
            'data' => [
                'session_id' => $session->id,
                'status' => $qr['status'],
                'qr_code' => $qr['qr_code'],
                'expires_in_seconds' => $qr['expires_in_seconds'],
            ],
        ]);
    }

    public function connectSession(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        // Wasender sessions become connected via webhook (session.status) or /sync-status.
        if ($session->provider === 'wasender') {
            return response()->json([
                'success' => false,
                'message' => 'اقتران WasenderAPI يتم عبر مسح QR ثم تحديث الحالة من الـ webhook أو زر تحديث الحالة.',
            ], 422);
        }

        $validated = $request->validate([
            'phone_number' => 'required|string|max:30',
            'battery_level' => 'nullable|integer|min:1|max:100',
        ]);

        $session->update([
            'status' => 'connected',
            'phone_number' => $validated['phone_number'],
            'battery_level' => $validated['battery_level'] ?? 95,
            'qr_code' => null,
            'last_active_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم ربط واقتران جلسة الواتساب بنجاح',
            'data' => $session,
        ]);
    }

    public function disconnectSession(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        try {
            $session = $this->providers->forSession($session)->disconnect($session);
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم فصل جلسة الواتساب بنجاح',
            'data' => $session,
        ]);
    }

    public function destroySession(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);
        $force = $request->boolean('force');

        try {
            $this->providers->forSession($session)->destroyRemote($session);
        } catch (WhatsAppProviderException $e) {
            if (! $force) {
                return response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
            }
        }

        $session->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف جلسة الواتساب بنجاح',
        ]);
    }

    public function sessionWebhookInfo(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $session->buildWebhookInfo(),
        ]);
    }

    public function updateSessionWebhookSecret(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        $validated = $request->validate([
            'webhook_secret' => 'nullable|string|max:512',
        ]);

        $session->saveWebhookSecret((string) ($validated['webhook_secret'] ?? ''));

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث مفتاح Webhook Secret بنجاح',
            'data' => $session->fresh()->buildWebhookInfo(),
        ]);
    }

    public function updateSessionRole(Request $request, $id): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $session = WhatsAppSession::findOrFail($id);

        $validated = $request->validate([
            'role' => ['required', Rule::in(WhatsAppAntiBanGuard::VALID_ROLES)],
        ]);

        $meta = is_array($session->provider_meta) ? $session->provider_meta : [];
        $meta['role'] = $validated['role'];
        $session->update(['provider_meta' => $meta]);

        $fresh = $session->fresh();
        $data = $fresh->toArray();
        $data['role'] = WhatsAppAntiBanGuard::roleOf($fresh);
        $data['usage'] = $this->antiBan->checkRateLimit($fresh, $tenantId);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث دور الجلسة بنجاح',
            'data' => $data,
        ]);
    }

    // ==========================================
    // 2. TEMPLATES (قوالب الرسائل)
    // ==========================================

    public function listTemplates(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);
        $query = WhatsAppTemplate::orderBy('created_at', 'desc');

        if ($request->filled('category') && $request->get('category') !== 'all') {
            $query->where('category', $request->get('category'));
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        $templates = $query->get();

        return response()->json([
            'success' => true,
            'data' => $templates,
            'meta' => [
                'canonical_templates' => WhatsAppMessageComposer::defaultTemplates(),
                'event_links' => \App\Services\Notifications\NotificationEventRegistry::whatsappEventLinks(),
                'variables_catalog' => \App\Services\Notifications\NotificationEventRegistry::variableCatalog(),
            ],
        ]);
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:100',
            'category' => 'required|string|max:50',
            'message_body' => 'required|string',
            'media_type' => 'nullable|in:none,pdf,image,document',
            'is_active' => 'nullable|boolean',
        ]);

        $template = WhatsAppTemplate::create([
            'name' => $validated['name'],
            'code' => $validated['code'],
            'category' => $validated['category'],
            'message_body' => $validated['message_body'],
            'media_type' => $validated['media_type'] ?? 'none',
            'is_active' => $validated['is_active'] ?? true,
        ]);

        \App\Services\Notifications\NotificationEventRegistry::recordRevision(
            $tenantId,
            null,
            'whatsapp_template',
            (string) $template->id,
            [
                'name' => (string) $template->name,
                'code' => (string) $template->code,
                'category' => (string) $template->category,
                'media_type' => (string) $template->media_type,
                'message_body' => (string) $template->message_body,
                'is_active' => (bool) $template->is_active,
            ],
            'إنشاء قالب جديد',
            $request->user()?->id ? (int) $request->user()->id : null,
        );

        $syncedEvents = \App\Services\Notifications\NotificationEventRegistry::syncEventRulesFromWhatsAppTemplate(
            $tenantId,
            (string) $template->code,
            (string) $template->message_body,
        );

        return response()->json([
            'success' => true,
            'message' => $syncedEvents > 0
                ? 'تم إنشاء قالب الرسالة ومزامنته مع قواعد الإشعارات المرتبطة'
                : 'تم إنشاء قالب الرسالة بنجاح',
            'data' => $template,
            'synced_events_count' => $syncedEvents,
        ], 201);
    }

    public function updateTemplate(Request $request, $id): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $template = WhatsAppTemplate::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'sometimes|required|string|max:100',
            'category' => 'sometimes|required|string|max:50',
            'message_body' => 'sometimes|required|string',
            'media_type' => 'nullable|in:none,pdf,image,document',
            'is_active' => 'nullable|boolean',
        ]);

        $bodyChanged = array_key_exists('message_body', $validated) && $validated['message_body'] !== $template->message_body;
        $codeChanged = array_key_exists('code', $validated) && $validated['code'] !== $template->code;
        $template->update($validated);

        \App\Services\Notifications\NotificationEventRegistry::recordRevision(
            $tenantId,
            null,
            'whatsapp_template',
            (string) $template->id,
            [
                'name' => (string) $template->name,
                'code' => (string) $template->code,
                'category' => (string) $template->category,
                'media_type' => (string) $template->media_type,
                'message_body' => (string) $template->message_body,
                'is_active' => (bool) $template->is_active,
            ],
            $bodyChanged ? 'تعديل نص القالب' : 'تحديث بيانات القالب',
            $request->user()?->id ? (int) $request->user()->id : null,
        );

        $syncedEvents = 0;
        if ($bodyChanged || $codeChanged) {
            $syncedEvents = \App\Services\Notifications\NotificationEventRegistry::syncEventRulesFromWhatsAppTemplate(
                $tenantId,
                (string) $template->code,
                (string) $template->message_body,
            );
        }

        return response()->json([
            'success' => true,
            'message' => $syncedEvents > 0
                ? 'تم تحديث قالب الرسالة ومزامنته مع قواعد الإشعارات المرتبطة'
                : 'تم تحديث قالب الرسالة بنجاح',
            'data' => $template,
            'synced_events_count' => $syncedEvents,
        ]);
    }

    public function destroyTemplate(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $template = WhatsAppTemplate::findOrFail($id);
        $template->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف قالب الرسالة بنجاح',
        ]);
    }

    public function seedDefaultTemplates(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $overwrite = $request->boolean('overwrite', false);
        $userId = $request->user()?->id ? (int) $request->user()->id : null;

        $defaults = WhatsAppMessageComposer::defaultTemplates();
        $created = 0;
        $updated = 0;
        $syncedEvents = 0;

        foreach ($defaults as $item) {
            $existing = WhatsAppTemplate::where('code', $item['code'])->first();
            if (! $existing) {
                WhatsAppTemplate::create($item + ['is_active' => true]);
                $created++;
            } elseif ($overwrite) {
                \App\Services\Notifications\NotificationEventRegistry::recordRevision(
                    $tenantId,
                    null,
                    'whatsapp_template',
                    (string) $existing->id,
                    [
                        'name' => (string) $existing->name,
                        'code' => (string) $existing->code,
                        'category' => (string) $existing->category,
                        'media_type' => (string) $existing->media_type,
                        'message_body' => (string) $existing->message_body,
                        'is_active' => (bool) $existing->is_active,
                    ],
                    'نسخة احتياطية قبل الترقية للصياغة الاحترافية',
                    $userId,
                );
                $existing->update([
                    'name' => $item['name'],
                    'category' => $item['category'],
                    'media_type' => $item['media_type'],
                    'message_body' => $item['message_body'],
                    'is_active' => true,
                ]);
                \App\Services\Notifications\NotificationEventRegistry::recordRevision(
                    $tenantId,
                    null,
                    'whatsapp_template',
                    (string) $existing->id,
                    [
                        'name' => (string) $existing->name,
                        'code' => (string) $existing->code,
                        'category' => (string) $existing->category,
                        'media_type' => (string) $existing->media_type,
                        'message_body' => (string) $existing->message_body,
                        'is_active' => (bool) $existing->is_active,
                    ],
                    'ترقية للصياغة الاحترافية الافتراضية',
                    $userId,
                );
                $updated++;
                $syncedEvents += \App\Services\Notifications\NotificationEventRegistry::syncEventRulesFromWhatsAppTemplate(
                    $tenantId,
                    (string) $item['code'],
                    (string) $item['message_body'],
                );
            }
        }

        $message = match (true) {
            $created > 0 && $updated > 0 => "تم إضافة {$created} قوالب وتحديث {$updated} قوالب إلى الصياغة الاحترافية الجديدة",
            $updated > 0 => "تم تحديث {$updated} قوالب إلى الصياغة الاحترافية الجديدة بنجاح",
            $created > 0 => "تم إضافة {$created} قوالب عربية جاهزة بنجاح",
            default => 'جميع القوالب الافتراضية موجودة بالفعل',
        };

        return response()->json([
            'success' => true,
            'message' => $message,
            'created_count' => $created,
            'updated_count' => $updated,
            'synced_events_count' => $syncedEvents,
            'data' => WhatsAppTemplate::orderBy('created_at', 'desc')->get(),
            'meta' => [
                'canonical_templates' => $defaults,
                'event_links' => \App\Services\Notifications\NotificationEventRegistry::whatsappEventLinks(),
                'variables_catalog' => \App\Services\Notifications\NotificationEventRegistry::variableCatalog(),
            ],
        ]);
    }

    // ==========================================
    // 2.5 OPT-OUT / DND LIST
    // ==========================================

    public function listOptOuts(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $items = Schema::hasTable('whatsapp_opt_outs')
            ? WhatsAppOptOut::orderBy('created_at', 'desc')->get()
            : collect();

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }

    public function storeOptOut(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);

        $validated = $request->validate([
            'phone' => 'required|string|max:30',
            'reason' => 'nullable|string|max:255',
        ]);

        $phone = PhoneNormalizer::toE164($validated['phone'], $tenantId);
        if ($phone === '') {
            return response()->json([
                'success' => false,
                'message' => 'رقم الهاتف غير صالح.',
            ], 422);
        }

        $record = WhatsAppOptOut::updateOrCreate(
            ['phone' => $phone],
            [
                'reason' => $validated['reason'] ?? 'إضافة يدوية لقائمة عدم الإزعاج',
                'source' => 'manual',
            ],
        );

        return response()->json([
            'success' => true,
            'message' => "تمت إضافة الرقم {$phone} لقائمة إلغاء الاشتراك",
            'data' => $record,
        ], 201);
    }

    public function destroyOptOut(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $record = WhatsAppOptOut::findOrFail($id);
        $record->delete();

        return response()->json([
            'success' => true,
            'message' => 'تمت إزالة الرقم من قائمة إلغاء الاشتراك',
        ]);
    }

    // ==========================================
    // 3. DIRECT MESSAGE DISPATCH & INVOICE REMINDERS
    // ==========================================

    public function sendMessage(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertCanSendMessage($tenantId);

        $validated = $request->validate([
            'phone' => 'required|string|max:30',
            'recipient_name' => 'nullable|string|max:100',
            'message' => 'required|string',
            'session_id' => 'nullable|exists:whatsapp_sessions,id',
            'media_url' => 'nullable|url|max:2048',
            'message_type' => 'nullable|string|max:50',
        ]);

        $phone = PhoneNormalizer::toE164($validated['phone'], $tenantId);
        if ($phone === '') {
            return response()->json([
                'success' => false,
                'message' => 'رقم هاتف المستلم غير صالح.',
            ], 422);
        }

        $messageType = (string) ($validated['message_type'] ?? 'custom');
        if (strtolower(trim($messageType)) === 'otp') {
            return response()->json([
                'success' => false,
                'message' => 'نوع الرسالة otp محصور في الاستدعاءات الداخلية للنظام ولا يمكن إرساله عبر واجهة المستخدم.',
                'code' => 'WHATSAPP_OTP_TYPE_FORBIDDEN',
            ], 422);
        }

        if (in_array($messageType, ['campaign', 'marketing'], true)
            && Schema::hasTable('whatsapp_opt_outs')
            && WhatsAppOptOut::isOptedOut($tenantId, $phone)
        ) {
            return response()->json([
                'success' => false,
                'message' => 'هذا الرقم ضمن قائمة إلغاء الاشتراك (Opt-out) ولا يمكن إرسال رسائل تسويقية إليه.',
                'code' => 'WHATSAPP_OPTED_OUT',
            ], 422);
        }

        $purpose = $messageType === 'otp'
            ? 'otp'
            : (in_array($messageType, ['campaign', 'marketing'], true) ? 'marketing' : 'general');

        $session = $this->antiBan->pickSessionForPurpose(
            $tenantId,
            $purpose,
            isset($validated['session_id']) ? (int) $validated['session_id'] : null,
        );

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة للإرسال',
            ], 422);
        }

        $limit = $this->antiBan->checkRateLimit($session, $tenantId, $messageType === 'otp');
        if (! $limit['allowed']) {
            return response()->json([
                'success' => false,
                'message' => $limit['reason'] ?? 'تم بلوغ حد الإرسال المؤقت لحماية الرقم.',
                'code' => 'WHATSAPP_RATE_LIMIT',
                'retry_after_seconds' => $limit['retry_after_seconds'],
                'next_available_at' => $limit['next_available_at'],
            ], 429);
        }

        $body = $this->composer->decorate($validated['message'], $session, $tenantId, $messageType);

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $phone,
                $body,
                $validated['media_url'] ?? null,
            );
        } catch (WhatsAppProviderException $e) {
            $this->recordFailureLog(
                sessionId: $session->id,
                phone: $phone,
                recipientName: $validated['recipient_name'] ?? null,
                body: $body,
                mediaUrl: $validated['media_url'] ?? null,
                messageType: $messageType,
                error: $e->getMessage(),
            );

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        $log = WhatsAppMessageLog::create([
            'session_id' => $session->id,
            'recipient_phone' => $phone,
            'recipient_name' => $validated['recipient_name'] ?? null,
            'message_body' => $body,
            'media_url' => $validated['media_url'] ?? null,
            'message_type' => $messageType,
            'status' => $dispatch['status'],
            'external_message_id' => $dispatch['external_message_id'],
            'sent_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إرسال رسالة الواتساب بنجاح',
            'data' => $log,
        ], 201);
    }

    public function sendInvoiceReceipt(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertCanSendMessage($tenantId);

        $validated = $request->validate([
            'invoice_id' => 'required|exists:sales_invoices,id',
            'phone' => 'nullable|string|max:30',
            'force_resend' => 'nullable|boolean',
        ]);

        $invoice = SalesInvoice::with('items')->findOrFail($validated['invoice_id']);
        $invoiceTenantId = $invoice->tenant_id ? (int) $invoice->tenant_id : $tenantId;
        $rawPhone = $validated['phone'] ?? $invoice->client_phone;
        $phone = PhoneNormalizer::toE164($rawPhone, $invoiceTenantId);

        if ($phone === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد رقم هاتف صالح مسجل للعميل لإرسال الفاتورة عبر الواتساب',
            ], 422);
        }

        $forceResend = (bool) ($validated['force_resend'] ?? false);
        if (! $forceResend && $this->composer->hasRecentInvoiceDispatch($invoice, 10)) {
            return response()->json([
                'success' => true,
                'already_sent' => true,
                'message' => 'تم إرسال هذه الفاتورة تلقائياً بالفعل للعميل مؤخراً (منعاً للتكرار).',
            ], 200);
        }

        $session = $this->antiBan->pickSessionForPurpose($invoiceTenantId, 'general');

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإرسال الفاتورة',
            ], 422);
        }

        $limit = $this->antiBan->checkRateLimit($session, $invoiceTenantId);
        if (! $limit['allowed']) {
            return response()->json([
                'success' => false,
                'message' => $limit['reason'] ?? 'تم بلوغ حد الإرسال المؤقت لحماية الرقم.',
                'code' => 'WHATSAPP_RATE_LIMIT',
                'retry_after_seconds' => $limit['retry_after_seconds'],
                'next_available_at' => $limit['next_available_at'],
            ], 429);
        }

        if (! $forceResend && ! $this->composer->acquireInvoiceDispatchLock($invoice, 30)) {
            return response()->json([
                'success' => true,
                'already_sent' => true,
                'message' => 'جاري إرسال هذه الفاتورة بالفعل للعميل الآن.',
            ], 200);
        }

        $payload = $this->composer->buildInvoicePayload($invoice);
        $body = $this->composer->decorate($payload['body'], $session, $invoiceTenantId, 'invoice');
        $mediaUrl = $payload['media_url'] !== '' ? $payload['media_url'] : null;

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $phone,
                $body,
                $mediaUrl,
            );
        } catch (WhatsAppProviderException $e) {
            \Illuminate\Support\Facades\Cache::forget("wa_invoice_dispatch:{$invoice->tenant_id}:{$invoice->id}");
            $this->recordFailureLog(
                sessionId: $session->id,
                phone: $phone,
                recipientName: $invoice->client_name,
                body: $body,
                mediaUrl: $mediaUrl,
                messageType: 'invoice',
                error: $e->getMessage(),
            );

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        $log = WhatsAppMessageLog::create([
            'session_id' => $session->id,
            'recipient_phone' => $phone,
            'recipient_name' => $invoice->client_name,
            'message_body' => $body,
            'media_url' => $mediaUrl,
            'message_type' => 'invoice',
            'status' => $dispatch['status'],
            'external_message_id' => $dispatch['external_message_id'],
            'sent_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "تم إرسال إيصال الفاتورة بنجاح إلى رقم {$phone}",
            'data' => $log,
        ], 201);
    }

    public function sendDebtReminder(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertCanSendMessage($tenantId);

        $validated = $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'amount_due' => 'nullable|numeric|min:0',
            'due_date' => 'nullable|string',
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);
        $customerTenantId = $customer->tenant_id ? (int) $customer->tenant_id : $tenantId;
        $rawPhone = $customer->phone_1 ?: $customer->phone_2;
        $recipientPhone = PhoneNormalizer::toE164($rawPhone, $customerTenantId);

        if ($recipientPhone === '') {
            return response()->json([
                'success' => false,
                'message' => 'العميل لا يمتلك رقم هاتف صالح للتذكير',
            ], 422);
        }

        $amount = (float) ($validated['amount_due'] ?? $customer->current_balance ?? 0);
        $dueDate = (string) ($validated['due_date'] ?? Carbon::now()->addDays(3)->format('Y-m-d'));
        $session = $this->antiBan->pickSessionForPurpose($customerTenantId, 'general');

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإرسال التذكير',
            ], 422);
        }

        $limit = $this->antiBan->checkRateLimit($session, $customerTenantId);
        if (! $limit['allowed']) {
            return response()->json([
                'success' => false,
                'message' => $limit['reason'] ?? 'تم بلوغ حد الإرسال المؤقت لحماية الرقم.',
                'code' => 'WHATSAPP_RATE_LIMIT',
                'retry_after_seconds' => $limit['retry_after_seconds'],
                'next_available_at' => $limit['next_available_at'],
            ], 429);
        }

        $sym = CurrencyHelper::symbol($customerTenantId);
        $ctx = $this->composer->resolveStoreContext($customerTenantId);
        $vars = [
            'client_name' => (string) $customer->name,
            'amount' => number_format($amount, 2)." {$sym}",
            'date' => $dueDate,
            'store_name' => $ctx['store_name'],
            'store_url' => $ctx['store_url'],
            'support_phone' => $ctx['support_phone'],
        ];

        $template = WhatsAppTemplate::where('code', 'debt_reminder')
            ->where('is_active', true)
            ->first();

        $rawBody = $template
            ? $template->render($vars)
            : $this->composer->renderDefault('debt_reminder', $vars);

        $body = $this->composer->decorate(
            $this->composer->pruneEmptyLabelLines($rawBody),
            $session,
            $customerTenantId,
            'reminder',
        );

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $recipientPhone,
                $body,
            );
        } catch (WhatsAppProviderException $e) {
            $this->recordFailureLog(
                sessionId: $session->id,
                phone: $recipientPhone,
                recipientName: $customer->name,
                body: $body,
                mediaUrl: null,
                messageType: 'reminder',
                error: $e->getMessage(),
            );

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        $log = WhatsAppMessageLog::create([
            'session_id' => $session->id,
            'recipient_phone' => $recipientPhone,
            'recipient_name' => $customer->name,
            'message_body' => $body,
            'message_type' => 'reminder',
            'status' => $dispatch['status'],
            'external_message_id' => $dispatch['external_message_id'],
            'sent_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "تم إرسال تذكير المديونية بنجاح للعميل {$customer->name}",
            'data' => $log,
        ], 201);
    }

    // ==========================================
    // 4. CAMPAIGNS & BROADCASTING
    // ==========================================

    public function listCampaigns(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $campaigns = WhatsAppCampaign::with(['session', 'template'])
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $campaigns,
        ]);
    }

    public function storeCampaign(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'session_id' => 'nullable|exists:whatsapp_sessions,id',
            'template_id' => 'nullable|exists:whatsapp_templates,id',
            'target_segment' => 'nullable|in:all,debtors,high_balance,vip,inactive_30_days,inactive_60_days,top_spenders',
            'message_body' => 'nullable|string',
            'scheduled_at' => 'nullable|date',
            'rate_limit_per_minute' => 'nullable|integer|min:1|max:120',
        ]);

        $template = ! empty($validated['template_id'])
            ? WhatsAppTemplate::find($validated['template_id'])
            : null;

        $body = trim((string) ($validated['message_body'] ?? $template?->message_body ?? ''));
        if ($body === '') {
            return response()->json([
                'success' => false,
                'message' => 'نص الرسالة مطلوب أو اختر قالباً صالحاً للحملة.',
            ], 422);
        }

        $segment = $validated['target_segment'] ?? 'all';
        $recipientsCount = DispatchWhatsAppCampaignJob::segmentQuery($segment)->count();

        $scheduledAt = ! empty($validated['scheduled_at']) ? Carbon::parse($validated['scheduled_at']) : null;
        $status = $scheduledAt && $scheduledAt->isFuture() ? 'scheduled' : 'draft';

        $accountProtection = $this->config->wasenderAccountProtection();
        $minInterval = $this->config->wasenderMinIntervalSeconds();
        $defaultRate = $accountProtection ? (int) floor(60 / $minInterval) : 30;

        $campaign = WhatsAppCampaign::create([
            'name' => $validated['name'],
            'session_id' => $validated['session_id'] ?? null,
            'template_id' => $template?->id,
            'target_segment' => $segment,
            'message_body' => $body,
            'status' => $status,
            'scheduled_at' => $scheduledAt,
            'total_recipients' => $recipientsCount,
            'rate_limit_per_minute' => $validated['rate_limit_per_minute'] ?? $defaultRate,
        ]);

        return response()->json([
            'success' => true,
            'message' => $status === 'scheduled'
                ? 'تم جدولة حملة البث الترويجي بنجاح'
                : 'تم إنشاء حملة البث الترويجي بنجاح كمسودة',
            'data' => $campaign,
        ], 201);
    }

    public function launchCampaign(Request $request, $id): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertEnabled($tenantId);
        $this->planGate->assertCanSendMessage($tenantId, 1);

        $campaign = WhatsAppCampaign::findOrFail($id);

        if (in_array($campaign->status, ['running', 'completed', 'cancelled'], true)) {
            return response()->json([
                'success' => false,
                'message' => match ($campaign->status) {
                    'running' => 'الحملة قيد التنفيذ بالفعل ولا يمكن إعادة إطلاقها.',
                    'completed' => 'تم تنفيذ هذه الحملة مسبقاً ولا يمكن إعادة إطلاقها.',
                    default => 'تم إلغاء هذه الحملة ولا يمكن إطلاقها.',
                },
            ], 422);
        }

        $session = $this->resolveConnectedSession($campaign->session_id ? (int) $campaign->session_id : null);
        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإطلاق الحملة.',
            ], 422);
        }

        $campaign->update([
            'session_id' => $session->id,
            'status' => 'running',
        ]);

        DispatchWhatsAppCampaignJob::dispatch(
            campaignId: $campaign->id,
            sessionId: $session->id,
            tenantId: $campaign->tenant_id ?? $tenantId,
        );

        $fresh = $campaign->fresh();

        return response()->json([
            'success' => true,
            'message' => $fresh->status === 'completed'
                ? "تم إطلاق وإرسال حملة الواتساب بنجاح إلى {$fresh->sent_count} عميل"
                : 'تم جدولة إطلاق الحملة في الخلفية بنجاح مع احترام معدل الإرسال الآمن',
            'data' => $fresh,
        ]);
    }

    public function cancelCampaign(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $campaign = WhatsAppCampaign::findOrFail($id);

        if ($campaign->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن إلغاء حملة مكتملة بالفعل.',
            ], 422);
        }

        $campaign->update(['status' => 'cancelled']);

        return response()->json([
            'success' => true,
            'message' => 'تم إلغاء الحملة بنجاح',
            'data' => $campaign->fresh(),
        ]);
    }

    // ==========================================
    // 5. LOGS & OVERALL STATS
    // ==========================================

    public function listLogs(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $query = WhatsAppMessageLog::with(['session', 'campaign'])
            ->orderBy('created_at', 'desc');

        if ($request->filled('status') && $request->get('status') !== 'all') {
            $query->where('status', $request->get('status'));
        }

        if ($request->filled('message_type') && $request->get('message_type') !== 'all') {
            $query->where('message_type', $request->get('message_type'));
        }

        if ($request->filled('search')) {
            $search = $request->get('search');
            $query->where(function ($q) use ($search) {
                $q->where('recipient_phone', 'like', "%{$search}%")
                  ->orWhere('recipient_name', 'like', "%{$search}%")
                  ->orWhere('message_body', 'like', "%{$search}%");
            });
        }

        $perPage = min(100, max(5, (int) $request->get('per_page', 25)));
        $logs = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $logs->items(),
            'pagination' => [
                'total' => $logs->total(),
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
            ],
        ]);
    }

    public function resendLogs(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertEnabled($tenantId);

        $sessionRule = Rule::exists('whatsapp_sessions', 'id');
        if ($tenantId !== null) {
            $sessionRule = $sessionRule->where(fn ($query) => $query->where('tenant_id', $tenantId));
        }

        $validated = $request->validate([
            'log_ids' => 'required|array|min:1|max:50',
            'log_ids.*' => 'required|integer|distinct',
            'session_id' => ['nullable', 'integer', $sessionRule],
        ]);

        $preferredSessionId = isset($validated['session_id']) ? (int) $validated['session_id'] : null;

        if ($preferredSessionId !== null) {
            $explicitSession = WhatsAppSession::find($preferredSessionId);
            if (! $explicitSession || $explicitSession->status !== 'connected') {
                return response()->json([
                    'success' => false,
                    'message' => 'الجلسة المحددة غير متصلة حالياً. اختر جلسة متصلة أو اترك الاختيار تلقائياً.',
                ], 422);
            }
        }

        $logIds = array_values(array_map('intval', $validated['log_ids']));
        $logs = WhatsAppMessageLog::whereIn('id', $logIds)->get()->keyBy('id');

        if ($logs->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'لم يتم العثور على أي رسائل مطابقة لإعادة الإرسال.',
            ], 404);
        }

        $hasGeneralSession = $this->antiBan->pickSessionForPurpose($tenantId, 'general', $preferredSessionId) !== null;
        $hasAnyOtpSession = $hasGeneralSession
            || $this->antiBan->pickSessionForPurpose($tenantId, 'otp', $preferredSessionId) !== null;

        if (! $hasAnyOtpSession) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإعادة الإرسال.',
            ], 422);
        }

        $results = [];
        $sentCount = 0;
        $queuedCount = 0;
        $failedCount = 0;
        $skippedCount = 0;

        foreach ($logIds as $logId) {
            /** @var WhatsAppMessageLog|null $log */
            $log = $logs->get($logId);
            if (! $log) {
                $skippedCount++;
                $results[] = [
                    'log_id' => $logId,
                    'new_log_id' => null,
                    'outcome' => 'skipped',
                    'status' => null,
                    'reason' => 'السجل غير موجود أو غير متاح.',
                ];
                continue;
            }

            $itemResult = $this->resendSingleLog($log, $tenantId, $preferredSessionId);
            $results[] = $itemResult;

            match ($itemResult['outcome']) {
                'sent' => $sentCount++,
                'queued' => $queuedCount++,
                'failed' => $failedCount++,
                default => $skippedCount++,
            };
        }

        $parts = [];
        if ($sentCount > 0) {
            $parts[] = "تم إعادة إرسال {$sentCount} رسالة بنجاح";
        }
        if ($queuedCount > 0) {
            $parts[] = "تم وضع {$queuedCount} رسالة في انتظار الإرسال";
        }
        if ($failedCount > 0) {
            $parts[] = "فشل إرسال {$failedCount} رسالة";
        }
        if ($skippedCount > 0) {
            $parts[] = "تم تخطي {$skippedCount} رسالة";
        }

        $message = $parts !== [] ? implode('، ', $parts).'.' : 'لم تتم إعادة إرسال أي رسائل.';

        return response()->json([
            'success' => ($sentCount + $queuedCount) > 0,
            'message' => $message,
            'data' => [
                'requested_count' => count($logIds),
                'sent_count' => $sentCount,
                'queued_count' => $queuedCount,
                'failed_count' => $failedCount,
                'skipped_count' => $skippedCount,
                'results' => $results,
            ],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $totalLogs = WhatsAppMessageLog::count();
        $queuedCount = WhatsAppMessageLog::where('status', 'queued')->count();
        $sentOnly = WhatsAppMessageLog::where('status', 'sent')->count();
        $deliveredOrRead = WhatsAppMessageLog::whereIn('status', ['delivered', 'read'])->count();
        $readCount = WhatsAppMessageLog::where('status', 'read')->count();
        $failed = WhatsAppMessageLog::where('status', 'failed')->count();
        $activeSessions = WhatsAppSession::where('status', 'connected')->count();
        $campaignsCount = WhatsAppCampaign::count();

        return response()->json([
            'success' => true,
            'data' => [
                'total_messages_sent' => $totalLogs,
                'queued_count' => $queuedCount,
                'sent_only_count' => $sentOnly,
                'delivered_count' => $deliveredOrRead,
                'read_count' => $readCount,
                'failed_count' => $failed,
                'delivery_rate' => $totalLogs > 0 ? round(($deliveredOrRead / $totalLogs) * 100, 1) : 0,
                'active_sessions_count' => $activeSessions,
                'total_campaigns_count' => $campaignsCount,
            ],
        ]);
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private function ensureTenantBound(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        $user = $request->user();
        if ($user && ! empty($user->tenant_id)) {
            $tenantId = (int) $user->tenant_id;
            app()->instance('current_tenant_id', $tenantId);

            return $tenantId;
        }

        return null;
    }

    private function resolveConnectedSession(?int $sessionId = null): ?WhatsAppSession
    {
        if ($sessionId !== null) {
            $session = WhatsAppSession::find($sessionId);

            return $session && $session->status === 'connected' ? $session : null;
        }

        return WhatsAppSession::where('status', 'connected')
            ->orderByDesc('is_default')
            ->orderByDesc('last_active_at')
            ->first();
    }

    private function recordFailureLog(
        ?int $sessionId,
        string $phone,
        ?string $recipientName,
        string $body,
        ?string $mediaUrl,
        string $messageType,
        string $error,
    ): void {
        WhatsAppMessageLog::create([
            'session_id' => $sessionId,
            'recipient_phone' => $phone,
            'recipient_name' => $recipientName,
            'message_body' => $body,
            'media_url' => $mediaUrl,
            'message_type' => $messageType,
            'status' => 'failed',
            'error_message' => $error,
            'sent_at' => Carbon::now(),
        ]);
    }

    /**
     * @return array{log_id: int, new_log_id: ?int, outcome: string, status: ?string, reason: ?string}
     */
    private function resendSingleLog(
        WhatsAppMessageLog $log,
        ?int $tenantId,
        ?int $preferredSessionId = null,
    ): array {
        $logTenantId = $log->tenant_id !== null ? (int) $log->tenant_id : $tenantId;
        $phone = PhoneNormalizer::toE164($log->recipient_phone, $logTenantId);
        if ($phone === '') {
            return [
                'log_id' => (int) $log->id,
                'new_log_id' => null,
                'outcome' => 'skipped',
                'status' => null,
                'reason' => 'رقم هاتف المستلم غير صالح.',
            ];
        }

        $body = (string) $log->message_body;
        if (trim($body) === '') {
            return [
                'log_id' => (int) $log->id,
                'new_log_id' => null,
                'outcome' => 'skipped',
                'status' => null,
                'reason' => 'محتوى الرسالة فارغ.',
            ];
        }

        $messageType = (string) ($log->message_type ?: 'custom');
        $isOtp = $messageType === 'otp';
        $isMarketing = in_array($messageType, ['campaign', 'marketing'], true);

        if ($isMarketing
            && Schema::hasTable('whatsapp_opt_outs')
            && WhatsAppOptOut::isOptedOut($logTenantId, $phone)
        ) {
            return [
                'log_id' => (int) $log->id,
                'new_log_id' => null,
                'outcome' => 'skipped',
                'status' => null,
                'reason' => 'العميل ضمن قائمة إلغاء الاشتراك (Opt-out).',
            ];
        }

        if ($logTenantId !== null && ! $this->planGate->canSendInBackground($logTenantId)) {
            return [
                'log_id' => (int) $log->id,
                'new_log_id' => null,
                'outcome' => 'skipped',
                'status' => null,
                'reason' => 'تم إيقاف الإرسال: تجاوز الحصة الشهرية أو تعطيل الخدمة إدارياً.',
            ];
        }

        $purpose = $isOtp ? 'otp' : ($isMarketing ? 'marketing' : 'general');
        $session = $this->antiBan->pickSessionForPurpose($logTenantId, $purpose, $preferredSessionId);
        if (! $session) {
            return [
                'log_id' => (int) $log->id,
                'new_log_id' => null,
                'outcome' => 'skipped',
                'status' => null,
                'reason' => 'لا توجد جلسة واتساب متصلة للإرسال.',
            ];
        }

        $isQueued = $log->status === 'queued';
        $lock = null;
        $targetExisting = null;

        if ($isQueued) {
            $lock = Cache::lock("wa_log_dispatch:{$log->id}", 30);
            if (! $lock->get()) {
                return [
                    'log_id' => (int) $log->id,
                    'new_log_id' => null,
                    'outcome' => 'skipped',
                    'status' => 'queued',
                    'reason' => 'جاري إرسال هذه الرسالة بالفعل.',
                ];
            }
        }

        try {
            if ($isQueued) {
                $targetExisting = WhatsAppMessageLog::withoutGlobalScopes()->find($log->id);
                if (! $targetExisting || $targetExisting->status !== 'queued') {
                    return [
                        'log_id' => (int) $log->id,
                        'new_log_id' => $targetExisting?->id ? (int) $targetExisting->id : null,
                        'outcome' => 'skipped',
                        'status' => $targetExisting?->status,
                        'reason' => 'تمت معالجة هذه الرسالة بالفعل.',
                    ];
                }
            }

            $limit = $this->antiBan->checkRateLimit($session, $logTenantId, $isOtp);
            if (! $limit['allowed']) {
                $retryAfter = max(60, min((int) ($limit['retry_after_seconds'] ?? 60), 86400 + 600));
                $nextAt = $limit['next_available_at'] ?? Carbon::now()->addSeconds($retryAfter)->toIso8601String();
                $reason = $limit['reason'] ?? 'تم بلوغ حد الإرسال المؤقت لحماية الرقم.';
                $queuedMessage = "{$reason} سيتم الإرسال تلقائياً بعد فتح نافذة الإرسال ({$nextAt}).";

                $queuedLog = $this->deferResendLog(
                    existingLog: $targetExisting,
                    tenantId: $logTenantId,
                    sessionId: $session->id,
                    phone: $phone,
                    recipientName: $log->recipient_name,
                    body: $body,
                    mediaUrl: $log->media_url ?: null,
                    messageType: $messageType,
                    reason: $queuedMessage,
                    retryAfterSeconds: $retryAfter,
                );

                return [
                    'log_id' => (int) $log->id,
                    'new_log_id' => (int) $queuedLog->id,
                    'outcome' => 'queued',
                    'status' => 'queued',
                    'reason' => $queuedMessage,
                ];
            }

            $mediaUrl = $log->media_url ?: null;
            $dispatch = $this->providers->forSession($session)->sendText($session, $phone, $body, $mediaUrl);
            $dispatchStatus = (string) ($dispatch['status'] ?? 'sent');
            $externalId = $dispatch['external_message_id'] ?? null;

            $attributes = [
                'session_id' => $session->id,
                'recipient_phone' => $phone,
                'recipient_name' => $log->recipient_name,
                'message_body' => $body,
                'media_url' => $mediaUrl,
                'message_type' => $messageType,
                'status' => $dispatchStatus,
                'external_message_id' => $externalId,
                'error_message' => null,
                'sent_at' => Carbon::now(),
            ];

            if ($targetExisting) {
                $targetExisting->update($attributes);
                $savedLog = $targetExisting;
            } else {
                $savedLog = WhatsAppMessageLog::withoutGlobalScopes()->create($attributes + [
                    'tenant_id' => $logTenantId,
                    'campaign_id' => null,
                ]);
            }

            return [
                'log_id' => (int) $log->id,
                'new_log_id' => (int) $savedLog->id,
                'outcome' => 'sent',
                'status' => $dispatchStatus,
                'reason' => null,
            ];
        } catch (WhatsAppProviderException $e) {
            if ($e->isRateLimited()) {
                $retryAfter = max(10, min((int) ($e->retryAfter ?? 60), 3600));
                $queuedLog = $this->deferResendLog(
                    existingLog: $targetExisting,
                    tenantId: $logTenantId,
                    sessionId: $session->id,
                    phone: $phone,
                    recipientName: $log->recipient_name,
                    body: $body,
                    mediaUrl: $log->media_url ?: null,
                    messageType: $messageType,
                    reason: $e->getMessage(),
                    retryAfterSeconds: $retryAfter,
                );

                return [
                    'log_id' => (int) $log->id,
                    'new_log_id' => (int) $queuedLog->id,
                    'outcome' => 'queued',
                    'status' => 'queued',
                    'reason' => $e->getMessage(),
                ];
            }

            $failedLog = $this->recordResendFailure(
                existingLog: $targetExisting,
                tenantId: $logTenantId,
                sessionId: $session->id,
                phone: $phone,
                recipientName: $log->recipient_name,
                body: $body,
                mediaUrl: $log->media_url ?: null,
                messageType: $messageType,
                error: $e->getMessage(),
            );

            return [
                'log_id' => (int) $log->id,
                'new_log_id' => (int) $failedLog->id,
                'outcome' => 'failed',
                'status' => 'failed',
                'reason' => $e->getMessage(),
            ];
        } catch (\Throwable $e) {
            $failedLog = $this->recordResendFailure(
                existingLog: $targetExisting,
                tenantId: $logTenantId,
                sessionId: $session->id,
                phone: $phone,
                recipientName: $log->recipient_name,
                body: $body,
                mediaUrl: $log->media_url ?: null,
                messageType: $messageType,
                error: $e->getMessage(),
            );

            return [
                'log_id' => (int) $log->id,
                'new_log_id' => (int) $failedLog->id,
                'outcome' => 'failed',
                'status' => 'failed',
                'reason' => $e->getMessage(),
            ];
        } finally {
            $lock?->release();
        }
    }

    private function deferResendLog(
        ?WhatsAppMessageLog $existingLog,
        ?int $tenantId,
        int $sessionId,
        string $phone,
        ?string $recipientName,
        string $body,
        ?string $mediaUrl,
        string $messageType,
        string $reason,
        int $retryAfterSeconds,
    ): WhatsAppMessageLog {
        if ($existingLog) {
            $existingLog->update([
                'session_id' => $sessionId,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $body,
                'media_url' => $mediaUrl,
                'message_type' => $messageType,
                'status' => 'queued',
                'error_message' => $reason,
            ]);
            $log = $existingLog;
        } else {
            $log = WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'session_id' => $sessionId,
                'campaign_id' => null,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $body,
                'media_url' => $mediaUrl,
                'message_type' => $messageType,
                'status' => 'queued',
                'error_message' => $reason,
                'sent_at' => null,
            ]);
        }

        if ($tenantId !== null && config('queue.default') !== 'sync') {
            SendUnifiedWhatsAppJob::dispatch(
                tenantId: $tenantId,
                phone: $phone,
                recipientName: $recipientName,
                message: $body,
                messageType: $messageType,
                mediaUrl: $mediaUrl,
                logId: $log->id,
                providerAttempts: 0,
                alreadyDecorated: true,
            )->delay(Carbon::now()->addSeconds($retryAfterSeconds));
        }

        return $log;
    }

    private function recordResendFailure(
        ?WhatsAppMessageLog $existingLog,
        ?int $tenantId,
        int $sessionId,
        string $phone,
        ?string $recipientName,
        string $body,
        ?string $mediaUrl,
        string $messageType,
        string $error,
    ): WhatsAppMessageLog {
        if ($existingLog) {
            $existingLog->update([
                'session_id' => $sessionId,
                'status' => 'failed',
                'error_message' => $error,
            ]);

            return $existingLog;
        }

        return WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'session_id' => $sessionId,
            'campaign_id' => null,
            'recipient_phone' => $phone,
            'recipient_name' => $recipientName,
            'message_body' => $body,
            'media_url' => $mediaUrl,
            'message_type' => $messageType,
            'status' => 'failed',
            'error_message' => $error,
            'sent_at' => null,
        ]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\DispatchWhatsAppCampaignJob;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Services\WhatsApp\WhatsAppConfigService;
use App\Services\WhatsApp\WhatsAppPlanGate;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\CurrencyHelper;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class WhatsAppController extends Controller
{
    public function __construct(
        private readonly WhatsAppProviderFactory $providers,
        private readonly WhatsAppConfigService $config,
        private readonly WhatsAppPlanGate $planGate,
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
        $this->ensureTenantBound($request);

        $sessions = WhatsAppSession::withCount(['campaigns', 'logs'])
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();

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
        ]);
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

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

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء قالب الرسالة بنجاح',
            'data' => $template,
        ], 201);
    }

    public function updateTemplate(Request $request, $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $template = WhatsAppTemplate::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'sometimes|required|string|max:100',
            'category' => 'sometimes|required|string|max:50',
            'message_body' => 'sometimes|required|string',
            'media_type' => 'nullable|in:none,pdf,image,document',
            'is_active' => 'nullable|boolean',
        ]);

        $template->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث قالب الرسالة بنجاح',
            'data' => $template,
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
        $this->ensureTenantBound($request);

        $defaults = [
            [
                'code' => 'invoice_receipt',
                'name' => 'إيصال فاتورة مبيعات',
                'category' => 'transactional',
                'media_type' => 'pdf',
                'message_body' => "مرحباً {client_name}، شكراً لتعاملك معنا!\nتم إصدار فاتورة رقم: #{invoice_no}\nالإجمالي: {amount}\nالتاريخ: {date}\nرابط الفاتورة (PDF): {pdf_url}",
            ],
            [
                'code' => 'debt_reminder',
                'name' => 'تذكير بسداد رصيد مستحق',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => "عزيزنا {client_name}،\nنود تذكيركم بموعد سداد المبلغ المستحق وقدره {amount} بتاريخ {date}.\nشاكرين حسن تعاونكم معنا.",
            ],
            [
                'code' => 'otp_code',
                'name' => 'رمز التحقق (OTP)',
                'category' => 'otp',
                'media_type' => 'none',
                'message_body' => "رمز التحقق الخاص بك هو: {otp_code}\nصالح لمدة {ttl_minutes} دقائق. لا تشارك هذا الرمز مع أي شخص.",
            ],
            [
                'code' => 'order_ready',
                'name' => 'تجهيز الطلب للاستلام',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => "مرحباً {client_name}،\nطلبك رقم #{invoice_no} جاهز الآن للاستلام/التوصيل.\nالإجمالي: {amount}. نتشرف بخدمتك!",
            ],
            [
                'code' => 'maintenance_update',
                'name' => 'تحديث حالة تذكرة الصيانة',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => "مرحباً {client_name}،\nنود إبلاغك بتحديث حالة جهازك بتاريخ {date}.\nللاستفسار يسعدنا تواصلك معنا.",
            ],
            [
                'code' => 'welcome_coupon',
                'name' => 'عرض ترحيبي / عودة عميل',
                'category' => 'marketing',
                'media_type' => 'none',
                'message_body' => "أهلاً {client_name}! وحشتنا زيارتك\nيسعدنا نقدم لك خصم خاص على طلبك القادم.\nلإلغاء الرسائل الترويجية أرسل: إيقاف",
            ],
        ];

        $created = 0;
        foreach ($defaults as $item) {
            $exists = WhatsAppTemplate::where('code', $item['code'])->exists();
            if (! $exists) {
                WhatsAppTemplate::create($item + ['is_active' => true]);
                $created++;
            }
        }

        return response()->json([
            'success' => true,
            'message' => $created > 0
                ? "تم إضافة {$created} قوالب عربية جاهزة بنجاح"
                : 'جميع القوالب الافتراضية موجودة بالفعل',
            'created_count' => $created,
            'data' => WhatsAppTemplate::orderBy('created_at', 'desc')->get(),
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

        $session = $this->resolveConnectedSession(
            isset($validated['session_id']) ? (int) $validated['session_id'] : null,
        );

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة للإرسال',
            ], 422);
        }

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $phone,
                $validated['message'],
                $validated['media_url'] ?? null,
            );
        } catch (WhatsAppProviderException $e) {
            $this->recordFailureLog(
                sessionId: $session->id,
                phone: $phone,
                recipientName: $validated['recipient_name'] ?? null,
                body: $validated['message'],
                mediaUrl: $validated['media_url'] ?? null,
                messageType: $validated['message_type'] ?? 'custom',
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
            'message_body' => $validated['message'],
            'media_url' => $validated['media_url'] ?? null,
            'message_type' => $validated['message_type'] ?? 'custom',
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
        ]);

        $invoice = SalesInvoice::with('items')->findOrFail($validated['invoice_id']);
        $rawPhone = $validated['phone'] ?? $invoice->client_phone;
        $phone = PhoneNormalizer::toE164($rawPhone, $invoice->tenant_id ?? $tenantId);

        if ($phone === '') {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد رقم هاتف صالح مسجل للعميل لإرسال الفاتورة عبر الواتساب',
            ], 422);
        }

        $session = $this->resolveConnectedSession();

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإرسال الفاتورة',
            ], 422);
        }

        $sym = CurrencyHelper::symbol($invoice->tenant_id);
        $token = $invoice->ensurePublicToken();
        $baseUrl = rtrim((string) config('app.url'), '/');
        $pdfUrl = "{$baseUrl}/api/public/invoices/{$token}.pdf";
        $formattedDate = Carbon::parse($invoice->created_at)->format('Y-m-d H:i');

        $template = WhatsAppTemplate::where('code', 'invoice_receipt')
            ->where('is_active', true)
            ->first();

        $body = $template
            ? $template->render([
                'client_name' => (string) ($invoice->client_name ?? 'عميلنا العزيز'),
                'invoice_no' => (string) $invoice->invoice_no,
                'amount' => "{$invoice->total_net} {$sym}",
                'date' => $formattedDate,
                'pdf_url' => $pdfUrl,
            ])
            : "مرحباً {$invoice->client_name}، شكراً لتعاملك معنا!\n"
              . "تم إصدار فاتورة مبيعات برقم: #{$invoice->invoice_no}\n"
              . "إجمالي القيمة: {$invoice->total_net} {$sym}\n"
              . "تاريخ العملية: {$formattedDate}\n"
              . "رابط الفاتورة الإلكترونية (PDF): {$pdfUrl}";

        $mediaUrl = $pdfUrl;

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $phone,
                $body,
                $mediaUrl,
            );
        } catch (WhatsAppProviderException $e) {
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
        $rawPhone = $customer->phone_1 ?: $customer->phone_2;
        $recipientPhone = PhoneNormalizer::toE164($rawPhone, $customer->tenant_id ?? $tenantId);

        if ($recipientPhone === '') {
            return response()->json([
                'success' => false,
                'message' => 'العميل لا يمتلك رقم هاتف صالح للتذكير',
            ], 422);
        }

        $amount = $validated['amount_due'] ?? $customer->current_balance ?? 0;
        $dueDate = $validated['due_date'] ?? Carbon::now()->addDays(3)->format('Y-m-d');
        $session = $this->resolveConnectedSession();

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإرسال التذكير',
            ], 422);
        }

        $sym = CurrencyHelper::symbol($customer->tenant_id);

        $template = WhatsAppTemplate::where('code', 'debt_reminder')
            ->where('is_active', true)
            ->first();

        $body = $template
            ? $template->render([
                'client_name' => (string) $customer->name,
                'amount' => "{$amount} {$sym}",
                'date' => (string) $dueDate,
            ])
            : "عزيزنا العميل {$customer->name}،\n"
              . "نود تذكيركم بموعد سداد الرصيد المستحق وقدره: {$amount} {$sym} والمستحق بتاريخ: {$dueDate}.\n"
              . "يرجى السداد في أقرب وقت لتفادي تعليق الحساب. شاكرين حسن تعاونكم معنا.";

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

    public function stats(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        $totalLogs = WhatsAppMessageLog::count();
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
}

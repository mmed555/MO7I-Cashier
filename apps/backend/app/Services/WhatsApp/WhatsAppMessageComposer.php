<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Support\CurrencyHelper;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

/**
 * Single source of truth for WhatsApp message formatting, store metadata
 * injection, branding footer ("تم بواسطة مقترن كاشير"), invoice payload
 * generation (with real PDF URL + deduplication), and anti-ban text variation.
 */
class WhatsAppMessageComposer
{
    public const BRAND_SIGNATURE = 'تم بواسطة مقترن كاشير';

    private const REPLY_HINTS = [
        'لحفظ رقمنا واستقبال فواتيرك وعروضنا بسهولة، أضف الرقم لجهات الاتصال أو أرسل "تم".',
        'يسعدنا ردك بكلمة "تم" وحفظ الرقم لضمان وصول إشعارات طلباتك دائماً.',
        'أضف هذا الرقم لجهات اتصالك لتصلك فواتيرك وتحديثات طلباتك مباشرة.',
        'يمكنك الرد بأي استفسار في أي وقت، أو إرسال "إيقاف" لإلغاء الرسائل الترويجية.',
    ];

    /**
     * Canonical Arabic templates (used for seeding defaults and 1-click upgrade).
     *
     * @return array<int, array{code: string, name: string, category: string, media_type: string, message_body: string}>
     */
    public static function defaultTemplates(): array
    {
        return [
            [
                'code' => 'invoice_receipt',
                'name' => 'إيصال فاتورة مبيعات',
                'category' => 'transactional',
                'media_type' => 'pdf',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، شكراً لتسوقك من *{store_name}*!',
                    '',
                    '🧾 رقم الفاتورة: *#{invoice_no}*',
                    '💰 الإجمالي: *{amount}*',
                    '📅 التاريخ: {date}',
                    '📄 رابط الفاتورة (PDF): {pdf_url}',
                    '',
                    '🌐 متجرنا: {store_url}',
                    '📞 الدعم: {support_phone}',
                ]),
            ],
            [
                'code' => 'debt_reminder',
                'name' => 'تذكير بسداد رصيد مستحق',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'عزيزنا {client_name}،',
                    'تحية طيبة من *{store_name}*.',
                    '',
                    'نود تذكيركم بلطف بموعد سداد الرصيد المستحق:',
                    '💰 المبلغ المستحق: *{amount}*',
                    '📅 التاريخ: {date}',
                    '',
                    '📞 للاستفسار: {support_phone}',
                    '🌐 متجرنا: {store_url}',
                ]),
            ],
            [
                'code' => 'otp_code',
                'name' => 'رمز التحقق (OTP)',
                'category' => 'otp',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'رمز التحقق الخاص بك في *{store_name}* هو: *{otp_code}*',
                    'صالح لمدة {ttl_minutes} دقائق. لا تشارك هذا الرمز مع أي شخص.',
                ]),
            ],
            [
                'code' => 'order_ready',
                'name' => 'تجهيز الطلب للاستلام / التوصيل',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}،',
                    'تحديث على طلبك من *{store_name}*:',
                    '',
                    '📦 رقم الطلب: *#{invoice_no}*',
                    '💰 الإجمالي: *{amount}*',
                    '📌 الحالة: {status}',
                    '',
                    '🌐 متجرنا: {store_url}',
                    '📞 الدعم: {support_phone}',
                ]),
            ],
            [
                'code' => 'maintenance_update',
                'name' => 'تحديث حالة تذكرة الصيانة',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}،',
                    'تم تحديث حالة جهازك لدى *{store_name}*:',
                    '',
                    '🔧 رقم التذكرة: *#{invoice_no}*',
                    '📌 الحالة الجديدة: {status}',
                    '📅 التاريخ: {date}',
                    '',
                    '📞 للاستفسار: {support_phone}',
                ]),
            ],
            [
                'code' => 'welcome_coupon',
                'name' => 'عرض ترحيبي / عودة عميل',
                'category' => 'marketing',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'أهلاً {client_name}! وحشتنا زيارتك في *{store_name}*',
                    'يسعدنا نقدم لك عرضاً خاصاً على طلبك القادم.',
                    '',
                    '🌐 تصفّح أحدث العروض: {store_url}',
                    '📞 للتواصل: {support_phone}',
                    'لإلغاء الرسائل الترويجية أرسل: إيقاف',
                ]),
            ],
            [
                'code' => 'sale_returned',
                'name' => 'إشعار مرتجع مبيعات',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، تم تسجيل مرتجع للفاتورة *#{invoice_no}* لدى *{store_name}*.',
                    '💰 قيمة المرتجع: *{amount}*',
                    '📅 التاريخ: {date}',
                    '📞 للاستفسار: {support_phone}',
                ]),
            ],
            [
                'code' => 'shift_closed_summary',
                'name' => 'ملخص إغلاق وردية كاشير',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    '📊 ملخص إغلاق وردية *#{shift_no}* — *{store_name}*',
                    '👤 الكاشير: {cashier_name}',
                    '💰 إجمالي المبيعات: *{amount}*',
                    '⚖️ الفارق (عجز/زيادة): *{difference}*',
                    '📅 التاريخ: {date}',
                ]),
            ],
            [
                'code' => 'new_delivery_order',
                'name' => 'تأكيد استلام طلب جديد',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، تم استلام طلبك بنجاح من *{store_name}*! 🎉',
                    '',
                    '📦 رقم الطلب: *#{order_no}*',
                    '💰 الإجمالي: *{amount}*',
                    '📅 التاريخ: {date}',
                    '🌐 متابعة المتجر: {store_url}',
                    '📞 للدعم: {support_phone}',
                ]),
            ],
            [
                'code' => 'order_out_for_delivery',
                'name' => 'خروج الطلب للتوصيل',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، طلبك رقم *#{order_no}* من *{store_name}* في طريقه إليك الآن! 🚚',
                    '💰 المطلوب عند الاستلام: *{amount}*',
                    '📞 للتواصل السريع: {support_phone}',
                ]),
            ],
            [
                'code' => 'order_delivered',
                'name' => 'تم تسليم الطلب بنجاح',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'تم تسليم طلبك رقم *#{order_no}* بنجاح! ✅',
                    'شكراً لتسوقك من *{store_name}* ونسعد بخدمتك دائماً.',
                    '🌐 {store_url}',
                ]),
            ],
            [
                'code' => 'order_failed',
                'name' => 'تعذّر توصيل الطلب',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، تعذّر تسليم طلبك رقم *#{order_no}* من *{store_name}*.',
                    '📞 يرجى التواصل معنا لإعادة جدولة التوصيل: {support_phone}',
                ]),
            ],
            [
                'code' => 'maintenance_created',
                'name' => 'استلام جهاز صيانة جديد',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، تم استلام جهازك في قسم الصيانة لدى *{store_name}*.',
                    '',
                    '🔧 رقم التذكرة: *#{ticket_no}*',
                    '📅 تاريخ الاستلام: {date}',
                    '📞 للاستفسار: {support_phone}',
                ]),
            ],
            [
                'code' => 'maintenance_ready',
                'name' => 'جهاز الصيانة جاهز للاستلام',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، جهازك رقم *#{ticket_no}* جاهز الآن للاستلام من *{store_name}*! ✅',
                    '💰 التكلفة الإجمالية: *{amount}*',
                    '📞 للاستفسار: {support_phone}',
                ]),
            ],
            [
                'code' => 'customer_payment_received',
                'name' => 'سند قبض / استلام دفعة عميل',
                'category' => 'transactional',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    'مرحباً {client_name}، تم استلام دفعتكم لدى *{store_name}* بنجاح ✅',
                    '💰 المبلغ المستلم: *{amount}*',
                    '📉 الرصيد المتبقي: *{remaining_amount}*',
                    '📅 التاريخ: {date}',
                ]),
            ],
            [
                'code' => 'low_stock_alert',
                'name' => 'تنبيه نقص مخزون للإدارة',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    '⚠️ تنبيه مخزون — *{store_name}*',
                    'يوجد *{count}* صنف وصل لحد إعادة الطلب أو النفاذ.',
                    'يرجى مراجعة مصفوفة المخزون لإعادة التموين.',
                    '📅 {date}',
                ]),
            ],
            [
                'code' => 'expired_batches_alert',
                'name' => 'تنبيه دفعات منتهية أو قريبة الانتهاء',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => implode("\n", [
                    '🚨 تنبيه صلاحية — *{store_name}*',
                    'يوجد *{count}* دفعة تحتاج مراجعة فورية.',
                    '📅 {date}',
                ]),
            ],
            [
                'code' => 'whatsapp_session_alert',
                'name' => 'تنبيه انقطاع جلسة واتساب',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => 'تنبيه: تم فصل جلسة الواتساب ({session_name}) الخاصة بمتجرك *{store_name}*. يرجى إعادة الربط من لوحة التحكم لاستمرار الإشعارات والحملات.',
            ],
            [
                'code' => 'subscription_expiring_alert',
                'name' => 'تنبيه قرب انتهاء الاشتراك',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => 'تنبيه من منصة مقترن: اشتراك متجرك *{store_name}* ينتهي خلال *{days_left}* أيام. يرجى التجديد لتفادي توقف الخدمة.',
            ],
            [
                'code' => 'fraud_alert_notice',
                'name' => 'تنبيه أمان ومخالفات للإدارة',
                'category' => 'reminder',
                'media_type' => 'none',
                'message_body' => "🚨 تنبيه أمان — *{store_name}*\nيوجد *{count}* مخالفة أو تنبيه أمان غير محلول يحتاج مراجعة الإدارة فوراً.",
            ],
        ];
    }

    /**
     * Resolve clean store metadata (name, storefront URL, support phone) for a tenant,
     * mirroring /admin/settings and middleware subdomain routing ({slug}.{apexDomain}).
     *
     * @return array{
     *     store_name: string,
     *     store_url: string,
     *     support_phone: string,
     *     default_store_url: string,
     *     default_support_phone: string,
     *     store_url_source: 'custom'|'store_settings'|'none',
     *     support_phone_source: 'custom'|'store_settings'|'none',
     * }
     */
    public function resolveStoreContext(?int $tenantId): array
    {
        $fallbackBase = $this->normalizeUrl((string) config('app.url', ''));

        if (! $tenantId) {
            return [
                'store_name' => 'مقترن كاشير',
                'store_url' => $fallbackBase,
                'support_phone' => '',
                'default_store_url' => $fallbackBase,
                'default_support_phone' => '',
                'store_url_source' => 'none',
                'support_phone_source' => 'none',
            ];
        }

        $tenant = Tenant::with('storeProfile')->find($tenantId);
        if (! $tenant) {
            return [
                'store_name' => 'مقترن كاشير',
                'store_url' => $fallbackBase,
                'support_phone' => '',
                'default_store_url' => $fallbackBase,
                'default_support_phone' => '',
                'store_url_source' => 'none',
                'support_phone_source' => 'none',
            ];
        }

        $waSettings = is_array($tenant->whatsapp_settings ?? null) ? $tenant->whatsapp_settings : [];
        $theme = is_array($tenant->theme_settings ?? null) ? $tenant->theme_settings : [];
        $profile = $tenant->storeProfile;
        $contact = $profile && is_array($profile->contact_json ?? null) ? $profile->contact_json : [];

        $storeName = trim((string) ($tenant->name ?: ($theme['systemNameAr'] ?? 'مقترن كاشير')));

        // 1. Resolve default store URL from /admin/settings (custom domain, theme website, or {slug}.{apexDomain}).
        $defaultStoreUrl = '';
        $hasStoreSettingsUrl = false;

        if (! empty($tenant->domain) && ! empty($tenant->domain_verified_at)) {
            $defaultStoreUrl = 'https://'.ltrim((string) $tenant->domain, '/');
            $hasStoreSettingsUrl = true;
        }
        if ($defaultStoreUrl === '' && trim((string) ($theme['website'] ?? '')) !== '') {
            $defaultStoreUrl = trim((string) $theme['website']);
            $hasStoreSettingsUrl = true;
        }
        if ($defaultStoreUrl === '') {
            $subdomainUrl = $this->buildStorefrontSubdomainUrl(
                (string) ($tenant->subdomain ?: $tenant->slug ?: ''),
                $fallbackBase,
            );
            if ($subdomainUrl !== '') {
                $defaultStoreUrl = $subdomainUrl;
                $hasStoreSettingsUrl = true;
            } else {
                $defaultStoreUrl = $fallbackBase;
            }
        }
        $defaultStoreUrl = $this->normalizeUrl($defaultStoreUrl);

        $customStoreUrl = trim((string) ($waSettings['store_url'] ?? ''));
        if ($customStoreUrl !== '') {
            $storeUrl = $this->normalizeUrl($customStoreUrl);
            $storeUrlSource = 'custom';
        } else {
            $storeUrl = $defaultStoreUrl;
            $storeUrlSource = $hasStoreSettingsUrl ? 'store_settings' : 'none';
        }

        // 2. Resolve default support phone ignoring empty strings ("").
        $defaultSupportPhone = '';
        foreach ([$contact['whatsapp_number'] ?? null, $tenant->phone ?? null, $contact['secondary_phone'] ?? null] as $candidate) {
            $cleaned = trim((string) ($candidate ?? ''));
            if ($cleaned !== '') {
                $defaultSupportPhone = $cleaned;
                break;
            }
        }

        $customSupportPhone = trim((string) ($waSettings['support_phone'] ?? ''));
        if ($customSupportPhone !== '') {
            $supportPhone = $customSupportPhone;
            $supportPhoneSource = 'custom';
        } elseif ($defaultSupportPhone !== '') {
            $supportPhone = $defaultSupportPhone;
            $supportPhoneSource = 'store_settings';
        } else {
            $supportPhone = '';
            $supportPhoneSource = 'none';
        }

        return [
            'store_name' => $storeName,
            'store_url' => $storeUrl,
            'support_phone' => $supportPhone,
            'default_store_url' => $defaultStoreUrl,
            'default_support_phone' => $defaultSupportPhone,
            'store_url_source' => $storeUrlSource,
            'support_phone_source' => $supportPhoneSource,
        ];
    }

    /**
     * Build the storefront subdomain URL matching apps/web/src/lib/round7-helpers.ts
     * and apps/web/src/middleware.ts (e.g. https://mo7i-market.muqtaren.com).
     */
    private function buildStorefrontSubdomainUrl(string $rawSlug, string $appBase): string
    {
        $cleanSlug = preg_replace('/[^a-z0-9-]/', '', strtolower(trim($rawSlug))) ?: '';
        $reservedLabels = ['cashier', 'www', 'api', 'admin', 'super-admin', 'app', 'landing'];
        if ($cleanSlug === '' || in_array($cleanSlug, $reservedLabels, true)) {
            return '';
        }

        $host = strtolower((string) (parse_url($appBase, PHP_URL_HOST) ?: ''));
        if ($host === '' || in_array($host, ['localhost', '127.0.0.1'], true)) {
            return '';
        }

        $parts = explode('.', $host);
        if (count($parts) >= 3 && in_array($parts[0], $reservedLabels, true)) {
            array_shift($parts);
        }
        $apexDomain = implode('.', $parts);
        if ($apexDomain === '') {
            return '';
        }

        $scheme = parse_url($appBase, PHP_URL_SCHEME) ?: 'https';

        return "{$scheme}://{$cleanSlug}.{$apexDomain}";
    }

    /**
     * Build a complete, properly formatted invoice WhatsApp payload including
     * a real public PDF URL and store branding metadata.
     *
     * @return array{body: string, pdf_url: string, media_url: string, vars: array<string, string>}
     */
    public function buildInvoicePayload(SalesInvoice $invoice): array
    {
        $tenantId = $invoice->tenant_id ? (int) $invoice->tenant_id : null;
        $ctx = $this->resolveStoreContext($tenantId);
        $sym = CurrencyHelper::symbol($tenantId);
        $token = $invoice->ensurePublicToken();
        $baseUrl = $this->normalizeUrl((string) config('app.url', ''));
        $pdfUrl = $baseUrl !== '' ? "{$baseUrl}/api/public/invoices/{$token}.pdf" : '';
        $formattedDate = Carbon::parse($invoice->created_at ?: Carbon::now())->format('Y-m-d H:i');
        $clientName = trim((string) ($invoice->client_name ?: 'عميلنا العزيز'));
        $totalFormatted = number_format((float) ($invoice->total_net ?? 0), 2).' '.$sym;
        $paidFormatted = number_format((float) ($invoice->paid_amount ?? 0), 2).' '.$sym;
        $remainingFormatted = number_format((float) ($invoice->remaining_amount ?? 0), 2).' '.$sym;

        $vars = [
            'client_name' => $clientName,
            'invoice_no' => (string) ($invoice->invoice_no ?: $invoice->id),
            'amount' => $totalFormatted,
            'paid_amount' => $paidFormatted,
            'remaining_amount' => $remainingFormatted,
            'payment_method' => (string) ($invoice->payment_method ?? ''),
            'date' => $formattedDate,
            'pdf_url' => $pdfUrl,
            'store_name' => $ctx['store_name'],
            'store_url' => $ctx['store_url'],
            'support_phone' => $ctx['support_phone'],
        ];

        $template = $tenantId
            ? WhatsAppTemplate::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('code', 'invoice_receipt')
                ->where('is_active', true)
                ->first()
            : null;

        $rawBody = $template
            ? $template->render($vars)
            : $this->renderDefault('invoice_receipt', $vars);

        $body = $this->pruneEmptyLabelLines($rawBody);

        // Guarantee the customer always gets the PDF link even if an older custom template omitted {pdf_url}.
        if ($pdfUrl !== '' && ! str_contains($body, $pdfUrl)) {
            $body .= "\n\n📄 رابط الفاتورة (PDF): {$pdfUrl}";
        }

        // If an older custom template omitted store website / support phone, append them concisely.
        $extras = [];
        if ($ctx['store_url'] !== '' && ! str_contains($body, $ctx['store_url'])) {
            $extras[] = "🌐 متجرنا: {$ctx['store_url']}";
        }
        if ($ctx['support_phone'] !== '' && ! str_contains($body, $ctx['support_phone'])) {
            $extras[] = "📞 الدعم: {$ctx['support_phone']}";
        }
        if (! empty($extras)) {
            $body .= "\n".implode("\n", $extras);
        }

        return [
            'body' => trim($body),
            'pdf_url' => $pdfUrl,
            'media_url' => $pdfUrl,
            'vars' => $vars,
        ];
    }

    /**
     * Decorate any outgoing WhatsApp message with:
     * 1) Varied reply/save-contact hint for unofficial sessions (never on meta_cloud, OTP, or live inbox replies)
     * 2) Consistent branding footer: "تم بواسطة مقترن كاشير"
     */
    public function decorate(
        string $body,
        WhatsAppSession $session,
        ?int $tenantId,
        string $messageType = 'custom',
    ): string {
        $text = trim($body);
        if ($text === '') {
            return '';
        }

        $settings = $this->getTenantSettings($tenantId);
        $isOfficial = $session->provider === 'meta_cloud';
        $isOtp = $messageType === 'otp';
        $isInboxChat = in_array($messageType, ['inbox_reply', 'inbox_ai'], true);

        // Anti-ban reply/save-contact hint: ONLY for unofficial providers & non-OTP/non-chat messages.
        if (
            ! $isOfficial
            && ! $isOtp
            && ! $isInboxChat
            && ! empty($settings['anti_ban_enabled'])
            && ! empty($settings['include_reply_hint'])
            && ! str_contains($text, 'إيقاف')
            && ! str_contains($text, 'لجهات الاتصال')
        ) {
            $hint = self::REPLY_HINTS[random_int(0, count(self::REPLY_HINTS) - 1)];
            $text .= "\n\n{$hint}";
        }

        // Consistent platform branding on all automated/transactional/campaign/OTP messages (skip live chat replies).
        if (
            ! $isInboxChat
            && ! empty($settings['include_branding_footer'])
            && ! str_contains($text, 'مقترن كاشير')
        ) {
            $text .= "\n\n— ".self::BRAND_SIGNATURE;
        }

        return $text;
    }

    /**
     * Render a canonical default template by code with empty-line pruning.
     *
     * @param  array<string, string>  $vars
     */
    public function renderDefault(string $code, array $vars): string
    {
        $map = [];
        foreach (self::defaultTemplates() as $tpl) {
            $map[$tpl['code']] = $tpl['message_body'];
        }

        $raw = $map[$code] ?? '';
        $replacements = [];
        foreach ($vars as $k => $v) {
            $replacements["{{$k}}"] = (string) $v;
        }

        return $this->pruneEmptyLabelLines(strtr($raw, $replacements));
    }

    /**
     * Remove dangling label lines whose variable rendered empty, e.g. "رابط الفاتورة (PDF):"
     */
    public function pruneEmptyLabelLines(string $text): string
    {
        $lines = preg_split("/\r\n|\n|\r/", $text) ?: [];
        $cleaned = [];

        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed !== '' && preg_match('/[:：]\s*$/u', $trimmed) && mb_strlen($trimmed) <= 45) {
                continue;
            }
            $cleaned[] = rtrim($line);
        }

        $result = implode("\n", $cleaned);

        return trim((string) preg_replace("/\n{3,}/", "\n\n", $result));
    }

    /**
     * Atomic lock preventing duplicate automatic/concurrent invoice dispatches.
     */
    public function acquireInvoiceDispatchLock(SalesInvoice $invoice, int $ttlSeconds = 120): bool
    {
        $key = "wa_invoice_dispatch:{$invoice->tenant_id}:{$invoice->id}";

        return Cache::add($key, 1, now()->addSeconds($ttlSeconds));
    }

    /**
     * Check whether this invoice already had a successful WhatsApp dispatch recently.
     */
    public function hasRecentInvoiceDispatch(SalesInvoice $invoice, int $windowMinutes = 10): bool
    {
        if (! Schema::hasTable('whatsapp_message_logs') || empty($invoice->invoice_no)) {
            return false;
        }

        return WhatsAppMessageLog::withoutGlobalScopes()
            ->where('tenant_id', $invoice->tenant_id)
            ->where('message_type', 'invoice')
            ->whereIn('status', ['queued', 'sent', 'delivered', 'read'])
            ->where('message_body', 'like', "%#{$invoice->invoice_no}%")
            ->where('created_at', '>=', Carbon::now()->subMinutes($windowMinutes))
            ->exists();
    }

    /**
     * @return array<string, mixed>
     */
    private function getTenantSettings(?int $tenantId): array
    {
        $defaults = WhatsAppAutomationService::DEFAULT_TENANT_SETTINGS;
        if (! $tenantId) {
            return $defaults;
        }

        $tenant = Tenant::find($tenantId);
        $saved = $tenant && is_array($tenant->whatsapp_settings ?? null) ? $tenant->whatsapp_settings : [];

        return array_merge($defaults, $saved);
    }

    private function normalizeUrl(string $url): string
    {
        $trimmed = trim($url);
        if ($trimmed === '') {
            return '';
        }

        return rtrim((string) preg_replace('#(?<!:)//+#', '/', $trimmed), '/');
    }
}

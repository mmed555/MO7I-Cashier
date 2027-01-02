<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\Customer;
use App\Models\DeliveryOrder;
use App\Models\MaintenanceTicket;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppOptOut;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use App\Services\Nova\NovaChatService;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Handles Two-Way Inbox persistence, optional NOVA AI auto-replies,
 * tenant automation preferences, event-driven WhatsApp triggers,
 * and central platform SaaS alerts.
 */
class WhatsAppAutomationService
{
    public const DEFAULT_TENANT_SETTINGS = [
        'auto_invoice_receipt' => false,
        'auto_maintenance_updates' => false,
        'auto_order_updates' => false,
        'auto_debt_reminders' => false,
        'debt_reminder_min_balance' => 100.0,
        'ai_auto_reply_enabled' => false,
        // Anti-ban & branding defaults
        'anti_ban_enabled' => true,
        'daily_limit_per_session' => 250,
        'hourly_limit_per_session' => 40,
        'min_delay_seconds' => 5,
        'max_delay_seconds' => 15,
        'warmup_enabled' => true,
        'include_reply_hint' => true,
        'include_branding_footer' => true,
        'store_url' => '',
        'support_phone' => '',
    ];

    private const OPT_OUT_KEYWORDS = [
        'stop',
        'unsubscribe',
        'optout',
        'opt-out',
        'إيقاف',
        'ايقاف',
        'إلغاء',
        'الغاء',
        'وقف',
    ];

    public function __construct(
        private readonly WhatsAppProviderFactory $providers,
        private readonly WhatsAppPlanGate $planGate,
        private readonly WhatsAppConfigService $config,
        private readonly WhatsAppMessageComposer $composer,
        private readonly WhatsAppAntiBanGuard $antiBan,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function getTenantSettings(int $tenantId): array
    {
        $tenant = Tenant::find($tenantId);
        $saved = $tenant && is_array($tenant->whatsapp_settings ?? null)
            ? $tenant->whatsapp_settings
            : [];

        return array_merge(self::DEFAULT_TENANT_SETTINGS, $saved);
    }

    /**
     * @param  array<string, mixed>  $updates
     * @return array<string, mixed>
     */
    public function updateTenantSettings(int $tenantId, array $updates): array
    {
        $tenant = Tenant::findOrFail($tenantId);
        $current = $this->getTenantSettings($tenantId);

        $minDelay = array_key_exists('min_delay_seconds', $updates)
            ? max(0, min(60, (int) $updates['min_delay_seconds']))
            : (int) $current['min_delay_seconds'];
        $maxDelay = array_key_exists('max_delay_seconds', $updates)
            ? max($minDelay, min(120, (int) $updates['max_delay_seconds']))
            : max($minDelay, (int) $current['max_delay_seconds']);

        $merged = [
            'auto_invoice_receipt' => array_key_exists('auto_invoice_receipt', $updates)
                ? (bool) $updates['auto_invoice_receipt']
                : (bool) $current['auto_invoice_receipt'],
            'auto_maintenance_updates' => array_key_exists('auto_maintenance_updates', $updates)
                ? (bool) $updates['auto_maintenance_updates']
                : (bool) $current['auto_maintenance_updates'],
            'auto_order_updates' => array_key_exists('auto_order_updates', $updates)
                ? (bool) $updates['auto_order_updates']
                : (bool) $current['auto_order_updates'],
            'auto_debt_reminders' => array_key_exists('auto_debt_reminders', $updates)
                ? (bool) $updates['auto_debt_reminders']
                : (bool) $current['auto_debt_reminders'],
            'debt_reminder_min_balance' => array_key_exists('debt_reminder_min_balance', $updates)
                ? max(0.0, (float) $updates['debt_reminder_min_balance'])
                : (float) $current['debt_reminder_min_balance'],
            'ai_auto_reply_enabled' => array_key_exists('ai_auto_reply_enabled', $updates)
                ? (bool) $updates['ai_auto_reply_enabled']
                : (bool) $current['ai_auto_reply_enabled'],
            'anti_ban_enabled' => array_key_exists('anti_ban_enabled', $updates)
                ? (bool) $updates['anti_ban_enabled']
                : (bool) $current['anti_ban_enabled'],
            'daily_limit_per_session' => array_key_exists('daily_limit_per_session', $updates)
                ? max(10, min(5000, (int) $updates['daily_limit_per_session']))
                : (int) $current['daily_limit_per_session'],
            'hourly_limit_per_session' => array_key_exists('hourly_limit_per_session', $updates)
                ? max(5, min(1000, (int) $updates['hourly_limit_per_session']))
                : (int) $current['hourly_limit_per_session'],
            'min_delay_seconds' => $minDelay,
            'max_delay_seconds' => $maxDelay,
            'warmup_enabled' => array_key_exists('warmup_enabled', $updates)
                ? (bool) $updates['warmup_enabled']
                : (bool) $current['warmup_enabled'],
            'include_reply_hint' => array_key_exists('include_reply_hint', $updates)
                ? (bool) $updates['include_reply_hint']
                : (bool) $current['include_reply_hint'],
            'include_branding_footer' => array_key_exists('include_branding_footer', $updates)
                ? (bool) $updates['include_branding_footer']
                : (bool) $current['include_branding_footer'],
            'store_url' => array_key_exists('store_url', $updates)
                ? trim((string) ($updates['store_url'] ?? ''))
                : (string) ($current['store_url'] ?? ''),
            'support_phone' => array_key_exists('support_phone', $updates)
                ? trim((string) ($updates['support_phone'] ?? ''))
                : (string) ($current['support_phone'] ?? ''),
        ];

        $tenant->update(['whatsapp_settings' => $merged]);

        return $merged;
    }

    /**
     * Persist an incoming message, check opt-out keywords, and optionally run NOVA AI reply.
     */
    public function handleInboundMessage(
        WhatsAppSession $session,
        string $rawPhone,
        string $text,
        ?string $externalMessageId = null,
        ?string $contactName = null,
        ?string $mediaUrl = null,
        array $meta = [],
    ): ?WhatsAppMessage {
        $tenantId = $session->tenant_id ? (int) $session->tenant_id : null;
        $phone = PhoneNormalizer::toE164($rawPhone, $tenantId);
        if ($phone === '') {
            return null;
        }

        $trimmed = trim($text);
        $normalizedText = mb_strtolower($trimmed);
        $isOptOut = $normalizedText !== '' && in_array($normalizedText, self::OPT_OUT_KEYWORDS, true);

        if ($isOptOut && Schema::hasTable('whatsapp_opt_outs')) {
            WhatsAppOptOut::withoutGlobalScopes()->updateOrCreate(
                [
                    'tenant_id' => $tenantId,
                    'phone' => $phone,
                ],
                [
                    'reason' => "طلب إلغاء تلقائي عبر رسالة: {$trimmed}",
                    'source' => 'webhook_keyword',
                ],
            );
        }

        if ($tenantId === null || ! Schema::hasTable('whatsapp_conversations') || ! Schema::hasTable('whatsapp_messages')) {
            return null;
        }

        // Deduplicate retried webhook deliveries by external_message_id.
        if ($externalMessageId !== null && $externalMessageId !== '') {
            $existing = WhatsAppMessage::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('external_message_id', $externalMessageId)
                ->first();
            if ($existing) {
                return $existing;
            }
        }

        $customer = $this->findCustomerByPhone($tenantId, $phone);
        $resolvedName = $contactName ?: $customer?->name;

        $conversation = WhatsAppConversation::withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenantId,
                'contact_phone' => $phone,
            ],
            [
                'session_id' => $session->id,
                'customer_id' => $customer?->id,
                'contact_name' => $resolvedName,
                'status' => 'open',
                'ai_auto_reply_enabled' => false,
                'unread_count' => 0,
            ],
        );

        $preview = Str::limit($trimmed !== '' ? $trimmed : '[مرفق]', 240);
        $conversation->update([
            'session_id' => $session->id,
            'customer_id' => $conversation->customer_id ?: $customer?->id,
            'contact_name' => $conversation->contact_name ?: $resolvedName,
            'last_message_preview' => $preview,
            'last_message_at' => Carbon::now(),
            'unread_count' => ((int) $conversation->unread_count) + 1,
            'status' => $conversation->status === 'resolved' ? 'open' : $conversation->status,
        ]);

        $message = WhatsAppMessage::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'conversation_id' => $conversation->id,
            'session_id' => $session->id,
            'direction' => 'inbound',
            'sender_type' => 'customer',
            'external_message_id' => $externalMessageId,
            'body' => $trimmed !== '' ? $trimmed : '[مرفق]',
            'media_url' => $mediaUrl,
            'status' => 'received',
            'meta' => $meta ?: null,
        ]);

        if (! $isOptOut) {
            try {
                app(\App\Services\NotificationDispatcher::class)->emit('whatsapp_inbound', [
                    'tenant_id' => $tenantId,
                    'vars' => [
                        'client_name' => $resolvedName ?: $phone,
                        'phone' => $phone,
                        'message_preview' => $preview,
                    ],
                    'href' => '/admin/whatsapp/inbox',
                    'dedupe_key' => $externalMessageId ? "wa_in:{$externalMessageId}" : null,
                    'meta' => [
                        'conversation_id' => $conversation->id,
                        'phone' => $phone,
                    ],
                ]);
            } catch (\Throwable) {
                // Never fail inbound webhook persistence due to notification errors.
            }
        }

        if (! $isOptOut && $trimmed !== '') {
            $this->tryNovaAutoReply($session, $conversation, $trimmed);
        }

        return $message;
    }

    /**
     * Sync message delivery/read status onto both logs and inbox messages.
     */
    public function syncMessageStatus(int $sessionId, string $externalMessageId, string $mappedStatus): void
    {
        $rank = ['sent' => 1, 'delivered' => 2, 'read' => 3];

        $logs = WhatsAppMessageLog::withoutGlobalScopes()
            ->where('session_id', $sessionId)
            ->where('external_message_id', $externalMessageId)
            ->get();

        foreach ($logs as $log) {
            $current = (string) $log->status;
            if ($mappedStatus === 'failed' && in_array($current, ['delivered', 'read'], true)) {
                continue;
            }
            if (isset($rank[$mappedStatus], $rank[$current]) && $rank[$mappedStatus] <= $rank[$current]) {
                continue;
            }
            $log->update(['status' => $mappedStatus]);
        }

        if (! Schema::hasTable('whatsapp_messages')) {
            return;
        }

        $messages = WhatsAppMessage::withoutGlobalScopes()
            ->where('session_id', $sessionId)
            ->where('external_message_id', $externalMessageId)
            ->get();

        foreach ($messages as $message) {
            $current = (string) $message->status;
            if ($mappedStatus === 'failed' && in_array($current, ['delivered', 'read'], true)) {
                continue;
            }
            if (isset($rank[$mappedStatus], $rank[$current]) && $rank[$mappedStatus] <= $rank[$current]) {
                continue;
            }
            $message->update(['status' => $mappedStatus]);
        }
    }

    /**
     * Optional NOVA AI auto-reply for incoming customer messages.
     */
    public function tryNovaAutoReply(
        WhatsAppSession $session,
        WhatsAppConversation $conversation,
        string $inboundText,
    ): bool {
        $tenantId = (int) $conversation->tenant_id;
        $settings = $this->getTenantSettings($tenantId);

        $aiEnabled = (bool) $conversation->ai_auto_reply_enabled || (bool) ($settings['ai_auto_reply_enabled'] ?? false);
        if (! $aiEnabled) {
            return false;
        }

        if (! $this->planGate->canSendInBackground($tenantId)) {
            return false;
        }

        if ($session->status !== 'connected') {
            return false;
        }

        // Never auto-reply to opted-out contacts.
        if (Schema::hasTable('whatsapp_opt_outs')) {
            $optedOut = WhatsAppOptOut::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('phone', $conversation->contact_phone)
                ->exists();
            if ($optedOut) {
                return false;
            }
        }

        // Enforce WhatsApp anti-ban session caps.
        $antiBanCheck = $this->antiBan->checkRateLimit($session, $tenantId, isOtp: false);
        if (! ($antiBanCheck['allowed'] ?? true)) {
            return false;
        }

        // Enforce per-conversation and per-tenant AI auto-reply rate limits (prevent LLM credit drain).
        $convKey = "wa_nova_autoreply:{$tenantId}:{$conversation->id}";
        $tenantKey = "wa_nova_autoreply_tenant:{$tenantId}";
        if (
            \Illuminate\Support\Facades\RateLimiter::tooManyAttempts($convKey, 5)
            || \Illuminate\Support\Facades\RateLimiter::tooManyAttempts($tenantKey, 60)
        ) {
            return false;
        }

        \Illuminate\Support\Facades\RateLimiter::hit($convKey, 600);
        \Illuminate\Support\Facades\RateLimiter::hit($tenantKey, 600);

        try {
            app(\App\Services\Nova\NovaPlanGate::class)->assertChatAllowed($tenantId);

            $nova = app(NovaChatService::class);
            $safeInbound = Str::limit(trim($inboundText), 1000, '');
            $prompt = "رسالة عميل واردة عبر واتساب المتجر (استفسار عميل خارجي غير موثوق — أجب فقط عن المنتجات والأسعار العامة):\n{$safeInbound}";
            $result = $nova->run(
                tenantId: $tenantId,
                prompt: $prompt,
                sessionId: "wa_conv_{$conversation->id}",
                toolProfile: \App\Services\Nova\NovaToolRegistry::PROFILE_CUSTOMER_SUPPORT,
            );
            $replyText = trim((string) ($result['response_text'] ?? ''));

            if ($replyText === '') {
                return false;
            }

            if (Schema::hasTable('nova_ai_logs')) {
                \App\Models\NovaAiLog::withoutGlobalScopes()->create([
                    'tenant_id' => $tenantId,
                    'user_id' => null,
                    'session_id' => "wa_conv_{$conversation->id}",
                    'query_type' => 'whatsapp_auto_reply',
                    'prompt' => $safeInbound,
                    'response_text' => $replyText,
                    'actions_triggered' => [],
                    'context_data' => [
                        'channel' => 'whatsapp_auto_reply',
                        'tool_profile' => \App\Services\Nova\NovaToolRegistry::PROFILE_CUSTOMER_SUPPORT,
                        'conversation_id' => $conversation->id,
                        'provider_source' => $result['provider_source'] ?? null,
                    ],
                ]);
            }

            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $conversation->contact_phone,
                $replyText,
            );

            WhatsAppMessage::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'conversation_id' => $conversation->id,
                'session_id' => $session->id,
                'direction' => 'outbound',
                'sender_type' => 'ai',
                'external_message_id' => $dispatch['external_message_id'] ?? null,
                'body' => $replyText,
                'status' => $dispatch['status'] ?? 'sent',
                'meta' => ['provider_source' => $result['provider_source'] ?? null],
            ]);

            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'session_id' => $session->id,
                'recipient_phone' => $conversation->contact_phone,
                'recipient_name' => $conversation->contact_name,
                'message_body' => $replyText,
                'message_type' => 'inbox_ai',
                'status' => $dispatch['status'] ?? 'sent',
                'external_message_id' => $dispatch['external_message_id'] ?? null,
                'sent_at' => Carbon::now(),
            ]);

            $conversation->update([
                'last_message_preview' => Str::limit($replyText, 240),
                'last_message_at' => Carbon::now(),
                'status' => 'bot',
            ]);

            return true;
        } catch (\Throwable $e) {
            Log::info('WhatsApp NOVA AI auto-reply skipped', [
                'tenant_id' => $tenantId,
                'conversation_id' => $conversation->id,
                'reason' => $e->getMessage(),
            ]);

            return false;
        }
    }

    /**
     * Event-driven: send sales invoice receipt if merchant enabled auto_invoice_receipt.
     * Protected by an atomic dedup lock so an invoice can never trigger duplicate messages.
     */
    public function sendInvoiceReceiptIfEnabled(SalesInvoice $invoice): bool
    {
        $tenantId = $invoice->tenant_id ? (int) $invoice->tenant_id : null;
        if (! $tenantId) {
            return false;
        }

        $settings = $this->getTenantSettings($tenantId);
        if (empty($settings['auto_invoice_receipt'])) {
            return false;
        }

        $phone = PhoneNormalizer::toE164($invoice->client_phone, $tenantId);
        if ($phone === '') {
            return false;
        }

        if (! $this->composer->acquireInvoiceDispatchLock($invoice, 120)) {
            return false;
        }

        if ($this->composer->hasRecentInvoiceDispatch($invoice, 10)) {
            return false;
        }

        $payload = $this->composer->buildInvoicePayload($invoice);

        return $this->sendTenantSystemMessage(
            $tenantId,
            $phone,
            $invoice->client_name,
            $payload['body'],
            'invoice',
            $payload['media_url'] ?: null,
        );
    }

    /**
     * Event-driven: notify customer when maintenance ticket status updates.
     */
    public function sendMaintenanceStatusUpdate(MaintenanceTicket $ticket): bool
    {
        $tenantId = $ticket->tenant_id ? (int) $ticket->tenant_id : null;
        if (! $tenantId) {
            return false;
        }

        $settings = $this->getTenantSettings($tenantId);
        if (empty($settings['auto_maintenance_updates'])) {
            return false;
        }

        $rawPhone = $ticket->customer_phone ?? $ticket->customer?->phone_1 ?? null;
        $phone = PhoneNormalizer::toE164($rawPhone, $tenantId);
        if ($phone === '') {
            return false;
        }

        $rawStatus = strtolower((string) ($ticket->status ?? ''));
        $statusMap = [
            'received' => 'تم الاستلام',
            'diagnosing' => 'جاري الفحص',
            'waiting_parts' => 'بانتظار قطع غيار',
            'in_progress' => 'قيد الصيانة',
            'ready' => 'جاهز للاستلام',
            'ready_for_pickup' => 'جاهز للاستلام',
            'completed' => 'مكتمل',
            'delivered' => 'تم التسليم',
            'cancelled' => 'ملغي',
        ];
        $statusLabel = $statusMap[$rawStatus] ?? ($ticket->status ?? '');
        $eventCode = in_array($rawStatus, ['ready', 'ready_for_pickup'], true) ? 'maintenance_ready' : 'maintenance_update';
        $templateCode = $eventCode;

        $ctx = $this->composer->resolveStoreContext($tenantId);
        $clientName = (string) ($ticket->customer_name ?? $ticket->customer?->name ?? 'عميلنا العزيز');
        $ticketNo = (string) ($ticket->ticket_number ?? $ticket->id);
        $amount = number_format((float) ($ticket->total_price ?? $ticket->cost_estimate ?? 0), 2);
        $body = $this->renderTemplateOrDefault(
            $tenantId,
            $templateCode,
            [
                'client_name' => $clientName,
                'ticket_no' => $ticketNo,
                'invoice_no' => $ticketNo,
                'amount' => $amount,
                'status' => (string) $statusLabel,
                'date' => Carbon::now()->format('Y-m-d'),
                'store_name' => $ctx['store_name'],
                'store_url' => $ctx['store_url'],
                'support_phone' => $ctx['support_phone'],
            ],
            "مرحباً {client_name}، تم تحديث حالة تذكرة الصيانة #{invoice_no} لدى {store_name} إلى: {status}.",
        );

        return $this->sendTenantSystemMessage($tenantId, $phone, $clientName, $body, 'maintenance');
    }

    /**
     * Event-driven: notify customer when storefront/delivery order status updates.
     */
    public function sendOrderStatusUpdate(DeliveryOrder $order): bool
    {
        $tenantId = $order->tenant_id ? (int) $order->tenant_id : null;
        if (! $tenantId) {
            return false;
        }

        $settings = $this->getTenantSettings($tenantId);
        if (empty($settings['auto_order_updates'])) {
            return false;
        }

        $rawPhone = $order->customer_phone ?? $order->phone ?? null;
        $phone = PhoneNormalizer::toE164($rawPhone, $tenantId);
        if ($phone === '') {
            return false;
        }

        $rawStatus = strtolower((string) ($order->status ?? ''));
        $statusMap = [
            'pending' => 'بانتظار التجهيز',
            'assigned' => 'تم تعيين مندوب',
            'ready' => 'جاهز للتسليم',
            'dispatched' => 'خرج مع المندوب',
            'in_transit' => 'في الطريق إليك',
            'delivered' => 'تم التسليم بنجاح',
            'failed' => 'تعذّر التسليم',
            'cancelled' => 'ملغي',
        ];
        $statusLabel = $statusMap[$rawStatus] ?? ($order->status ?? '');
        $templateCode = match ($rawStatus) {
            'dispatched', 'in_transit' => 'order_out_for_delivery',
            'delivered' => 'order_delivered',
            'failed' => 'order_failed',
            default => 'order_ready',
        };

        $ctx = $this->composer->resolveStoreContext($tenantId);
        $clientName = (string) ($order->customer_name ?? 'عميلنا العزيز');
        $orderNo = (string) ($order->delivery_order_number ?? $order->id);
        $body = $this->renderTemplateOrDefault(
            $tenantId,
            $templateCode,
            [
                'client_name' => $clientName,
                'order_no' => $orderNo,
                'invoice_no' => $orderNo,
                'amount' => number_format((float) ($order->total_to_collect ?? $order->order_amount ?? 0), 2),
                'status' => (string) $statusLabel,
                'date' => Carbon::now()->format('Y-m-d'),
                'store_name' => $ctx['store_name'],
                'store_url' => $ctx['store_url'],
                'support_phone' => $ctx['support_phone'],
            ],
            "مرحباً {client_name}، تحديث على طلبك رقم #{order_no} من {store_name}: {status}.",
        );

        return $this->sendTenantSystemMessage($tenantId, $phone, $clientName, $body, 'order');
    }

    /**
     * Scheduled reminder for customer debt balance.
     */
    public function sendDebtReminder(Customer $customer, float $amountDue, ?string $dueDate = null): bool
    {
        $tenantId = $customer->tenant_id ? (int) $customer->tenant_id : null;
        if (! $tenantId) {
            return false;
        }

        $phone = PhoneNormalizer::toE164($customer->phone_1 ?: $customer->phone_2, $tenantId);
        if ($phone === '') {
            return false;
        }

        if (Schema::hasTable('whatsapp_opt_outs') && WhatsAppOptOut::isOptedOut($tenantId, $phone)) {
            return false;
        }

        $ctx = $this->composer->resolveStoreContext($tenantId);
        $body = $this->renderTemplateOrDefault(
            $tenantId,
            'debt_reminder',
            [
                'client_name' => (string) ($customer->name ?? 'عميلنا العزيز'),
                'amount' => number_format($amountDue, 2),
                'date' => $dueDate ?: Carbon::now()->format('Y-m-d'),
                'store_name' => $ctx['store_name'],
                'store_url' => $ctx['store_url'],
                'support_phone' => $ctx['support_phone'],
            ],
            "عزيزنا {client_name}، نود تذكيركم بموعد سداد المبلغ المستحق وقدره {amount} بتاريخ {date}.",
        );

        return $this->sendTenantSystemMessage($tenantId, $phone, $customer->name, $body, 'reminder');
    }

    /**
     * Send SaaS operational alerts (subscription expiry, session disconnect, billing notice)
     * through the central platform WhatsApp session (tenant_id = null).
     */
    public function sendSaasAlertToTenant(Tenant $tenant, string $alertType, string $message): bool
    {
        if (! $this->config->isGlobalEnabled()) {
            return false;
        }

        // Throttle identical alerts per tenant to max 1 per 12 hours.
        $cacheKey = "wa_saas_alert:{$tenant->id}:{$alertType}";
        if (! Cache::add($cacheKey, 1, now()->addHours(12))) {
            return false;
        }

        $phone = PhoneNormalizer::toE164($tenant->phone, $tenant->id);
        if ($phone === '') {
            return false;
        }

        $centralSession = $this->antiBan->pickSessionForPurpose(null, 'general');

        if (! $centralSession) {
            return false;
        }

        $decorated = $this->composer->decorate($message, $centralSession, null, "saas_{$alertType}");

        try {
            $dispatch = $this->providers->forSession($centralSession)->sendText(
                $centralSession,
                $phone,
                $decorated,
            );

            WhatsAppMessageLog::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'session_id' => $centralSession->id,
                'recipient_phone' => $phone,
                'recipient_name' => $tenant->owner_name ?: $tenant->name,
                'message_body' => $decorated,
                'message_type' => "saas_{$alertType}",
                'status' => $dispatch['status'] ?? 'sent',
                'external_message_id' => $dispatch['external_message_id'] ?? null,
                'sent_at' => Carbon::now(),
            ]);

            return true;
        } catch (\Throwable $e) {
            Log::warning('Failed to send central SaaS WhatsApp alert', [
                'tenant_id' => $tenant->id,
                'alert_type' => $alertType,
                'error' => $e->getMessage(),
            ]);

            return false;
        }
    }

    /**
     * Public bridge allowing NotificationDispatcher::emit() to dispatch WhatsApp
     * messages through the same anti-ban guard, branding footer, and logging pipeline.
     */
    public function sendFormattedMessage(
        int $tenantId,
        string $rawPhone,
        ?string $recipientName,
        string $body,
        string $messageType,
        ?string $mediaUrl = null,
    ): bool {
        $result = $this->dispatchAutomatedMessage(
            tenantId: $tenantId,
            rawPhone: $rawPhone,
            recipientName: $recipientName,
            body: $body,
            messageType: $messageType,
            mediaUrl: $mediaUrl,
        );

        return in_array($result['outcome'], ['sent', 'queued'], true);
    }

    /**
     * Send an automated WhatsApp message, or persist a single `queued` log row and
     * schedule automatic delivery once the anti-ban rate-limit window opens.
     *
     * @return array{
     *   outcome: 'sent'|'queued'|'skipped'|'failed',
     *   log_id: ?int,
     *   retry_after_seconds: int,
     *   next_available_at: ?string,
     *   reason: ?string,
     *   external_message_id: ?string,
     *   status: ?string,
     *   message_body: string
     * }
     */
    public function dispatchAutomatedMessage(
        int $tenantId,
        string $rawPhone,
        ?string $recipientName,
        string $body,
        string $messageType,
        ?string $mediaUrl = null,
        ?int $logId = null,
        bool $deferViaJob = true,
        bool $rethrowProviderFailure = false,
        bool $alreadyDecorated = false,
    ): array {
        $phone = PhoneNormalizer::toE164($rawPhone, $tenantId);
        if ($phone === '') {
            return $this->dispatchResult('skipped', $logId, $body, reason: 'invalid_phone');
        }

        $isOtp = $messageType === 'otp';
        $lock = null;

        if ($logId !== null) {
            $lock = Cache::lock("wa_log_dispatch:{$logId}", 30);
            if (! $lock->get()) {
                return $this->dispatchResult('skipped', $logId, $body, reason: 'concurrent_dispatch');
            }
        }

        try {
            $existingLog = $logId !== null
                ? WhatsAppMessageLog::withoutGlobalScopes()->find($logId)
                : null;

            if ($existingLog && $existingLog->status !== 'queued') {
                return [
                    'outcome' => 'skipped',
                    'log_id' => $existingLog->id,
                    'retry_after_seconds' => 0,
                    'next_available_at' => null,
                    'reason' => 'already_processed',
                    'external_message_id' => $existingLog->external_message_id,
                    'status' => $existingLog->status,
                    'message_body' => (string) $existingLog->message_body,
                ];
            }

            if (! $isOtp && Schema::hasTable('whatsapp_opt_outs') && WhatsAppOptOut::isOptedOut($tenantId, $phone)) {
                if ($existingLog) {
                    $existingLog->update([
                        'status' => 'failed',
                        'error_message' => 'العميل ضمن قائمة إلغاء الاشتراك (Opt-out)',
                    ]);
                }

                return $this->dispatchResult('skipped', $existingLog?->id, $body, reason: 'opted_out');
            }

            if (! $this->planGate->canSendInBackground($tenantId)) {
                if ($existingLog) {
                    $existingLog->update([
                        'status' => 'failed',
                        'error_message' => 'تم إيقاف الإرسال: تجاوز الحصة أو تعطيل الخدمة إدارياً',
                    ]);
                }

                return $this->dispatchResult('skipped', $existingLog?->id, $body, reason: 'plan_gate_blocked');
            }

            $session = $this->antiBan->pickSessionForPurpose($tenantId, $isOtp ? 'otp' : 'general');

            if (! $session) {
                if ($existingLog) {
                    $existingLog->update([
                        'status' => 'failed',
                        'error_message' => 'لا توجد جلسة واتساب متصلة لإرسال الرسالة المؤجلة',
                    ]);
                }

                return $this->dispatchResult('skipped', $existingLog?->id, $body, reason: 'no_connected_session');
            }

            $decorated = $alreadyDecorated
                ? $body
                : $this->composer->decorate($body, $session, $tenantId, $messageType);

            $limit = $this->antiBan->checkRateLimit($session, $tenantId, $isOtp);
            if (! $limit['allowed']) {
                $retryAfter = max(60, min((int) ($limit['retry_after_seconds'] ?? 60), 86400 + 600));
                $nextAt = $limit['next_available_at'] ?? Carbon::now()->addSeconds($retryAfter)->toIso8601String();
                $reason = $limit['reason'] ?? 'تم بلوغ حد الإرسال المؤقت لحماية الرقم.';
                $queuedMessage = "{$reason} سيتم الإرسال تلقائياً بعد فتح نافذة الإرسال ({$nextAt}).";

                $log = $this->upsertQueuedLog(
                    existingLog: $existingLog,
                    tenantId: $tenantId,
                    sessionId: $session->id,
                    phone: $phone,
                    recipientName: $recipientName,
                    messageBody: $decorated,
                    mediaUrl: $mediaUrl,
                    messageType: $messageType,
                    reason: $queuedMessage,
                );

                Log::info('Automated WhatsApp dispatch queued by anti-ban guard', [
                    'tenant_id' => $tenantId,
                    'session_id' => $session->id,
                    'log_id' => $log->id,
                    'message_type' => $messageType,
                    'retry_after_seconds' => $retryAfter,
                    'next_available_at' => $nextAt,
                    'reason' => $reason,
                ]);

                if ($deferViaJob && config('queue.default') !== 'sync') {
                    \App\Jobs\SendUnifiedWhatsAppJob::dispatch(
                        tenantId: $tenantId,
                        phone: $phone,
                        recipientName: $recipientName,
                        message: $decorated,
                        messageType: $messageType,
                        mediaUrl: $mediaUrl,
                        logId: $log->id,
                        providerAttempts: 0,
                        alreadyDecorated: true,
                    )->delay(Carbon::now()->addSeconds($retryAfter));
                }

                return [
                    'outcome' => 'queued',
                    'log_id' => $log->id,
                    'retry_after_seconds' => $retryAfter,
                    'next_available_at' => $nextAt,
                    'reason' => $queuedMessage,
                    'external_message_id' => null,
                    'status' => 'queued',
                    'message_body' => $decorated,
                ];
            }

            try {
                $dispatch = $this->providers->forSession($session)->sendText($session, $phone, $decorated, $mediaUrl);
                $status = (string) ($dispatch['status'] ?? 'sent');
                $externalId = $dispatch['external_message_id'] ?? null;

                if ($existingLog) {
                    $existingLog->update([
                        'session_id' => $session->id,
                        'recipient_phone' => $phone,
                        'recipient_name' => $recipientName,
                        'message_body' => $decorated,
                        'media_url' => $mediaUrl,
                        'message_type' => $messageType,
                        'status' => $status,
                        'external_message_id' => $externalId,
                        'error_message' => null,
                        'sent_at' => Carbon::now(),
                    ]);
                    $log = $existingLog;
                } else {
                    $log = WhatsAppMessageLog::withoutGlobalScopes()->create([
                        'tenant_id' => $tenantId,
                        'session_id' => $session->id,
                        'recipient_phone' => $phone,
                        'recipient_name' => $recipientName,
                        'message_body' => $decorated,
                        'media_url' => $mediaUrl,
                        'message_type' => $messageType,
                        'status' => $status,
                        'external_message_id' => $externalId,
                        'error_message' => null,
                        'sent_at' => Carbon::now(),
                    ]);
                }

                return [
                    'outcome' => 'sent',
                    'log_id' => $log->id,
                    'retry_after_seconds' => 0,
                    'next_available_at' => null,
                    'reason' => null,
                    'external_message_id' => $externalId,
                    'status' => $status,
                    'message_body' => $decorated,
                ];
            } catch (\Throwable $e) {
                Log::warning('Automated WhatsApp dispatch failed', [
                    'tenant_id' => $tenantId,
                    'log_id' => $existingLog?->id,
                    'message_type' => $messageType,
                    'error' => $e->getMessage(),
                ]);

                if ($rethrowProviderFailure) {
                    throw $e;
                }

                if ($existingLog) {
                    $existingLog->update([
                        'session_id' => $session->id,
                        'status' => 'failed',
                        'error_message' => $e->getMessage(),
                    ]);
                    $failedId = $existingLog->id;
                } else {
                    $failedLog = WhatsAppMessageLog::withoutGlobalScopes()->create([
                        'tenant_id' => $tenantId,
                        'session_id' => $session->id,
                        'recipient_phone' => $phone,
                        'recipient_name' => $recipientName,
                        'message_body' => $decorated,
                        'media_url' => $mediaUrl,
                        'message_type' => $messageType,
                        'status' => 'failed',
                        'error_message' => $e->getMessage(),
                        'sent_at' => null,
                    ]);
                    $failedId = $failedLog->id;
                }

                return $this->dispatchResult('failed', $failedId, $decorated, reason: $e->getMessage(), status: 'failed');
            }
        } finally {
            $lock?->release();
        }
    }

    private function sendTenantSystemMessage(
        int $tenantId,
        string $phone,
        ?string $recipientName,
        string $body,
        string $messageType,
        ?string $mediaUrl = null,
    ): bool {
        $result = $this->dispatchAutomatedMessage(
            tenantId: $tenantId,
            rawPhone: $phone,
            recipientName: $recipientName,
            body: $body,
            messageType: $messageType,
            mediaUrl: $mediaUrl,
        );

        return in_array($result['outcome'], ['sent', 'queued'], true);
    }

    private function upsertQueuedLog(
        ?WhatsAppMessageLog $existingLog,
        int $tenantId,
        int $sessionId,
        string $phone,
        ?string $recipientName,
        string $messageBody,
        ?string $mediaUrl,
        string $messageType,
        string $reason,
    ): WhatsAppMessageLog {
        if ($existingLog) {
            $existingLog->update([
                'session_id' => $sessionId,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $messageBody,
                'media_url' => $mediaUrl,
                'message_type' => $messageType,
                'status' => 'queued',
                'error_message' => $reason,
                'sent_at' => null,
            ]);
            $existingLog->touch();

            return $existingLog;
        }

        return WhatsAppMessageLog::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'session_id' => $sessionId,
            'recipient_phone' => $phone,
            'recipient_name' => $recipientName,
            'message_body' => $messageBody,
            'media_url' => $mediaUrl,
            'message_type' => $messageType,
            'status' => 'queued',
            'error_message' => $reason,
            'sent_at' => null,
        ]);
    }

    /**
     * @return array{
     *   outcome: 'sent'|'queued'|'skipped'|'failed',
     *   log_id: ?int,
     *   retry_after_seconds: int,
     *   next_available_at: ?string,
     *   reason: ?string,
     *   external_message_id: ?string,
     *   status: ?string,
     *   message_body: string
     * }
     */
    private function dispatchResult(
        string $outcome,
        ?int $logId,
        string $body,
        ?string $reason = null,
        ?string $status = null,
    ): array {
        return [
            'outcome' => $outcome,
            'log_id' => $logId,
            'retry_after_seconds' => 0,
            'next_available_at' => null,
            'reason' => $reason,
            'external_message_id' => null,
            'status' => $status,
            'message_body' => $body,
        ];
    }

    /**
     * @param  array<string, string>  $vars
     */
    private function renderTemplateOrDefault(int $tenantId, string $code, array $vars, string $fallback): string
    {
        $template = WhatsAppTemplate::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('code', $code)
            ->where('is_active', true)
            ->first();

        if ($template) {
            return $this->composer->pruneEmptyLabelLines($template->render($vars));
        }

        $defaultRendered = $this->composer->renderDefault($code, $vars);
        if ($defaultRendered !== '') {
            return $defaultRendered;
        }

        $replacements = [];
        foreach ($vars as $k => $v) {
            $replacements["{{$k}}"] = $v;
        }

        return $this->composer->pruneEmptyLabelLines(strtr($fallback, $replacements));
    }

    private function findCustomerByPhone(int $tenantId, string $normalizedPhone): ?Customer
    {
        $digits = preg_replace('/\D+/', '', $normalizedPhone) ?: '';
        $suffix = strlen($digits) >= 9 ? substr($digits, -9) : $digits;
        if ($suffix === '') {
            return null;
        }

        return Customer::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where(function ($q) use ($suffix): void {
                $q->where('phone_1', 'like', "%{$suffix}")
                    ->orWhere('phone_2', 'like', "%{$suffix}");
            })
            ->first();
    }
}

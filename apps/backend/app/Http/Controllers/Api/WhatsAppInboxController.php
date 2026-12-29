<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Providers\WasenderProvider;
use App\Services\WhatsApp\WhatsAppAutomationService;
use App\Services\WhatsApp\WhatsAppPlanGate;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
use App\Support\PhoneNormalizer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Two-Way WhatsApp Inbox & per-tenant event automation settings.
 */
class WhatsAppInboxController extends Controller
{
    public function __construct(
        private readonly WhatsAppAutomationService $automation,
        private readonly WhatsAppProviderFactory $providers,
        private readonly WhatsAppPlanGate $planGate,
        private readonly WasenderProvider $wasender,
    ) {}

    public function listConversations(Request $request): JsonResponse
    {
        $this->ensureTenantBound($request);

        if (! Schema::hasTable('whatsapp_conversations')) {
            return response()->json([
                'success' => true,
                'data' => [],
                'pagination' => ['total' => 0, 'current_page' => 1, 'last_page' => 1, 'per_page' => 30],
            ]);
        }

        $query = WhatsAppConversation::with(['customer:id,name,phone_1,current_balance'])
            ->orderByDesc('last_message_at')
            ->orderByDesc('updated_at');

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where(function ($q) use ($s): void {
                $q->where('contact_phone', 'like', "%{$s}%")
                    ->orWhere('contact_name', 'like', "%{$s}%")
                    ->orWhere('last_message_preview', 'like', "%{$s}%");
            });
        }

        $perPage = min(100, max(1, (int) $request->input('per_page', 30)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $paginated->items(),
            'unread_total' => (int) WhatsAppConversation::sum('unread_count'),
            'pagination' => [
                'total' => $paginated->total(),
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
            ],
        ]);
    }

    public function showConversation(Request $request, int $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $conversation = WhatsAppConversation::with(['customer:id,name,phone_1,current_balance', 'session:id,session_name,status,provider'])
            ->findOrFail($id);

        if ((int) $conversation->unread_count > 0) {
            $conversation->update(['unread_count' => 0]);
        }

        $messages = WhatsAppMessage::where('conversation_id', $conversation->id)
            ->orderBy('created_at')
            ->limit(200)
            ->get();

        return response()->json([
            'success' => true,
            'data' => [
                'conversation' => $conversation->fresh(['customer:id,name,phone_1,current_balance', 'session:id,session_name,status,provider']),
                'messages' => $messages,
            ],
        ]);
    }

    public function replyToConversation(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $this->planGate->assertCanSendMessage($tenantId);

        $validated = $request->validate([
            'body' => 'required|string|max:4096',
            'media_url' => 'nullable|url|max:2048',
            'session_id' => 'nullable|exists:whatsapp_sessions,id',
        ]);

        $conversation = WhatsAppConversation::findOrFail($id);

        $session = null;
        if (! empty($validated['session_id'])) {
            $candidate = WhatsAppSession::find((int) $validated['session_id']);
            if ($candidate && $candidate->status === 'connected') {
                $session = $candidate;
            }
        } elseif ($conversation->session_id) {
            $candidate = WhatsAppSession::find($conversation->session_id);
            if ($candidate && $candidate->status === 'connected') {
                $session = $candidate;
            }
        }

        if (! $session) {
            $session = WhatsAppSession::where('status', 'connected')
                ->orderByDesc('is_default')
                ->orderByDesc('last_active_at')
                ->first();
        }

        if (! $session) {
            return response()->json([
                'success' => false,
                'message' => 'لا توجد جلسة واتساب متصلة لإرسال الرد.',
            ], 422);
        }

        // Auto-heal older conversations that were stored using a WhatsApp Privacy LID (@lid)
        // instead of the customer's real phone number.
        $unresolvedLid = $this->findUnresolvedLidForConversation($conversation);
        if ($unresolvedLid !== null && $session->provider === 'wasender') {
            $resolvedDigits = $this->wasender->resolvePhoneFromLid($session, $unresolvedLid);
            if ($resolvedDigits !== null) {
                $conversation = $this->reassignConversationPhone($conversation, $resolvedDigits, $tenantId);
                $unresolvedLid = null;
            }
        }

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $conversation->contact_phone,
                $validated['body'],
                $validated['media_url'] ?? null,
            );
        } catch (WhatsAppProviderException $e) {
            $msg = $e->getMessage();
            $lowerMsg = strtolower($msg);
            if (str_contains($lowerMsg, 'does not exist on whatsapp') || str_contains($lowerMsg, 'invalid jid')) {
                $msg = $unresolvedLid !== null
                    ? "هذا الرقم ({$conversation->contact_phone}) مخزّن كمعرّف خصوصية واتساب (LID) وليس رقم هاتف فعلي. تعذر تحويله تلقائياً — عدّل رقم العميل الصحيح من زر تعديل الرقم أو اطلب منه إرسال رسالة جديدة."
                    : "الرقم ({$conversation->contact_phone}) غير مسجّل على واتساب أو غير صالح. تأكد من الرقم الصحيح بكود الدولة ثم أعد المحاولة.";
            }

            return response()->json([
                'success' => false,
                'message' => $msg,
            ], $e->statusCode >= 400 && $e->statusCode < 600 ? $e->statusCode : 422);
        }

        $message = WhatsAppMessage::create([
            'conversation_id' => $conversation->id,
            'session_id' => $session->id,
            'direction' => 'outbound',
            'sender_type' => 'staff',
            'external_message_id' => $dispatch['external_message_id'] ?? null,
            'body' => $validated['body'],
            'media_url' => $validated['media_url'] ?? null,
            'status' => $dispatch['status'] ?? 'sent',
            'meta' => ['user_id' => $request->user()?->id],
        ]);

        WhatsAppMessageLog::create([
            'session_id' => $session->id,
            'recipient_phone' => $conversation->contact_phone,
            'recipient_name' => $conversation->contact_name,
            'message_body' => $validated['body'],
            'media_url' => $validated['media_url'] ?? null,
            'message_type' => 'inbox_reply',
            'status' => $dispatch['status'] ?? 'sent',
            'external_message_id' => $dispatch['external_message_id'] ?? null,
            'sent_at' => Carbon::now(),
        ]);

        $conversation->update([
            'session_id' => $session->id,
            'last_message_preview' => Str::limit($validated['body'], 240),
            'last_message_at' => Carbon::now(),
            'unread_count' => 0,
            'status' => 'open',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إرسال الرد بنجاح',
            'data' => $message,
            'conversation' => $conversation->fresh(['customer:id,name,phone_1,current_balance', 'session:id,session_name,status,provider']),
        ], 201);
    }

    public function updateConversation(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $conversation = WhatsAppConversation::findOrFail($id);

        $validated = $request->validate([
            'status' => 'nullable|in:open,resolved,bot',
            'ai_auto_reply_enabled' => 'nullable|boolean',
            'contact_name' => 'nullable|string|max:150',
            'contact_phone' => 'nullable|string|max:32',
        ]);

        if (! empty($validated['contact_phone'])) {
            $normalized = PhoneNormalizer::toE164($validated['contact_phone'], $tenantId);
            if ($normalized === '') {
                return response()->json([
                    'success' => false,
                    'message' => 'رقم الهاتف غير صالح.',
                ], 422);
            }
            $conversation = $this->reassignConversationPhone($conversation, $normalized, $tenantId);
            unset($validated['contact_phone']);
        }

        $patch = array_filter($validated, fn ($v) => $v !== null);
        if (! empty($patch)) {
            $conversation->update($patch);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات المحادثة',
            'data' => $conversation->fresh(['customer:id,name,phone_1,current_balance', 'session:id,session_name,status,provider']),
        ]);
    }

    private function findUnresolvedLidForConversation(WhatsAppConversation $conversation): ?string
    {
        $contactDigits = preg_replace('/\D+/', '', (string) $conversation->contact_phone) ?: '';
        if ($contactDigits === '') {
            return null;
        }

        $recentInbound = WhatsAppMessage::where('conversation_id', $conversation->id)
            ->where('direction', 'inbound')
            ->orderByDesc('id')
            ->limit(10)
            ->get(['meta']);

        foreach ($recentInbound as $msg) {
            $meta = is_array($msg->meta) ? $msg->meta : [];
            foreach (['sender_lid', 'remote_jid'] as $field) {
                $candidate = isset($meta[$field]) && is_string($meta[$field]) ? trim($meta[$field]) : '';
                if ($candidate === '' || ! str_ends_with(strtolower($candidate), '@lid')) {
                    continue;
                }
                $lidDigits = preg_replace('/\D+/', '', preg_replace('/@.*$/', '', $candidate) ?: '') ?: '';
                if ($lidDigits !== '' && $lidDigits === $contactDigits) {
                    return $candidate;
                }
            }
        }

        return null;
    }

    private function reassignConversationPhone(
        WhatsAppConversation $conversation,
        string $rawPhone,
        int $tenantId,
    ): WhatsAppConversation {
        $realPhone = PhoneNormalizer::toE164($rawPhone, $tenantId);
        if ($realPhone === '' || $realPhone === $conversation->contact_phone) {
            return $conversation;
        }

        $existing = WhatsAppConversation::where('tenant_id', $tenantId)
            ->where('contact_phone', $realPhone)
            ->where('id', '!=', $conversation->id)
            ->first();

        if ($existing) {
            WhatsAppMessage::where('conversation_id', $conversation->id)
                ->update(['conversation_id' => $existing->id]);

            $existing->update([
                'contact_name' => $existing->contact_name ?: $conversation->contact_name,
                'customer_id' => $existing->customer_id ?: $conversation->customer_id,
                'session_id' => $existing->session_id ?: $conversation->session_id,
                'last_message_preview' => $conversation->last_message_preview ?: $existing->last_message_preview,
                'last_message_at' => $existing->last_message_at && $conversation->last_message_at
                    ? ($existing->last_message_at->gt($conversation->last_message_at) ? $existing->last_message_at : $conversation->last_message_at)
                    : ($conversation->last_message_at ?: $existing->last_message_at),
            ]);

            $conversation->delete();

            return $existing;
        }

        $digits = preg_replace('/\D+/', '', $realPhone) ?: '';
        $suffix = strlen($digits) >= 9 ? substr($digits, -9) : $digits;
        $customerId = $conversation->customer_id;
        if (! $customerId && $suffix !== '') {
            $customerId = Customer::where('tenant_id', $tenantId)
                ->where(function ($q) use ($suffix): void {
                    $q->where('phone_1', 'like', "%{$suffix}")
                        ->orWhere('phone_2', 'like', "%{$suffix}");
                })
                ->value('id');
        }

        $conversation->update([
            'contact_phone' => $realPhone,
            'customer_id' => $customerId,
        ]);

        return $conversation->fresh();
    }

    public function getAutomationSettings(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);
        $composer = app(\App\Services\WhatsApp\WhatsAppMessageComposer::class);

        return response()->json([
            'success' => true,
            'data' => $this->automation->getTenantSettings($tenantId),
            'resolved_store' => $composer->resolveStoreContext($tenantId),
        ]);
    }

    public function updateAutomationSettings(Request $request): JsonResponse
    {
        $tenantId = $this->ensureTenantBound($request);

        $validated = $request->validate([
            'auto_invoice_receipt' => 'nullable|boolean',
            'auto_maintenance_updates' => 'nullable|boolean',
            'auto_order_updates' => 'nullable|boolean',
            'auto_debt_reminders' => 'nullable|boolean',
            'debt_reminder_min_balance' => 'nullable|numeric|min:0|max:1000000',
            'ai_auto_reply_enabled' => 'nullable|boolean',
            'anti_ban_enabled' => 'nullable|boolean',
            'daily_limit_per_session' => 'nullable|integer|min:10|max:5000',
            'hourly_limit_per_session' => 'nullable|integer|min:5|max:1000',
            'min_delay_seconds' => 'nullable|integer|min:0|max:60',
            'max_delay_seconds' => 'nullable|integer|min:0|max:120',
            'warmup_enabled' => 'nullable|boolean',
            'include_reply_hint' => 'nullable|boolean',
            'include_branding_footer' => 'nullable|boolean',
            'store_url' => 'nullable|string|max:500',
            'support_phone' => 'nullable|string|max:40',
        ]);

        $settings = $this->automation->updateTenantSettings($tenantId, $validated);
        $composer = app(\App\Services\WhatsApp\WhatsAppMessageComposer::class);

        return response()->json([
            'success' => true,
            'message' => 'تم حفظ إعدادات الأتمتة وحماية الرقم بنجاح',
            'data' => $settings,
            'resolved_store' => $composer->resolveStoreContext($tenantId),
        ]);
    }

    private function ensureTenantBound(Request $request): int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        $tenantId = (int) ($request->user()?->tenant_id ?? 0);
        if ($tenantId > 0) {
            app()->instance('current_tenant_id', $tenantId);
        }

        return $tenantId;
    }
}

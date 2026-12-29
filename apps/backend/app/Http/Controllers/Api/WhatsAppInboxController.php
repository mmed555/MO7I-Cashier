<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WhatsAppConversation;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Services\WhatsApp\WhatsAppAutomationService;
use App\Services\WhatsApp\WhatsAppPlanGate;
use App\Services\WhatsApp\WhatsAppProviderException;
use App\Services\WhatsApp\WhatsAppProviderFactory;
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

        try {
            $dispatch = $this->providers->forSession($session)->sendText(
                $session,
                $conversation->contact_phone,
                $validated['body'],
                $validated['media_url'] ?? null,
            );
        } catch (WhatsAppProviderException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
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
        ], 201);
    }

    public function updateConversation(Request $request, int $id): JsonResponse
    {
        $this->ensureTenantBound($request);
        $conversation = WhatsAppConversation::findOrFail($id);

        $validated = $request->validate([
            'status' => 'nullable|in:open,resolved,bot',
            'ai_auto_reply_enabled' => 'nullable|boolean',
            'contact_name' => 'nullable|string|max:150',
        ]);

        $conversation->update(array_filter($validated, fn ($v) => $v !== null));

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث حالة المحادثة',
            'data' => $conversation->fresh(),
        ]);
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

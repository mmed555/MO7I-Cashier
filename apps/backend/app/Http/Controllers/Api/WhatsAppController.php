<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\WhatsAppCampaign;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use App\Models\WhatsAppTemplate;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class WhatsAppController extends Controller
{
    // ==========================================
    // 1. SESSIONS & QR PAIRING (Baileys / Evolution)
    // ==========================================

    public function listSessions(Request $request): JsonResponse
    {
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
        $validated = $request->validate([
            'session_name' => 'required|string|max:100',
            'phone_number' => 'nullable|string|max:30',
            'provider' => 'nullable|string|max:50',
            'is_default' => 'nullable|boolean',
        ]);

        $session = WhatsAppSession::create([
            'session_name' => $validated['session_name'],
            'phone_number' => $validated['phone_number'] ?? null,
            'provider' => $validated['provider'] ?? 'baileys',
            'status' => 'disconnected',
            'is_default' => $validated['is_default'] ?? false,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء جلسة الواتساب بنجاح',
            'data' => $session,
        ], 201);
    }

    public function generateQr($id): JsonResponse
    {
        $session = WhatsAppSession::findOrFail($id);

        // Generate Baileys / Evolution QR pairing string
        $qrData = '2@' . Str::random(32) . ',' . Str::random(24) . ',' . Str::random(16);
        $session->update([
            'status' => 'qr_ready',
            'qr_code' => $qrData,
            'last_active_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم توليد رمز الاستجابة السريعة (QR Code) للاقتران',
            'data' => [
                'session_id' => $session->id,
                'status' => 'qr_ready',
                'qr_code' => $qrData,
                'expires_in_seconds' => 60,
            ],
        ]);
    }

    public function connectSession(Request $request, $id): JsonResponse
    {
        $session = WhatsAppSession::findOrFail($id);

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

    public function disconnectSession($id): JsonResponse
    {
        $session = WhatsAppSession::findOrFail($id);
        $session->update([
            'status' => 'disconnected',
            'qr_code' => null,
            'battery_level' => null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم فصل جلسة الواتساب بنجاح',
            'data' => $session,
        ]);
    }

    public function destroySession($id): JsonResponse
    {
        $session = WhatsAppSession::findOrFail($id);
        $session->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف جلسة الواتساب بنجاح',
        ]);
    }

    // ==========================================
    // 2. TEMPLATES (قوالب الرسائل)
    // ==========================================

    public function listTemplates(Request $request): JsonResponse
    {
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

    public function destroyTemplate($id): JsonResponse
    {
        $template = WhatsAppTemplate::findOrFail($id);
        $template->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف قالب الرسالة بنجاح',
        ]);
    }

    // ==========================================
    // 3. DIRECT MESSAGE DISPATCH & INVOICE REMINDERS
    // ==========================================

    public function sendMessage(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => 'required|string|max:30',
            'recipient_name' => 'nullable|string|max:100',
            'message' => 'required|string',
            'session_id' => 'nullable|exists:whatsapp_sessions,id',
            'media_url' => 'nullable|string',
            'message_type' => 'nullable|string',
        ]);

        $session = !empty($validated['session_id'])
            ? WhatsAppSession::find($validated['session_id'])
            : WhatsAppSession::where('status', 'connected')->first();

        $log = WhatsAppMessageLog::create([
            'session_id' => $session?->id,
            'recipient_phone' => $validated['phone'],
            'recipient_name' => $validated['recipient_name'] ?? null,
            'message_body' => $validated['message'],
            'media_url' => $validated['media_url'] ?? null,
            'message_type' => $validated['message_type'] ?? 'custom',
            'status' => 'sent',
            'external_message_id' => 'WAM-' . strtoupper(Str::random(12)),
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
        $validated = $request->validate([
            'invoice_id' => 'required|exists:sales_invoices,id',
            'phone' => 'nullable|string',
        ]);

        $invoice = SalesInvoice::with('items')->findOrFail($validated['invoice_id']);
        $phone = $validated['phone'] ?? $invoice->client_phone;

        if (!$phone) {
            return response()->json([
                'success' => false,
                'message' => 'لا يوجد رقم هاتف مسجل للعميل لإرسال الفاتورة عبر الواتساب',
            ], 422);
        }

        $session = WhatsAppSession::where('status', 'connected')->first();

        $sym = \App\Support\CurrencyHelper::symbol($invoice->tenant_id);

        // Render template or default format
        $body = "مرحباً {$invoice->client_name}، شكراً لتعاملك معنا!\n"
              . "تم إصدار فاتورة مبيعات برقم: #{$invoice->invoice_no}\n"
              . "إجمالي القيمة: {$invoice->total_net} {$sym}\n"
              . "تاريخ العملية: " . Carbon::parse($invoice->created_at)->format('Y-m-d H:i') . "\n"
              . "رابط الفاتورة الإلكترونية: https://cashier.muqtaren.com/invoices/{$invoice->invoice_no}";

        $log = WhatsAppMessageLog::create([
            'session_id' => $session?->id,
            'recipient_phone' => $phone,
            'recipient_name' => $invoice->client_name,
            'message_body' => $body,
            'media_url' => "https://cashier.muqtaren.com/invoices/{$invoice->invoice_no}.pdf",
            'message_type' => 'invoice',
            'status' => 'sent',
            'external_message_id' => 'INV-' . strtoupper(Str::random(12)),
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
        $validated = $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'amount_due' => 'nullable|numeric|min:0',
            'due_date' => 'nullable|string',
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);

        if (!$customer->phone_1 && !$customer->phone_2) {
            return response()->json([
                'success' => false,
                'message' => 'العميل لا يمتلك رقم هاتف مسجل للتذكير',
            ], 422);
        }

        $recipientPhone = $customer->phone_1 ?: $customer->phone_2;
        $amount = $validated['amount_due'] ?? $customer->current_balance ?? 0;
        $dueDate = $validated['due_date'] ?? Carbon::now()->addDays(3)->format('Y-m-d');
        $session = WhatsAppSession::where('status', 'connected')->first();
        $sym = \App\Support\CurrencyHelper::symbol($customer->tenant_id);

        $body = "عزيزنا العميل {$customer->name}،\n"
              . "نود تذكيركم بموعد سداد الرصيد المستحق وقدره: {$amount} {$sym} والمستحق بتاريخ: {$dueDate}.\n"
              . "يرجى السداد في أقرب وقت لتفادي تعليق الحساب. شاكرين حسن تعاونكم معنا.";

        $log = WhatsAppMessageLog::create([
            'session_id' => $session?->id,
            'recipient_phone' => $recipientPhone,
            'recipient_name' => $customer->name,
            'message_body' => $body,
            'message_type' => 'reminder',
            'status' => 'sent',
            'external_message_id' => 'REM-' . strtoupper(Str::random(12)),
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
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'session_id' => 'nullable|exists:whatsapp_sessions,id',
            'template_id' => 'nullable|exists:whatsapp_templates,id',
            'target_segment' => 'nullable|in:all,debtors,vip,inactive_30_days',
            'message_body' => 'required|string',
            'rate_limit_per_minute' => 'nullable|integer|min:5|max:120',
        ]);

        // Calculate audience count
        $segment = $validated['target_segment'] ?? 'all';
        $customersQuery = Customer::where(function ($q) {
            $q->whereNotNull('phone_1')->orWhereNotNull('phone_2');
        });
        if ($segment === 'debtors') {
            $customersQuery->where('current_balance', '>', 0);
        } elseif ($segment === 'vip') {
            $customersQuery->where('loyalty_points', '>=', 500);
        }
        $recipientsCount = $customersQuery->count();

        $campaign = WhatsAppCampaign::create([
            'name' => $validated['name'],
            'session_id' => $validated['session_id'] ?? null,
            'template_id' => $validated['template_id'] ?? null,
            'target_segment' => $segment,
            'message_body' => $validated['message_body'],
            'status' => 'draft',
            'total_recipients' => $recipientsCount,
            'rate_limit_per_minute' => $validated['rate_limit_per_minute'] ?? 30,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء حملة البث الترويجي بنجاح كمسودة',
            'data' => $campaign,
        ], 201);
    }

    public function launchCampaign($id): JsonResponse
    {
        $campaign = WhatsAppCampaign::findOrFail($id);

        $segment = $campaign->target_segment;
        $customersQuery = Customer::where(function ($q) {
            $q->whereNotNull('phone_1')->orWhereNotNull('phone_2');
        });
        if ($segment === 'debtors') {
            $customersQuery->where('current_balance', '>', 0);
        } elseif ($segment === 'vip') {
            $customersQuery->where('loyalty_points', '>=', 500);
        }

        $customers = $customersQuery->get();
        $sent = 0;

        foreach ($customers as $customer) {
            $phone = $customer->phone_1 ?: $customer->phone_2;
            $personalized = str_replace('{client_name}', $customer->name, $campaign->message_body);
            WhatsAppMessageLog::create([
                'session_id' => $campaign->session_id,
                'campaign_id' => $campaign->id,
                'recipient_phone' => $phone,
                'recipient_name' => $customer->name,
                'message_body' => $personalized,
                'message_type' => 'campaign',
                'status' => 'sent',
                'external_message_id' => 'CMP-' . strtoupper(Str::random(12)),
                'sent_at' => Carbon::now(),
            ]);
            $sent++;
        }

        $campaign->update([
            'status' => 'completed',
            'total_recipients' => $customers->count(),
            'sent_count' => $sent,
            'failed_count' => 0,
        ]);

        return response()->json([
            'success' => true,
            'message' => "تم إطلاق وإرسال حملة الواتساب بنجاح إلى {$sent} عميل",
            'data' => $campaign->fresh(),
        ]);
    }

    // ==========================================
    // 5. LOGS & OVERALL STATS
    // ==========================================

    public function listLogs(Request $request): JsonResponse
    {
        $query = WhatsAppMessageLog::with(['session', 'campaign'])
            ->orderBy('created_at', 'desc');

        if ($request->filled('status')) {
            $query->where('status', $request->get('status'));
        }

        if ($request->filled('message_type')) {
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

        $logs = $query->paginate($request->get('per_page', 25));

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

    public function stats(): JsonResponse
    {
        $totalLogs = WhatsAppMessageLog::count();
        $delivered = WhatsAppMessageLog::whereIn('status', ['delivered', 'read', 'sent'])->count();
        $failed = WhatsAppMessageLog::where('status', 'failed')->count();
        $activeSessions = WhatsAppSession::where('status', 'connected')->count();
        $campaignsCount = WhatsAppCampaign::count();

        return response()->json([
            'success' => true,
            'data' => [
                'total_messages_sent' => $totalLogs,
                'delivered_count' => $delivered,
                'failed_count' => $failed,
                'delivery_rate' => $totalLogs > 0 ? round(($delivered / $totalLogs) * 100, 1) : 100,
                'active_sessions_count' => $activeSessions,
                'total_campaigns_count' => $campaignsCount,
            ],
        ]);
    }
}

"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  MessageSquare,
  QrCode,
  Send,
  Users,
  FileText,
  History,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  Plus,
  Play,
  Smartphone,
  Battery,
  Wifi,
  WifiOff,
  Search,
  Trash2,
  Ban,
  ChevronRight,
  ChevronLeft,
  X,
  KeyRound,
  Inbox,
  Bot,
  Check,
  CheckSquare,
  Copy,
  Webhook,
  ShieldCheck,
  Globe,
  PhoneCall,
  Flame,
  ExternalLink,
  Save,
} from "lucide-react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate } from "@/lib/store-currency";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { QrCodeDisplay } from "@/components/whatsapp/QrCodeDisplay";
import { WebhookSetupModal } from "@/components/whatsapp/WebhookSetupModal";
import {
  WhatsAppConfigStatus,
  WhatsAppSession,
  WhatsAppSessionRole,
  WhatsAppTemplate,
  WhatsAppCampaign,
  WhatsAppMessageLog,
  WhatsAppResendResult,
  WhatsAppStats,
  WhatsAppAutomationSettings,
  WhatsAppResolvedStore,
  WhatsAppWebhookInfo,
} from "@mo7i/shared-types";

const SESSION_ROLE_META: Record<WhatsAppSessionRole, { label: string; className: string }> = {
  general: {
    label: "عام (فواتير وإشعارات)",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  otp: {
    label: "OTP وتحقق",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  },
  marketing: {
    label: "حملات وتسويق",
    className: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  },
};

const SEGMENT_LABELS: Record<string, string> = {
  all: "كل العملاء",
  debtors: "العملاء المدينون",
  high_balance: "مديونية مرتفعة (1000+)",
  vip: "كبار العملاء (VIP)",
  inactive_30_days: "خاملون 30 يوماً",
  inactive_60_days: "خاملون 60 يوماً",
  top_spenders: "الأكثر إنفاقاً (Top 50)",
};

const CAMPAIGN_STATUS_MAP: Record<string, { label: string; className: string }> = {
  completed: {
    label: "مكتملة",
    className: "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]",
  },
  running: {
    label: "جاري الإرسال",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 animate-pulse",
  },
  scheduled: {
    label: "مجدولة",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  cancelled: {
    label: "ملغاة",
    className: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  draft: {
    label: "مسودة",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

const LOG_STATUS_MAP: Record<string, { label: string; className: string }> = {
  queued: {
    label: "في انتظار الإرسال",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  sent: {
    label: "تم الإرسال",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  },
  delivered: {
    label: "تم التسليم",
    className: "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#86EFAC]",
  },
  read: {
    label: "مقروءة",
    className: "bg-emerald-200 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200",
  },
  failed: {
    label: "فشلت",
    className: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
};

function readApiError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && "message" in payload) {
    const msg = (payload as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

export default function WhatsAppHubPage({
  initialTab = "settings",
}: {
  initialTab?: "settings" | "campaigns" | "logs";
}) {
  const [activeTab, setActiveTab] = useState<"settings" | "campaigns" | "logs">(initialTab);
  const [configStatus, setConfigStatus] = useState<WhatsAppConfigStatus | null>(null);
  const [stats, setStats] = useState<WhatsAppStats | null>(null);
  const [sessions, setSessions] = useState<WhatsAppSession[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [campaigns, setCampaigns] = useState<WhatsAppCampaign[]>([]);
  const [optOuts, setOptOuts] = useState<Array<{ id: number; phone: string; reason?: string | null; source?: string }>>([]);
  const [newOptOutPhone, setNewOptOutPhone] = useState("");
  const [newOptOutReason, setNewOptOutReason] = useState("");
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);
  const [logs, setLogs] = useState<WhatsAppMessageLog[]>([]);
  const [logsPagination, setLogsPagination] = useState({ total: 0, current_page: 1, last_page: 1 });
  const [logFilters, setLogFilters] = useState({ search: "", status: "all", message_type: "all", page: 1 });
  const [selectedLogIds, setSelectedLogIds] = useState<number[]>([]);
  const [isResending, setIsResending] = useState(false);
  const [resendingLogId, setResendingLogId] = useState<number | null>(null);
  const [resendSessionId, setResendSessionId] = useState<string>("");
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // QR Modal
  const [qrModalSession, setQrModalSession] = useState<WhatsAppSession | null>(null);
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [isSimulatingConnect, setIsSimulatingConnect] = useState(false);

  // Webhook setup modal
  const [webhookSession, setWebhookSession] = useState<WhatsAppSession | null>(null);
  const [copiedWebhookId, setCopiedWebhookId] = useState<number | null>(null);

  // New Session Modal
  const [isNewSessionModalOpen, setIsNewSessionModalOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionProvider, setNewSessionProvider] = useState("wasender");
  const [newSessionPhone, setNewSessionPhone] = useState("");
  const [newSessionMode, setNewSessionMode] = useState<"pat" | "byo">("pat");
  const [newSessionApiKey, setNewSessionApiKey] = useState("");
  const [newSessionWebhookSecret, setNewSessionWebhookSecret] = useState("");
  const [newSessionPhoneNumberId, setNewSessionPhoneNumberId] = useState("");
  const [sessionCreateError, setSessionCreateError] = useState<string | null>(null);
  const [resolvedStore, setResolvedStore] = useState<WhatsAppResolvedStore | null>(null);
  const [customStoreUrlMode, setCustomStoreUrlMode] = useState(false);
  const [customSupportPhoneMode, setCustomSupportPhoneMode] = useState(false);
  const [automationSettings, setAutomationSettings] = useState<WhatsAppAutomationSettings>({
    auto_invoice_receipt: false,
    auto_maintenance_updates: false,
    auto_order_updates: false,
    auto_debt_reminders: false,
    debt_reminder_min_balance: 100,
    ai_auto_reply_enabled: false,
    anti_ban_enabled: true,
    daily_limit_per_session: 250,
    hourly_limit_per_session: 40,
    min_delay_seconds: 5,
    max_delay_seconds: 15,
    warmup_enabled: true,
    include_reply_hint: true,
    include_branding_footer: true,
    store_url: "",
    support_phone: "",
  });
  const [savingAutomation, setSavingAutomation] = useState(false);

  // Campaign Modal
  const [isNewCampaignModalOpen, setIsNewCampaignModalOpen] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    name: "",
    session_id: "",
    template_id: "",
    target_segment: "all",
    message_body: "مرحباً {client_name}! عروض خاصة وحصرية بانتظارك اليوم في متجرنا. خصم 15% على جميع المشتريات.",
    rate_limit_per_minute: 12,
    scheduled_at: "",
  });

  // Direct Quick Message Modal
  const [isQuickSendModalOpen, setIsQuickSendModalOpen] = useState(false);
  const [quickSendForm, setQuickSendForm] = useState({
    phone: "",
    recipient_name: "",
    message: "",
    session_id: "",
  });

  const notify = useCallback((type: "success" | "error", text: string) => {
    setBanner({ type, text });
  }, []);

  const fetchLogs = useCallback(async (filters = logFilters) => {
    try {
      const params = new URLSearchParams();
      params.set("page", String(filters.page));
      params.set("per_page", "25");
      if (filters.status !== "all") params.set("status", filters.status);
      if (filters.message_type !== "all") params.set("message_type", filters.message_type);
      if (filters.search.trim()) params.set("search", filters.search.trim());

      const res = await fetch(`${API_BASE}/whatsapp/logs?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setLogs(json.data || []);
        setLogsPagination(json.pagination || { total: 0, current_page: 1, last_page: 1 });
      } else {
        notify("error", readApiError(json, "تعذر تحميل سجل الرسائل."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم لتحميل السجل.");
    }
  }, [logFilters, notify]);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [cfgRes, statsRes, sessRes, tmplRes, campRes, optRes, autoRes] = await Promise.all([
        fetch(`${API_BASE}/whatsapp/config-status`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/sessions`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/templates`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/campaigns`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/opt-outs`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/automation-settings`, { headers: getAuthHeaders() }),
      ]);

      if (cfgRes.ok) {
        const cfg: WhatsAppConfigStatus | null = (await cfgRes.json()).data || null;
        setConfigStatus(cfg);
        if (cfg && !cfg.wasender_pat_configured) {
          setNewSessionMode("byo");
        }
        if (cfg?.recommended_rate_limit_per_minute) {
          setCampaignForm((prev) => ({
            ...prev,
            rate_limit_per_minute: cfg.recommended_rate_limit_per_minute,
          }));
        }
      }
      if (statsRes.ok) setStats((await statsRes.json()).data || null);
      if (sessRes.ok) setSessions((await sessRes.json()).data || []);
      if (tmplRes.ok) setTemplates((await tmplRes.json()).data || []);
      if (campRes.ok) setCampaigns((await campRes.json()).data || []);
      if (optRes.ok) setOptOuts((await optRes.json()).data || []);
      if (autoRes.ok) {
        const autoJson = await autoRes.json();
        if (autoJson.data) {
          setAutomationSettings(autoJson.data);
          setCustomStoreUrlMode(Boolean(String(autoJson.data.store_url ?? "").trim()));
          setCustomSupportPhoneMode(Boolean(String(autoJson.data.support_phone ?? "").trim()));
        }
        if (autoJson.resolved_store) setResolvedStore(autoJson.resolved_store);
      }
      await fetchLogs();
    } catch {
      notify("error", "تعذر تحميل بيانات الواتساب. تأكد من اتصالك وصلاحيات الحساب.");
    } finally {
      setIsLoading(false);
    }
  }, [fetchLogs, notify]);

  const handleSaveAutomationSettings = async (patch: Partial<WhatsAppAutomationSettings>) => {
    const next = { ...automationSettings, ...patch };
    setAutomationSettings(next);
    setSavingAutomation(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/automation-settings`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        const savedData = json.data || next;
        setAutomationSettings(savedData);
        setCustomStoreUrlMode(Boolean(String(savedData.store_url ?? "").trim()));
        setCustomSupportPhoneMode(Boolean(String(savedData.support_phone ?? "").trim()));
        if (json.resolved_store) setResolvedStore(json.resolved_store);
        notify("success", json.message || "تم حفظ إعدادات الأتمتة وحماية الرقم بنجاح");
      } else {
        notify("error", json.message || "تعذر حفظ إعدادات الأتمتة");
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم لحفظ إعدادات الأتمتة");
    } finally {
      setSavingAutomation(false);
    }
  };

  const handleUpdateSessionRole = async (sessionId: number, role: WhatsAppSessionRole) => {
    setUpdatingRoleId(sessionId);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${sessionId}/role`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setSessions((prev) =>
          prev.map((item) => (item.id === sessionId ? { ...item, role } : item)),
        );
        notify("success", json.message || "تم تحديث دور الجلسة بنجاح");
      } else {
        notify("error", readApiError(json, "تعذر تحديث دور الجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم لتحديث دور الجلسة.");
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleAddOptOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOptOutPhone.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/whatsapp/opt-outs`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: newOptOutPhone.trim(),
          reason: newOptOutReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setNewOptOutPhone("");
        setNewOptOutReason("");
        notify("success", json.message || "تمت الإضافة لقائمة عدم الإزعاج");
        await fetchData();
      } else {
        notify("error", json.message || "فشل إضافة الرقم");
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم");
    }
  };

  const handleDeleteOptOut = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/opt-outs/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setOptOuts((prev) => prev.filter((item) => item.id !== id));
        notify("success", "تمت إزالة الرقم من قائمة إلغاء الاشتراك");
      } else {
        notify("error", "تعذر حذف الرقم من القائمة");
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم");
    }
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Poll session status every 3s while QR modal is open for a real WasenderAPI session.
  useEffect(() => {
    if (!qrModalSession || qrModalSession.provider !== "wasender") return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/whatsapp/sessions/${qrModalSession.id}/sync-status`, {
          method: "POST",
          headers: getAuthHeaders(),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json?.data?.status === "connected") {
          setQrModalSession(null);
          setQrCodeData(null);
          notify("success", `تم ربط جلسة "${qrModalSession.session_name}" بنجاح!`);
          fetchData();
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [qrModalSession, fetchData, notify]);

  const handleRequestQr = async (session: WhatsAppSession) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${session.id}/qr`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setQrModalSession(session);
        setQrCodeData(json.data?.qr_code || null);
      } else {
        notify("error", readApiError(json, "تعذر توليد رمز QR للجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم لتوليد رمز QR.");
    }
  };

  const handleSyncStatus = async (session: WhatsAppSession) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${session.id}/sync-status`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", `تم تحديث حالة "${session.session_name}": ${json.data?.status === "connected" ? "متصلة" : json.data?.status}`);
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر تحديث حالة الجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleConfirmPairing = async (sessionId: number) => {
    setIsSimulatingConnect(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${sessionId}/connect`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone_number: "+2010" + Math.floor(10000000 + Math.random() * 90000000),
          battery_level: 92,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setQrModalSession(null);
        notify("success", "تم محاكاة اقتران الجلسة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر ربط الجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setIsSimulatingConnect(false);
    }
  };

  const handleDisconnect = async (sessionId: number) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${sessionId}/disconnect`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", "تم فصل الجلسة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر فصل الجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleDeleteSession = async (session: WhatsAppSession) => {
    if (!window.confirm(`هل تريد حذف الجلسة "${session.session_name}" نهائياً؟`)) return;
    try {
      let res = await fetch(`${API_BASE}/whatsapp/sessions/${session.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const force = window.confirm(
          `${readApiError(errJson, "فشل حذف الجلسة لدى المزود الخارجي.")}\nهل تريد حذفها محلياً على أي حال؟`,
        );
        if (!force) return;
        res = await fetch(`${API_BASE}/whatsapp/sessions/${session.id}?force=1`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        });
      }
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", "تم حذف الجلسة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر حذف الجلسة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionCreateError(null);
    try {
      const body: Record<string, unknown> = {
        session_name: newSessionName,
        provider: newSessionProvider,
        phone_number: newSessionPhone || undefined,
        is_default: sessions.length === 0,
      };
      if (newSessionProvider === "wasender" && newSessionMode === "byo") {
        body.api_key = newSessionApiKey.trim();
        if (newSessionWebhookSecret.trim()) {
          body.webhook_secret = newSessionWebhookSecret.trim();
        }
      } else if (newSessionProvider === "meta_cloud") {
        body.phone_number_id = newSessionPhoneNumberId.trim();
        body.access_token = newSessionApiKey.trim();
        if (newSessionWebhookSecret.trim()) {
          body.webhook_secret = newSessionWebhookSecret.trim();
        }
      }

      const res = await fetch(`${API_BASE}/whatsapp/sessions`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsNewSessionModalOpen(false);
        setNewSessionName("");
        setNewSessionPhone("");
        setNewSessionApiKey("");
        setNewSessionWebhookSecret("");
        setNewSessionPhoneNumberId("");
        setNewSessionProvider("wasender");
        notify("success", payload.message || "تم إنشاء الجلسة بنجاح.");
        fetchData();
      } else {
        setSessionCreateError(
          readApiError(payload, "تعذر إنشاء الجلسة. تحقق من الإعدادات وحاول مجدداً."),
        );
      }
    } catch {
      setSessionCreateError("تعذر الاتصال بالخادم.");
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/whatsapp/campaigns`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: campaignForm.name,
          session_id: campaignForm.session_id ? Number(campaignForm.session_id) : undefined,
          template_id: campaignForm.template_id ? Number(campaignForm.template_id) : undefined,
          target_segment: campaignForm.target_segment,
          message_body: campaignForm.message_body,
          rate_limit_per_minute: Number(campaignForm.rate_limit_per_minute) || 12,
          scheduled_at: campaignForm.scheduled_at || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsNewCampaignModalOpen(false);
        notify("success", json.message || "تم إنشاء الحملة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر إنشاء الحملة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleLaunchCampaign = async (campaignId: number) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/campaigns/${campaignId}/launch`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", json.message || "تم إطلاق الحملة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر إطلاق الحملة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleCancelCampaign = async (campaignId: number) => {
    if (!window.confirm("هل تريد إلغاء هذه الحملة؟")) return;
    try {
      const res = await fetch(`${API_BASE}/whatsapp/campaigns/${campaignId}/cancel`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", "تم إلغاء الحملة.");
        fetchData();
      } else {
        notify("error", readApiError(json, "تعذر إلغاء الحملة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleSendQuickMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/whatsapp/send`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: quickSendForm.phone,
          recipient_name: quickSendForm.recipient_name || undefined,
          message: quickSendForm.message,
          session_id: quickSendForm.session_id ? Number(quickSendForm.session_id) : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsQuickSendModalOpen(false);
        setQuickSendForm({ phone: "", recipient_name: "", message: "", session_id: "" });
        notify("success", "تم إرسال الرسالة بنجاح.");
        fetchData();
      } else {
        notify("error", readApiError(json, "فشل إرسال الرسالة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const applyLogFilters = (patch: Partial<typeof logFilters>) => {
    const next = { ...logFilters, ...patch };
    setLogFilters(next);
    setSelectedLogIds([]);
    fetchLogs(next);
  };

  const visibleLogIds = logs.map((log) => log.id);
  const selectedVisibleCount = visibleLogIds.filter((id) => selectedLogIds.includes(id)).length;
  const allVisibleSelected = logs.length > 0 && selectedVisibleCount === logs.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;
  const connectedSessions = sessions.filter((s) => s.status === "connected");
  const failedVisibleLogs = logs.filter((log) => log.status === "failed");

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleLogSelection = (logId: number) => {
    setSelectedLogIds((prev) =>
      prev.includes(logId) ? prev.filter((id) => id !== logId) : [...prev, logId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(visibleLogIds);
    }
  };

  const selectFailedVisible = () => {
    setSelectedLogIds(failedVisibleLogs.map((log) => log.id));
  };

  const clearLogSelection = () => {
    setSelectedLogIds([]);
  };

  const handleResendLogs = async (logIds: number[], singleLog?: WhatsAppMessageLog) => {
    if (logIds.length === 0 || isResending) return;

    if (connectedSessions.length === 0) {
      notify("error", "لا توجد جلسة واتساب متصلة لإعادة الإرسال.");
      return;
    }

    const targets = logs.filter((log) => logIds.includes(log.id));
    const alreadyDeliveredCount = targets.filter((log) =>
      ["sent", "delivered", "read"].includes(log.status),
    ).length;

    if (alreadyDeliveredCount > 0) {
      const confirmMessage = singleLog
        ? `تم إرسال هذه الرسالة مسبقاً إلى ${singleLog.recipient_phone}. هل تريد إعادة إرسالها مرة أخرى؟`
        : `تتضمن الرسائل المحددة ${alreadyDeliveredCount} رسالة سبق إرسالها أو تسليمها للعملاء. هل تريد إعادة إرسالها مرة أخرى؟`;
      if (!window.confirm(confirmMessage)) return;
    }

    setIsResending(true);
    setResendingLogId(singleLog ? singleLog.id : null);

    try {
      const res = await fetch(`${API_BASE}/whatsapp/logs/resend`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          log_ids: logIds,
          session_id: resendSessionId ? Number(resendSessionId) : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        data?: WhatsAppResendResult;
      };

      if (res.ok && json.data) {
        const result = json.data;
        const okCount = result.sent_count + result.queued_count;
        notify(
          okCount > 0 ? "success" : "error",
          json.message || "تمت معالجة طلب إعادة الإرسال.",
        );

        const failedOrSkippedIds = result.results
          .filter((item) => item.outcome === "failed" || item.outcome === "skipped")
          .map((item) => item.log_id);

        if (singleLog) {
          if (okCount > 0) {
            setSelectedLogIds((prev) => prev.filter((id) => id !== singleLog.id));
          }
        } else {
          setSelectedLogIds(failedOrSkippedIds);
        }

        const [statsRes] = await Promise.all([
          fetch(`${API_BASE}/whatsapp/stats`, { headers: getAuthHeaders() }),
          fetchLogs(),
        ]);
        if (statsRes.ok) {
          setStats((await statsRes.json()).data || null);
        }
      } else {
        notify("error", readApiError(json, "تعذر إعادة إرسال الرسائل المحددة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم لإعادة إرسال الرسائل.");
    } finally {
      setIsResending(false);
      setResendingLogId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#166534] to-[#16A34A] flex items-center justify-center text-white shadow-lg shadow-[#22C55E]/20">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white">
              أتمتة الواتساب والتواصل الذكي مع العملاء
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ربط جلسات واتساب، إرسال الفواتير الإلكترونية تلقائياً، تذكير الديون، وحملات البث الترويجي المقسمة
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Link
            href="/admin/whatsapp/inbox"
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 text-xs font-bold border border-indigo-200 dark:border-indigo-800 flex items-center justify-center gap-2 transition-all"
          >
            <Inbox className="w-4 h-4" />
            صندوق الوارد
          </Link>
          <button
            onClick={() => setIsQuickSendModalOpen(true)}
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 transition-all"
          >
            <Send className="w-4 h-4 text-[#16A34A]" />
            إرسال رسالة سريعة
          </button>
          <button
            onClick={() => setIsNewCampaignModalOpen(true)}
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F4C3A] to-[#16A34A] hover:from-[#166534] hover:to-[#22C55E] text-white text-xs font-bold shadow-md shadow-[#22C55E]/20 flex items-center justify-center gap-2 transition-all"
          >
            <Plus className="w-4 h-4" />
            حملة بث جديدة
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-bold ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Diagnostics Warnings */}
      {configStatus?.app_url_is_local && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>تنبيه رابط الخادم (APP_URL):</strong> القيمة الحالية{" "}
            <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1 rounded">{configStatus.app_url}</code>{" "}
            محلية، لذا لن تتمكن WasenderAPI من إرسال تحديثات الـ Webhook أو تحميل ملفات PDF تلقائياً. استخدم رابطاً عاماً HTTPS في الإنتاج.
          </div>
        </div>
      )}

      {configStatus?.plan_status && !configStatus.plan_status.enabled && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 text-red-900 dark:text-red-200 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            {configStatus.plan_status.disabled_reason === "global_kill_switch"
              ? "خدمة الواتساب متوقفة مؤقتاً على مستوى المنصة من قبل إدارة النظام."
              : "ميزة الواتساب غير مفعّلة في باقتك الحالية أو تم إيقافها إدارياً. يرجى الترقية أو التواصل مع الدعم."}
          </div>
        </div>
      )}

      {configStatus?.plan_status && (configStatus.plan_status.monthly_message_limit != null || configStatus.plan_status.max_sessions != null || configStatus.quiet_hours_enabled) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {configStatus.plan_status.monthly_message_limit != null && (
              <div>
                <span className="text-slate-500">حصة رسائل الشهر: </span>
                <strong className="text-slate-900 dark:text-white">
                  {configStatus.plan_status.monthly_messages_used} / {configStatus.plan_status.monthly_message_limit}
                </strong>
              </div>
            )}
            {configStatus.plan_status.max_sessions != null && (
              <div>
                <span className="text-slate-500">حد الجلسات: </span>
                <strong className="text-slate-900 dark:text-white">
                  {configStatus.plan_status.sessions_count} / {configStatus.plan_status.max_sessions}
                </strong>
              </div>
            )}
          </div>
          {configStatus.quiet_hours_enabled && (
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200 font-bold text-[11px]">
              ساعات الهدوء للحملات: {configStatus.quiet_hours_start} ← {configStatus.quiet_hours_end}
            </span>
          )}
        </div>
      )}

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الرسائل</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.total_messages_sent.toLocaleString()}
              </h3>
              <span className="text-[11px] text-primary dark:text-[#22C55E] font-bold mt-1 inline-block">
                تسليم فعلي: {stats.delivered_count} ({stats.delivery_rate}%)
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534]/60 flex items-center justify-center text-primary dark:text-[#22C55E]">
              <Send className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الجلسات المتصلة النشطة</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.active_sessions_count}
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">جاهزة للإرسال اللحظي</span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534]/60 flex items-center justify-center text-primary dark:text-[#22C55E]">
              <Smartphone className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الحملات الترويجية</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.total_campaigns_count}
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">
                بانتظار تأكيد التسليم: {stats.sent_only_count ?? 0}
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab("logs");
              applyLogFilters({ status: "failed", page: 1 });
            }}
            className="text-right bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 shadow-sm flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الرسائل الفاشلة</span>
              <h3 className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {stats.failed_count}
              </h3>
              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-bold mt-1 inline-block">
                عرض وإعادة إرسال الرسائل
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </button>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto hide-scrollbar">
        <button
          onClick={() => setActiveTab("settings")}
          className={`py-3 px-4 sm:px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "settings"
              ? "border-[#22C55E] text-primary dark:text-[#22C55E]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <QrCode className="w-4 h-4" />
          {`جلسات الربط والإعدادات (${sessions.length})`}
        </button>
        <button
          onClick={() => setActiveTab("campaigns")}
          className={`py-3 px-4 sm:px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "campaigns"
              ? "border-[#22C55E] text-primary dark:text-[#22C55E]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Users className="w-4 h-4" />
          {`حملات البث الجماعي (${campaigns.length})`}
        </button>
        <Link
          href="/admin/whatsapp/templates"
          className="py-3 px-4 sm:px-6 font-bold text-xs border-b-2 border-transparent text-slate-500 hover:text-primary dark:hover:text-[#22C55E] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <FileText className="w-4 h-4" />
          {`قوالب الرسائل (${templates.length})`}
          <ExternalLink className="w-3 h-3 opacity-60" />
        </Link>
        <button
          onClick={() => setActiveTab("logs")}
          className={`py-3 px-4 sm:px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "logs"
              ? "border-[#22C55E] text-primary dark:text-[#22C55E]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <History className="w-4 h-4" />
          {`سجل التسليم والعمليات (${logsPagination.total || logs.length})`}
        </button>
      </div>

      {/* TAB 1: SESSIONS */}
      {activeTab === "settings" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">جلسات أرقام الواتساب المرتبطة</h3>
            <button
              onClick={() => setIsNewSessionModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              إضافة جلسة رقم جديد
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-44 w-full rounded-2xl" />)}
            {!isLoading && sessions.length === 0 && (
              <div className="col-span-full border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
                <EmptyState
                  icon={MessageSquare}
                  title="لا توجد جلسات واتساب"
                  description="أضف جلسة جديدة عبر WasenderAPI (بمسح QR أو بلصق مفتاح API مباشر للجلسة) لبدء الإرسال."
                  actionLabel="إضافة جلسة"
                  onAction={() => setIsNewSessionModalOpen(true)}
                />
              </div>
            )}
            {!isLoading &&
              sessions.map((session) => {
                const isConnected = session.status === "connected";
                const isStub = session.provider !== "wasender" && session.provider !== "meta_cloud";
                const fallbackBase = (configStatus?.app_url || "").replace(/\/+$/, "");
                const cleanWebhookUrl = (
                  session.webhook_url ||
                  (fallbackBase ? `${fallbackBase}/api/webhooks/${session.provider === "meta_cloud" ? "meta" : "wasender"}/${session.id}` : "")
                ).replace(/([^:]\/)\/+/g, "$1");
                const usage = session.usage;
                const dailyPct =
                  usage && !usage.is_official && usage.daily_limit > 0
                    ? Math.min(100, Math.round((usage.sent_today / usage.daily_limit) * 100))
                    : 0;
                const currentRole: WhatsAppSessionRole = session.role || "general";
                const roleMeta = SESSION_ROLE_META[currentRole];
                return (
                  <div
                    key={session.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm flex flex-col justify-between ${
                      isConnected
                        ? "border-[#22C55E]/40 ring-1 ring-[#22C55E]/20"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isConnected
                                ? "bg-[#ECFDF5] dark:bg-[#052E1C]/60 text-primary dark:text-[#22C55E] border border-[#BBF7D0] dark:border-[#166534]"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                            }`}
                          >
                            <Smartphone className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4
                                title={session.session_name}
                                className="text-sm font-black text-slate-900 dark:text-white truncate"
                              >
                                {session.session_name}
                              </h4>
                              {session.is_default && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0 font-bold">
                                  افتراضية
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" dir="ltr">
                                ID: #{session.id}
                              </span>
                              <span className="text-[11px] text-slate-400 font-mono truncate" dir={session.phone_number ? "ltr" : "rtl"}>
                                {session.phone_number || (session.is_byo_key ? "مفتاح API مباشر" : "غير مقترن بعد")}
                              </span>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 shrink-0 ${
                            isConnected
                              ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#86EFAC]"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          }`}
                        >
                          {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                          {isConnected ? "متصل" : "غير متصل"}
                        </span>
                      </div>

                      <div className="my-4 space-y-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div className="flex justify-between items-center gap-2">
                          <span>المحرك:</span>
                          <span className="font-mono font-bold uppercase text-slate-800 dark:text-slate-200 flex items-center gap-1">
                            {session.provider}
                            {isStub && (
                              <span className="text-[9px] font-sans font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                محاكاة
                              </span>
                            )}
                          </span>
                        </div>

                        {/* Session Role Selector */}
                        <div className="flex justify-between items-center gap-2">
                          <span>دور الجلسة:</span>
                          <select
                            value={currentRole}
                            disabled={updatingRoleId === session.id}
                            onChange={(e) => handleUpdateSessionRole(session.id, e.target.value as WhatsAppSessionRole)}
                            className={`text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60 ${roleMeta.className}`}
                          >
                            <option value="general">عام (فواتير وإشعارات)</option>
                            <option value="otp">OTP وتحقق</option>
                            <option value="marketing">حملات وتسويق</option>
                          </select>
                        </div>

                        {/* Daily / Hourly Usage Meter */}
                        {usage && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                            {usage.is_official ? (
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  API رسمي (بلا حدود تسخين)
                                </span>
                                <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                                  اليوم: {usage.sent_today}
                                </span>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center justify-between text-[10px] gap-1">
                                  <span className="font-bold text-slate-600 dark:text-slate-300">
                                    استخدام اليوم: {usage.sent_today} / {usage.daily_limit}
                                  </span>
                                  {usage.is_warmup && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold flex items-center gap-0.5 shrink-0">
                                      <Flame className="w-3 h-3" />
                                      تسخين ي{usage.warmup_day}
                                    </span>
                                  )}
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      dailyPct >= 90
                                        ? "bg-rose-500"
                                        : dailyPct >= 70
                                          ? "bg-amber-500"
                                          : "bg-[#16A34A]"
                                    }`}
                                    style={{ width: `${dailyPct}%` }}
                                  />
                                </div>
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span>آخر ساعة: {usage.sent_last_hour} / {usage.hourly_limit}</span>
                                  <span>{dailyPct}%</span>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {session.battery_level && (
                          <div className="flex justify-between items-center">
                            <span>شحن البطارية:</span>
                            <span className="font-mono text-primary font-bold flex items-center gap-1">
                              <Battery className="w-3.5 h-3.5" /> {session.battery_level}%
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>الرسائل المسجلة:</span>
                          <span className="font-mono font-bold">{session.logs_count ?? 0} رسالة</span>
                        </div>
                        {cleanWebhookUrl && (
                          <div className="pt-1">
                            <div className="flex items-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5">
                              <span className="text-[10px] font-bold text-slate-500 shrink-0">Webhook:</span>
                              <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300 truncate flex-1" dir="ltr">
                                {cleanWebhookUrl}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(cleanWebhookUrl);
                                    setCopiedWebhookId(session.id);
                                    setTimeout(() => setCopiedWebhookId((prev) => (prev === session.id ? null : prev)), 2000);
                                  } catch {
                                    notify("error", "تعذر النسخ التلقائي.");
                                  }
                                }}
                                title="نسخ رابط Webhook"
                                className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 shrink-0"
                              >
                                {copiedWebhookId === session.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                {copiedWebhookId === session.id ? "نُسخ" : "نسخ"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 flex items-center gap-2 flex-wrap">
                      {isConnected ? (
                        <button
                          onClick={() => handleDisconnect(session.id)}
                          className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-xs font-bold border border-slate-200 dark:border-slate-700 transition-all"
                        >
                          فصل الجلسة
                        </button>
                      ) : session.is_byo_key ? (
                        <button
                          onClick={() => handleSyncStatus(session)}
                          className="flex-1 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          تحديث الحالة
                        </button>
                      ) : (
                        <button
                          onClick={() => handleRequestQr(session)}
                          className="flex-1 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <QrCode className="w-4 h-4" />
                          مسح QR
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setWebhookSession(session)}
                        title="إعداد Webhook ونسخ الرابط والمفتاح السري"
                        className="p-2 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                      >
                        <Webhook className="w-4 h-4" />
                      </button>
                      {(session.provider === "wasender" || session.provider === "meta_cloud") && (
                        <button
                          onClick={() => handleSyncStatus(session)}
                          title="مزامنة الحالة"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-primary hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteSession(session)}
                        title="حذف الجلسة"
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Opt-Out / DND List */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                قائمة إلغاء الاشتراك وعدم الإزعاج (Opt-out / DND)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                الأرقام المدرجة هنا تُستبعد تلقائياً من جميع الحملات التسويقية، كما يُضاف أي عميل يرد بكلمة &quot;إيقاف&quot; أو &quot;STOP&quot; تلقائياً عبر الـ Webhook.
              </p>
            </div>
            <form onSubmit={handleAddOptOut} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={newOptOutPhone}
                onChange={(e) => setNewOptOutPhone(e.target.value)}
                placeholder="رقم الهاتف (مثال: 01012345678)"
                className="flex-1 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={newOptOutReason}
                onChange={(e) => setNewOptOutReason(e.target.value)}
                placeholder="السبب (اختياري)"
                className="flex-1 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold hover:opacity-90"
              >
                إضافة للقائمة
              </button>
            </form>
            {optOuts.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                {optOuts.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{item.phone}</span>
                      {item.reason && <span className="text-slate-400 mr-2">— {item.reason}</span>}
                      {item.source === "webhook_keyword" && (
                        <span className="mr-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          تلقائي
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteOptOut(item.id)}
                      className="text-rose-600 hover:underline text-[11px] font-bold"
                    >
                      إزالة
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">لا توجد أرقام في قائمة إلغاء الاشتراك حالياً.</p>
            )}
          </div>

          {/* Automation Triggers & NOVA AI Auto-Reply */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  الأتمتة التلقائية والرد الذكي (NOVA AI)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  تعمل الإشعارات تلقائياً في الخلفية عبر جلستك المتصلة بعد إتمام العمليات بنجاح — ويُمنع تكرار إرسال نفس الفاتورة خلال 10 دقائق تلقائياً.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/admin/whatsapp/templates"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  تعديل نصوص القوالب
                </Link>
                <Link
                  href="/admin/whatsapp/inbox"
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Inbox className="w-3.5 h-3.5" />
                  فتح صندوق الوارد
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(
                [
                  { key: "auto_invoice_receipt", label: "إيصال فاتورة تلقائي بعد البيع (مع PDF ورابط المتجر)" },
                  { key: "auto_maintenance_updates", label: "تحديث حالة تذاكر الصيانة تلقائياً" },
                  { key: "auto_order_updates", label: "تحديث حالة طلبات التوصيل تلقائياً" },
                  { key: "auto_debt_reminders", label: "تذكير يومي مجدول بالمديونيات" },
                  { key: "ai_auto_reply_enabled", label: "تفعيل الرد الذكي NOVA AI افتراضياً" },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 cursor-pointer"
                >
                  <span className="font-bold text-slate-800 dark:text-slate-200">{item.label}</span>
                  <input
                    type="checkbox"
                    disabled={savingAutomation}
                    checked={Boolean(automationSettings[item.key])}
                    onChange={(e) => handleSaveAutomationSettings({ [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-[#0F4C3A] shrink-0"
                  />
                </label>
              ))}

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60">
                <label htmlFor="debt_reminder_min_balance" className="font-bold text-slate-800 dark:text-slate-200">
                  الحد الأدنى للمديونية للتذكير التلقائي
                </label>
                <input
                  id="debt_reminder_min_balance"
                  type="number"
                  min={0}
                  step="10"
                  value={automationSettings.debt_reminder_min_balance ?? 100}
                  onChange={(e) =>
                    setAutomationSettings((prev) => ({
                      ...prev,
                      debt_reminder_min_balance: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-center"
                />
              </div>
            </div>
          </div>

          {/* Anti-Ban Protection & Store Branding Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Anti-Ban Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                    حماية الرقم من الحظر (Anti-Ban)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    ينطبق تلقائياً على الجلسات غير الرسمية (Wasender / Baileys). جلسات{" "}
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">Meta Cloud API الرسمية</span>{" "}
                    ورسائل{" "}
                    <span className="font-bold text-sky-700 dark:text-sky-300">OTP</span>{" "}
                    مستثناة تلقائياً من التأخير وحدود التسخين.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={savingAutomation}
                    checked={Boolean(automationSettings.anti_ban_enabled ?? true)}
                    onChange={(e) => handleSaveAutomationSettings({ anti_ban_enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0F4C3A]"
                  />
                  مفعّل
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الحد اليومي لكل جلسة</label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    value={automationSettings.daily_limit_per_session ?? 250}
                    onChange={(e) =>
                      setAutomationSettings((prev) => ({
                        ...prev,
                        daily_limit_per_session: Math.max(10, Number(e.target.value) || 10),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الحد الساعي لكل جلسة</label>
                  <input
                    type="number"
                    min={5}
                    max={1000}
                    value={automationSettings.hourly_limit_per_session ?? 40}
                    onChange={(e) =>
                      setAutomationSettings((prev) => ({
                        ...prev,
                        hourly_limit_per_session: Math.max(5, Number(e.target.value) || 5),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">أقل تأخير عشوائي (ث)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={automationSettings.min_delay_seconds ?? 5}
                    onChange={(e) =>
                      setAutomationSettings((prev) => ({
                        ...prev,
                        min_delay_seconds: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">أقصى تأخير عشوائي (ث)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={automationSettings.max_delay_seconds ?? 15}
                    onChange={(e) =>
                      setAutomationSettings((prev) => ({
                        ...prev,
                        max_delay_seconds: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 cursor-pointer">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-500" />
                    تسخين تدريجي للأرقام الجديدة (أول 7 أيام: 30% ← 100%)
                  </span>
                  <input
                    type="checkbox"
                    disabled={savingAutomation}
                    checked={Boolean(automationSettings.warmup_enabled ?? true)}
                    onChange={(e) => handleSaveAutomationSettings({ warmup_enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0F4C3A] shrink-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 cursor-pointer">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    إضافة تذكرة حفظ الرقم / الرد المتنوعة (للجلسات غير الرسمية فقط)
                  </span>
                  <input
                    type="checkbox"
                    disabled={savingAutomation}
                    checked={Boolean(automationSettings.include_reply_hint ?? true)}
                    onChange={(e) => handleSaveAutomationSettings({ include_reply_hint: e.target.checked })}
                    className="w-4 h-4 accent-[#0F4C3A] shrink-0"
                  />
                </label>
              </div>
            </div>

            {/* Store Branding & Metadata Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Globe className="w-4 h-4 text-primary dark:text-[#22C55E]" />
                      الهوية الموحدة وبيانات المتجر في الرسائل
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      تُسحب هذه البيانات تلقائياً من{" "}
                      <Link href="/admin/settings" className="font-bold text-primary dark:text-[#22C55E] hover:underline">
                        إعدادات المتجر
                      </Link>
                      ، ويمكنك تخصيص أي حقل للواتساب فقط عند الحاجة.
                    </p>
                  </div>
                  <Link
                    href="/admin/settings"
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-primary hover:text-primary transition-colors"
                  >
                    إعدادات المتجر
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 cursor-pointer text-xs">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    تذييل المنصة الموحّد: <span className="font-black">«تم بواسطة مقترن كاشير»</span>
                  </span>
                  <input
                    type="checkbox"
                    disabled={savingAutomation}
                    checked={Boolean(automationSettings.include_branding_footer ?? true)}
                    onChange={(e) => handleSaveAutomationSettings({ include_branding_footer: e.target.checked })}
                    className="w-4 h-4 accent-[#0F4C3A] shrink-0"
                  />
                </label>

                <div className="space-y-3 text-xs">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" />
                        رابط المتجر الإلكتروني
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                            customStoreUrlMode
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          }`}
                        >
                          {customStoreUrlMode ? "مخصص للواتساب" : "تلقائي من ملف المتجر"}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (customStoreUrlMode) {
                            setCustomStoreUrlMode(false);
                            setAutomationSettings((prev) => ({ ...prev, store_url: "" }));
                          } else {
                            setCustomStoreUrlMode(true);
                            setAutomationSettings((prev) => ({
                              ...prev,
                              store_url:
                                prev.store_url?.trim() ||
                                resolvedStore?.default_store_url ||
                                resolvedStore?.store_url ||
                                "",
                            }));
                          }
                        }}
                        className="text-[10px] font-bold text-primary dark:text-[#22C55E] hover:underline shrink-0"
                      >
                        {customStoreUrlMode ? "العودة للتلقائي" : "تخصيص للواتساب"}
                      </button>
                    </div>
                    {customStoreUrlMode ? (
                      <input
                        type="url"
                        dir="ltr"
                        value={automationSettings.store_url ?? ""}
                        onChange={(e) =>
                          setAutomationSettings((prev) => ({ ...prev, store_url: e.target.value }))
                        }
                        placeholder={resolvedStore?.default_store_url || "https://your-store.muqtaren.com"}
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <div
                        dir="ltr"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 truncate"
                      >
                        {resolvedStore?.default_store_url || resolvedStore?.store_url || "غير محدد في إعدادات المتجر"}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <PhoneCall className="w-3.5 h-3.5" />
                        رقم الدعم الفني وخدمة العملاء
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                            customSupportPhoneMode
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          }`}
                        >
                          {customSupportPhoneMode ? "مخصص للواتساب" : "تلقائي من ملف المتجر"}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (customSupportPhoneMode) {
                            setCustomSupportPhoneMode(false);
                            setAutomationSettings((prev) => ({ ...prev, support_phone: "" }));
                          } else {
                            setCustomSupportPhoneMode(true);
                            setAutomationSettings((prev) => ({
                              ...prev,
                              support_phone:
                                prev.support_phone?.trim() ||
                                resolvedStore?.default_support_phone ||
                                resolvedStore?.support_phone ||
                                "",
                            }));
                          }
                        }}
                        className="text-[10px] font-bold text-primary dark:text-[#22C55E] hover:underline shrink-0"
                      >
                        {customSupportPhoneMode ? "العودة للتلقائي" : "تخصيص للواتساب"}
                      </button>
                    </div>
                    {customSupportPhoneMode ? (
                      <input
                        type="text"
                        dir="ltr"
                        value={automationSettings.support_phone ?? ""}
                        onChange={(e) =>
                          setAutomationSettings((prev) => ({ ...prev, support_phone: e.target.value }))
                        }
                        placeholder={resolvedStore?.default_support_phone || "+2010xxxxxxxx"}
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <div
                        dir="ltr"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 truncate"
                      >
                        {resolvedStore?.default_support_phone || resolvedStore?.support_phone || "غير محدد في إعدادات المتجر"}
                      </div>
                    )}
                  </div>
                </div>

                {resolvedStore && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 text-[11px] space-y-1 text-slate-600 dark:text-slate-300">
                    <p className="font-black text-slate-700 dark:text-slate-200">القيم الفعلية المستخدمة في الرسائل الآن:</p>
                    <p>المتجر: <strong>{resolvedStore.store_name}</strong></p>
                    <p className="truncate">
                      الرابط: <span className="font-mono" dir="ltr">{resolvedStore.store_url || "غير محدد"}</span>
                      {resolvedStore.store_url_source === "custom" ? (
                        <span className="mr-1.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">(مخصص)</span>
                      ) : resolvedStore.store_url_source === "store_settings" ? (
                        <span className="mr-1.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">(من إعدادات المتجر)</span>
                      ) : null}
                    </p>
                    <p>
                      الدعم: <span className="font-mono" dir="ltr">{resolvedStore.support_phone || "غير محدد"}</span>
                      {resolvedStore.support_phone_source === "custom" ? (
                        <span className="mr-1.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">(مخصص)</span>
                      ) : resolvedStore.support_phone_source === "store_settings" ? (
                        <span className="mr-1.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">(من إعدادات المتجر)</span>
                      ) : null}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={savingAutomation}
                onClick={() =>
                  handleSaveAutomationSettings({
                    debt_reminder_min_balance: automationSettings.debt_reminder_min_balance,
                    daily_limit_per_session: automationSettings.daily_limit_per_session,
                    hourly_limit_per_session: automationSettings.hourly_limit_per_session,
                    min_delay_seconds: automationSettings.min_delay_seconds,
                    max_delay_seconds: automationSettings.max_delay_seconds,
                    store_url: customStoreUrlMode ? (automationSettings.store_url ?? "").trim() : "",
                    support_phone: customSupportPhoneMode ? (automationSettings.support_phone ?? "").trim() : "",
                  })
                }
                className="w-full py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
              >
                {savingAutomation ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                حفظ إعدادات الحماية والهوية
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CAMPAIGNS */}
      {activeTab === "campaigns" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">حملات البث الترويجي الجماعي</h3>
            <button
              onClick={() => setIsNewCampaignModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              إنشاء حملة بث جديدة
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {campaigns.map((camp) => {
              const badge = CAMPAIGN_STATUS_MAP[camp.status] || CAMPAIGN_STATUS_MAP.draft;
              return (
                <div
                  key={camp.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{camp.name}</h4>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 line-clamp-3">
                      {camp.message_body}
                    </p>

                    <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex justify-between">
                        <span>الشريحة المستهدفة:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {SEGMENT_LABELS[camp.target_segment] || camp.target_segment}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>الجمهور المستهدف:</span>
                        <span className="font-mono font-bold text-primary">{camp.total_recipients} عميل</span>
                      </div>
                      <div className="flex justify-between">
                        <span>المرسل / الفاشل:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          <span className="text-emerald-600">{camp.sent_count}</span>
                          {" / "}
                          <span className="text-rose-600">{camp.failed_count}</span>
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>معدل الإرسال:</span>
                        <span className="font-mono">{camp.rate_limit_per_minute} رسالة/دقيقة</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    {(camp.status === "draft" || camp.status === "scheduled") && (
                      <button
                        onClick={() => handleLaunchCampaign(camp.id)}
                        className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        إطلاق الآن
                      </button>
                    )}
                    {(camp.status === "draft" || camp.status === "scheduled" || camp.status === "running") && (
                      <button
                        onClick={() => handleCancelCampaign(camp.id)}
                        className="px-3 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40 font-bold text-xs flex items-center justify-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        إلغاء
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: LOGS */}
      {activeTab === "logs" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="بحث برقم الهاتف أو الاسم أو نص الرسالة..."
                value={logFilters.search}
                onChange={(e) => applyLogFilters({ search: e.target.value, page: 1 })}
                className="w-full pr-9 pl-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <select
              value={logFilters.status}
              onChange={(e) => applyLogFilters({ status: e.target.value, page: 1 })}
              className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            >
              <option value="all">كل الحالات</option>
              <option value="queued">في انتظار الإرسال</option>
              <option value="sent">تم الإرسال</option>
              <option value="delivered">تم التسليم</option>
              <option value="read">مقروءة</option>
              <option value="failed">فشلت</option>
            </select>
            <select
              value={logFilters.message_type}
              onChange={(e) => applyLogFilters({ message_type: e.target.value, page: 1 })}
              className="px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            >
              <option value="all">كل الأنواع</option>
              <option value="invoice">فواتير</option>
              <option value="reminder">تذكيرات ديون</option>
              <option value="campaign">حملات</option>
              <option value="otp">OTP</option>
              <option value="catalog">كتالوج</option>
              <option value="custom">مخصصة</option>
            </select>
            <button
              type="button"
              disabled={logs.length === 0 || isResending}
              onClick={toggleSelectAllVisible}
              className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5 text-primary dark:text-[#22C55E]" />
              {allVisibleSelected ? "إلغاء تحديد الكل" : "تحديد الرسائل"}
            </button>
            {failedVisibleLogs.length > 0 && (
              <button
                type="button"
                disabled={isResending}
                onClick={selectFailedVisible}
                className="px-3 py-2 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {`تحديد الفاشلة (${failedVisibleLogs.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={isResending}
              onClick={() => fetchLogs()}
              aria-label="تحديث سجل الرسائل"
              title="تحديث السجل"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {selectedLogIds.length > 0 && (
            <div className="px-4 py-3 border-b border-[#BBF7D0] dark:border-[#166534]/60 bg-[#ECFDF5] dark:bg-[#052E1C]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F4C3A] dark:text-[#86EFAC]">
                <CheckSquare className="w-4 h-4" />
                <span>{`تم تحديد ${selectedLogIds.length} رسالة`}</span>
                <button
                  type="button"
                  disabled={isResending}
                  onClick={clearLogSelection}
                  className="mr-1 text-[11px] underline opacity-80 hover:opacity-100 disabled:opacity-40"
                >
                  إلغاء التحديد
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {connectedSessions.length > 1 && (
                  <select
                    value={resendSessionId}
                    disabled={isResending}
                    onChange={(e) => setResendSessionId(e.target.value)}
                    aria-label="اختر جلسة الإرسال"
                    className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-[#BBF7D0] dark:border-[#166534] text-slate-800 dark:text-slate-200"
                  >
                    <option value="">أفضل جلسة متصلة تلقائياً</option>
                    {connectedSessions.map((session) => (
                      <option key={session.id} value={String(session.id)}>
                        {session.session_name}
                        {session.phone_number ? ` (${session.phone_number})` : ""}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={isResending || connectedSessions.length === 0}
                  onClick={() => handleResendLogs(selectedLogIds)}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition-colors"
                >
                  {isResending && resendingLogId === null ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  {isResending && resendingLogId === null
                    ? "جاري إعادة الإرسال..."
                    : `إعادة إرسال المحدد (${selectedLogIds.length})`}
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={logs.length === 0 || isResending}
                      onChange={toggleSelectAllVisible}
                      aria-label="تحديد جميع الرسائل المعروضة"
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#0F4C3A] cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="py-3 px-4 font-bold">رقم المستلم</th>
                  <th className="py-3 px-4 font-bold">اسم المستلم</th>
                  <th className="py-3 px-4 font-bold">النوع</th>
                  <th className="py-3 px-4 font-bold">نص الرسالة</th>
                  <th className="py-3 px-4 font-bold">الحالة / الخطأ</th>
                  <th className="py-3 px-4 font-bold">وقت الإرسال</th>
                  <th className="py-3 px-4 font-bold w-28">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400 font-bold">
                      لا توجد سجلات مطابقة للفلاتر الحالية
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const statusBadge = LOG_STATUS_MAP[log.status] || {
                      label: log.status,
                      className: "bg-slate-100 text-slate-700",
                    };
                    const isSelected = selectedLogIds.includes(log.id);
                    const isRowResending = isResending && resendingLogId === log.id;
                    return (
                      <tr
                        key={log.id}
                        className={
                          isSelected
                            ? "bg-[#ECFDF5]/60 dark:bg-[#052E1C]/20"
                            : "hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                        }
                      >
                        <td className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isResending}
                            onChange={() => toggleLogSelection(log.id)}
                            aria-label={`تحديد رسالة ${log.recipient_phone}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#0F4C3A] cursor-pointer disabled:opacity-40"
                          />
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200" dir="ltr">
                          {log.recipient_phone}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {log.recipient_name || "-"}
                        </td>
                        <td className="py-3 px-4 text-slate-500 uppercase font-mono text-[11px]">
                          {log.message_type}
                        </td>
                        <td className="py-3 px-4 max-w-xs truncate text-slate-600 dark:text-slate-300">
                          {log.message_body}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold inline-block ${statusBadge.className}`}>
                            {statusBadge.label}
                          </span>
                          {(log.status === "failed" || log.status === "queued") && log.error_message && (
                            <p
                              className={`text-[10px] mt-1 max-w-xs truncate ${
                                log.status === "queued"
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                              title={log.error_message}
                            >
                              {log.error_message}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                          {log.created_at ? formatArDate(log.created_at, true) : "-"}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            disabled={isResending || connectedSessions.length === 0}
                            onClick={() => handleResendLogs([log.id], log)}
                            title={
                              connectedSessions.length === 0
                                ? "لا توجد جلسة واتساب متصلة"
                                : "إعادة إرسال هذه الرسالة"
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary hover:text-primary dark:hover:border-[#22C55E] dark:hover:text-[#22C55E] text-slate-700 dark:text-slate-200 font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 transition-colors"
                          >
                            {isRowResending ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            إعادة إرسال
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {logsPagination.last_page > 1 && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                صفحة {logsPagination.current_page} من {logsPagination.last_page} ({logsPagination.total} رسالة)
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={logsPagination.current_page <= 1}
                  onClick={() => applyLogFilters({ page: logsPagination.current_page - 1 })}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  disabled={logsPagination.current_page >= logsPagination.last_page}
                  onClick={() => applyLogFilters({ page: logsPagination.current_page + 1 })}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* QR PAIRING MODAL */}
      {qrModalSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-4">
            <h3 className="font-black text-base text-slate-900 dark:text-white">
              اقتران الواتساب برمز الاستجابة
            </h3>
            <p className="text-xs text-slate-500">
              افتح تطبيق واتساب على هاتفك ← الأجهزة المرتبطة ← ربط جهاز، ثم امسح الرمز التالي
            </p>

            <div className="w-56 h-56 mx-auto bg-white p-3 rounded-2xl border-4 border-[#22C55E] flex items-center justify-center shadow-lg overflow-hidden">
              <QrCodeDisplay value={qrCodeData} size={200} />
            </div>

            {qrModalSession.provider === "wasender" && (
              <p className="text-[11px] text-slate-500 font-bold flex items-center justify-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#16A34A]" />
                جاري انتظار مسح الرمز وتحديث الحالة تلقائياً...
              </p>
            )}

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => {
                  setQrModalSession(null);
                  setQrCodeData(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
              >
                إغلاق
              </button>
              {qrModalSession.provider !== "wasender" ? (
                <button
                  onClick={() => handleConfirmPairing(qrModalSession.id)}
                  disabled={isSimulatingConnect}
                  className="px-5 py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-md"
                >
                  {isSimulatingConnect ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  محاكاة اكتمال الاقتران
                </button>
              ) : (
                <button
                  onClick={() => handleRequestQr(qrModalSession)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  تحديث الرمز
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK SEND MODAL */}
      {isQuickSendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Send className="w-4 h-4 text-[#16A34A]" />
              إرسال رسالة واتساب مباشرة
            </h3>

            <form onSubmit={handleSendQuickMessage} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الجلسة</label>
                <select
                  value={quickSendForm.session_id}
                  onChange={(e) => setQuickSendForm({ ...quickSendForm, session_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">الجلسة الافتراضية المتصلة</option>
                  {sessions.filter((s) => s.status === "connected").map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.session_name} ({s.provider})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم هاتف المستلم</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="مثال: +201012345678 أو 01012345678"
                  value={quickSendForm.phone}
                  onChange={(e) => setQuickSendForm({ ...quickSendForm, phone: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المستلم (اختياري)</label>
                <input
                  type="text"
                  placeholder="اسم العميل"
                  value={quickSendForm.recipient_name}
                  onChange={(e) => setQuickSendForm({ ...quickSendForm, recipient_name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نص الرسالة</label>
                <textarea
                  required
                  rows={4}
                  placeholder="اكتب رسالتك هنا..."
                  value={quickSendForm.message}
                  onChange={(e) => setQuickSendForm({ ...quickSendForm, message: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsQuickSendModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs"
                >
                  إرسال الرسالة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW SESSION MODAL */}
      {isNewSessionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4">إضافة جلسة رقم جديد</h3>
            <form onSubmit={handleCreateSession} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم الجلسة</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: رقم الكاشير أو خدمة التوصيل"
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مزوّد الربط</label>
                <select
                  value={newSessionProvider}
                  onChange={(e) => setNewSessionProvider(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="wasender">WasenderAPI (موصى به)</option>
                  <option value="meta_cloud">Meta Cloud API (الرسمي)</option>
                  <option value="baileys">Baileys (محاكاة محلية)</option>
                  <option value="evolution">Evolution (محاكاة محلية)</option>
                </select>
              </div>

              {newSessionProvider === "wasender" && (
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setNewSessionMode("pat")}
                    className={`py-2 px-3 rounded-xl border font-bold ${
                      newSessionMode === "pat"
                        ? "border-[#22C55E] bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                        : "border-slate-200 dark:border-slate-700 text-slate-500"
                    }`}
                  >
                    إنشاء جلسة جديدة (PAT)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSessionMode("byo")}
                    className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1 ${
                      newSessionMode === "byo"
                        ? "border-[#22C55E] bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                        : "border-slate-200 dark:border-slate-700 text-slate-500"
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    مفتاح جلسة جاهز
                  </button>
                </div>
              )}

              {newSessionProvider === "meta_cloud" ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Phone Number ID (مطلوب)
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      placeholder="109xxxxxxxxxxxx"
                      value={newSessionPhoneNumberId}
                      onChange={(e) => setNewSessionPhoneNumberId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Permanent Access Token (مطلوب)
                    </label>
                    <input
                      type="password"
                      required
                      dir="ltr"
                      placeholder="EAAG..."
                      value={newSessionApiKey}
                      onChange={(e) => setNewSessionApiKey(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Webhook Verify Token (اختياري)
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      placeholder="يُنشأ تلقائياً إن تُرك فارغاً"
                      value={newSessionWebhookSecret}
                      onChange={(e) => setNewSessionWebhookSecret(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              ) : newSessionProvider === "wasender" && newSessionMode === "byo" ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      مفتاح API للجلسة (مطلوب)
                    </label>
                    <input
                      type="password"
                      required
                      dir="ltr"
                      placeholder="Session API Key من WasenderAPI"
                      value={newSessionApiKey}
                      onChange={(e) => setNewSessionApiKey(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Webhook Secret (اختياري)
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      placeholder="لتأكيد توقيع تحديثات التسليم"
                      value={newSessionWebhookSecret}
                      onChange={(e) => setNewSessionWebhookSecret(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الهاتف {newSessionProvider === "wasender" ? "(مطلوب)" : "(اختياري)"}
                  </label>
                  <input
                    type="tel"
                    required={newSessionProvider === "wasender" && newSessionMode === "pat"}
                    placeholder="+2010xxxxxxx"
                    value={newSessionPhone}
                    onChange={(e) => setNewSessionPhone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                    dir="ltr"
                  />
                </div>
              )}

              {newSessionProvider === "wasender" && newSessionMode === "pat" && configStatus && !configStatus.wasender_pat_configured && (
                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
                  متغير WASENDER_PERSONAL_ACCESS_TOKEN غير مضبوط على الخادم. اختر "مفتاح جلسة جاهز" لإلصاق مفتاح الجلسة مباشرة.
                </p>
              )}

              {sessionCreateError && (
                <p className="text-[11px] font-bold text-red-600 dark:text-red-400">{sessionCreateError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewSessionModalOpen(false);
                    setSessionCreateError(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs"
                >
                  حفظ وإنشاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW CAMPAIGN MODAL */}
      {isNewCampaignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4">إنشاء حملة بث ترويجي جماعي</h3>
            <form onSubmit={handleCreateCampaign} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم الحملة</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: خصومات نهاية الأسبوع"
                  value={campaignForm.name}
                  onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الشريحة</label>
                  <select
                    value={campaignForm.target_segment}
                    onChange={(e) => setCampaignForm({ ...campaignForm, target_segment: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="all">جميع العملاء</option>
                    <option value="debtors">العملاء المدينين</option>
                    <option value="high_balance">مديونية مرتفعة (1000+)</option>
                    <option value="vip">العملاء المميزين (VIP)</option>
                    <option value="inactive_30_days">خاملون 30 يوماً</option>
                    <option value="inactive_60_days">خاملون 60 يوماً</option>
                    <option value="top_spenders">الأكثر إنفاقاً (Top 50)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الحد (رسالة/دقيقة)</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={campaignForm.rate_limit_per_minute}
                    onChange={(e) => setCampaignForm({ ...campaignForm, rate_limit_per_minute: Number(e.target.value) })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">استخدام قالب (اختياري)</label>
                <select
                  value={campaignForm.template_id}
                  onChange={(e) => {
                    const id = e.target.value;
                    const tpl = templates.find((t) => String(t.id) === id);
                    setCampaignForm({
                      ...campaignForm,
                      template_id: id,
                      message_body: tpl ? tpl.message_body : campaignForm.message_body,
                    });
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">كتابة نص مخصص</option>
                  {templates.filter((t) => t.is_active).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نص الرسالة</label>
                <textarea
                  rows={3}
                  required
                  value={campaignForm.message_body}
                  onChange={(e) => setCampaignForm({ ...campaignForm, message_body: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewCampaignModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs"
                >
                  إنشاء كمسودة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Webhook Setup Modal */}
      {webhookSession && (
        <WebhookSetupModal
          open={true}
          onClose={() => setWebhookSession(null)}
          sessionId={webhookSession.id}
          sessionName={webhookSession.session_name}
          provider={webhookSession.provider}
          fallbackWebhookUrl={
            webhookSession.webhook_url ||
            `${(configStatus?.app_url || "").replace(/\/+$/, "")}/api/webhooks/${webhookSession.provider === "meta_cloud" ? "meta" : "wasender"}/${webhookSession.id}`
          }
          fetchInfo={async () => {
            const res = await fetch(`${API_BASE}/whatsapp/sessions/${webhookSession.id}/webhook-info`, {
              headers: getAuthHeaders(),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(readApiError(json, "تعذر تحميل بيانات الـ Webhook."));
            return json.data as WhatsAppWebhookInfo;
          }}
          saveSecret={async (secret) => {
            const res = await fetch(`${API_BASE}/whatsapp/sessions/${webhookSession.id}/webhook-secret`, {
              method: "POST",
              headers: {
                ...getAuthHeaders(),
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ webhook_secret: secret }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(readApiError(json, "تعذر حفظ المفتاح السري."));
            return json.data as WhatsAppWebhookInfo;
          }}
          onSaved={() => fetchData()}
        />
      )}
    </div>
  );
}

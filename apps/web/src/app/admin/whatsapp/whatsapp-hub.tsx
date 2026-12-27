"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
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
  Plus,
  Play,
  Smartphone,
  Battery,
  Wifi,
  WifiOff,
  Copy,
  ExternalLink,
  Search,
  Filter,
  X,
  Layers,
  Sparkles,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  WhatsAppSession,
  WhatsAppTemplate,
  WhatsAppCampaign,
  WhatsAppMessageLog,
  WhatsAppStats,
} from "@mo7i/shared-types";

export default function WhatsAppHubPage({
  initialTab = "settings",
}: {
  initialTab?: "settings" | "campaigns" | "templates" | "logs";
}) {
  const { symbol } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<"settings" | "campaigns" | "templates" | "logs">(initialTab);
  const [stats, setStats] = useState<WhatsAppStats | null>(null);
  const [sessions, setSessions] = useState<WhatsAppSession[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [campaigns, setCampaigns] = useState<WhatsAppCampaign[]>([]);
  const [logs, setLogs] = useState<WhatsAppMessageLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // QR Modal
  const [qrModalSession, setQrModalSession] = useState<WhatsAppSession | null>(null);
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [isSimulatingConnect, setIsSimulatingConnect] = useState(false);

  // New Session Modal
  const [isNewSessionModalOpen, setIsNewSessionModalOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionProvider, setNewSessionProvider] = useState("wasender");
  const [newSessionPhone, setNewSessionPhone] = useState("");
  const [sessionCreateError, setSessionCreateError] = useState<string | null>(null);

  // New Template Modal
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    name: "",
    code: "",
    category: "transactional",
    message_body: "مرحباً {client_name}، شكراً لتعاملك معنا. فاتورتك برقم #{invoice_no} بمبلغ {amount} جاهزة.",
    media_type: "pdf" as "none" | "pdf" | "image" | "document",
  });

  // New Campaign Modal
  const [isNewCampaignModalOpen, setIsNewCampaignModalOpen] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    name: "",
    target_segment: "all",
    message_body: "مرحباً {client_name}! عروض خاصة وحصرية بانتظارك اليوم في متجرنا. خصم 15% على جميع المشتريات.",
    rate_limit_per_minute: 30,
  });

  // Direct Quick Message Modal
  const [isQuickSendModalOpen, setIsQuickSendModalOpen] = useState(false);
  const [quickSendForm, setQuickSendForm] = useState({
    phone: "",
    recipient_name: "",
    message: "",
  });

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [statsRes, sessRes, tmplRes, campRes, logsRes] = await Promise.all([
        fetch(`${API_BASE}/whatsapp/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/sessions`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/templates`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/campaigns`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/logs`, { headers: getAuthHeaders() }),
      ]);

      if (statsRes.ok) setStats((await statsRes.json()).data || null);
      if (sessRes.ok) setSessions((await sessRes.json()).data || []);
      if (tmplRes.ok) setTemplates((await tmplRes.json()).data || []);
      if (campRes.ok) setCampaigns((await campRes.json()).data || []);
      if (logsRes.ok) setLogs((await logsRes.json()).data || []);
    } catch (err) {
      console.error("Failed to fetch WhatsApp data:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Request QR code for pairing
  const handleRequestQr = async (session: WhatsAppSession) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions/${session.id}/qr`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        setQrModalSession(session);
        setQrCodeData(json.data.qr_code);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Simulate or confirm pairing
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
      if (res.ok) {
        setQrModalSession(null);
        fetchData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSimulatingConnect(false);
    }
  };

  // Disconnect session
  const handleDisconnect = async (sessionId: number) => {
    try {
      await fetch(`${API_BASE}/whatsapp/sessions/${sessionId}/disconnect`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  // Create new session
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionCreateError(null);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/sessions`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session_name: newSessionName,
          provider: newSessionProvider,
          phone_number: newSessionPhone || undefined,
          is_default: sessions.length === 0,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsNewSessionModalOpen(false);
        setNewSessionName("");
        setNewSessionPhone("");
        setNewSessionProvider("wasender");
        fetchData();
      } else {
        setSessionCreateError(
          typeof payload?.message === "string"
            ? payload.message
            : "تعذر إنشاء الجلسة. تحقق من الإعدادات وحاول مجدداً.",
        );
      }
    } catch (e) {
      console.error(e);
      setSessionCreateError("تعذر الاتصال بالخادم.");
    }
  };

  // Create Template
  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(templateForm),
      });
      if (res.ok) {
        setIsNewTemplateModalOpen(false);
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Create Campaign
  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/whatsapp/campaigns`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(campaignForm),
      });
      if (res.ok) {
        setIsNewCampaignModalOpen(false);
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Launch Campaign
  const handleLaunchCampaign = async (campaignId: number) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/campaigns/${campaignId}/launch`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Send Direct Message
  const handleSendQuickMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/whatsapp/send`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(quickSendForm),
      });
      if (res.ok) {
        setIsQuickSendModalOpen(false);
        setQuickSendForm({ phone: "", recipient_name: "", message: "" });
        fetchData();
      }
    } catch (e) {
      console.error(e);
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
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">
                أتمتة الواتساب والتواصل الذكي مع العملاء
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ربط جلسات واتساب، إرسال الفواتير الإلكترونية تلقائياً، تذكير الديون، وحملات البث الترويجي المقسمة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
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

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الرسائل المرسلة</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.total_messages_sent.toLocaleString()}
              </h3>
              <span className="text-[11px] text-primary dark:text-[#22C55E] font-bold mt-1 inline-block">
                معدل التسليم: {stats.delivery_rate}%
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
              <span className="text-[11px] text-slate-400 mt-1 inline-block">
                جاهزة للإرسال اللحظي
              </span>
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
              <span className="text-[11px] text-slate-400 mt-1 inline-block">حملات بث مسجلة</span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الرسائل الفاشلة</span>
              <h3 className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {stats.failed_count}
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">أرقام غير صحيحة أو محظورة</span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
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
          جلسات الربط ورمز الاستجابة ({sessions.length})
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
          حملات البث الجماعي ({campaigns.length})
        </button>
        <button
          onClick={() => setActiveTab("templates")}
          className={`py-3 px-4 sm:px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "templates"
              ? "border-[#22C55E] text-primary dark:text-[#22C55E]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <FileText className="w-4 h-4" />
          قوالب الرسائل ({templates.length})
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`py-3 px-4 sm:px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "logs"
              ? "border-[#22C55E] text-primary dark:text-[#22C55E]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <History className="w-4 h-4" />
          سجل التسليم والعمليات ({logs.length})
        </button>
      </div>

      {/* TAB 1: SESSIONS & QR PAIRING */}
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
            {isLoading &&
              [1, 2, 3].map((i) => <Skeleton key={i} className="h-44 w-full rounded-2xl" />)}
            {!isLoading && sessions.length === 0 && (
              <div className="col-span-full border border-dashed border-slate-200 rounded-2xl bg-white">
                <EmptyState
                  icon={MessageSquare}
                  title="لا توجد جلسات واتساب"
                  description="أضف جلسة رقم وامسح رمز الاستجابة لربط الحساب، ثم أنشئ قوالب وحملات للإرسال."
                  actionLabel="إضافة جلسة"
                  onAction={() => setIsNewSessionModalOpen(true)}
                />
              </div>
            )}
            {!isLoading &&
              sessions.map((session) => {
              const isConnected = session.status === "connected";
              return (
                <div
                  key={session.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm flex flex-col justify-between ${
                    isConnected ? "border-[#22C55E]/40 ring-1 ring-[#22C55E]/20" : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            isConnected
                              ? "bg-[#ECFDF5] dark:bg-[#052E1C]/60 text-primary dark:text-[#22C55E] border border-[#BBF7D0] dark:border-[#166534]"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                          }`}
                        >
                          <Smartphone className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white">{session.session_name}</h4>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {session.phone_number || "غير مقترن بعد"}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                          isConnected
                            ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#86EFAC]"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {isConnected ? "متصل الآن" : "غير متصل"}
                      </span>
                    </div>

                    <div className="my-4 space-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="flex justify-between">
                        <span>المحرك:</span>
                        <span className="font-mono font-bold uppercase text-slate-800 dark:text-slate-200">{session.provider}</span>
                      </div>
                      {session.battery_level && (
                        <div className="flex justify-between items-center">
                          <span>شحن البطارية:</span>
                          <span className="font-mono text-primary font-bold flex items-center gap-1">
                            <Battery className="w-3.5 h-3.5" /> {session.battery_level}%
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>الرسائل المرسلة:</span>
                        <span className="font-mono font-bold">{session.logs_count ?? 0} رسالة</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    {isConnected ? (
                      <button
                        onClick={() => handleDisconnect(session.id)}
                        className="w-full py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-xs font-bold border border-slate-200 dark:border-slate-700 transition-all"
                      >
                        فصل الجلسة
                      </button>
                    ) : (
                      <button
                        onClick={() => handleRequestQr(session)}
                        className="w-full py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm"
                      >
                        <QrCode className="w-4 h-4" />
                        مسح رمز الاستجابة للاقتران
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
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
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{camp.name}</h4>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        camp.status === "completed"
                          ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]"
                          : camp.status === "running"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-400 animate-pulse"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {camp.status === "completed" ? "مكتملة" : camp.status === "running" ? "جاري الإرسال" : "مسودة"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 line-clamp-3">
                    {camp.message_body}
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>الشريحة المستهدفة:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">{camp.target_segment}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>الجمهور المستهدف:</span>
                      <span className="font-mono font-bold text-primary">{camp.total_recipients} عميل</span>
                    </div>
                    <div className="flex justify-between">
                      <span>المرسل بنجاح:</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{camp.sent_count}</span>
                    </div>
                  </div>
                </div>

                {camp.status !== "completed" && (
                  <button
                    onClick={() => handleLaunchCampaign(camp.id)}
                    className="mt-4 w-full py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    إطلاق الحملة الآن
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TEMPLATES */}
      {activeTab === "templates" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">قوالب الرسائل الجاهزة</h3>
            <button
              onClick={() => setIsNewTemplateModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              إضافة قالب جديد
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{tpl.name}</h4>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {tpl.code}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 whitespace-pre-wrap">
                    {tpl.message_body}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                  <span>المرفقات: {tpl.media_type}</span>
                  <span className="text-[#16A34A] font-bold">نشط</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: LOGS */}
      {activeTab === "logs" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-bold">رقم المستلم</th>
                  <th className="py-3 px-4 font-bold">اسم المستلم</th>
                  <th className="py-3 px-4 font-bold">نوع الرسالة</th>
                  <th className="py-3 px-4 font-bold">نص الرسالة</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold">وقت الإرسال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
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
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]">
                        {log.status === "sent" ? "تم الإرسال" : log.status === "delivered" ? "تم التسليم" : "مقروءة"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {log.created_at ? formatArDate(log.created_at, true) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
              افتح تطبيق واتساب على هاتفك ➔ الأجهزة المرتبطة ➔ ربط جهاز، ثم وجه الكاميرا للشاشة
            </p>

            {/* Visual Baileys QR Code Pattern Box */}
            <div className="w-56 h-56 mx-auto bg-white p-3 rounded-2xl border-4 border-[#22C55E] flex flex-col items-center justify-center shadow-lg relative overflow-hidden group">
              <div className="w-full h-full bg-slate-950 rounded-xl p-3 flex flex-col items-center justify-center text-white">
                <QrCode className="w-32 h-32 text-[#22C55E]" />
                <span className="text-[10px] font-bold text-[#86EFAC] mt-1">الربط نشط الآن</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setQrModalSession(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
              >
                إغلاق
              </button>
              {qrModalSession.provider !== "wasender" ? (
                <button
                  onClick={() => handleConfirmPairing(qrModalSession.id)}
                  disabled={isSimulatingConnect}
                  className="px-5 py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-[#0F4C3A]/20"
                >
                  {isSimulatingConnect ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  محاكاة اكتمال الاقتران
                </button>
              ) : (
                <p className="text-[11px] text-slate-500 font-bold">
                  بعد المسح ستتحدث الحالة تلقائياً عبر WasenderAPI
                </p>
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
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم هاتف المستلم (مع كود الدولة)</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: +966500000000"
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
                ></textarea>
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-6">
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
                  <option value="baileys">Baileys (محاكاة محلية)</option>
                  <option value="evolution">Evolution (محاكاة محلية)</option>
                  <option value="meta_cloud">Meta Cloud (محاكاة محلية)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الهاتف {newSessionProvider === "wasender" ? "(مطلوب)" : "(اختياري)"}
                </label>
                <input
                  type="tel"
                  required={newSessionProvider === "wasender"}
                  placeholder="+2010xxxxxxx"
                  value={newSessionPhone}
                  onChange={(e) => setNewSessionPhone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  dir="ltr"
                />
              </div>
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
                  إنشاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW TEMPLATE MODAL */}
      {isNewTemplateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4">إنشاء قالب رسالة واتساب</h3>
            <form onSubmit={handleCreateTemplate} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم القالب</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: تذكير بسداد فاتورة"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الكود</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: invoice_reminder"
                    value={templateForm.code}
                    onChange={(e) => setTemplateForm({ ...templateForm, code: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">التصنيف</label>
                  <select
                    value={templateForm.category}
                    onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="transactional">فواتير ومعاملات</option>
                    <option value="reminder">تذكير ديون وأقساط</option>
                    <option value="marketing">تسويق وعروض</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نص الرسالة (المتغيرات المدعومة: client_name, invoice_no, amount)
                </label>
                <textarea
                  rows={4}
                  required
                  value={templateForm.message_body}
                  onChange={(e) => setTemplateForm({ ...templateForm, message_body: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewTemplateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs"
                >
                  حفظ القالب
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

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الشريحة المستهدفة</label>
                <select
                  value={campaignForm.target_segment}
                  onChange={(e) => setCampaignForm({ ...campaignForm, target_segment: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">جميع العملاء المسجلين</option>
                  <option value="debtors">العملاء المدينين (أصحاب المديونيات)</option>
                  <option value="vip">العملاء المميزين</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نص الرسالة</label>
                <textarea
                  rows={4}
                  required
                  value={campaignForm.message_body}
                  onChange={(e) => setCampaignForm({ ...campaignForm, message_body: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                ></textarea>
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
    </div>
  );
}

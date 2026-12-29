"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  MessageSquare,
  Moon,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
  Unplug,
  Webhook,
  X,
} from "lucide-react";
import {
  superAdminApi,
  type SuperAdminWhatsAppOverview,
  type SuperAdminWhatsAppSession,
} from "@/lib/super-admin-api";
import { QrCodeDisplay } from "@/components/whatsapp/QrCodeDisplay";
import { WebhookSetupModal } from "@/components/whatsapp/WebhookSetupModal";

type TabId = "overview" | "central" | "settings";

export default function SuperAdminWhatsAppPage() {
  const [tab, setTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<SuperAdminWhatsAppOverview | null>(null);
  const [centralSessions, setCentralSessions] = useState<SuperAdminWhatsAppSession[]>([]);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Settings form state
  const [globalEnabled, setGlobalEnabled] = useState(true);
  const [defaultProvider, setDefaultProvider] = useState("wasender");
  const [baseUrl, setBaseUrl] = useState("https://www.wasenderapi.com");
  const [patInput, setPatInput] = useState("");
  const [clearPat, setClearPat] = useState(false);
  const [accountProtection, setAccountProtection] = useState(true);
  const [minInterval, setMinInterval] = useState(5);
  const [quietEnabled, setQuietEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState("22:00");
  const [quietEnd, setQuietEnd] = useState("08:00");
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingSettings, setTestingSettings] = useState(false);
  const [testSessionKey, setTestSessionKey] = useState("");

  // Central session creation
  const [newSessionName, setNewSessionName] = useState("جلسة المنصة الرسمية (OTP/SaaS)");
  const [newPhone, setNewPhone] = useState("");
  const [newProvider, setNewProvider] = useState("wasender");
  const [newByoKey, setNewByoKey] = useState("");
  const [newByoSecret, setNewByoSecret] = useState("");
  const [creatingSession, setCreatingSession] = useState(false);

  // Central QR modal
  const [qrSession, setQrSession] = useState<SuperAdminWhatsAppSession | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);

  // Central test send
  const [testSendPhone, setTestSendPhone] = useState("");
  const [testSendMessage, setTestSendMessage] = useState(
    "رسالة اختبار من لوحة تحكم المنصة (Super Admin).",
  );
  const [sendingTest, setSendingTest] = useState(false);

  // Webhook setup modal
  const [webhookSession, setWebhookSession] = useState<SuperAdminWhatsAppSession | null>(null);
  const [copiedWebhookId, setCopiedWebhookId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const ovRes = await superAdminApi.getWhatsAppOverview();
      if (ovRes?.data) {
        setOverview(ovRes.data);
        const cfg = ovRes.data.config;
        setGlobalEnabled(cfg.global_enabled);
        setDefaultProvider(cfg.default_provider);
        setBaseUrl(cfg.wasender_base_url);
        setAccountProtection(cfg.wasender_account_protection);
        setMinInterval(cfg.wasender_campaign_min_interval_seconds);
        setQuietEnabled(cfg.quiet_hours_enabled);
        setQuietStart(cfg.quiet_hours_start);
        setQuietEnd(cfg.quiet_hours_end);
      }
      try {
        const sRes = await superAdminApi.listCentralWhatsAppSessions();
        if (sRes?.data) setCentralSessions(sRes.data);
      } catch {
        // Non-owner staff may only view overview & toggle tenants
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل تحميل بيانات الواتساب المركزية" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Auto-poll QR modal status every 3s
  useEffect(() => {
    if (!qrSession) return;
    const timer = setInterval(async () => {
      try {
        const res = await superAdminApi.syncCentralWhatsAppSessionStatus(qrSession.id);
        if (res?.data?.status === "connected") {
          setNotice({ type: "success", text: `تم ربط الجلسة المركزية "${qrSession.session_name}" بنجاح` });
          setQrSession(null);
          setQrCode(null);
          loadAll();
        }
      } catch {
        // silent poll failure
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [qrSession, loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      const res = await superAdminApi.updateWhatsAppSettings({
        global_enabled: globalEnabled,
        default_provider: defaultProvider,
        wasender_base_url: baseUrl,
        ...(patInput.trim() ? { wasender_personal_access_token: patInput.trim() } : {}),
        ...(clearPat ? { clear_wasender_pat: true } : {}),
        wasender_account_protection: accountProtection,
        wasender_campaign_min_interval_seconds: Number(minInterval) || 5,
        quiet_hours_enabled: quietEnabled,
        quiet_hours_start: quietStart,
        quiet_hours_end: quietEnd,
      });
      setPatInput("");
      setClearPat(false);
      setNotice({ type: "success", text: res.message || "تم حفظ الإعدادات" });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل حفظ الإعدادات" });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestSettings = async (mode: "pat" | "session") => {
    setTestingSettings(true);
    setNotice(null);
    try {
      const res = await superAdminApi.testWhatsAppSettings({
        wasender_base_url: baseUrl,
        ...(mode === "pat" && patInput.trim() ? { personal_access_token: patInput.trim() } : {}),
        ...(mode === "session" ? { session_api_key: testSessionKey.trim() } : {}),
      });
      setNotice({ type: res.success ? "success" : "error", text: res.message });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل اختبار الاتصال" });
    } finally {
      setTestingSettings(false);
    }
  };

  const handleToggleGlobal = async () => {
    const next = !globalEnabled;
    if (!next && !confirm("هل أنت متأكد من إيقاف خدمة الواتساب على مستوى المنصة بالكامل؟")) return;
    try {
      await superAdminApi.updateWhatsAppSettings({ global_enabled: next });
      setGlobalEnabled(next);
      setNotice({
        type: "success",
        text: next ? "تم إعادة تفعيل خدمة الواتساب على مستوى المنصة" : "تم تفعيل مفتاح الإيقاف الطارئ العام",
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "تعذر تحديث حالة المنصة" });
    }
  };

  const handleToggleTenant = async (tenantId: number, currentEnabled: boolean, name: string) => {
    try {
      const res = await superAdminApi.toggleTenantWhatsApp(tenantId, !currentEnabled);
      setNotice({ type: "success", text: res.message || `تم تحديث حالة ${name}` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل تحديث حالة المستأجر" });
    }
  };

  const handleCreateCentralSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingSession(true);
    setNotice(null);
    try {
      const res = await superAdminApi.createCentralWhatsAppSession({
        session_name: newSessionName.trim(),
        phone_number: newPhone.trim() || undefined,
        provider: newProvider,
        is_default: true,
        api_key: newByoKey.trim() || undefined,
        webhook_secret: newByoSecret.trim() || undefined,
      });
      setNotice({ type: "success", text: res.message });
      setNewPhone("");
      setNewByoKey("");
      setNewByoSecret("");
      await loadAll();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل إنشاء الجلسة المركزية" });
    } finally {
      setCreatingSession(false);
    }
  };

  const handleOpenQr = async (s: SuperAdminWhatsAppSession) => {
    try {
      const res = await superAdminApi.generateCentralWhatsAppQr(s.id);
      setQrSession(s);
      setQrCode(res?.data?.qr_code || null);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "تعذر توليد رمز QR" });
    }
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testSendPhone.trim()) return;
    setSendingTest(true);
    setNotice(null);
    try {
      const res = await superAdminApi.testCentralWhatsAppSend({
        phone: testSendPhone.trim(),
        message: testSendMessage.trim(),
      });
      setNotice({ type: "success", text: res.message });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "فشل إرسال الرسالة التجريبية" });
    } finally {
      setSendingTest(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "connected":
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">متصلة</span>;
      case "qr_ready":
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">بانتظار QR</span>;
      case "connecting":
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">جاري الاتصال</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700">مفصولة</span>;
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">مركز التحكم بالواتساب (Super Admin)</h1>
            <p className="text-xs text-gray-500">
              مراقبة استهلاك المستأجرين، الجلسة المركزية (2FA/OTP)، إعدادات WasenderAPI المشفّرة، ومفتاح الإيقاف الطارئ.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleGlobal}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              globalEnabled
                ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            <Power className="w-4 h-4" />
            {globalEnabled ? "إيقاف طارئ عام" : "إعادة تفعيل الخدمة"}
          </button>
          <button
            onClick={loadAll}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 hover:bg-gray-50 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!globalEnabled && (
        <div className="p-4 rounded-2xl bg-red-600 text-white flex items-center gap-3 shadow-sm">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <div className="text-xs">
            <div className="font-black text-sm">مفتاح الإيقاف الطارئ العام مفعّل!</div>
            <div>جميع عمليات الإرسال وإنشاء الجلسات والحملات للمستأجرين متوقفة مؤقتاً حتى إعادة التفعيل.</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {[
          { id: "overview" as TabId, label: "نظرة عامة والمستأجرون", icon: Activity },
          { id: "central" as TabId, label: "الجلسة المركزية (2FA/OTP)", icon: Smartphone },
          { id: "settings" as TabId, label: "إعدادات المزوّد وساعات الهدوء", icon: KeyRound },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                active ? "bg-gray-900 text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="flex items-center justify-center py-16 text-gray-500 gap-2 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          جاري التحميل...
        </div>
      ) : null}

      {/* TAB 1: Overview & Tenants */}
      {tab === "overview" && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "إجمالي الجلسات", value: overview.totals.total_sessions, sub: `متصل: ${overview.totals.connected_sessions}` },
              {
                label: "الجلسة المركزية (OTP)",
                value: overview.totals.central_connected ? "متصلة" : "غير متصلة",
                sub: overview.totals.central_connected ? "جاهزة لـ 2FA" : "اربط جلسة الآن",
              },
              { label: "رسائل الشهر", value: overview.totals.messages_this_month, sub: `مقروء: ${overview.totals.read_this_month}` },
              { label: "تم تسليمها", value: overview.totals.delivered_this_month, sub: `قيد الإرسال: ${overview.totals.sent_this_month}` },
              { label: "رسائل فاشلة", value: overview.totals.failed_this_month, sub: "هذا الشهر" },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                <div className="text-[11px] font-bold text-gray-500">{kpi.label}</div>
                <div className="text-2xl font-black text-gray-900 mt-1">{kpi.value}</div>
                <div className="text-[10px] text-gray-400 mt-0.5">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {overview.top_errors.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-xs font-black text-amber-900">أكثر أخطاء الإرسال تكراراً هذا الشهر:</h3>
              <ul className="space-y-1">
                {overview.top_errors.map((err, i) => (
                  <li key={i} className="text-[11px] text-amber-800 flex items-center justify-between gap-2">
                    <span className="truncate">{err.error_message}</span>
                    <span className="px-2 py-0.5 bg-amber-200/70 rounded-full font-bold shrink-0">{err.occurrences}×</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-900">استهلاك المستأجرين وحالة التفعيل</h2>
              <span className="text-[11px] text-gray-500">{overview.tenants.length} متجر</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-gray-50 text-gray-600 font-bold">
                  <tr>
                    <th className="px-4 py-3">المتجر</th>
                    <th className="px-4 py-3">الباقة</th>
                    <th className="px-4 py-3">الحالة</th>
                    <th className="px-4 py-3">الجلسات</th>
                    <th className="px-4 py-3">الرسائل (الشهر)</th>
                    <th className="px-4 py-3">الفاشل</th>
                    <th className="px-4 py-3">إجراء سريع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {overview.tenants.map((t) => (
                    <tr key={t.tenant_id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-gray-900">{t.name}</div>
                        <div className="text-[10px] text-gray-400">{t.slug}</div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{t.plan_name || "—"}</td>
                      <td className="px-4 py-3">
                        {t.enabled ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">مفعّل</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">معطّل</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {t.connected_sessions_count}/{t.sessions_count}{" "}
                        <span className="text-gray-400">
                          (الحد: {t.max_sessions == null ? "∞" : t.max_sessions})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold">{t.monthly_messages_used}</span>
                        <span className="text-gray-400">
                          {" "} / {t.monthly_message_limit == null ? "∞" : t.monthly_message_limit}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={t.failed_this_month > 0 ? "text-red-600 font-bold" : "text-gray-400"}>
                          {t.failed_this_month}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleToggleTenant(t.tenant_id, t.enabled, t.name)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold ${
                            t.enabled
                              ? "bg-red-50 text-red-700 hover:bg-red-100"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {t.enabled ? "إيقاف" : "تفعيل"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Central Sessions (tenant_id = null) */}
      {tab === "central" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4 shadow-xs">
              <h2 className="text-sm font-black text-gray-900">الجلسات المركزية للمنصة (2FA / OTP / إشعارات الفوترة)</h2>
              {centralSessions.length === 0 ? (
                <div className="text-xs text-gray-500 py-8 text-center bg-gray-50 rounded-xl">
                  لا توجد جلسة مركزية بعد. أنشئ واحدة من النموذج الجانبي لتفعيل OTP/2FA بالواتساب لموظفي المنصة.
                </div>
              ) : (
                <div className="space-y-3">
                  {centralSessions.map((s) => {
                    const cleanUrl = (s.webhook_url || `${overview?.config.app_url || ""}/api/webhooks/${s.provider === "meta_cloud" ? "meta" : "wasender"}/${s.id}`).replace(/([^:]\/)\/+/g, "$1");
                    return (
                      <div key={s.id} className="p-4 rounded-xl border border-gray-200 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-gray-900 break-all">{s.session_name}</span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-gray-100 text-gray-700" dir="ltr">
                                ID: #{s.id}
                              </span>
                              {statusBadge(s.status)}
                              {s.is_default && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">افتراضية</span>
                              )}
                              {s.is_byo_key && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">BYO Key</span>
                              )}
                            </div>
                            <div className="text-[11px] text-gray-500 mt-1">
                              المزوّد: {s.provider} · الهاتف: {s.phone_number || "غير محدد"} · الرسائل المسجلة: {s.logs_count ?? 0}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => setWebhookSession(s)}
                              className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold flex items-center gap-1 hover:bg-indigo-100"
                            >
                              <Webhook className="w-3.5 h-3.5" /> إعداد Webhook
                            </button>
                            {!s.is_byo_key && s.status !== "connected" && (
                              <button
                                onClick={() => handleOpenQr(s)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1"
                              >
                                <QrCode className="w-3.5 h-3.5" /> QR
                              </button>
                            )}
                        <button
                          onClick={async () => {
                            try {
                              await superAdminApi.syncCentralWhatsAppSessionStatus(s.id);
                              setNotice({ type: "success", text: "تمت مزامنة حالة الجلسة" });
                              await loadAll();
                            } catch (err: any) {
                              setNotice({ type: "error", text: err?.message || "فشلت المزامنة" });
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold hover:bg-gray-50 flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> مزامنة
                        </button>
                        {s.status === "connected" && (
                          <button
                            onClick={async () => {
                              try {
                                await superAdminApi.disconnectCentralWhatsAppSession(s.id);
                                setNotice({ type: "success", text: "تم فصل الجلسة المركزية" });
                                await loadAll();
                              } catch (err: any) {
                                setNotice({ type: "error", text: err?.message || "فشل الفصل" });
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-200 text-amber-700 text-[11px] font-bold flex items-center gap-1"
                          >
                            <Unplug className="w-3.5 h-3.5" /> فصل
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            if (!confirm("حذف هذه الجلسة المركزية؟")) return;
                            try {
                              await superAdminApi.deleteCentralWhatsAppSession(s.id, true);
                              setNotice({ type: "success", text: "تم حذف الجلسة" });
                              await loadAll();
                            } catch (err: any) {
                              setNotice({ type: "error", text: err?.message || "فشل الحذف" });
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> حذف
                        </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 rounded-lg bg-gray-50 border border-gray-200 px-2.5 py-1.5">
                          <span className="text-[10px] font-bold text-gray-500 shrink-0">Webhook:</span>
                          <span className="font-mono text-[10px] text-gray-700 truncate flex-1" dir="ltr">{cleanUrl}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(cleanUrl);
                                setCopiedWebhookId(s.id);
                                setTimeout(() => setCopiedWebhookId((prev) => (prev === s.id ? null : prev)), 2000);
                              } catch {
                                setNotice({ type: "error", text: "تعذر النسخ التلقائي" });
                              }
                            }}
                            className="text-[10px] font-bold text-indigo-700 hover:underline flex items-center gap-1 shrink-0"
                          >
                            {copiedWebhookId === s.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {copiedWebhookId === s.id ? "نُسخ" : "نسخ"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Central Test Send */}
            <form onSubmit={handleTestSend} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 shadow-xs">
              <h3 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                <Send className="w-4 h-4 text-emerald-600" />
                إرسال رسالة اختبار من الجلسة المركزية
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={testSendPhone}
                  onChange={(e) => setTestSendPhone(e.target.value)}
                  placeholder="مثال: 201001234567"
                  className="px-3 py-2 border rounded-xl text-xs"
                />
                <input
                  type="text"
                  value={testSendMessage}
                  onChange={(e) => setTestSendMessage(e.target.value)}
                  className="px-3 py-2 border rounded-xl text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={sendingTest}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                {sendingTest ? "جاري الإرسال..." : "إرسال اختبار"}
              </button>
            </form>
          </div>

          {/* Add Central Session */}
          <form onSubmit={handleCreateCentralSession} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 shadow-xs h-fit">
            <h3 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" />
              إضافة جلسة مركزية
            </h3>
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">اسم الجلسة</label>
              <input
                type="text"
                required
                value={newSessionName}
                onChange={(e) => setNewSessionName(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">المزوّد</label>
              <select
                value={newProvider}
                onChange={(e) => setNewProvider(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs"
              >
                <option value="wasender">WasenderAPI</option>
                <option value="baileys">محاكاة محلية (Local Stub)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">رقم الهاتف (مطلوب بدون BYO Key)</label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+2010..."
                className="w-full px-3 py-2 border rounded-xl text-xs"
              />
            </div>
            {newProvider === "wasender" && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">
                    Session API Key (اختياري لوضع BYO)
                  </label>
                  <input
                    type="password"
                    value={newByoKey}
                    onChange={(e) => setNewByoKey(e.target.value)}
                    placeholder="اتركه فارغاً للإنشاء عبر PAT"
                    className="w-full px-3 py-2 border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Webhook Secret (اختياري)</label>
                  <input
                    type="password"
                    value={newByoSecret}
                    onChange={(e) => setNewByoSecret(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-xs"
                  />
                </div>
              </>
            )}
            <button
              type="submit"
              disabled={creatingSession}
              className="w-full py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-50"
            >
              {creatingSession ? "جاري الإنشاء..." : "إنشاء وربط الجلسة"}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: Provider Settings & Quiet Hours */}
      {tab === "settings" && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5 shadow-xs max-w-3xl">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-sm font-black text-gray-900">إعدادات WasenderAPI المركزية (تُخزّن مشفّرة في قاعدة البيانات)</h2>
              <p className="text-[11px] text-gray-500">تأخذ أولوية أعلى من ملف `.env` عند حفظها.</p>
            </div>
            {overview?.config.wasender_pat_source && (
              <span className="px-2.5 py-1 rounded-full bg-gray-100 text-[10px] font-bold text-gray-600">
                مصدر PAT: {overview.config.wasender_pat_source}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">المزوّد الافتراضي</label>
              <select
                value={defaultProvider}
                onChange={(e) => setDefaultProvider(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs"
              >
                <option value="wasender">WasenderAPI</option>
                <option value="baileys">محاكاة محلية (Local Stub)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Wasender Base URL</label>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Personal Access Token (PAT){" "}
              {overview?.config.wasender_pat_masked ? `— المحفوظ: ${overview.config.wasender_pat_masked}` : ""}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={patInput}
                onChange={(e) => setPatInput(e.target.value)}
                placeholder="اتركه فارغاً للإبقاء على المفتاح الحالي"
                className="flex-1 px-3 py-2 border rounded-xl text-xs"
              />
              <button
                type="button"
                disabled={testingSettings}
                onClick={() => handleTestSettings("pat")}
                className="px-4 py-2 rounded-xl border text-xs font-bold hover:bg-gray-50"
              >
                اختبار PAT
              </button>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-500 mt-1.5">
              <input type="checkbox" checked={clearPat} onChange={(e) => setClearPat(e.target.checked)} />
              مسح الـ PAT المحفوظ في قاعدة البيانات (العودة إلى `.env`)
            </label>
          </div>

          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
            <label className="block text-[11px] font-bold text-gray-700">اختبار سريع لمفتاح جلسة (Session API Key)</label>
            <div className="flex gap-2">
              <input
                type="password"
                value={testSessionKey}
                onChange={(e) => setTestSessionKey(e.target.value)}
                placeholder="الصق Session API Key لاختباره عبر /api/status"
                className="flex-1 px-3 py-2 border rounded-xl text-xs bg-white"
              />
              <button
                type="button"
                disabled={testingSettings || !testSessionKey.trim()}
                onClick={() => handleTestSettings("session")}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
              >
                فحص
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <label className="flex items-center gap-2 text-xs font-bold text-gray-700">
              <input
                type="checkbox"
                checked={accountProtection}
                onChange={(e) => setAccountProtection(e.target.checked)}
              />
              تفعيل حماية الحساب (Anti-ban Account Protection)
            </label>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">الحد الأدنى بين رسائل الحملات (بالثواني)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={minInterval}
                onChange={(e) => setMinInterval(Number(e.target.value))}
                className="w-full px-3 py-2 border rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-3">
            <label className="flex items-center gap-2 text-xs font-bold text-indigo-900">
              <Moon className="w-4 h-4" />
              <input type="checkbox" checked={quietEnabled} onChange={(e) => setQuietEnabled(e.target.checked)} />
              تفعيل ساعات الهدوء (تأجيل الحملات التسويقية ليلاً)
            </label>
            {quietEnabled && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">بداية الهدوء</label>
                  <input type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} className="w-full px-3 py-1.5 border rounded-lg bg-white text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">نهاية الهدوء</label>
                  <input type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} className="w-full px-3 py-1.5 border rounded-lg bg-white text-xs" />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-50"
            >
              {savingSettings ? "جاري الحفظ..." : "حفظ الإعدادات المركزية"}
            </button>
          </div>
        </form>
      )}

      {/* QR Modal */}
      {qrSession && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm">ربط الجلسة المركزية: {qrSession.session_name}</h3>
              <button onClick={() => setQrSession(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="w-56 h-56 mx-auto bg-gray-50 rounded-2xl border flex items-center justify-center p-3">
              <QrCodeDisplay value={qrCode} size={200} />
            </div>
            <p className="text-[11px] text-gray-500">
              امسح الرمز من واتساب (الأجهزة المرتبطة). يتم تحديث الحالة تلقائياً كل 3 ثوانٍ.
            </p>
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
            `${overview?.config.app_url || ""}/api/webhooks/${webhookSession.provider === "meta_cloud" ? "meta" : "wasender"}/${webhookSession.id}`
          }
          fetchInfo={async () => {
            const res = await superAdminApi.getCentralWhatsAppWebhookInfo(webhookSession.id);
            return res.data;
          }}
          saveSecret={async (secret) => {
            const res = await superAdminApi.updateCentralWhatsAppWebhookSecret(webhookSession.id, secret);
            return res.data;
          }}
          onSaved={() => loadAll()}
        />
      )}
    </div>
  );
}

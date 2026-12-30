"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  FileText,
  Inbox,
  MessageSquare,
  MonitorSmartphone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  formatRelativeArabicTime,
  playNotificationChime,
  sanitizeNotificationHref,
} from "@/lib/notifications-client";

type TabKey = "inbox" | "events" | "templates";
type Severity = "info" | "warning" | "critical";

interface NotificationRow {
  id: number;
  type: string;
  severity: Severity;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string | null;
}

interface UnifiedEventRule {
  code: string;
  category: string;
  category_label: string;
  name: string;
  description: string;
  audience: "staff" | "admin" | "customer" | "both";
  severity: Severity;
  default_severity: Severity;
  is_active: boolean;
  in_app_enabled: boolean;
  device_enabled: boolean;
  whatsapp_enabled: boolean;
  title_template: string;
  body_template: string;
  whatsapp_template: string;
  default_title_template: string;
  default_body_template: string;
  default_whatsapp_template: string;
  is_customized: boolean;
  variables: string[];
  default_href: string;
}

const SAMPLE_VARS: Record<string, string> = {
  client_name: "أحمد محمد",
  invoice_no: "INV-2026-105",
  order_no: "ORD-2026-214",
  ticket_no: "MNT-2026-089",
  shift_no: "SHF-12",
  voucher_no: "DMG-05",
  transfer_no: "TRF-09",
  cashier_name: "محمود علي",
  amount: "450.00 ج.م",
  paid_amount: "450.00 ج.م",
  remaining_amount: "120.00 ج.م",
  difference: "0.00 ج.م",
  status: "خرج مع المندوب",
  reason: "طلب العميل",
  count: "7",
  product_name: "سكر الأسرة 1 كجم",
  warehouse_name: "المخزن الرئيسي",
  session_name: "واتساب المتجر",
  days_left: "3",
  otp_code: "482913",
  ttl_minutes: "5",
  message_preview: "مرحباً، هل المنتج متوفر حالياً؟",
  phone: "+201000000000",
  date: "2026-12-30",
  store_name: "مُقترن ماركت",
  store_url: "https://store.muqtaren.com",
  support_phone: "01000000000",
  pdf_url: "https://cashier.muqtaren.com/i/sample.pdf",
};

function interpolatePreview(template: string): string {
  if (!template) return "";
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => SAMPLE_VARS[key] ?? `{${key}}`);
}

function audienceBadge(audience: UnifiedEventRule["audience"]) {
  switch (audience) {
    case "customer":
      return { label: "للعميل", cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800" };
    case "admin":
      return { label: "للإدارة", cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800" };
    case "staff":
      return { label: "لفريق العمل", cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800" };
    default:
      return { label: "الإدارة + العميل", cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800" };
  }
}

function severityPill(severity: Severity) {
  if (severity === "critical") return { label: "حرج", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300" };
  if (severity === "warning") return { label: "تحذير", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300" };
  return { label: "معلومة", cls: "bg-emerald-100 text-[#0F4C3A] dark:bg-emerald-950/70 dark:text-emerald-300" };
}

export default function NotificationsHubPage() {
  const [tab, setTab] = useState<TabKey>("events");
  const [flash, setFlash] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Inbox state
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  // Events & Templates state
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [events, setEvents] = useState<UnifiedEventRule[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [rulesReady, setRulesReady] = useState(true);
  const [canManageRules, setCanManageRules] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedCode, setSelectedCode] = useState<string>("new_delivery_order");
  const selectedCodeRef = useRef<string>("new_delivery_order");
  const [draft, setDraft] = useState<{
    severity: Severity;
    title_template: string;
    body_template: string;
    whatsapp_template: string;
  }>({ severity: "info", title_template: "", body_template: "", whatsapp_template: "" });
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [testWaPhone, setTestWaPhone] = useState("");
  const [testingEvent, setTestingEvent] = useState(false);

  const showFlash = useCallback((type: "ok" | "err", text: string) => {
    setFlash({ type, text });
    window.setTimeout(() => {
      setFlash((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const syncDraftFromEvent = useCallback((ev: UnifiedEventRule) => {
    setDraft({
      severity: ev.severity,
      title_template: ev.title_template,
      body_template: ev.body_template,
      whatsapp_template: ev.whatsapp_template,
    });
  }, []);

  const selectEvent = useCallback(
    (ev: UnifiedEventRule) => {
      selectedCodeRef.current = ev.code;
      setSelectedCode(ev.code);
      syncDraftFromEvent(ev);
    },
    [syncDraftFromEvent],
  );

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      const params = new URLSearchParams({ per_page: "40" });
      if (unreadOnly) params.set("unread_only", "1");
      if (severityFilter) params.set("severity", severityFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      const res = await fetch(`${API_BASE}/notifications?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: NotificationRow[];
        meta?: { unread_count?: number };
      } | null;
      if (res.ok && json?.status === "success") {
        setRows(json.data ?? []);
        setUnreadCount(json.meta?.unread_count ?? 0);
      }
    } finally {
      setInboxLoading(false);
    }
  }, [unreadOnly, severityFilter, searchQuery]);

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/notifications/events`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: {
          categories?: Record<string, string>;
          events?: UnifiedEventRule[];
          rules_table_ready?: boolean;
          can_manage_rules?: boolean;
        };
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        const list = json.data.events ?? [];
        setCategories(json.data.categories ?? {});
        setEvents(list);
        setRulesReady(json.data.rules_table_ready ?? true);
        setCanManageRules(json.data.can_manage_rules ?? true);
        if (list.length > 0) {
          const matched = list.find((e) => e.code === selectedCodeRef.current) ?? list[0];
          selectedCodeRef.current = matched.code;
          setSelectedCode(matched.code);
          syncDraftFromEvent(matched);
        }
      }
    } finally {
      setEventsLoading(false);
    }
  }, [syncDraftFromEvent]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInbox();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadInbox]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEvents();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.code === selectedCode) ?? events[0] ?? null,
    [events, selectedCode],
  );

  const toggleEventChannel = async (
    event: UnifiedEventRule,
    field: "is_active" | "in_app_enabled" | "device_enabled" | "whatsapp_enabled",
  ) => {
    const nextVal = !event[field];
    setEvents((prev) =>
      prev.map((item) => (item.code === event.code ? { ...item, [field]: nextVal } : item)),
    );
    setSavingCode(event.code);
    try {
      const res = await fetch(`${API_BASE}/notifications/events/${event.code}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ [field]: nextVal }),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: UnifiedEventRule;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === event.code ? json.data! : i)));
        showFlash("ok", "تم تحديث القناة بنجاح");
      } else {
        setEvents((prev) => prev.map((i) => (i.code === event.code ? event : i)));
        showFlash("err", json?.message ?? "تعذّر حفظ التعديل");
      }
    } catch {
      setEvents((prev) => prev.map((i) => (i.code === event.code ? event : i)));
      showFlash("err", "خطأ في الاتصال بالخادم");
    } finally {
      setSavingCode(null);
    }
  };

  const handleSaveTemplate = async () => {
    if (!selectedEvent) return;
    setSavingCode(selectedEvent.code);
    try {
      const res = await fetch(`${API_BASE}/notifications/events/${selectedEvent.code}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(draft),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: UnifiedEventRule;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === selectedEvent.code ? json.data! : i)));
        syncDraftFromEvent(json.data);
        showFlash("ok", "تم حفظ القالب الموحّد بنجاح");
      } else {
        showFlash("err", json?.message ?? "تعذّر حفظ القالب");
      }
    } finally {
      setSavingCode(null);
    }
  };

  const handleResetTemplate = async () => {
    if (!selectedEvent) return;
    setSavingCode(selectedEvent.code);
    try {
      const res = await fetch(`${API_BASE}/notifications/events/${selectedEvent.code}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: UnifiedEventRule;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === selectedEvent.code ? json.data! : i)));
        syncDraftFromEvent(json.data);
        showFlash("ok", "تمت استعادة القالب الافتراضي");
      }
    } finally {
      setSavingCode(null);
    }
  };

  const handleTestSelectedEvent = async () => {
    if (!selectedEvent) return;
    setTestingEvent(true);
    try {
      const res = await fetch(`${API_BASE}/notifications/events/${selectedEvent.code}/test`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          in_app: true,
          device: true,
          whatsapp_phone: testWaPhone.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: { push_sent?: number; whatsapp_sent?: boolean };
      } | null;
      if (res.ok && json?.status === "success") {
        playNotificationChime(draft.severity);
        const waStatus = testWaPhone.trim()
          ? json.data?.whatsapp_sent
            ? " + تم الإرسال عبر واتساب"
            : " (تعذّر واتساب — تأكد من الجلسة)"
          : "";
        showFlash(
          "ok",
          `تم إرسال تجربة الحدث داخل الموقع وعلى الجهاز${waStatus}`,
        );
        void loadInbox();
      } else {
        showFlash("err", "تعذّر إرسال التجربة");
      }
    } finally {
      setTestingEvent(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => null);
    if (res?.ok) {
      void loadInbox();
    }
  };

  const handleDeleteRow = async (id: number) => {
    const res = await fetch(`${API_BASE}/notifications/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => null);
    if (res?.ok) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      showFlash("ok", "تم حذف الإشعار");
    }
  };

  const handleMarkAllRead = async () => {
    await fetch(`${API_BASE}/notifications/read-all`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => null);
    showFlash("ok", "تم تحديد الكل كمقروء");
    void loadInbox();
  };

  const handleClearRead = async () => {
    await fetch(`${API_BASE}/notifications/clear-read`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => null);
    showFlash("ok", "تم حذف جميع الإشعارات المقروءة");
    void loadInbox();
  };

  const filteredEvents = useMemo(() => {
    if (categoryFilter === "all") return events;
    return events.filter((e) => e.category === categoryFilter);
  }, [events, categoryFilter]);

  const activeCount = useMemo(
    () => events.filter((e) => e.is_active && (e.in_app_enabled || e.device_enabled || e.whatsapp_enabled)).length,
    [events],
  );
  const waEnabledCount = useMemo(() => events.filter((e) => e.is_active && e.whatsapp_enabled).length, [events]);

  return (
    <div dir="rtl" className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm">
              <BellRing className="size-5" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                مركز الإشعارات والأحداث والقوالب الموحّد
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تحكم واحد في إشعارات <strong>داخل الموقع</strong> و<strong>الجهاز (Web Push)</strong> و<strong>واتساب</strong> مع قوالب مخصصة لكل حدث
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => playNotificationChime("info")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <Volume2 className="size-3.5" />
            <span>تجربة الصوت</span>
          </button>
          <button
            type="button"
            onClick={() => playNotificationChime("critical")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
          >
            <BellRing className="size-3.5" />
            <span>صوت حرج</span>
          </button>
          <Link
            href="/admin/whatsapp/settings"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold bg-[#0F4C3A] text-white hover:bg-[#0A3A2C]"
          >
            <MessageSquare className="size-3.5" />
            <span>إعدادات جلسة واتساب</span>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "إجمالي الأحداث", value: events.length, icon: SlidersHorizontal, tone: "text-[#0F4C3A] bg-emerald-50 dark:bg-emerald-950/50" },
          { label: "الأحداث المفعّلة", value: activeCount, icon: CheckCircle2, tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50" },
          { label: "مفعّلة على واتساب", value: waEnabledCount, icon: MessageSquare, tone: "text-sky-700 bg-sky-50 dark:bg-sky-950/50" },
          { label: "إشعارات غير مقروءة", value: unreadCount, icon: Inbox, tone: "text-amber-700 bg-amber-50 dark:bg-amber-950/50" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
              <span className={`inline-flex size-10 items-center justify-center rounded-xl shrink-0 ${card.tone}`}>
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="text-xl font-black text-slate-900 dark:text-white tabular-nums">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {!rulesReady && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-4 py-3 text-xs font-bold text-amber-900 dark:text-amber-200">
          تنبيه: جدول <code>notification_event_rules</code> غير مُنشأ بعد على قاعدة البيانات. شغّل <code>php artisan migrate</code> لتفعيل حفظ تعديلات القنوات والقوالب.
        </div>
      )}

      {flash && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold border ${
            flash.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-[#0F4C3A] dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300"
          }`}
        >
          {flash.text}
        </div>
      )}

      {/* Primary Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            { key: "events", label: "الأحداث والقنوات", icon: SlidersHorizontal },
            { key: "templates", label: "استوديو القوالب والمعاينة", icon: FileText },
            { key: "inbox", label: `صندوق الوارد (${unreadCount})`, icon: Inbox },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "bg-[#0F4C3A] text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50"
              }`}
            >
              <Icon className="size-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Unified Events & Channels Matrix */}
      {tab === "events" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${
                categoryFilter === "all"
                  ? "bg-[#0F4C3A] text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              الكل ({events.length})
            </button>
            {Object.entries(categories).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${
                  categoryFilter === key
                    ? "bg-[#0F4C3A] text-white"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!canManageRules && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-300">
              وضع العرض فقط — تعديل قنوات وقوالب الإشعارات متاح للمالك ومدير المتجر والمشرفين فقط.
            </div>
          )}

          {eventsLoading && events.length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-slate-500">جاري تحميل الأحداث...</div>
          ) : (
            <div className="grid gap-3">
              {filteredEvents.map((ev) => {
                const aud = audienceBadge(ev.audience);
                const sev = severityPill(ev.severity);
                return (
                  <div
                    key={ev.code}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                      ev.is_active
                        ? "border-slate-200 dark:border-slate-800"
                        : "border-slate-200/60 dark:border-slate-800/60 opacity-65"
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">{ev.name}</h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${aud.cls}`}>
                          {aud.label}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${sev.cls}`}>
                          {sev.label}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">{ev.category_label}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{ev.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(
                        [
                          { field: "in_app_enabled", label: "الموقع", icon: Bell },
                          { field: "device_enabled", label: "الجهاز", icon: MonitorSmartphone },
                          { field: "whatsapp_enabled", label: "واتساب", icon: MessageSquare },
                        ] as const
                      ).map((ch) => {
                        const Icon = ch.icon;
                        const active = ev[ch.field];
                        return (
                          <button
                            key={ch.field}
                            type="button"
                            disabled={!canManageRules || savingCode === ev.code}
                            onClick={() => void toggleEventChannel(ev, ch.field)}
                            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              active
                                ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <Icon className="size-3.5" />
                            <span>{ch.label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          selectEvent(ev);
                          setTab("templates");
                        }}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-xl text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="size-3.5" />
                        <span>القالب</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Unified Templates Studio */}
      {tab === "templates" && selectedEvent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Event Picker Sidebar */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[42rem]">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-black text-slate-800 dark:text-slate-100">
              اختر الحدث لتخصيص قالبه ({events.length})
            </div>
            <div className="sidebar-scroll overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((ev) => (
                <button
                  key={ev.code}
                  type="button"
                  onClick={() => selectEvent(ev)}
                  className={`w-full text-start px-4 py-3 transition-colors cursor-pointer ${
                    ev.code === selectedEvent.code
                      ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-s-4 border-[#0F4C3A]"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{ev.name}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{ev.category_label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Editor + Dual Live Preview */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">{selectedEvent.name}</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedEvent.description}</p>
                </div>
                <select
                  value={draft.severity}
                  onChange={(e) => setDraft((d) => ({ ...d, severity: e.target.value as Severity }))}
                  className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="info">أهمية: معلومة</option>
                  <option value="warning">أهمية: تحذير</option>
                  <option value="critical">أهمية: حرج</option>
                </select>
              </div>

              {/* Variable Chips */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500">المتغيرات المتاحة (اضغط لنسخ):</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedEvent.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(`{${v}}`);
                        showFlash("ok", `تم نسخ المتغير {${v}}`);
                      }}
                      className="px-2 py-1 rounded-lg text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-[#0F4C3A] dark:text-emerald-300 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      {`{${v}}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">عنوان الإشعار (الموقع + الجهاز)</span>
                  <input
                    value={draft.title_template}
                    onChange={(e) => setDraft((d) => ({ ...d, title_template: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">نص الإشعار (الموقع + الجهاز)</span>
                  <textarea
                    rows={2}
                    value={draft.body_template}
                    onChange={(e) => setDraft((d) => ({ ...d, body_template: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs leading-relaxed"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">قالب رسالة واتساب</span>
                  <textarea
                    rows={5}
                    value={draft.whatsapp_template}
                    onChange={(e) => setDraft((d) => ({ ...d, whatsapp_template: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs leading-relaxed"
                  />
                </label>
              </div>

              {/* Dual Live Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2">
                  <p className="text-[10px] font-black text-slate-500 uppercase">معاينة إشعار الموقع / الجهاز</p>
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 flex items-start gap-2.5 shadow-2xs">
                    <span className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A] shrink-0">
                      <BellRing className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white leading-snug">
                        {interpolatePreview(draft.title_template)}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {interpolatePreview(draft.body_template)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-[#e7f8ef] dark:bg-emerald-950/30 p-3.5 space-y-2">
                  <p className="text-[10px] font-black text-emerald-800 dark:text-emerald-300">معاينة رسالة واتساب</p>
                  <div className="rounded-xl bg-white dark:bg-slate-900 p-3 text-[11px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed shadow-2xs">
                    {draft.whatsapp_template ? interpolatePreview(draft.whatsapp_template) : "لا يوجد قالب واتساب لهذا الحدث"}
                  </div>
                </div>
              </div>

              {/* Save + Reset + Test Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canManageRules || savingCode === selectedEvent.code}
                    onClick={() => void handleSaveTemplate()}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold bg-[#0F4C3A] text-white hover:bg-[#0A3A2C] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Save className="size-3.5" />
                    <span>حفظ القالب</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canManageRules || savingCode === selectedEvent.code}
                    onClick={() => void handleResetTemplate()}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>استعادة الافتراضي</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={testWaPhone}
                    disabled={!canManageRules}
                    onChange={(e) => setTestWaPhone(e.target.value)}
                    placeholder="رقم واتساب للتجربة (اختياري)"
                    className="h-9 w-48 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={!canManageRules || testingEvent}
                    onClick={() => void handleTestSelectedEvent()}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="size-3.5" />
                    <span>{testingEvent ? "..." : "اختبار الإرسال"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Full Notification Inbox */}
      {tab === "inbox" && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="size-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث في الإشعارات..."
                  className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                <option value="">كل المستويات</option>
                <option value="critical">حرج فقط</option>
                <option value="warning">تحذير</option>
                <option value="info">معلومة</option>
              </select>
              <button
                type="button"
                onClick={() => setUnreadOnly((v) => !v)}
                className={`h-9 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  unreadOnly
                    ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                غير المقروء فقط
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <CheckCheck className="size-3.5" />
                <span>تحديد الكل كمقروء</span>
              </button>
              <button
                type="button"
                onClick={() => void handleClearRead()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                <span>حذف المقروء</span>
              </button>
              <button
                type="button"
                onClick={() => void loadInbox()}
                className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`size-4 ${inboxLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <div className="p-10 text-center text-xs font-bold text-slate-500">لا توجد إشعارات مطابقة حالياً</div>
            ) : (
              rows.map((row) => {
                const pill = severityPill(row.severity);
                const isUnread = !row.read_at;
                return (
                  <div
                    key={row.id}
                    className={`flex items-start justify-between gap-3 px-4 py-3.5 ${
                      isUnread ? "bg-emerald-50/35 dark:bg-emerald-950/15" : ""
                    }`}
                  >
                    <Link
                      href={sanitizeNotificationHref(row.href)}
                      onClick={() => {
                        if (isUnread) void handleMarkRead(row.id);
                      }}
                      className="min-w-0 flex-1 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${pill.cls}`}>{pill.label}</span>
                        <p className={`text-xs ${isUnread ? "font-black text-slate-950 dark:text-white" : "font-bold text-slate-700 dark:text-slate-300"}`}>
                          {row.title}
                        </p>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {formatRelativeArabicTime(row.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{row.body}</p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRow(row.id)}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

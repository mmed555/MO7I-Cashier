"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CheckCheck,
  FileText,
  History,
  Inbox,
  MessageSquare,
  MonitorSmartphone,
  Paperclip,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  formatRelativeArabicTime,
  playNotificationChime,
  sanitizeNotificationHref,
} from "@/lib/notifications-client";
import type { DocumentType } from "@/lib/invoice-template-types";
import { DOCUMENT_TYPE_MAP } from "@/lib/invoice-template-types";
import type {
  TemplatePreviewSample,
  TemplateVariableMeta,
} from "@/components/templates/TemplateRevisionsDrawer";

export type NotificationSection = "events" | "messages" | "inbox";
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

export interface UnifiedEventRule {
  code: string;
  category: string;
  category_label: string;
  name: string;
  description: string;
  audience: "staff" | "admin" | "customer" | "both";
  severity: Severity;
  default_severity: Severity;
  branch_id?: number | null;
  is_branch_override?: boolean;
  is_active: boolean;
  in_app_enabled: boolean;
  device_enabled: boolean;
  whatsapp_enabled: boolean;
  whatsapp_attach_pdf?: boolean;
  whatsapp_template_code: string | null;
  whatsapp_template_source?: "event_rule" | "whatsapp_library" | "default";
  invoice_doc_type?: DocumentType | null;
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

export interface NotificationsStudioStats {
  totalEvents: number;
  activeEvents: number;
  waEnabledEvents: number;
  unreadInbox: number;
}

export interface NotificationsStudioProps {
  section: NotificationSection;
  initialEventCode?: string | null;
  refreshSignal?: number;
  selectedBranchId?: number | null;
  selectedBranchName?: string | null;
  variablesCatalog?: TemplateVariableMeta[];
  previewSample?: TemplatePreviewSample | null;
  onStatsChange?: (stats: NotificationsStudioStats) => void;
  onOpenMessageEditor?: (eventCode: string) => void;
  onOpenWhatsAppTemplate?: (waCode: string) => void;
  onOpenInvoiceTemplate?: (docType: DocumentType) => void;
  onOpenRevisions?: (event: UnifiedEventRule) => void;
  onWhatsAppSynced?: () => void;
}

function interpolatePreview(template: string, varsMap: Record<string, string>): string {
  if (!template) return "";
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => varsMap[key] ?? `{${key}}`);
}

function audienceBadge(audience: UnifiedEventRule["audience"]) {
  switch (audience) {
    case "customer":
      return {
        label: "للعميل",
        cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
      };
    case "admin":
      return {
        label: "للإدارة",
        cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
      };
    case "staff":
      return {
        label: "لفريق العمل",
        cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
      };
    default:
      return {
        label: "الإدارة + العميل",
        cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
      };
  }
}

function severityPill(severity: Severity) {
  if (severity === "critical") {
    return { label: "حرج", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300" };
  }
  if (severity === "warning") {
    return { label: "تحذير", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300" };
  }
  return { label: "معلومة", cls: "bg-emerald-100 text-[#0F4C3A] dark:bg-emerald-950/70 dark:text-emerald-300" };
}

function waSourceMeta(source?: UnifiedEventRule["whatsapp_template_source"]) {
  if (source === "event_rule") {
    return {
      label: "مزامن مع القالب",
      cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    };
  }
  if (source === "whatsapp_library") {
    return {
      label: "من مكتبة واتساب",
      cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    };
  }
  return {
    label: "القالب الافتراضي",
    cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };
}

export function NotificationsStudio({
  section,
  initialEventCode = null,
  refreshSignal = 0,
  selectedBranchId = null,
  selectedBranchName = null,
  variablesCatalog = [],
  previewSample = null,
  onStatsChange,
  onOpenMessageEditor,
  onOpenWhatsAppTemplate,
  onOpenInvoiceTemplate,
  onOpenRevisions,
  onWhatsAppSynced,
}: NotificationsStudioProps) {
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
  const [localVariables, setLocalVariables] = useState<TemplateVariableMeta[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [rulesReady, setRulesReady] = useState(true);
  const [canManageRules, setCanManageRules] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [eventSearch, setEventSearch] = useState("");
  const [previewDataMode, setPreviewDataMode] = useState<"real" | "sample">("real");
  const [selectedCode, setSelectedCode] = useState<string>(initialEventCode || "new_delivery_order");
  const selectedCodeRef = useRef<string>(initialEventCode || "new_delivery_order");
  const [draft, setDraft] = useState<{
    severity: Severity;
    title_template: string;
    body_template: string;
    whatsapp_template: string;
    whatsapp_attach_pdf: boolean;
  }>({
    severity: "info",
    title_template: "",
    body_template: "",
    whatsapp_template: "",
    whatsapp_attach_pdf: true,
  });
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [testWaPhone, setTestWaPhone] = useState("");
  const [testingEvent, setTestingEvent] = useState(false);
  const lastFocusedFieldRef = useRef<"title_template" | "body_template" | "whatsapp_template">("whatsapp_template");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const bodyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const waInputRef = useRef<HTMLTextAreaElement | null>(null);

  const effectiveVariables = useMemo(
    () => (variablesCatalog.length > 0 ? variablesCatalog : localVariables),
    [variablesCatalog, localVariables],
  );

  const variableLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const v of effectiveVariables) {
      map[v.key] = v.label;
    }
    return map;
  }, [effectiveVariables]);

  const activePreviewVars = useMemo(() => {
    const fallback: Record<string, string> = {};
    for (const v of effectiveVariables) {
      fallback[v.key] = v.sample;
    }
    if (previewDataMode === "real" && previewSample?.vars) {
      return { ...fallback, ...previewSample.vars };
    }
    return fallback;
  }, [effectiveVariables, previewDataMode, previewSample]);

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
      whatsapp_attach_pdf: Boolean(ev.whatsapp_attach_pdf),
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
      const params = new URLSearchParams();
      if (selectedBranchId !== null) {
        params.set("branch_id", String(selectedBranchId));
      }
      const qs = params.toString();
      const res = await fetch(`${API_BASE}/notifications/events${qs ? `?${qs}` : ""}`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: {
          categories?: Record<string, string>;
          events?: UnifiedEventRule[];
          variables_catalog?: TemplateVariableMeta[];
          rules_table_ready?: boolean;
          can_manage_rules?: boolean;
        };
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        const list = json.data.events ?? [];
        setCategories(json.data.categories ?? {});
        setEvents(list);
        if (Array.isArray(json.data.variables_catalog)) {
          setLocalVariables(json.data.variables_catalog);
        }
        setRulesReady(json.data.rules_table_ready ?? true);
        setCanManageRules(json.data.can_manage_rules ?? true);
        if (list.length > 0) {
          const targetCode = initialEventCode || selectedCodeRef.current;
          const matched = list.find((e) => e.code === targetCode) ?? list[0];
          selectedCodeRef.current = matched.code;
          setSelectedCode(matched.code);
          syncDraftFromEvent(matched);
        }
      }
    } finally {
      setEventsLoading(false);
    }
  }, [initialEventCode, selectedBranchId, syncDraftFromEvent]);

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
  }, [loadEvents, refreshSignal]);

  useEffect(() => {
    if (!initialEventCode || events.length === 0) return;
    const found = events.find((e) => e.code === initialEventCode);
    if (!found || selectedCodeRef.current === found.code) return;
    const timer = window.setTimeout(() => {
      selectEvent(found);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialEventCode, events, selectEvent]);

  const activeCount = useMemo(
    () =>
      events.filter((e) => e.is_active && (e.in_app_enabled || e.device_enabled || e.whatsapp_enabled)).length,
    [events],
  );
  const waEnabledCount = useMemo(() => events.filter((e) => e.is_active && e.whatsapp_enabled).length, [events]);

  useEffect(() => {
    onStatsChange?.({
      totalEvents: events.length,
      activeEvents: activeCount,
      waEnabledEvents: waEnabledCount,
      unreadInbox: unreadCount,
    });
  }, [events.length, activeCount, waEnabledCount, unreadCount, onStatsChange]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.code === selectedCode) ?? events[0] ?? null,
    [events, selectedCode],
  );

  const toggleEventChannel = async (
    event: UnifiedEventRule,
    field: "is_active" | "in_app_enabled" | "device_enabled" | "whatsapp_enabled" | "whatsapp_attach_pdf",
  ) => {
    const nextVal = !event[field];
    setEvents((prev) =>
      prev.map((item) => (item.code === event.code ? { ...item, [field]: nextVal } : item)),
    );
    if (selectedCodeRef.current === event.code && field === "whatsapp_attach_pdf") {
      setDraft((prev) => ({ ...prev, whatsapp_attach_pdf: nextVal }));
    }
    setSavingCode(event.code);
    try {
      const payload: Record<string, unknown> = { [field]: nextVal };
      if (selectedBranchId !== null) {
        payload.branch_id = selectedBranchId;
      }
      const res = await fetch(`${API_BASE}/notifications/events/${event.code}`, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: UnifiedEventRule;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === event.code ? json.data! : i)));
        showFlash("ok", json.message ?? "تم تحديث القناة بنجاح");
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
      const payload: Record<string, unknown> = { ...draft };
      if (selectedBranchId !== null) {
        payload.branch_id = selectedBranchId;
      }
      const res = await fetch(`${API_BASE}/notifications/events/${selectedEvent.code}`, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: UnifiedEventRule;
        whatsapp_template_synced?: boolean;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === selectedEvent.code ? json.data! : i)));
        syncDraftFromEvent(json.data);
        showFlash(
          "ok",
          json.message ?? "تم حفظ القالب الموحّد بنجاح",
        );
        if (json.whatsapp_template_synced) {
          onWhatsAppSynced?.();
        }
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
      const qs = selectedBranchId !== null ? `?branch_id=${selectedBranchId}` : "";
      const res = await fetch(`${API_BASE}/notifications/events/${selectedEvent.code}${qs}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: UnifiedEventRule;
      } | null;
      if (res.ok && json?.status === "success" && json.data) {
        setEvents((prev) => prev.map((i) => (i.code === selectedEvent.code ? json.data! : i)));
        syncDraftFromEvent(json.data);
        showFlash("ok", json.message ?? "تمت استعادة القالب الافتراضي");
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
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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
        showFlash("ok", `تم إرسال تجربة الحدث داخل الموقع وعلى الجهاز${waStatus}`);
        void loadInbox();
      } else {
        showFlash("err", "تعذّر إرسال التجربة");
      }
    } finally {
      setTestingEvent(false);
    }
  };

  const insertVariableIntoFocusedField = (variable: string) => {
    const token = `{${variable}}`;
    const field = lastFocusedFieldRef.current;
    const el =
      field === "title_template"
        ? titleInputRef.current
        : field === "body_template"
          ? bodyInputRef.current
          : waInputRef.current;

    if (!el || !canManageRules) {
      void navigator.clipboard?.writeText(token);
      showFlash("ok", `تم نسخ المتغير ${token}`);
      return;
    }

    const start = el.selectionStart ?? draft[field].length;
    const end = el.selectionEnd ?? start;
    const nextValue = draft[field].slice(0, start) + token + draft[field].slice(end);
    setDraft((prev) => ({ ...prev, [field]: nextValue }));
    void navigator.clipboard?.writeText(token);
    showFlash("ok", `تم إدراج ونسخ المتغير ${token}`);

    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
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
    const q = eventSearch.trim().toLowerCase();
    return events.filter((e) => {
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        (e.whatsapp_template_code?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [events, categoryFilter, eventSearch]);

  return (
    <div className="space-y-4">
      {!rulesReady && section !== "inbox" && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-4 py-3 text-xs font-bold text-amber-900 dark:text-amber-200">
          تنبيه: جدول <code>notification_event_rules</code> غير مُنشأ بعد على قاعدة البيانات. شغّل{" "}
          <code>php artisan migrate</code> لتفعيل حفظ تعديلات القنوات والقوالب.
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

      {/* SECTION: Events & Channels Matrix */}
      {section === "events" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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

            <div className="relative min-w-[240px]">
              <Search className="size-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="ابحث باسم الحدث أو كود القالب..."
                className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
          </div>

          {!canManageRules && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-300">
              وضع العرض فقط — تعديل قنوات وقوالب الإشعارات متاح للمالك ومدير المتجر والمشرفين فقط.
            </div>
          )}

          {eventsLoading && events.length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-slate-500">جاري تحميل الأحداث...</div>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs font-bold text-slate-500">
              لا توجد أحداث مطابقة للبحث الحالي
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredEvents.map((ev) => {
                const aud = audienceBadge(ev.audience);
                const sev = severityPill(ev.severity);
                const docMeta = ev.invoice_doc_type ? DOCUMENT_TYPE_MAP[ev.invoice_doc_type] : null;
                return (
                  <div
                    key={ev.code}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 transition-colors ${
                      ev.is_active
                        ? "border-slate-200 dark:border-slate-800"
                        : "border-slate-200/60 dark:border-slate-800/60 opacity-65"
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">{ev.name}</h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${aud.cls}`}>
                          {aud.label}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${sev.cls}`}>
                          {sev.label}
                        </span>
                        {selectedBranchId !== null && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              ev.is_branch_override
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800"
                                : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                            }`}
                          >
                            {ev.is_branch_override ? `مخصص لفرع ${selectedBranchName ?? ""}` : "موروث من العام"}
                          </span>
                        )}
                        <span className="text-[10px] font-bold text-slate-400">{ev.category_label}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{ev.description}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {ev.whatsapp_template_code && (
                          <button
                            type="button"
                            onClick={() => onOpenWhatsAppTemplate?.(ev.whatsapp_template_code!)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 cursor-pointer"
                            title="افتح هذا القالب في مكتبة واتساب"
                          >
                            <MessageSquare className="size-3" />
                            <span>واتساب:</span>
                            <code className="font-mono" dir="ltr">
                              {ev.whatsapp_template_code}
                            </code>
                          </button>
                        )}
                        {ev.invoice_doc_type && docMeta && (
                          <button
                            type="button"
                            onClick={() => onOpenInvoiceTemplate?.(ev.invoice_doc_type!)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 cursor-pointer"
                            title="افتح قالب الطباعة PDF المرتبط بهذا الحدث"
                          >
                            <Printer className="size-3" />
                            <span>PDF: {docMeta.shortLabelAr}</span>
                          </button>
                        )}
                      </div>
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
                      {ev.invoice_doc_type && (
                        <button
                          type="button"
                          disabled={!canManageRules || savingCode === ev.code || !ev.whatsapp_enabled}
                          onClick={() => void toggleEventChannel(ev, "whatsapp_attach_pdf")}
                          title="إرفاق ملف الفاتورة PDF تلقائياً مع رسالة واتساب"
                          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            ev.whatsapp_attach_pdf && ev.whatsapp_enabled
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <Paperclip className="size-3.5" />
                          <span>إرفاق PDF</span>
                        </button>
                      )}
                      {onOpenRevisions && (
                        <button
                          type="button"
                          onClick={() => onOpenRevisions(ev)}
                          title="سجل النسخ والتراجع"
                          className="inline-flex size-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                        >
                          <History className="size-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          selectEvent(ev);
                          onOpenMessageEditor?.(ev.code);
                        }}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-xl text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="size-3.5" />
                        <span>تحرير القالب</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: Unified Messages Studio */}
      {section === "messages" && selectedEvent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Event Picker Sidebar */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[44rem]">
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-black text-slate-800 dark:text-slate-100">
                اختر الحدث لتخصيص قالبه ({events.length})
              </p>
              <div className="relative">
                <Search className="size-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5" />
                <input
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="بحث سريع..."
                  className="w-full h-8 ps-8 pe-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                />
              </div>
            </div>
            <div className="sidebar-scroll overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEvents.map((ev) => (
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
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{ev.name}</p>
                    <div className="flex items-center gap-1 shrink-0">
                      {selectedBranchId !== null && ev.is_branch_override && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          فرع
                        </span>
                      )}
                      {ev.is_customized && (
                        <span className="size-2 rounded-full bg-[#22C55E]" title="مخصص" />
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{ev.category_label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Editor + Dual Live Preview */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-black text-slate-900 dark:text-white">{selectedEvent.name}</h2>
                    {selectedEvent.whatsapp_template_code && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          waSourceMeta(selectedEvent.whatsapp_template_source).cls
                        }`}
                      >
                        {waSourceMeta(selectedEvent.whatsapp_template_source).label}
                      </span>
                    )}
                    {selectedBranchId !== null && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          selectedEvent.is_branch_override
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800"
                            : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                        }`}
                      >
                        {selectedEvent.is_branch_override
                          ? `مخصص لفرع ${selectedBranchName ?? ""}`
                          : "موروث من القاعدة العامة"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedEvent.description}</p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {selectedEvent.whatsapp_template_code && (
                      <button
                        type="button"
                        onClick={() => onOpenWhatsAppTemplate?.(selectedEvent.whatsapp_template_code!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 cursor-pointer"
                      >
                        <MessageSquare className="size-3" />
                        <span>فتح في مكتبة واتساب</span>
                      </button>
                    )}
                    {selectedEvent.invoice_doc_type && DOCUMENT_TYPE_MAP[selectedEvent.invoice_doc_type] && (
                      <button
                        type="button"
                        onClick={() => onOpenInvoiceTemplate?.(selectedEvent.invoice_doc_type!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 cursor-pointer"
                      >
                        <Printer className="size-3" />
                        <span>تعديل PDF: {DOCUMENT_TYPE_MAP[selectedEvent.invoice_doc_type].shortLabelAr}</span>
                      </button>
                    )}
                    {onOpenRevisions && (
                      <button
                        type="button"
                        onClick={() => onOpenRevisions(selectedEvent)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <History className="size-3" />
                        <span>سجل النسخ</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedEvent.invoice_doc_type && (
                    <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.whatsapp_attach_pdf}
                        disabled={!canManageRules}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, whatsapp_attach_pdf: e.target.checked }))
                        }
                      />
                      <Paperclip className="size-3.5" />
                      <span>إرفاق PDF تلقائياً</span>
                    </label>
                  )}
                  <select
                    value={draft.severity}
                    disabled={!canManageRules}
                    onChange={(e) => setDraft((d) => ({ ...d, severity: e.target.value as Severity }))}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold disabled:opacity-50"
                  >
                    <option value="info">أهمية: معلومة</option>
                    <option value="warning">أهمية: تحذير</option>
                    <option value="critical">أهمية: حرج</option>
                  </select>
                </div>
              </div>

              {/* Variable Chips (labels sourced from Backend API) */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500">
                  المتغيرات المتاحة (اضغط للإدراج داخل الحقل المحدد أو النسخ):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedEvent.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVariableIntoFocusedField(v)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-[#0F4C3A] dark:text-emerald-300 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      <span className="font-mono" dir="ltr">{`{${v}}`}</span>
                      {variableLabelMap[v] && (
                        <span className="text-slate-400 font-sans">· {variableLabelMap[v]}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    عنوان الإشعار (الموقع + الجهاز)
                  </span>
                  <input
                    ref={titleInputRef}
                    value={draft.title_template}
                    disabled={!canManageRules}
                    onFocus={() => {
                      lastFocusedFieldRef.current = "title_template";
                    }}
                    onChange={(e) => setDraft((d) => ({ ...d, title_template: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold disabled:opacity-60"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    نص الإشعار (الموقع + الجهاز)
                  </span>
                  <textarea
                    ref={bodyInputRef}
                    rows={2}
                    value={draft.body_template}
                    disabled={!canManageRules}
                    onFocus={() => {
                      lastFocusedFieldRef.current = "body_template";
                    }}
                    onChange={(e) => setDraft((d) => ({ ...d, body_template: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs leading-relaxed disabled:opacity-60"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      قالب رسالة واتساب
                    </span>
                    {selectedEvent.whatsapp_template_code && (
                      <span className="text-[10px] text-slate-500">
                        {selectedBranchId !== null
                          ? "تخصيص الفرع مستقل ولا يغيّر مكتبة واتساب العامة"
                          : `يُزامَن تلقائياً مع مكتبة واتساب (${selectedEvent.whatsapp_template_code})`}
                      </span>
                    )}
                  </div>
                  <textarea
                    ref={waInputRef}
                    rows={5}
                    value={draft.whatsapp_template}
                    disabled={!canManageRules}
                    onFocus={() => {
                      lastFocusedFieldRef.current = "whatsapp_template";
                    }}
                    onChange={(e) => setDraft((d) => ({ ...d, whatsapp_template: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs leading-relaxed disabled:opacity-60"
                  />
                </label>
              </div>

              {/* Dual Live Preview + Real/Sample Data Toggle */}
              <div className="space-y-2.5 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    <Sparkles className="size-3.5 text-[#0F4C3A] dark:text-emerald-300" />
                    <span>
                      {previewDataMode === "real" && previewSample?.source_label
                        ? previewSample.source_label
                        : "معاينة باستخدام بيانات نموذجية"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setPreviewDataMode("real")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        previewDataMode === "real"
                          ? "bg-[#0F4C3A] text-white"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      بيانات فعلية
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDataMode("sample")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        previewDataMode === "sample"
                          ? "bg-[#0F4C3A] text-white"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      بيانات تجريبية
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2">
                    <p className="text-[10px] font-black text-slate-500 uppercase">معاينة إشعار الموقع / الجهاز</p>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 flex items-start gap-2.5 shadow-2xs">
                      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A] shrink-0">
                        <BellRing className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white leading-snug">
                          {interpolatePreview(draft.title_template, activePreviewVars)}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {interpolatePreview(draft.body_template, activePreviewVars)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-[#e7f8ef] dark:bg-emerald-950/30 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-black text-emerald-800 dark:text-emerald-300">معاينة رسالة واتساب</p>
                      {selectedEvent.invoice_doc_type && draft.whatsapp_attach_pdf && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[9px] font-bold">
                          <Paperclip className="size-2.5" />
                          مرفق PDF
                        </span>
                      )}
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 p-3 text-[11px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed shadow-2xs">
                      {draft.whatsapp_template
                        ? interpolatePreview(draft.whatsapp_template, activePreviewVars)
                        : "لا يوجد قالب واتساب لهذا الحدث"}
                    </div>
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
                    <span>{selectedBranchId !== null ? "حفظ تخصيص الفرع" : "حفظ ومزامنة القالب"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canManageRules || savingCode === selectedEvent.code}
                    onClick={() => void handleResetTemplate()}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>
                      {selectedBranchId !== null && selectedEvent.is_branch_override
                        ? "إلغاء تخصيص الفرع"
                        : "استعادة الافتراضي"}
                    </span>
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

      {/* SECTION: Notification Inbox */}
      {section === "inbox" && (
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
              <div className="p-10 text-center text-xs font-bold text-slate-500">
                <Inbox className="size-8 mx-auto mb-2 text-slate-300" />
                لا توجد إشعارات مطابقة حالياً
              </div>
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
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${pill.cls}`}>
                          {pill.label}
                        </span>
                        <p
                          className={`text-xs ${
                            isUnread ? "font-black text-slate-950 dark:text-white" : "font-bold text-slate-700 dark:text-slate-300"
                          }`}
                        >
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

export default NotificationsStudio;

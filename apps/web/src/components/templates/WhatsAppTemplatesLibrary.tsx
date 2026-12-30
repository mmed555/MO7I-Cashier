"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  File,
  FileText,
  History,
  Image as ImageIcon,
  MessageSquare,
  Pencil,
  Plus,
  Power,
  Printer,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type { WhatsAppResolvedStore, WhatsAppTemplate } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENT_TYPE_MAP, type DocumentType } from "@/lib/invoice-template-types";
import type {
  TemplatePreviewSample,
  TemplateVariableMeta,
} from "@/components/templates/TemplateRevisionsDrawer";

const BRAND_SIGNATURE = "تم بواسطة مقترن كاشير";
const SAMPLE_REPLY_HINT = "أضف هذا الرقم لجهات اتصالك لتصلك فواتيرك وتحديثات طلباتك مباشرة.";

const CATEGORY_META: Record<string, { label: string; badgeClass: string }> = {
  transactional: {
    label: "المعاملات والفواتير",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  reminder: {
    label: "تذكيرات وتنبيهات",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  marketing: {
    label: "التسويق والعروض",
    badgeClass: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  },
  otp: {
    label: "رمز التحقق (OTP)",
    badgeClass: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  },
  custom: {
    label: "مخصص",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

const CORE_AUTOMATION_CODES = ["invoice_receipt", "debt_reminder", "maintenance_update", "order_ready"];

const MEDIA_LABELS: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  none: { label: "نص فقط", icon: MessageSquare },
  pdf: { label: "PDF", icon: FileText },
  image: { label: "صورة", icon: ImageIcon },
  document: { label: "مستند", icon: File },
};

interface CanonicalTemplateMeta {
  code: string;
  name: string;
  category: string;
  media_type: WhatsAppTemplate["media_type"];
  message_body: string;
}

interface EventLinkMeta {
  code: string;
  name: string;
  category: string;
  category_label: string;
  invoice_doc_type: DocumentType | null;
}

export interface WhatsAppTemplatesLibraryProps {
  highlightCode?: string | null;
  refreshSignal?: number;
  variablesCatalog?: TemplateVariableMeta[];
  previewSample?: TemplatePreviewSample | null;
  onOpenEvent?: (eventCode: string) => void;
  onOpenInvoiceTemplate?: (docType: DocumentType) => void;
  onOpenRevisions?: (template: WhatsAppTemplate) => void;
  onEventsSynced?: () => void;
  onCountChange?: (counts: { total: number; active: number; canonicalTotal: number }) => void;
}

type ConfirmModalState =
  | { kind: "delete"; template: WhatsAppTemplate }
  | { kind: "overwrite_upgrade"; count: number }
  | null;

function renderPreview(
  body: string,
  variables: TemplateVariableMeta[],
  resolvedStore?: WhatsAppResolvedStore | null,
  options?: {
    showDecorators?: boolean;
    channel?: "unofficial" | "meta_cloud";
    includeBranding?: boolean;
    includeReplyHint?: boolean;
    category?: string;
    realVars?: Record<string, string> | null;
  },
): string {
  let out = body;
  for (const v of variables) {
    let val = options?.realVars?.[v.key] ?? v.sample;
    if (resolvedStore) {
      if (v.token === "{store_name}" && resolvedStore.store_name && !options?.realVars?.store_name) {
        val = resolvedStore.store_name;
      }
      if (v.token === "{store_url}" && resolvedStore.store_url && !options?.realVars?.store_url) {
        val = resolvedStore.store_url;
      }
      if (v.token === "{support_phone}" && resolvedStore.support_phone && !options?.realVars?.support_phone) {
        val = resolvedStore.support_phone;
      }
    }
    out = out.split(v.token).join(val);
  }

  if (options?.showDecorators && out.trim() !== "") {
    const isUnofficial = options.channel !== "meta_cloud";
    const isOtp = options.category === "otp";
    if (
      isUnofficial &&
      !isOtp &&
      (options.includeReplyHint ?? true) &&
      !out.includes("إيقاف") &&
      !out.includes("لجهات الاتصال")
    ) {
      out += `\n\n${SAMPLE_REPLY_HINT}`;
    }
    if ((options.includeBranding ?? true) && !out.includes("مقترن كاشير")) {
      out += `\n\n— ${BRAND_SIGNATURE}`;
    }
  }

  return out;
}

function readApiError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && "message" in payload) {
    const msg = (payload as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

export function WhatsAppTemplatesLibrary({
  highlightCode = null,
  refreshSignal = 0,
  variablesCatalog = [],
  previewSample = null,
  onOpenEvent,
  onOpenInvoiceTemplate,
  onOpenRevisions,
  onEventsSynced,
  onCountChange,
}: WhatsAppTemplatesLibraryProps) {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [canonicalTemplates, setCanonicalTemplates] = useState<CanonicalTemplateMeta[]>([]);
  const [eventLinks, setEventLinks] = useState<Record<string, EventLinkMeta[]>>({});
  const [localVariables, setLocalVariables] = useState<TemplateVariableMeta[]>([]);
  const [resolvedStore, setResolvedStore] = useState<WhatsAppResolvedStore | null>(null);
  const [includeBranding, setIncludeBranding] = useState(true);
  const [includeReplyHint, setIncludeReplyHint] = useState(true);
  const [previewChannel, setPreviewChannel] = useState<"unofficial" | "meta_cloud">("unofficial");
  const [previewDataMode, setPreviewDataMode] = useState<"real" | "sample">("real");
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [search, setSearch] = useState(highlightCode || "");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">("rendered");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmModalState>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    category: "transactional",
    media_type: "none" as WhatsAppTemplate["media_type"],
    message_body: "",
    is_active: true,
  });

  const effectiveVariables = useMemo(
    () => (variablesCatalog.length > 0 ? variablesCatalog : localVariables),
    [variablesCatalog, localVariables],
  );
  const activeRealVars = previewDataMode === "real" ? previewSample?.vars ?? null : null;

  const notify = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, autoRes] = await Promise.all([
        fetch(`${API_BASE}/whatsapp/templates`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/whatsapp/automation-settings`, { headers: getAuthHeaders() }),
      ]);
      const json = (await tplRes.json().catch(() => ({}))) as {
        data?: WhatsAppTemplate[];
        meta?: {
          canonical_templates?: CanonicalTemplateMeta[];
          event_links?: Record<string, EventLinkMeta[]>;
          variables_catalog?: TemplateVariableMeta[];
        };
      };
      if (tplRes.ok) {
        const list = Array.isArray(json.data) ? json.data : [];
        setTemplates(list);
        if (Array.isArray(json.meta?.canonical_templates)) {
          setCanonicalTemplates(json.meta.canonical_templates);
        }
        if (json.meta?.event_links && typeof json.meta.event_links === "object") {
          setEventLinks(json.meta.event_links);
        }
        if (Array.isArray(json.meta?.variables_catalog)) {
          setLocalVariables(json.meta.variables_catalog);
        }
      } else {
        notify("error", readApiError(json, "تعذر تحميل القوالب (قد لا تملك صلاحية إدارة واتساب)."));
      }
      if (autoRes.ok) {
        const autoJson = (await autoRes.json().catch(() => ({}))) as {
          resolved_store?: WhatsAppResolvedStore;
          data?: { include_branding_footer?: boolean; include_reply_hint?: boolean };
        };
        if (autoJson.resolved_store) setResolvedStore(autoJson.resolved_store);
        if (autoJson.data) {
          setIncludeBranding(Boolean(autoJson.data.include_branding_footer ?? true));
          setIncludeReplyHint(Boolean(autoJson.data.include_reply_hint ?? true));
        }
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchTemplates();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchTemplates, refreshSignal]);

  useEffect(() => {
    if (!highlightCode) return;
    const timer = window.setTimeout(() => {
      setSearch(highlightCode);
      setCategoryFilter("all");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [highlightCode]);

  useEffect(() => {
    onCountChange?.({
      total: templates.length,
      active: templates.filter((t) => t.is_active).length,
      canonicalTotal: canonicalTemplates.length,
    });
  }, [templates, canonicalTemplates.length, onCountChange]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (categoryFilter !== "all" && tpl.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.code.toLowerCase().includes(q) ||
        tpl.message_body.toLowerCase().includes(q)
      );
    });
  }, [templates, search, categoryFilter]);

  const canonicalCodeSet = useMemo(
    () => new Set(canonicalTemplates.map((c) => c.code)),
    [canonicalTemplates],
  );

  const stats = useMemo(() => {
    return {
      total: templates.length,
      active: templates.filter((t) => t.is_active).length,
      inactive: templates.filter((t) => !t.is_active).length,
      automated: templates.filter((t) => canonicalCodeSet.has(t.code) || (eventLinks[t.code]?.length ?? 0) > 0)
        .length,
    };
  }, [templates, canonicalCodeSet, eventLinks]);

  const missingCoreTemplates = useMemo(() => {
    return CORE_AUTOMATION_CODES.filter((code) => {
      const tpl = templates.find((t) => t.code === code);
      return !tpl || !tpl.is_active;
    }).map((code) => canonicalTemplates.find((c) => c.code === code)?.name || code);
  }, [templates, canonicalTemplates]);

  const missingCanonicalCount = useMemo(() => {
    const existingCodes = new Set(templates.map((t) => t.code));
    return canonicalTemplates.filter((c) => !existingCodes.has(c.code)).length;
  }, [templates, canonicalTemplates]);

  const runSeedDefaults = async (overwrite: boolean) => {
    if (overwrite) setUpgrading(true);
    else setSeeding(true);

    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates/seed-defaults`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ overwrite }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: string;
        synced_events_count?: number;
      };
      if (res.ok) {
        const extraSync =
          overwrite && (json.synced_events_count ?? 0) > 0
            ? ` + تمت مزامنة ${json.synced_events_count} حدث مرتبط`
            : "";
        notify(
          "success",
          (json.message || (overwrite ? "تم تحديث القوالب للصياغة الجديدة." : "تمت إضافة القوالب الجاهزة.")) +
            extraSync,
        );
        void fetchTemplates();
        if (overwrite && (json.synced_events_count ?? 0) > 0) {
          onEventsSynced?.();
        }
      } else {
        notify("error", readApiError(json, "تعذر تحديث القوالب الجاهزة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSeeding(false);
      setUpgrading(false);
      setConfirmState(null);
    }
  };

  const openCreateModal = (preset?: CanonicalTemplateMeta) => {
    setEditingId(null);
    setForm({
      name: preset ? preset.name : "",
      code: preset ? preset.code : "",
      category: preset ? preset.category : "transactional",
      media_type: preset ? preset.media_type : "none",
      message_body: preset
        ? preset.message_body
        : "مرحباً {client_name}، شكراً لتسوقك من *{store_name}*!\n\n🧾 رقم الفاتورة: *#{invoice_no}*\n💰 الإجمالي: *{amount}*\n📅 التاريخ: {date}\n📄 رابط الفاتورة (PDF): {pdf_url}\n\n🌐 متجرنا: {store_url}\n📞 الدعم: {support_phone}",
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (tpl: WhatsAppTemplate) => {
    setEditingId(tpl.id);
    setForm({
      name: tpl.name,
      code: tpl.code,
      category: tpl.category,
      media_type: tpl.media_type,
      message_body: tpl.message_body,
      is_active: tpl.is_active,
    });
    setModalOpen(true);
  };

  const openDuplicateModal = (tpl: WhatsAppTemplate) => {
    setEditingId(null);
    setForm({
      name: `${tpl.name} (نسخة)`,
      code: `${tpl.code}_copy`,
      category: tpl.category,
      media_type: tpl.media_type,
      message_body: tpl.message_body,
      is_active: true,
    });
    setModalOpen(true);
  };

  const insertVariable = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setForm((prev) => ({
        ...prev,
        message_body: prev.message_body ? `${prev.message_body} ${token}` : token,
      }));
      return;
    }

    const start = el.selectionStart ?? form.message_body.length;
    const end = el.selectionEnd ?? start;
    const nextValue = form.message_body.slice(0, start) + token + form.message_body.slice(end);
    setForm((prev) => ({ ...prev, message_body: nextValue }));

    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId
        ? `${API_BASE}/whatsapp/templates/${editingId}`
        : `${API_BASE}/whatsapp/templates`;
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: string;
        synced_events_count?: number;
      };
      if (res.ok) {
        setModalOpen(false);
        notify(
          "success",
          json.message || (editingId ? "تم تحديث القالب بنجاح." : "تم إنشاء القالب بنجاح."),
        );
        void fetchTemplates();
        if ((json.synced_events_count ?? 0) > 0) {
          onEventsSynced?.();
        }
      } else {
        notify("error", readApiError(json, "تعذر حفظ القالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (tpl: WhatsAppTemplate) => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates/${tpl.id}`, {
        method: "PUT",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_active: !tpl.is_active }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setTemplates((prev) =>
          prev.map((item) => (item.id === tpl.id ? { ...item, is_active: !tpl.is_active } : item)),
        );
        notify("success", !tpl.is_active ? "تم تفعيل القالب." : "تم تعطيل القالب.");
        onEventsSynced?.();
      } else {
        notify("error", readApiError(json, "تعذر تحديث حالة القالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const confirmDelete = async (tpl: WhatsAppTemplate) => {
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates/${tpl.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
        notify("success", "تم حذف القالب بنجاح.");
        onEventsSynced?.();
      } else {
        notify("error", readApiError(json, "تعذر حذف القالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setDeleting(false);
      setConfirmState(null);
    }
  };

  const handleCopyBody = async (tpl: WhatsAppTemplate) => {
    try {
      await navigator.clipboard.writeText(tpl.message_body);
      setCopiedId(tpl.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === tpl.id ? null : prev)), 2000);
    } catch {
      notify("error", "تعذر نسخ نص القالب.");
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="size-4 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span>
              مكتبة قوالب واتساب والحملات ({templates.length} محفوظ / {canonicalTemplates.length} قياسي)
            </span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            أي تعديل على قالب مرتبط بحدث يُزامَن تلقائياً مع قواعد وإشعارات النظام لمنع اختلاف النصوص.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runSeedDefaults(false)}
            disabled={seeding || upgrading}
            className="px-3.5 py-2 rounded-xl border border-[#0F4C3A]/30 bg-[#0F4C3A]/5 hover:bg-[#0F4C3A]/10 text-[#0F4C3A] dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {seeding ? <RefreshCw className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            <span>
              {missingCanonicalCount > 0
                ? `إضافة القوالب الناقصة (${missingCanonicalCount})`
                : "فحص القوالب القياسية"}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setConfirmState({
                kind: "overwrite_upgrade",
                count: canonicalTemplates.length || 20,
              })
            }
            disabled={seeding || upgrading}
            className="px-3.5 py-2 rounded-xl border border-amber-300/70 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {upgrading ? <RefreshCw className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            <span>ترقية للصياغة الموحّدة</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>قالب جديد</span>
          </button>
        </div>
      </div>

      {/* Missing Core Automation Templates Banner */}
      {!loading && missingCoreTemplates.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
            <div>
              <strong>تنبيه قوالب الأتمتة الأساسية:</strong> القوالب التالية غير مفعّلة أو غير موجودة (
              {missingCoreTemplates.join("، ")}). سيستخدم النظام الصياغة الافتراضية تلقائياً لحين إضافتها أو تفعيلها.
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runSeedDefaults(false)}
            disabled={seeding}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 disabled:opacity-60 cursor-pointer"
          >
            إضافة الناقص الآن
          </button>
        </div>
      )}

      {/* Notice */}
      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between border ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">إجمالي القوالب المحفوظة</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">قوالب نشطة</p>
          <p className="text-2xl font-black text-emerald-600 mt-1 tabular-nums">{stats.active}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">قوالب معطّلة</p>
          <p className="text-2xl font-black text-slate-400 mt-1 tabular-nums">{stats.inactive}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">مرتبطة بالأتمتة والأحداث</p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {stats.automated}
          </p>
        </div>
      </div>

      {/* Filters & Preview toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="size-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الكود أو النص..."
              className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "all", label: "الكل" },
              ...Object.entries(CATEGORY_META).map(([key, v]) => ({ key, label: v.label })),
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  categoryFilter === tab.key
                    ? "bg-[#0F4C3A] text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setPreviewMode("rendered")}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              previewMode === "rendered"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500"
            }`}
          >
            <MessageSquare className="size-3.5" />
            معاينة كعميل
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode("raw")}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              previewMode === "raw"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500"
            }`}
          >
            <Code2 className="size-3.5" />
            النص بالمتغيرات
          </button>
        </div>
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56 w-full rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <EmptyState
            icon={FileText}
            title={templates.length === 0 ? "لا توجد قوالب رسائل بعد" : "لا توجد نتائج مطابقة"}
            description={
              templates.length === 0
                ? `ابدأ بإضافة ${canonicalTemplates.length || 20} قالباً عربياً قياسياً للفواتير والمديونيات والصيانة والتوصيل والتنبيهات.`
                : "جرّب تعديل كلمات البحث أو تغيير التصنيف."
            }
            actionLabel={
              templates.length === 0
                ? `إضافة القوالب القياسية (${canonicalTemplates.length || 20})`
                : "إعادة ضبط الفلتر"
            }
            onAction={
              templates.length === 0
                ? () => void runSeedDefaults(false)
                : () => {
                    setSearch("");
                    setCategoryFilter("all");
                  }
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => {
            const cat = CATEGORY_META[tpl.category] || CATEGORY_META.custom;
            const media = MEDIA_LABELS[tpl.media_type] || MEDIA_LABELS.none;
            const MediaIcon = media.icon;
            const linkedEvents = eventLinks[tpl.code] ?? [];
            const linkedPdfDoc = linkedEvents.find((e) => e.invoice_doc_type)?.invoice_doc_type ?? null;
            const isHighlighted = highlightCode === tpl.code;

            return (
              <div
                key={tpl.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-xs flex flex-col justify-between gap-4 transition-all ${
                  isHighlighted
                    ? "border-[#0F4C3A] ring-2 ring-[#0F4C3A]/20"
                    : tpl.is_active
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-dashed border-slate-200 dark:border-slate-800 opacity-75"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{tpl.name}</h3>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cat.badgeClass}`}>
                          {cat.label}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          {tpl.code}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleActive(tpl)}
                      title={tpl.is_active ? "تعطيل القالب" : "تفعيل القالب"}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                        tpl.is_active
                          ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      <Power className="size-3" />
                      {tpl.is_active ? "نشط" : "معطّل"}
                    </button>
                  </div>

                  {linkedEvents.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {linkedEvents.slice(0, 2).map((ev) => (
                        <button
                          key={ev.code}
                          type="button"
                          onClick={() => onOpenEvent?.(ev.code)}
                          className="text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 px-2.5 py-1 rounded-xl flex items-center gap-1 hover:bg-emerald-100 cursor-pointer"
                        >
                          <Zap className="size-3 shrink-0" />
                          <span>{ev.name}</span>
                        </button>
                      ))}
                      {linkedPdfDoc && DOCUMENT_TYPE_MAP[linkedPdfDoc] && (
                        <button
                          type="button"
                          onClick={() => onOpenInvoiceTemplate?.(linkedPdfDoc)}
                          className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-900/60 px-2 py-1 rounded-xl flex items-center gap-1 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Printer className="size-3 shrink-0" />
                          <span>{DOCUMENT_TYPE_MAP[linkedPdfDoc].shortLabelAr}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Chat Bubble Preview */}
                  <div className="rounded-2xl rounded-tr-sm bg-[#DCF8C6]/70 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5 text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed break-words">
                    {previewMode === "rendered"
                      ? renderPreview(tpl.message_body, effectiveVariables, resolvedStore, {
                          showDecorators: true,
                          channel: previewChannel,
                          includeBranding,
                          includeReplyHint,
                          category: tpl.category,
                          realVars: activeRealVars,
                        })
                      : tpl.message_body}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1 text-slate-500 font-bold">
                    <MediaIcon className="size-3.5" />
                    {media.label}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyBody(tpl)}
                      title="نسخ النص"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                    >
                      {copiedId === tpl.id ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                    {onOpenRevisions && (
                      <button
                        type="button"
                        onClick={() => onOpenRevisions(tpl)}
                        title="سجل النسخ والتراجع"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                      >
                        <History className="size-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openDuplicateModal(tpl)}
                      title="إنشاء نسخة"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 text-[10px] font-bold px-2 cursor-pointer"
                    >
                      نسخ
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(tpl)}
                      title="تعديل"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0F4C3A] dark:text-emerald-300 cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmState({ kind: "delete", template: tpl })}
                      title="حذف"
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Canonical Templates Reference Guide (ALL 20 from API) */}
      {canonicalTemplates.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="size-4 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span>
              دليل الأكواد القياسية المرتبطة بالأحداث والأتمتة ({canonicalTemplates.length})
            </span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {canonicalTemplates.map((preset) => {
              const existing = templates.find((t) => t.code === preset.code);
              const linked = eventLinks[preset.code] ?? [];
              return (
                <div
                  key={preset.code}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{preset.name}</span>
                      <span dir="ltr" className="font-mono text-[10px] text-slate-500">
                        {preset.code}
                      </span>
                    </div>
                    {linked.length > 0 && (
                      <p className="text-[10px] text-slate-500 truncate">
                        مرتبط بـ: {linked.map((e) => e.name).join("، ")}
                      </p>
                    )}
                  </div>
                  {existing ? (
                    <button
                      type="button"
                      onClick={() => openEditModal(existing)}
                      className="text-[10px] font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full shrink-0 hover:bg-emerald-200 cursor-pointer"
                    >
                      مُعدّ
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCreateModal(preset)}
                      className="text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 hover:underline shrink-0 cursor-pointer"
                    >
                      + إنشاء
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirmation Modal (replaces blocking window.confirm) */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setConfirmState(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span
                className={`inline-flex size-10 items-center justify-center rounded-xl shrink-0 ${
                  confirmState.kind === "delete"
                    ? "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                <AlertTriangle className="size-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {confirmState.kind === "delete"
                    ? "تأكيد حذف القالب"
                    : "ترقية القوالب القياسية للصياغة الموحّدة"}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {confirmState.kind === "delete"
                    ? `هل تريد حذف القالب "${confirmState.template.name}"؟ لن تتوقف الأحداث المرتبطة بل ستعود لاستخدام النص الافتراضي.`
                    : `سيتم تحديث القوالب القياسية (${confirmState.count} قالباً) بالصياغة الاحترافية الموحّدة مع رابط PDF ورابط المتجر ورقم الدعم، ومزامنة الأحداث المرتبطة بها تلقائياً.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                disabled={deleting || upgrading}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deleting || upgrading}
                onClick={() => {
                  if (confirmState.kind === "delete") {
                    void confirmDelete(confirmState.template);
                  } else {
                    void runSeedDefaults(true);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                  confirmState.kind === "delete"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {confirmState.kind === "delete"
                  ? deleting
                    ? "جاري الحذف..."
                    : "حذف نهائي"
                  : upgrading
                    ? "جاري التحديث..."
                    : "تأكيد الترقية والمزامنة"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal with Live Preview */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {editingId ? "تعديل قالب رسالة واتساب" : "إنشاء قالب رسالة واتساب جديد"}
              </h3>
              <div className="flex items-center gap-1.5">
                {editingId && onOpenRevisions && (
                  <button
                    type="button"
                    onClick={() => {
                      const found = templates.find((t) => t.id === editingId);
                      if (found) onOpenRevisions(found);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <History className="size-3.5" />
                    <span>سجل النسخ</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-5 overflow-y-auto">
              {/* Editor */}
              <div className="lg:col-span-3 p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      اسم القالب
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="مثال: إيصال فاتورة مبيعات"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الكود البرمجي (Code)
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={form.code}
                      onChange={(e) =>
                        setForm({ ...form, code: e.target.value.replace(/\s+/g, "_").toLowerCase() })
                      }
                      placeholder="invoice_receipt"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      التصنيف
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      {Object.entries(CATEGORY_META).map(([key, v]) => (
                        <option key={key} value={key}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      نوع المرفق
                    </label>
                    <select
                      value={form.media_type}
                      onChange={(e) =>
                        setForm({ ...form, media_type: e.target.value as WhatsAppTemplate["media_type"] })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      {Object.entries(MEDIA_LABELS).map(([key, v]) => (
                        <option key={key} value={key}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      نص الرسالة
                    </label>
                    <span className="text-[10px] text-slate-400">اضغط لإدراج متغير ديناميكي</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {effectiveVariables.map((v) => (
                      <button
                        key={v.token}
                        type="button"
                        onClick={() => insertVariable(v.token)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#0F4C3A]/10 hover:text-[#0F4C3A] dark:bg-slate-800 dark:hover:bg-emerald-950 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <span className="font-mono" dir="ltr">
                          {v.token}
                        </span>
                        <span className="text-slate-400">· {v.label}</span>
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={textareaRef}
                    rows={7}
                    required
                    value={form.message_body}
                    onChange={(e) => setForm({ ...form, message_body: e.target.value })}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 leading-relaxed"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  تفعيل القالب للاستخدام التلقائي وفي الحملات
                </label>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? <RefreshCw className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                    {editingId ? "حفظ ومزامنة التعديلات" : "إنشاء القالب"}
                  </button>
                </div>
              </div>

              {/* Live WhatsApp Preview */}
              <div className="lg:col-span-2 bg-[#EFEAE2] dark:bg-slate-950 p-6 border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-[11px] font-black text-slate-600 dark:text-slate-400">
                      معاينة مباشرة كما تظهر للعميل
                    </p>
                    <div className="flex items-center gap-1 bg-white/80 dark:bg-slate-900 p-0.5 rounded-lg text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setPreviewChannel("unofficial")}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          previewChannel === "unofficial" ? "bg-[#0F4C3A] text-white" : "text-slate-500"
                        }`}
                      >
                        غير رسمي
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewChannel("meta_cloud")}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          previewChannel === "meta_cloud" ? "bg-emerald-700 text-white" : "text-slate-500"
                        }`}
                      >
                        Meta رسمي
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-500 truncate">
                      {previewDataMode === "real" && previewSample?.source_label
                        ? previewSample.source_label
                        : "بيانات نموذجية"}
                    </span>
                    <div className="flex items-center gap-1 bg-white/80 dark:bg-slate-900 p-0.5 rounded-lg text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setPreviewDataMode("real")}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          previewDataMode === "real" ? "bg-[#0F4C3A] text-white" : "text-slate-500"
                        }`}
                      >
                        بيانات فعلية
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewDataMode("sample")}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          previewDataMode === "sample" ? "bg-[#0F4C3A] text-white" : "text-slate-500"
                        }`}
                      >
                        تجريبية
                      </button>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm overflow-hidden border border-slate-200/70 dark:border-slate-800">
                    <div className="bg-[#075E54] text-white px-4 py-2.5 flex items-center gap-2">
                      <div className="size-7 rounded-full bg-white/20 flex items-center justify-center text-[11px] font-black">
                        {(resolvedStore?.store_name || "م").slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">
                          {resolvedStore?.store_name || "متجرك"}
                        </p>
                        <p className="text-[9px] text-emerald-100">
                          {previewChannel === "meta_cloud" ? "حساب واتساب أعمال رسمي" : "متصل الآن"}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 min-h-[200px] bg-[#EFEAE2] dark:bg-slate-950/80">
                      <div className="bg-[#DCF8C6] dark:bg-emerald-900/70 rounded-2xl rounded-tr-sm p-3 text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed shadow-xs break-words">
                        {renderPreview(
                          form.message_body || "اكتب نص الرسالة لمشاهدة المعاينة هنا...",
                          effectiveVariables,
                          resolvedStore,
                          {
                            showDecorators: Boolean(form.message_body.trim()),
                            channel: previewChannel,
                            includeBranding,
                            includeReplyHint,
                            category: form.category,
                            realVars: activeRealVars,
                          },
                        )}
                        <div className="text-[9px] text-slate-500 dark:text-emerald-200/70 text-left mt-1.5" dir="ltr">
                          10:42 PM ✓✓
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  {previewChannel === "meta_cloud"
                    ? "في جلسات Meta Cloud الرسمية لا تُضاف تذكرة حفظ الرقم، بينما يظهر التذييل الموحّد حسب إعدادات الهوية."
                    : "في الجلسات غير الرسمية تُضاف تذكرة حفظ رقم متنوعة وتذييل «تم بواسطة مقترن كاشير» تلقائياً (باستثناء OTP ومحادثات صندوق الوارد)."}
                </p>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default WhatsAppTemplatesLibrary;

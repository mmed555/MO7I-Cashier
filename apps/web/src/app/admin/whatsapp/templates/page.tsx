"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  File,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type { WhatsAppTemplate } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

const CATEGORY_META: Record<string, { label: string; badgeClass: string }> = {
  transactional: {
    label: "المعاملات والفواتير",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  reminder: {
    label: "تذكيرات المديونية",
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

const AUTOMATION_CODES: Array<{ code: string; label: string; category: string; hint: string }> = [
  {
    code: "invoice_receipt",
    label: "إيصال الفاتورة التلقائي",
    category: "transactional",
    hint: "يُرسل بعد إتمام البيع عند تفعيل أتمتة الفواتير",
  },
  {
    code: "maintenance_update",
    label: "تحديث تذكرة الصيانة",
    category: "transactional",
    hint: "يُرسل تلقائياً عند تغيير حالة جهاز الصيانة",
  },
  {
    code: "order_ready",
    label: "تحديث حالة التوصيل/الطلب",
    category: "transactional",
    hint: "يُرسل تلقائياً عند تحديث أمر التوصيل",
  },
  {
    code: "debt_reminder",
    label: "تذكير المديونية / الأقساط",
    category: "reminder",
    hint: "يُستخدم في التذكيرات اليومية المجدولة واليدوية",
  },
  {
    code: "otp_code",
    label: "رمز التحقق (OTP)",
    category: "otp",
    hint: "يُستخدم لإرسال أكواد التحقق للمستخدمين",
  },
  {
    code: "welcome_coupon",
    label: "ترحيب / استعادة عميل",
    category: "marketing",
    hint: "مناسب لحملات العروض والعملاء الخاملين",
  },
];

const VARIABLES: Array<{ token: string; label: string; sample: string }> = [
  { token: "{client_name}", label: "اسم العميل", sample: "أحمد محمد" },
  { token: "{invoice_no}", label: "رقم الفاتورة / الطلب", sample: "INV-1042" },
  { token: "{amount}", label: "المبلغ", sample: "1,250.00 ج.م" },
  { token: "{date}", label: "التاريخ", sample: "2026-12-29" },
  { token: "{status}", label: "الحالة", sample: "جاهز للاستلام" },
  { token: "{pdf_url}", label: "رابط PDF", sample: "https://cashier.muqtaren.com/i/INV-1042" },
  { token: "{otp_code}", label: "رمز OTP", sample: "482910" },
  { token: "{ttl_minutes}", label: "مدة الصلاحية", sample: "5" },
];

const MEDIA_LABELS: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  none: { label: "نص فقط", icon: MessageSquare },
  pdf: { label: "PDF", icon: FileText },
  image: { label: "صورة", icon: ImageIcon },
  document: { label: "مستند", icon: File },
};

function renderPreview(body: string): string {
  let out = body;
  for (const v of VARIABLES) {
    out = out.split(v.token).join(v.sample);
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

export default function WhatsAppTemplatesPage() {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">("rendered");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    category: "transactional",
    media_type: "none" as WhatsAppTemplate["media_type"],
    message_body: "",
    is_active: true,
  });

  const notify = (type: "success" | "error", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setTemplates(Array.isArray(json.data) ? json.data : []);
      } else {
        notify("error", readApiError(json, "تعذر تحميل القوالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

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

  const stats = useMemo(() => {
    const automationSet = new Set(AUTOMATION_CODES.map((a) => a.code));
    return {
      total: templates.length,
      active: templates.filter((t) => t.is_active).length,
      inactive: templates.filter((t) => !t.is_active).length,
      automated: templates.filter((t) => automationSet.has(t.code)).length,
    };
  }, [templates]);

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates/seed-defaults`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("success", json.message || "تمت إضافة القوالب العربية الجاهزة.");
        fetchTemplates();
      } else {
        notify("error", readApiError(json, "تعذر إضافة القوالب الجاهزة."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSeeding(false);
    }
  };

  const openCreateModal = (preset?: (typeof AUTOMATION_CODES)[number]) => {
    setEditingId(null);
    setForm({
      name: preset ? preset.label : "",
      code: preset ? preset.code : "",
      category: preset ? preset.category : "transactional",
      media_type: preset?.code === "invoice_receipt" ? "pdf" : "none",
      message_body: preset?.code === "debt_reminder"
        ? "عزيزنا {client_name}،\nنود تذكيركم بموعد سداد المبلغ المستحق وقدره {amount} بتاريخ {date}."
        : "مرحباً {client_name}، شكراً لتعاملك معنا!\nرقم المرجع: #{invoice_no}\nالمبلغ: {amount}",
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
    setForm((prev) => ({
      ...prev,
      message_body: prev.message_body ? `${prev.message_body} ${token}` : token,
    }));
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
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setModalOpen(false);
        notify("success", editingId ? "تم تحديث القالب بنجاح." : "تم إنشاء القالب بنجاح.");
        fetchTemplates();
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
      } else {
        notify("error", readApiError(json, "تعذر تحديث حالة القالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleDelete = async (tpl: WhatsAppTemplate) => {
    if (!window.confirm(`هل تريد حذف القالب "${tpl.name}"؟`)) return;
    try {
      const res = await fetch(`${API_BASE}/whatsapp/templates/${tpl.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
        notify("success", "تم حذف القالب بنجاح.");
      } else {
        notify("error", readApiError(json, "تعذر حذف القالب."));
      }
    } catch {
      notify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleCopyBody = async (tpl: WhatsAppTemplate) => {
    try {
      await navigator.clipboard.writeText(tpl.message_body);
      setCopiedId(tpl.id);
      setTimeout(() => setCopiedId((prev) => (prev === tpl.id ? null : prev)), 2000);
    } catch {
      notify("error", "تعذر نسخ نص القالب.");
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/whatsapp"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-primary mb-1"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            العودة إلى مركز الواتساب
          </Link>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-primary dark:text-[#22C55E]" />
            إدارة قوالب رسائل الواتساب
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تحكم في صياغة الفواتير، تذكيرات المديونية، تحديثات الصيانة والتوصيل، وحملات التسويق مع معاينة مباشرة قبل الإرسال.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={seeding}
            className="px-3.5 py-2.5 rounded-xl border border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary dark:text-emerald-300 font-bold text-xs flex items-center gap-2 disabled:opacity-60"
          >
            {seeding ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            إضافة 6 قوالب عربية جاهزة
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="px-4 py-2.5 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            قالب جديد
          </button>
        </div>
      </div>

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
            <CheckCircle2 className="w-4 h-4" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">إجمالي القوالب</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">قوالب نشطة</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{stats.active}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">قوالب معطّلة</p>
          <p className="text-2xl font-black text-slate-400 mt-1">{stats.inactive}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">مرتبطة بالأتمتة</p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{stats.automated}</p>
        </div>
      </div>

      {/* Filters & Preview toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الكود أو النص..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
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
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                  categoryFilter === tab.key
                    ? "bg-primary text-white shadow-xs"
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
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
              previewMode === "rendered"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            معاينة كعميل
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode("raw")}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
              previewMode === "raw"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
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
                ? "ابدأ بإضافة 6 قوالب عربية جاهزة للفواتير والمديونيات والصيانة والتوصيل، أو أنشئ قالباً مخصصاً."
                : "جرّب تعديل كلمات البحث أو تغيير التصنيف."
            }
            actionLabel={templates.length === 0 ? "إضافة 6 قوالب عربية جاهزة" : "إعادة ضبط الفلتر"}
            onAction={
              templates.length === 0
                ? handleSeedDefaults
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
            const automation = AUTOMATION_CODES.find((a) => a.code === tpl.code);

            return (
              <div
                key={tpl.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-xs flex flex-col justify-between gap-4 transition-all ${
                  tpl.is_active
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
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {tpl.code}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(tpl)}
                      title={tpl.is_active ? "تعطيل القالب" : "تفعيل القالب"}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
                        tpl.is_active
                          ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {tpl.is_active ? "نشط" : "معطّل"}
                    </button>
                  </div>

                  {automation && (
                    <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-1.5 rounded-xl flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      مرتبط تلقائياً: {automation.label}
                    </div>
                  )}

                  {/* Chat Bubble Preview */}
                  <div className="rounded-2xl rounded-tr-sm bg-[#DCF8C6]/70 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5 text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                    {previewMode === "rendered" ? renderPreview(tpl.message_body) : tpl.message_body}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1 text-slate-500 font-bold">
                    <MediaIcon className="w-3.5 h-3.5" />
                    {media.label}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopyBody(tpl)}
                      title="نسخ النص"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    >
                      {copiedId === tpl.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openDuplicateModal(tpl)}
                      title="إنشاء نسخة"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 text-[10px] font-bold px-2"
                    >
                      نسخ
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(tpl)}
                      title="تعديل"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-primary dark:text-emerald-300"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(tpl)}
                      title="حذف"
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Automation Reference Guide */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-indigo-600" />
          أكواد القوالب المرتبطة بالأتمتة التلقائية
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {AUTOMATION_CODES.map((preset) => {
            const exists = templates.some((t) => t.code === preset.code);
            return (
              <div
                key={preset.code}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">{preset.label}</span>
                    <span className="font-mono text-[10px] text-slate-500">{preset.code}</span>
                  </div>
                  <p className="text-[10px] text-slate-500">{preset.hint}</p>
                </div>
                {exists ? (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full shrink-0">
                    مُعدّ
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCreateModal(preset)}
                    className="text-[10px] font-bold text-primary hover:underline shrink-0"
                  >
                    + إنشاء
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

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
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {editingId ? "تعديل قالب رسالة واتساب" : "إنشاء قالب رسالة واتساب جديد"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-5 overflow-y-auto">
              {/* Editor */}
              <div className="lg:col-span-3 p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم القالب</label>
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
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الكود البرمجي (Code)</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\s+/g, "_").toLowerCase() })}
                      placeholder="invoice_receipt"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">التصنيف</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      {Object.entries(CATEGORY_META).map(([key, v]) => (
                        <option key={key} value={key}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نوع المرفق</label>
                    <select
                      value={form.media_type}
                      onChange={(e) => setForm({ ...form, media_type: e.target.value as WhatsAppTemplate["media_type"] })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      {Object.entries(MEDIA_LABELS).map(([key, v]) => (
                        <option key={key} value={key}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">نص الرسالة</label>
                    <span className="text-[10px] text-slate-400">اضغط لإدراج متغير ديناميكي</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {VARIABLES.map((v) => (
                      <button
                        key={v.token}
                        type="button"
                        onClick={() => insertVariable(v.token)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-primary/10 hover:text-primary dark:bg-slate-800 dark:hover:bg-emerald-950 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1"
                      >
                        <span className="font-mono" dir="ltr">{v.token}</span>
                        <span className="text-slate-400">· {v.label}</span>
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={6}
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
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-primary hover:bg-[#0A3A2C] text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    {editingId ? "حفظ التعديلات" : "إنشاء القالب"}
                  </button>
                </div>
              </div>

              {/* Live WhatsApp Preview */}
              <div className="lg:col-span-2 bg-[#EFEAE2] dark:bg-slate-950 p-6 border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <p className="text-[11px] font-black text-slate-600 dark:text-slate-400">
                    معاينة مباشرة كما تظهر للعميل على واتساب
                  </p>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm overflow-hidden border border-slate-200/70 dark:border-slate-800">
                    <div className="bg-[#075E54] text-white px-4 py-2.5 flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-[11px] font-black">
                        م
                      </div>
                      <div>
                        <p className="text-xs font-bold leading-tight">متجرك</p>
                        <p className="text-[9px] text-emerald-100">متصل الآن</p>
                      </div>
                    </div>
                    <div className="p-4 min-h-[180px] bg-[#EFEAE2] dark:bg-slate-950/80">
                      <div className="bg-[#DCF8C6] dark:bg-emerald-900/70 rounded-2xl rounded-tr-sm p-3 text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed shadow-xs">
                        {renderPreview(form.message_body || "اكتب نص الرسالة لمشاهدة المعاينة هنا...")}
                        <div className="text-[9px] text-slate-500 dark:text-emerald-200/70 text-left mt-1.5" dir="ltr">
                          10:42 PM ✓✓
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  يتم استبدال المتغيرات تلقائياً بالبيانات الحقيقية لكل عميل وفاتورة عند الإرسال.
                </p>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

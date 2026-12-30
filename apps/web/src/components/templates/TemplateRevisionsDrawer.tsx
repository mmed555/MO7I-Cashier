"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Clock, History, RefreshCw, RotateCcw, User, X } from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatRelativeArabicTime } from "@/lib/notifications-client";

export type TemplateRevisionType =
  | "notification_event"
  | "whatsapp_template"
  | "invoice_template";

export interface TemplateVariableMeta {
  key: string;
  token: string;
  label: string;
  sample: string;
  group: string;
}

export interface TemplateBranchOption {
  id: number;
  name: string;
  is_main: boolean;
}

export interface TemplatePreviewSample {
  vars: Record<string, string>;
  has_real_data: boolean;
  source_label: string;
  records: {
    invoice_no: string | null;
    customer_name: string | null;
    order_no: string | null;
    ticket_no: string | null;
    shift_no: string | null;
  };
}

export interface TemplateRevisionRow {
  id: number;
  template_type: TemplateRevisionType;
  template_key: string;
  branch_id: number | null;
  version: number;
  snapshot_json: Record<string, unknown>;
  change_summary: string | null;
  created_by: number | null;
  author_name: string;
  created_at: string | null;
}

export interface TemplateRevisionsTarget {
  type: TemplateRevisionType;
  key: string;
  label: string;
  branchId?: number | null;
  branchLabel?: string | null;
}

export interface TemplateRevisionsDrawerProps {
  target: TemplateRevisionsTarget | null;
  canRestore?: boolean;
  onClose: () => void;
  onRestored?: (type: TemplateRevisionType, key: string, restoredData: unknown) => void;
}

function typeLabelAr(type: TemplateRevisionType): string {
  if (type === "notification_event") return "قاعدة وقالب حدث";
  if (type === "whatsapp_template") return "قالب واتساب";
  return "قالب فاتورة / PDF";
}

function renderSnapshotExcerpt(rev: TemplateRevisionRow): string {
  const snap = rev.snapshot_json ?? {};
  if (rev.template_type === "whatsapp_template") {
    return typeof snap.message_body === "string" ? snap.message_body : "";
  }
  if (rev.template_type === "notification_event") {
    const parts: string[] = [];
    if (typeof snap.title_template === "string" && snap.title_template.trim()) {
      parts.push(`العنوان: ${snap.title_template}`);
    }
    if (typeof snap.body_template === "string" && snap.body_template.trim()) {
      parts.push(`النص: ${snap.body_template}`);
    }
    if (typeof snap.whatsapp_template === "string" && snap.whatsapp_template.trim()) {
      parts.push(`واتساب: ${snap.whatsapp_template}`);
    }
    if (parts.length === 0) {
      const ch: string[] = [];
      if (snap.in_app_enabled) ch.push("الموقع");
      if (snap.device_enabled) ch.push("الجهاز");
      if (snap.whatsapp_enabled) ch.push("واتساب");
      if (snap.whatsapp_attach_pdf) ch.push("PDF");
      return ch.length > 0 ? `القنوات المفعّلة: ${ch.join(" • ")}` : "إعدادات القنوات الافتراضية";
    }
    return parts.join("\n");
  }
  // invoice_template
  const bits: string[] = [];
  if (typeof snap.name === "string") bits.push(`الاسم: ${snap.name}`);
  if (typeof snap.paper_size === "string") bits.push(`المقاس: ${snap.paper_size}`);
  if (typeof snap.layout_key === "string") bits.push(`التخطيط: ${snap.layout_key}`);
  return bits.join(" • ") || "لقطة تصميم الفاتورة";
}

export function TemplateRevisionsDrawer({
  target,
  canRestore = true,
  onClose,
  onRestored,
}: TemplateRevisionsDrawerProps) {
  const [revisions, setRevisions] = useState<TemplateRevisionRow[]>([]);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadRevisions = useCallback(async () => {
    if (!target) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        type: target.type,
        key: target.key,
      });
      if (target.type === "notification_event" && target.branchId) {
        params.set("branch_id", String(target.branchId));
      }
      const res = await fetch(`${API_BASE}/templates/revisions?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        data?: TemplateRevisionRow[];
        revisions_table_ready?: boolean;
        message?: string;
      } | null;
      if (res.ok && json?.status === "success") {
        const list = Array.isArray(json.data) ? json.data : [];
        setRevisions(list);
        setTableReady(json.revisions_table_ready ?? true);
        if (list.length > 0) setExpandedId(list[0].id);
      } else {
        setError(json?.message ?? "تعذر تحميل سجل النسخ.");
      }
    } catch {
      setError("خطأ في الاتصال بالخادم.");
    } finally {
      setLoading(false);
    }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(() => {
      void loadRevisions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [target, loadRevisions]);

  const handleRestore = async (rev: TemplateRevisionRow) => {
    if (!target) return;
    setRestoringId(rev.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE}/templates/revisions/${rev.id}/restore`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      });
      const json = (await res.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: unknown;
      } | null;
      if (res.ok && json?.status === "success") {
        setSuccessMsg(json.message ?? `تمت استعادة النسخة v${rev.version} بنجاح.`);
        onRestored?.(target.type, target.key, json.data);
        await loadRevisions();
      } else {
        setError(json?.message ?? "تعذرت استعادة هذه النسخة.");
      }
    } catch {
      setError("خطأ في الاتصال بالخادم.");
    } finally {
      setRestoringId(null);
    }
  };

  if (!target) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-lg h-full bg-white dark:bg-slate-900 border-s border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0F4C3A] dark:text-emerald-300 shrink-0">
                <History className="size-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                  سجل النسخ والتدقيق
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {typeLabelAr(target.type)} • {target.label}
                  {target.branchLabel ? ` • فرع: ${target.branchLabel}` : ""}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadRevisions()}
              disabled={loading}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="تحديث السجل"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="إغلاق"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {!tableReady && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-3 text-xs font-bold text-amber-900 dark:text-amber-200">
              جدول <code>template_revisions</code> غير مفعّل بعد على قاعدة البيانات. شغّل{" "}
              <code>php artisan migrate</code> لتفعيل سجل النسخ والاستعادة.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 p-3 text-xs font-bold text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 p-3 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300">
              {successMsg}
            </div>
          )}

          {loading && revisions.length === 0 ? (
            <div className="py-12 text-center text-xs font-bold text-slate-500">
              جاري تحميل سجل النسخ...
            </div>
          ) : revisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 py-12 px-6 text-center space-y-1.5">
              <History className="size-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs font-black text-slate-700 dark:text-slate-200">
                لا توجد نسخ محفوظة بعد
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سيتم حفظ آخر 25 نسخة تلقائياً مع كل تعديل على هذا القالب للعودة إليها بنقرة واحدة.
              </p>
            </div>
          ) : (
            revisions.map((rev, idx) => {
              const excerpt = renderSnapshotExcerpt(rev);
              const isExpanded = expandedId === rev.id;
              return (
                <div
                  key={rev.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                    idx === 0
                      ? "border-[#0F4C3A]/30 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          dir="ltr"
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black font-mono bg-[#0F4C3A] text-white"
                        >
                          v{rev.version}
                        </span>
                        {idx === 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#0F4C3A] dark:bg-emerald-950 dark:text-emerald-300">
                            الأحدث
                          </span>
                        )}
                        {rev.change_summary && (
                          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                            {rev.change_summary}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <User className="size-3" />
                          {rev.author_name}
                        </span>
                        {rev.created_at && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {formatRelativeArabicTime(rev.created_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    {canRestore && idx > 0 && (
                      <button
                        type="button"
                        disabled={restoringId === rev.id}
                        onClick={() => void handleRestore(rev)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[10px] font-bold bg-[#0F4C3A] text-white hover:bg-[#0A3A2C] shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="size-3" />
                        <span>{restoringId === rev.id ? "..." : "استعادة"}</span>
                      </button>
                    )}
                  </div>

                  {excerpt && (
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : rev.id)}
                        className="text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 hover:underline cursor-pointer"
                      >
                        {isExpanded ? "إخفاء معاينة المحتوى" : "عرض معاينة المحتوى"}
                      </button>
                      {isExpanded && (
                        <pre className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] font-sans text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed break-words max-h-48 overflow-y-auto">
                          {excerpt}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400">
          يحتفظ النظام تلقائياً بآخر <strong>25 نسخة</strong> لكل قالب مع اسم المعدّل والتاريخ الكامل.
        </div>
      </aside>
    </div>
  );
}

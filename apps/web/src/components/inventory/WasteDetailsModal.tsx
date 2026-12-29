"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import type { DamagedGoods, DisposalStatus } from "@/lib/domain-types";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  X,
} from "lucide-react";
import {
  escapeHtml,
  getReasonBadgeClass,
  getReasonLabel,
  getStatusBadgeClass,
  getStatusLabel,
} from "./waste-types";

interface WasteDetailsModalProps {
  item: DamagedGoods | null;
  currencySymbol: string;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onBackToVoucher?: () => void;
}

export function WasteDetailsModal({
  item,
  currencySymbol,
  onClose,
  onUpdated,
  onBackToVoucher,
}: WasteDetailsModalProps) {
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmReverse, setConfirmReverse] = useState(false);
  const [reversalReason, setReversalReason] = useState("");

  useEffect(() => {
    setActionError(null);
    setConfirmReverse(false);
    setReversalReason("");
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !actionLoading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, actionLoading, onClose]);

  if (!item) return null;

  const isReversed = Boolean(item.reversed_at);
  const isFromAudit = item.source_audit_id != null;
  const hasConversion = Number(item.conversion_factor ?? 1) !== 1 && item.base_quantity != null;
  const unitLabel = item.unit_name || item.product?.unit || "وحدة";

  const handleStatusChange = async (nextStatus: DisposalStatus) => {
    setActionError(null);
    setActionLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste/${item.id}/status`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ disposal_status: nextStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحديث حالة المحضر");
      }
      onUpdated(json?.message || "تم تحديث حالة المحضر بنجاح");
      onClose();
    } catch (err: unknown) {
      setActionError((err as Error)?.message || "حدث خطأ أثناء تحديث الحالة");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReverse = async () => {
    setActionError(null);
    setActionLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste/${item.id}/reverse`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason: reversalReason.trim() || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إلغاء المحضر");
      }
      onUpdated(json?.message || "تم إلغاء المحضر واسترجاع الكمية للمخزن");
      onClose();
    } catch (err: unknown) {
      setActionError((err as Error)?.message || "حدث خطأ أثناء إلغاء المحضر");
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=760,height=640");
    if (!win) {
      setActionError("تم حظر نافذة الطباعة من المتصفح. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.");
      return;
    }
    setActionError(null);
    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>محضر إتلاف ${escapeHtml(item.tracking_number)}</title>
  <style>
    body { font-family: Tajawal, system-ui, sans-serif; color: #1f2937; padding: 32px; line-height: 1.7; }
    h1 { font-size: 20px; color: #0f4c3a; margin: 0 0 6px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: right; }
    th { background: #f8fafc; width: 32%; }
    .total { font-size: 16px; font-weight: 800; color: #dc2626; }
    .sigs { display: flex; justify-content: space-between; margin-top: 48px; font-size: 12px; }
    @media print { body { padding: 16px; } }
  </style>
</head>
<body>
  <h1>محضر إثبات بضاعة تالفة / هالكة</h1>
  <div class="meta">رقم المحضر: ${escapeHtml(item.tracking_number)} · تاريخ التسجيل: ${escapeHtml(formatArDate(item.created_at, true))}</div>
  <table>
    <tr><th>المستودع</th><td>${escapeHtml(item.warehouse?.name || "—")}</td></tr>
    <tr><th>الصنف</th><td>${escapeHtml(item.product?.name || "—")} (${escapeHtml(item.product?.barcode || "بدون باركود")})</td></tr>
    <tr><th>الكمية الهالكة</th><td>${escapeHtml(formatArNumber(item.quantity))} ${escapeHtml(unitLabel)}${hasConversion ? ` (${escapeHtml(formatArNumber(item.base_quantity))} وحدة أساسية)` : ""}</td></tr>
    <tr><th>تكلفة الوحدة</th><td>${escapeHtml(formatArNumber(item.cost_value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} ${escapeHtml(currencySymbol)}</td></tr>
    <tr><th>إجمالي الخسارة المالية</th><td class="total">${escapeHtml(formatArNumber(item.total_cost, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} ${escapeHtml(currencySymbol)}</td></tr>
    <tr><th>سبب الإتلاف</th><td>${escapeHtml(getReasonLabel(item.reason))}</td></tr>
    <tr><th>الحالة</th><td>${escapeHtml(getStatusLabel(item))}</td></tr>
    <tr><th>المسجل بواسطة</th><td>${escapeHtml(item.recorder?.name || "—")}</td></tr>
    ${item.notes ? `<tr><th>الملاحظات</th><td>${escapeHtml(item.notes)}</td></tr>` : ""}
    ${item.reversed_at ? `<tr><th>بيانات الإلغاء</th><td>ملغى بتاريخ ${escapeHtml(formatArDate(item.reversed_at, true))} ${item.reversal_reason ? `— ${escapeHtml(item.reversal_reason)}` : ""}</td></tr>` : ""}
  </table>
  <div class="sigs">
    <div>أمين المخزن: __________________</div>
    <div>المحاسب / المدير: __________________</div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !actionLoading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="waste-details-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0e261d]"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700/80">
          <div>
            <h3
              id="waste-details-title"
              className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-slate-100"
            >
              <FileText className="size-5 text-[#0F4C3A] dark:text-emerald-400" />
              <span>محضر إتلاف:</span>
              <span className="font-mono text-sm">{item.tracking_number}</span>
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(item.reason)}`}>
                {getReasonLabel(item.reason)}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(item)}`}>
                {getStatusLabel(item)}
              </span>
              {item.journal_entry_id != null && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#0F4C3A] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  قيد محاسبي #{item.journal_entry_id}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="إغلاق التفاصيل"
            disabled={actionLoading}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="size-4" />
          </button>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-slate-700/70 dark:bg-[#133327]/70">
            {item.voucher_number && item.voucher_number !== item.tracking_number && (
              <Row label="رقم الفاتورة" value={item.voucher_number} mono bold />
            )}
            <Row label="المستودع" value={item.warehouse?.name || "—"} bold />
            <Row
              label="الصنف"
              value={`${item.product?.name || "—"}${item.product?.barcode ? ` (${item.product.barcode})` : ""}`}
              bold
            />
            {item.product?.sku && <Row label="رمز SKU" value={item.product.sku} mono />}
            <Row
              label="الكمية الهالكة"
              value={`${formatArNumber(item.quantity)} ${unitLabel}${
                hasConversion ? ` (=${formatArNumber(item.base_quantity)} ${item.product?.unit || "وحدة"})` : ""
              }`}
              tone="danger"
            />
            <Row
              label="تكلفة الوحدة"
              value={`${formatArNumber(item.cost_value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
              mono
            />
            <Row
              label="إجمالي الخسارة"
              value={`${formatArNumber(item.total_cost, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`}
              tone="danger"
            />
            <Row label="تاريخ التسجيل" value={formatArDate(item.created_at, true)} />
            {item.disposed_at && <Row label="تاريخ الإعدام" value={formatArDate(item.disposed_at, true)} />}
            <Row label="المسؤول عن التسجيل" value={item.recorder?.name || "—"} />
            <Row
              label="حالة الخصم المخزني"
              value={item.stock_deducted ? "تم الخصم من المخزن" : "غير مخصوم"}
            />
            {item.source_audit && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-slate-500 dark:text-slate-400">الجرد المصدر:</span>
                <Link
                  href="/admin/inventory/audits"
                  className="inline-flex items-center gap-1 font-mono font-bold text-[#0F4C3A] underline-offset-2 hover:underline dark:text-emerald-300"
                >
                  <span>{item.source_audit.audit_number}</span>
                  <ExternalLink className="size-3" />
                </Link>
              </div>
            )}
          </div>

          {item.notes && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-[#133327]/70">
              <span className="mb-1 block font-bold text-slate-800 dark:text-slate-100">الملاحظات:</span>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-600 dark:text-slate-300">
                {item.notes}
              </p>
            </div>
          )}

          {item.image_url && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-[#133327]/70">
              <span className="mb-2 block font-bold text-slate-800 dark:text-slate-100">صورة إثبات التلف:</span>
              <a
                href={item.image_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.image_url}
                  alt={`صورة إثبات التلف ${item.tracking_number}`}
                  className="max-h-56 w-full object-contain bg-white dark:bg-[#081b14]"
                />
              </a>
            </div>
          )}

          {isReversed && (
            <div className="rounded-xl border border-slate-300 bg-slate-100 p-3 dark:border-slate-600 dark:bg-slate-800/70">
              <p className="font-bold text-slate-800 dark:text-slate-100">
                تم إلغاء المحضر واسترجاع الكمية
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                بتاريخ {formatArDate(item.reversed_at, true)}
                {item.reverser?.name ? ` · بواسطة ${item.reverser.name}` : ""}
              </p>
              {item.reversal_reason && (
                <p className="mt-1 text-slate-600 dark:text-slate-300">السبب: {item.reversal_reason}</p>
              )}
            </div>
          )}

          {/* Lifecycle Actions */}
          {!isReversed && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
              {item.disposal_status === "pending" && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusChange("disposed")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 text-xs font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    {actionLoading ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                    <span>اعتماد وإعدام (خصم)</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusChange("written_off")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
                  >
                    شطب دفتري (خصم)
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusChange("repaired")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    إغلاق كمسترد
                  </button>
                </div>
              )}

              {(item.disposal_status === "disposed" || item.disposal_status === "written_off") && !confirmReverse && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      handleStatusChange(item.disposal_status === "disposed" ? "written_off" : "disposed")
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
                  >
                    {item.disposal_status === "disposed" ? "تحويل إلى شطب دفتري" : "تحويل إلى تم الإعدام"}
                  </button>
                  {!isFromAudit && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setConfirmReverse(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>إلغاء واسترجاع للمخزن</span>
                    </button>
                  )}
                </div>
              )}

              {confirmReverse && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="font-bold text-red-800 dark:text-red-200">
                    تأكيد إلغاء المحضر وإرجاع الكمية إلى المخزن؟
                  </p>
                  <input
                    type="text"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder="سبب الإلغاء (اختياري)..."
                    className="h-9 w-full rounded-lg border border-red-200 bg-white px-3 text-xs text-slate-900 focus:border-red-500 focus:outline-none dark:border-red-800 dark:bg-[#081b14] dark:text-slate-100"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setConfirmReverse(false)}
                      className="h-8 rounded-lg px-3 text-xs font-bold text-slate-600 hover:bg-white/70 dark:text-slate-300"
                    >
                      تراجع
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={handleReverse}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {actionLoading && <Loader2 className="size-3.5 animate-spin" />}
                      <span>تأكيد الاسترجاع</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-700/80">
          <div className="flex flex-wrap items-center gap-2">
            {onBackToVoucher && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={onBackToVoucher}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
              >
                <ArrowRight className="size-4" />
                <span>العودة للفاتورة</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
            >
              <Printer className="size-4" />
              <span>طباعة المحضر</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl bg-[#0F4C3A] px-5 text-xs font-bold text-white hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  mono,
  tone,
}: {
  label: string;
  value: string;
  bold?: boolean;
  mono?: boolean;
  tone?: "danger";
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-slate-500 dark:text-slate-400">{label}:</span>
      <span
        className={`text-left tabular-nums ${mono ? "font-mono" : ""} ${
          tone === "danger"
            ? "font-black text-red-600 dark:text-red-400"
            : bold
            ? "font-bold text-slate-900 dark:text-slate-100"
            : "font-medium text-slate-700 dark:text-slate-200"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

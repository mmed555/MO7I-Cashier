"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import type { DamagedGoods } from "@/lib/domain-types";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Printer,
  ReceiptText,
  RotateCcw,
  X,
} from "lucide-react";
import {
  escapeHtml,
  getReasonBadgeClass,
  getReasonLabel,
  getStatusBadgeClass,
  getStatusLabel,
  getVoucherStatusBadgeClass,
  getVoucherStatusLabel,
  type WasteVoucher,
} from "./waste-types";

interface WasteVoucherModalProps {
  voucher: WasteVoucher | null;
  currencySymbol: string;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onSelectLineItem: (item: DamagedGoods) => void;
}

export function WasteVoucherModal({
  voucher,
  currencySymbol,
  onClose,
  onUpdated,
  onSelectLineItem,
}: WasteVoucherModalProps) {
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmReverse, setConfirmReverse] = useState(false);
  const [reversalReason, setReversalReason] = useState("");

  useEffect(() => {
    setActionError(null);
    setConfirmReverse(false);
    setReversalReason("");
  }, [voucher?.voucher_number]);

  useEffect(() => {
    if (!voucher) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !actionLoading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [voucher, actionLoading, onClose]);

  if (!voucher) return null;

  const formatMoney = (val: number | string | null | undefined) =>
    `${formatArNumber(val ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`;

  const encodedVoucher = encodeURIComponent(voucher.voucher_number);

  const handleBulkApprove = async (disposalStatus: "disposed" | "written_off" | "repaired") => {
    setActionError(null);
    setActionLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste/vouchers/${encodedVoucher}/approve`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ disposal_status: disposalStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر اعتماد فاتورة الهالك");
      }
      onUpdated(json?.message || "تم اعتماد بنود الفاتورة بنجاح");
      onClose();
    } catch (err: unknown) {
      setActionError((err as Error)?.message || "حدث خطأ أثناء اعتماد الفاتورة");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkReverse = async () => {
    setActionError(null);
    setActionLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste/vouchers/${encodedVoucher}/reverse`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason: reversalReason.trim() || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إلغاء فاتورة الهالك");
      }
      onUpdated(json?.message || "تم إلغاء فاتورة الهالك واسترجاع الكميات للمخزن");
      onClose();
    } catch (err: unknown) {
      setActionError((err as Error)?.message || "حدث خطأ أثناء إلغاء الفاتورة");
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=860,height=700");
    if (!win) {
      setActionError("تم حظر نافذة الطباعة من المتصفح. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.");
      return;
    }
    setActionError(null);

    const rowsHtml = voucher.items
      .map((item, idx) => {
        const unitLabel = item.unit_name || item.product?.unit || "وحدة";
        const hasConv = Number(item.conversion_factor ?? 1) !== 1 && item.base_quantity != null;
        return `<tr>
          <td style="text-align:center">${idx + 1}</td>
          <td style="font-family:monospace;font-size:11px">${escapeHtml(item.tracking_number)}</td>
          <td>${escapeHtml(item.product?.name || "—")}${item.product?.barcode ? `<br><span style="color:#64748b;font-size:11px;font-family:monospace">${escapeHtml(item.product.barcode)}</span>` : ""}</td>
          <td style="text-align:center">${escapeHtml(formatArNumber(item.quantity))} ${escapeHtml(unitLabel)}${hasConv ? `<br><span style="color:#64748b;font-size:10px">= ${escapeHtml(formatArNumber(item.base_quantity))} ${escapeHtml(item.product?.unit || "وحدة")}</span>` : ""}</td>
          <td>${escapeHtml(formatArNumber(item.cost_value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</td>
          <td style="font-weight:700;color:${item.reversed_at ? "#64748b;text-decoration:line-through" : "#dc2626"}">${escapeHtml(formatArNumber(item.total_cost, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</td>
          <td>${escapeHtml(getReasonLabel(item.reason))}</td>
          <td>${escapeHtml(getStatusLabel(item))}</td>
        </tr>`;
      })
      .join("");

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>فاتورة هالك ${escapeHtml(voucher.voucher_number)}</title>
  <style>
    body { font-family: Tajawal, system-ui, sans-serif; color: #1f2937; padding: 28px; line-height: 1.6; }
    h1 { font-size: 20px; color: #0f4c3a; margin: 0 0 6px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
    .summary-grid { display: flex; flex-wrap: wrap; gap: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .totals { margin-top: 12px; text-align: left; font-size: 15px; font-weight: 800; color: #dc2626; }
    .notes { margin-top: 14px; font-size: 12px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 12px; border-radius: 6px; }
    .sigs { display: flex; justify-content: space-between; margin-top: 48px; font-size: 12px; }
    @media print { body { padding: 14px; } }
  </style>
</head>
<body>
  <h1>فاتورة / محضر بضاعة تالفة وهالكة</h1>
  <div class="meta">رقم الفاتورة: <strong style="font-family:monospace">${escapeHtml(voucher.voucher_number)}</strong> · تاريخ التسجيل: ${escapeHtml(formatArDate(voucher.created_at, true))}</div>
  <div class="summary-grid">
    <div><strong>المستودع:</strong> ${escapeHtml(voucher.warehouse?.name || "—")}</div>
    <div><strong>الحالة:</strong> ${escapeHtml(getVoucherStatusLabel(voucher.status_summary))}</div>
    <div><strong>عدد الأصناف:</strong> ${escapeHtml(formatArNumber(voucher.items_count))}</div>
    <div><strong>المسجل بواسطة:</strong> ${escapeHtml(voucher.recorder?.name || "—")}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center">#</th>
        <th>رقم البند</th>
        <th>الصنف</th>
        <th style="text-align:center">الكمية</th>
        <th>تكلفة الوحدة</th>
        <th>الإجمالي</th>
        <th>السبب</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">إجمالي الخسارة المالية (${escapeHtml(formatArNumber(voucher.total_base_quantity))} وحدة أساسية): ${escapeHtml(formatMoney(voucher.total_cost))}</div>
  ${voucher.notes ? `<div class="notes"><strong>ملاحظات:</strong> ${escapeHtml(voucher.notes)}</div>` : ""}
  <div class="sigs">
    <div>أمين المخزن: __________________</div>
    <div>المحاسب: __________________</div>
    <div>اعتماد المدير: __________________</div>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !actionLoading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="waste-voucher-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0e261d]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700/80">
          <div>
            <h3
              id="waste-voucher-title"
              className="flex flex-wrap items-center gap-2 text-base font-black text-slate-900 dark:text-slate-100"
            >
              <ReceiptText className="size-5 text-[#0F4C3A] dark:text-emerald-400" />
              <span>فاتورة هالك:</span>
              <span className="font-mono text-sm">{voucher.voucher_number}</span>
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getVoucherStatusBadgeClass(
                  voucher.status_summary
                )}`}
              >
                {getVoucherStatusLabel(voucher.status_summary)}
              </span>
              {voucher.reasons.map((r) => (
                <span
                  key={r}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(r)}`}
                >
                  {getReasonLabel(r)}
                </span>
              ))}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                {formatArNumber(voucher.items_count)} صنف
              </span>
              {voucher.source_audit && (
                <Link
                  href="/admin/inventory/audits"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0F4C3A] hover:underline dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <span>جرد: {voucher.source_audit.audit_number}</span>
                  <ExternalLink className="size-2.5" />
                </Link>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="إغلاق تفاصيل الفاتورة"
            disabled={actionLoading}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Meta Summary Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-xs sm:grid-cols-4 dark:border-slate-700/70 dark:bg-[#133327]/60">
            <div>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">المستودع</span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {voucher.warehouse?.name || "—"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">تاريخ التسجيل</span>
              <span className="font-bold text-slate-800 tabular-nums dark:text-slate-200">
                {formatArDate(voucher.created_at, true)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">المسجل بواسطة</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {voucher.recorder?.name || "—"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">إجمالي الخسارة الفعّالة</span>
              <span className="text-sm font-black tabular-nums text-red-600 dark:text-red-400">
                {formatMoney(voucher.total_cost)}
              </span>
            </div>
          </div>

          {voucher.notes && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-700/70 dark:bg-[#133327]/50">
              <span className="font-bold text-slate-800 dark:text-slate-100">ملاحظات الفاتورة: </span>
              <span className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                {voucher.notes}
              </span>
            </div>
          )}

          {/* Line Items Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700/80">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                    <th className="w-10 px-3 py-2.5 text-center font-bold">#</th>
                    <th className="px-3 py-2.5 font-bold">رقم البند</th>
                    <th className="px-3 py-2.5 font-bold">الصنف</th>
                    <th className="px-3 py-2.5 text-center font-bold">الكمية</th>
                    <th className="px-3 py-2.5 font-bold">تكلفة الوحدة</th>
                    <th className="px-3 py-2.5 font-bold">الإجمالي</th>
                    <th className="px-3 py-2.5 font-bold">السبب</th>
                    <th className="px-3 py-2.5 font-bold">الحالة</th>
                    <th className="w-12 px-2 py-2.5 text-center font-bold">تفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {voucher.items.map((item, idx) => {
                    const isRev = Boolean(item.reversed_at);
                    const unitLabel = item.unit_name || item.product?.unit || "وحدة";
                    const hasConv =
                      Number(item.conversion_factor ?? 1) !== 1 && item.base_quantity != null;
                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-[#133327]/50 ${
                          isRev ? "opacity-60" : ""
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {item.tracking_number}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {item.product?.name || "—"}
                          </span>
                          <span className="block font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {item.product?.barcode || item.product?.sku || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums">
                          <span
                            className={`font-bold ${
                              isRev ? "text-slate-500 line-through" : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {formatArNumber(item.quantity)} {unitLabel}
                          </span>
                          {hasConv && (
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                              = {formatArNumber(item.base_quantity)} {item.product?.unit || "وحدة"}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                          {formatMoney(item.cost_value)}
                        </td>
                        <td
                          className={`px-3 py-2.5 font-black tabular-nums ${
                            isRev
                              ? "text-slate-500 line-through"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {formatMoney(item.total_cost)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(
                              item.reason
                            )}`}
                          >
                            {getReasonLabel(item.reason)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                              item
                            )}`}
                          >
                            {getStatusLabel(item)}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <button
                            type="button"
                            aria-label={`إدارة البند ${item.tracking_number}`}
                            onClick={() => onSelectLineItem(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
                          >
                            <Eye className="size-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bulk Lifecycle Actions */}
          {!voucher.all_reversed && (
            <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-700/80">
              {voucher.pending_count > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleBulkApprove("disposed")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 text-xs font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    {actionLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-3.5" />
                    )}
                    <span>
                      اعتماد وإعدام البنود المعلقة ({formatArNumber(voucher.pending_count)})
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleBulkApprove("written_off")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
                  >
                    شطب دفتري للكل
                  </button>
                  {!voucher.has_audit_items && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleBulkApprove("repaired")}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300"
                    >
                      إغلاق كمسترد
                    </button>
                  )}
                </div>
              )}

              {!voucher.has_audit_items && !confirmReverse && (
                <div>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setConfirmReverse(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>إلغاء الفاتورة بالكامل واسترجاع المخزون</span>
                  </button>
                </div>
              )}

              {confirmReverse && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="font-bold text-red-800 dark:text-red-200">
                    تأكيد إلغاء جميع البنود الفعّالة ({formatArNumber(voucher.active_items_count)}) في هذه الفاتورة وإرجاع كمياتها إلى المخزن؟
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
                      onClick={handleBulkReverse}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {actionLoading && <Loader2 className="size-3.5 animate-spin" />}
                      <span>تأكيد إلغاء الفاتورة</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-700/80 dark:bg-[#0a1d16]">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            <Printer className="size-4" />
            <span>طباعة الفاتورة</span>
          </button>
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

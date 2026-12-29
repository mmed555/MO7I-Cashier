"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type { CompletedReceiptSnapshot } from "@/components/pos/PosThermalReceipt";
import {
  getInvoiceTypeLabelAr,
  getPaymentMethodLabelAr,
  normalizeHistoryInvoiceType,
  type PosHistoryInvoice,
} from "@/lib/pos-helpers";
import { formatArDate, formatArNumber, type VatMode } from "@/lib/store-currency";

interface PosPreviousInvoicesModalProps {
  open: boolean;
  shiftId: number | null;
  sessionReceipts: CompletedReceiptSnapshot[];
  currencySymbol: string;
  vatRate: number;
  vatMode: VatMode;
  onPrintReceipt: (receipt: CompletedReceiptSnapshot) => void;
  onClose: () => void;
}

function toReceiptSnapshot(
  invoice: PosHistoryInvoice,
  fallbackVatRate: number,
  fallbackVatMode: VatMode,
): CompletedReceiptSnapshot {
  const invoiceNo = invoice.invoice_no || invoice.invoice_number || "INV";
  const items = Array.isArray(invoice.items)
    ? invoice.items.map((item) => {
        const qty = Number(item.quantity || 0);
        const unitPrice = Number(item.unit_price || 0);
        const lineTotal = Number(item.total_price ?? item.subtotal ?? qty * unitPrice);
        return {
          name: item.product_name || item.name || "صنف",
          unit: item.unit_name || item.unit || "قطعة",
          quantity: qty,
          unit_price: unitPrice,
          subtotal: Number.isFinite(lineTotal) ? lineTotal : 0,
          customer_identifier: item.customer_identifier || undefined,
        };
      })
    : [];

  return {
    invoice_id: Number(invoice.id ?? 0) || null,
    invoice_number: invoiceNo,
    invoice_type: normalizeHistoryInvoiceType(invoice.invoice_type),
    payment_method: invoice.payment_method || "cash",
    customer_name: invoice.client_name || invoice.customer_name || "عميل نقدي يومي",
    cashier_name: invoice.cashier?.name || invoice.cashier_name || undefined,
    created_at: invoice.created_at,
    subtotal: Number(invoice.subtotal ?? 0),
    discount_amount: Number(invoice.discount_amount ?? 0),
    delivery_fee: Number(invoice.delivery_fee ?? 0),
    tax_amount: Number(invoice.tax_amount ?? 0),
    vat_rate: fallbackVatRate,
    vat_mode: fallbackVatMode,
    total_amount: Number(invoice.total_net ?? invoice.total_amount ?? 0),
    paid_amount: Number(invoice.paid_amount ?? 0),
    change_amount: Number(invoice.change_amount ?? 0),
    remaining_amount: Number(invoice.remaining_amount ?? 0),
    cash_amount: Number((invoice as PosHistoryInvoice & { cash_amount?: number }).cash_amount ?? 0),
    card_amount: Number((invoice as PosHistoryInvoice & { card_amount?: number }).card_amount ?? 0),
    items,
  };
}

export function PosPreviousInvoicesModal({
  open,
  shiftId,
  sessionReceipts,
  currencySymbol,
  vatRate,
  vatMode,
  onPrintReceipt,
  onClose,
}: PosPreviousInvoicesModalProps) {
  const [scope, setScope] = useState<"shift" | "all">("shift");
  const [search, setSearch] = useState("");
  const [remoteInvoices, setRemoteInvoices] = useState<PosHistoryInvoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const fetchInvoices = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setFetchError("");
    try {
      const params = new URLSearchParams();
      params.set("per_page", "35");
      if (scope === "shift" && shiftId) {
        params.set("shift_id", String(shiftId));
      }
      if (search.trim()) {
        params.set("search", search.trim());
      }
      const res = await fetch(`${API_BASE}/sales/invoices?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal,
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        if (!signal?.aborted) {
          setFetchError(errJson?.message || "تعذر تحميل الفواتير من الخادم.");
          setRemoteInvoices([]);
        }
        return;
      }
      const json = await res.json().catch(() => null);
      const list: PosHistoryInvoice[] = Array.isArray(json?.data?.data)
        ? json.data.data
        : Array.isArray(json?.data)
          ? json.data
          : [];
      if (!signal?.aborted) {
        setRemoteInvoices(list);
        setSelectedIndex(0);
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.name === "AbortError") && !signal?.aborted) {
        setFetchError("تعذر الاتصال بالخادم لتحميل الفواتير.");
        setRemoteInvoices([]);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [scope, search, shiftId]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchInvoices(controller.signal);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, fetchInvoices]);

  const combinedReceipts = useMemo<
    Array<{ key: string; snapshot: CompletedReceiptSnapshot; status?: string; notes?: string | null; phone?: string | null }>
  >(() => {
    const byNumber = new Map<
      string,
      { key: string; snapshot: CompletedReceiptSnapshot; status?: string; notes?: string | null; phone?: string | null }
    >();

    const term = search.trim().toLowerCase();

    // Include freshly completed session receipts at the top if they match search
    for (const r of sessionReceipts) {
      if (
        term &&
        !r.invoice_number.toLowerCase().includes(term) &&
        !r.customer_name.toLowerCase().includes(term)
      ) {
        continue;
      }
      byNumber.set(r.invoice_number, {
        key: r.invoice_number,
        snapshot: r,
        status: "completed",
        phone: r.delivery_phone || null,
      });
    }

    for (const inv of remoteInvoices) {
      const snap = toReceiptSnapshot(inv, vatRate, vatMode);
      const existing = byNumber.get(snap.invoice_number);
      if (existing) {
        // Keep enriched delivery details from session if available, update status from server
        byNumber.set(snap.invoice_number, {
          ...existing,
          status: inv.status || existing.status,
          notes: inv.notes ?? existing.notes,
          phone: inv.client_phone ?? existing.phone,
        });
      } else {
        byNumber.set(snap.invoice_number, {
          key: `${inv.id ?? snap.invoice_number}`,
          snapshot: snap,
          status: inv.status,
          notes: inv.notes,
          phone: inv.client_phone,
        });
      }
    }

    return Array.from(byNumber.values());
  }, [remoteInvoices, search, sessionReceipts, vatMode, vatRate]);

  const safeIndex =
    combinedReceipts.length === 0 ? 0 : Math.min(selectedIndex, combinedReceipts.length - 1);
  const activeEntry = combinedReceipts[safeIndex] ?? null;

  const canGoNewer = safeIndex > 0;
  const canGoOlder = safeIndex < combinedReceipts.length - 1;

  const goNewer = useCallback(() => {
    setSelectedIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goOlder = useCallback(() => {
    setSelectedIndex((prev) => Math.min(combinedReceipts.length - 1, prev + 1));
  }, [combinedReceipts.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goOlder();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNewer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, goNewer, goOlder]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 print:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="الفواتير السابقة والتنقل السريع"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-[#4ADE80] flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                الفواتير السابقة والتنقل السريع
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                استعرض الفواتير خطوة بخطوة وأعد الطباعة فوراً
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {combinedReceipts.length > 0 && (
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] p-1">
                <button
                  type="button"
                  disabled={!canGoNewer}
                  onClick={goNewer}
                  title="الفاتورة الأحدث (سهم يمين)"
                  className="min-h-10 sm:min-h-[32px] px-2 rounded-[6px] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span className="hidden sm:inline">الأحدث</span>
                </button>
                <span className="px-2 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
                  {formatArNumber(safeIndex + 1)} / {formatArNumber(combinedReceipts.length)}
                </span>
                <button
                  type="button"
                  disabled={!canGoOlder}
                  onClick={goOlder}
                  title="الفاتورة السابقة (سهم يسار)"
                  className="min-h-10 sm:min-h-[32px] px-2 rounded-[6px] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 flex items-center gap-1 cursor-pointer"
                >
                  <span className="hidden sm:inline">السابقة</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق الفواتير السابقة"
              className="size-11 sm:size-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-[8px] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search + Scope Filters */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث برقم الفاتورة أو اسم العميل أو الهاتف..."
              className="w-full min-h-11 sm:min-h-[38px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] ps-9 pe-3 text-base sm:text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-[8px]">
            <button
              type="button"
              onClick={() => setScope("shift")}
              disabled={!shiftId}
              className={`min-h-10 sm:min-h-[32px] px-3 rounded-[6px] text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                scope === "shift"
                  ? "bg-[#0F4C3A] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              الوردية الحالية
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`min-h-10 sm:min-h-[32px] px-3 rounded-[6px] text-xs font-bold transition-colors cursor-pointer ${
                scope === "all"
                  ? "bg-[#0F4C3A] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              كل الفواتير
            </button>
          </div>

          <button
            type="button"
            onClick={() => void fetchInvoices()}
            disabled={loading}
            aria-label="تحديث القائمة"
            className="min-h-11 min-w-11 sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-[8px] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {fetchError && (
          <div className="mx-4 mt-2.5 p-2.5 rounded-[8px] bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => void fetchInvoices()}
              className="underline cursor-pointer shrink-0"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Body: List + Detail Split */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Invoices List */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-e border-slate-200 dark:border-slate-800 overflow-y-auto max-h-52 md:max-h-none divide-y divide-slate-100 dark:divide-slate-800">
            {loading && combinedReceipts.length === 0 ? (
              <div className="p-8 text-center text-xs font-bold text-slate-400">
                جاري تحميل الفواتير...
              </div>
            ) : combinedReceipts.length === 0 ? (
              <div className="p-8 text-center space-y-1 text-slate-400">
                <History className="w-8 h-8 mx-auto stroke-1" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  لا توجد فواتير مطابقة
                </p>
              </div>
            ) : (
              combinedReceipts.map((entry, idx) => {
                const selected = idx === safeIndex;
                const isVoided = entry.status === "voided";
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`w-full p-3 text-start transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      selected
                        ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border-s-4 border-s-[#0F4C3A] dark:border-s-[#22C55E]"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-xs text-slate-800 dark:text-slate-100 truncate">
                          {entry.snapshot.invoice_number}
                        </span>
                        {entry.snapshot.invoice_type === "delivery" && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[9px] font-bold">
                            توصيل
                          </span>
                        )}
                        {isVoided && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[9px] font-bold">
                            ملغاة
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                        {entry.snapshot.customer_name}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {entry.snapshot.created_at
                          ? formatArDate(entry.snapshot.created_at, true)
                          : "الآن"}{" "}
                        • {getPaymentMethodLabelAr(entry.snapshot.payment_method)}
                      </p>
                    </div>
                    <div className="text-end shrink-0">
                      <span className="font-mono font-black text-sm text-[#0F4C3A] dark:text-[#4ADE80] block">
                        {entry.snapshot.total_amount.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400">{currencySymbol}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Invoice Detail Pane */}
          <div className="md:col-span-7 overflow-y-auto p-4 flex flex-col justify-between gap-4">
            {!activeEntry ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-10">
                <p className="text-xs font-bold">اختر فاتورة لعرض تفاصيلها</p>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-mono font-black text-base text-slate-900 dark:text-white">
                          {activeEntry.snapshot.invoice_number}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                          {getInvoiceTypeLabelAr(activeEntry.snapshot.invoice_type)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        العميل:{" "}
                        <strong className="text-slate-800 dark:text-slate-100">
                          {activeEntry.snapshot.customer_name}
                        </strong>
                        {activeEntry.phone ? ` • ${activeEntry.phone}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeEntry.snapshot.created_at
                          ? formatArDate(activeEntry.snapshot.created_at, true)
                          : ""}{" "}
                        • {getPaymentMethodLabelAr(activeEntry.snapshot.payment_method)}
                      </p>
                    </div>

                    <div className="text-end bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 border border-[#BBF7D0] dark:border-[#22C55E]/30 px-3 py-2 rounded-xl">
                      <span className="text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-200 block">
                        الإجمالي النهائي
                      </span>
                      <span className="font-mono font-black text-lg text-[#0F4C3A] dark:text-[#4ADE80]">
                        {activeEntry.snapshot.total_amount.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                  </div>

                  {/* Delivery Info Badge if applicable */}
                  {(activeEntry.snapshot.delivery_fee ?? 0) > 0 ||
                  activeEntry.snapshot.delivery_address ||
                  activeEntry.snapshot.delivery_agent_name ? (
                    <div className="p-2.5 rounded-[8px] bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Truck className="w-3.5 h-3.5" />
                        <span>تفاصيل التوصيل</span>
                      </div>
                      {activeEntry.snapshot.delivery_agent_name && (
                        <p className="text-[11px]">
                          المندوب: <strong>{activeEntry.snapshot.delivery_agent_name}</strong>
                        </p>
                      )}
                      {activeEntry.snapshot.delivery_address && (
                        <p className="text-[11px]">العنوان: {activeEntry.snapshot.delivery_address}</p>
                      )}
                    </div>
                  ) : null}

                  {/* Items Table */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[360px] text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3 text-start font-bold">الصنف</th>
                          <th className="py-2 px-2 text-center font-bold">الكمية</th>
                          <th className="py-2 px-2 text-center font-bold">السعر</th>
                          <th className="py-2 px-3 text-end font-bold">الإجمالي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeEntry.snapshot.items.map((item, i) => (
                          <tr key={`${item.name}-${i}`}>
                            <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-100">
                              <div>{item.name}</div>
                              <div className="text-[10px] text-slate-400 font-normal">
                                {item.unit}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center font-mono font-bold text-slate-700 dark:text-slate-200">
                              {item.quantity}
                            </td>
                            <td className="py-2 px-2 text-center font-mono text-slate-600 dark:text-slate-300">
                              {item.unit_price.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-left font-mono font-black text-[#0F4C3A] dark:text-[#4ADE80]">
                              {item.subtotal.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Breakdown */}
                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>المجموع الفرعي:</span>
                      <span className="font-mono font-bold">
                        {activeEntry.snapshot.subtotal.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                    {activeEntry.snapshot.discount_amount > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-bold">
                        <span>الخصم:</span>
                        <span className="font-mono">
                          -{activeEntry.snapshot.discount_amount.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    )}
                    {(activeEntry.snapshot.delivery_fee ?? 0) > 0 && (
                      <div className="flex justify-between text-sky-700 dark:text-sky-300 font-bold">
                        <span>رسوم التوصيل:</span>
                        <span className="font-mono">
                          +{(activeEntry.snapshot.delivery_fee ?? 0).toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    )}
                    {activeEntry.snapshot.tax_amount > 0 && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>الضريبة:</span>
                        <span className="font-mono font-bold">
                          {activeEntry.snapshot.tax_amount.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100">
                      <span>المدفوع:</span>
                      <span className="font-mono">
                        {activeEntry.snapshot.paid_amount.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                    {activeEntry.snapshot.change_amount > 0 && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>الباقي للعميل:</span>
                        <span className="font-mono font-bold">
                          {activeEntry.snapshot.change_amount.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    )}
                    {(activeEntry.snapshot.remaining_amount ?? 0) > 0 && (
                      <div className="flex justify-between text-amber-700 dark:text-amber-300 font-bold">
                        <span>المتبقي آجل:</span>
                        <span className="font-mono">
                          {(activeEntry.snapshot.remaining_amount ?? 0).toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onPrintReceipt(activeEntry.snapshot)}
                    className="flex-1 min-h-[42px] px-4 rounded-[8px] bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>إعادة طباعة الإيصال 80mm</span>
                  </button>
                  <Link
                    href={`/admin/sales/returns?invoice=${encodeURIComponent(activeEntry.snapshot.invoice_number)}`}
                    target="_blank"
                    className="min-h-[42px] px-3.5 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>عمل مرتجع</span>
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

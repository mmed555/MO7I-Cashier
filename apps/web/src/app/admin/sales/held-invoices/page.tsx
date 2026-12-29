"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Play,
  Trash2,
  Search,
  RefreshCw,
  Barcode,
  Coins,
  Eye,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";

function parseHeldItems(inv: any): any[] {
  const raw = inv?.items_data ?? inv?.items_payload ?? [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const decoded = JSON.parse(raw);
      return Array.isArray(decoded) ? decoded : [];
    } catch {
      return [];
    }
  }
  return [];
}

function getLineSubtotal(item: any): number {
  const qty = Number(item.quantity ?? item.qty ?? 0);
  const price = Number(item.price ?? item.unit_price ?? 0);
  const discount = Number(item.discount_amount ?? item.discount ?? 0);
  return Math.max(0, qty * price - discount);
}

export default function HeldInvoicesPage() {
  const router = useRouter();
  const { currencyCode } = useStoreCurrency();
  const [heldInvoices, setHeldInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchHeldInvoices = useCallback(async () => {
    setIsLoading(true);
    setBanner((prev) => (prev?.type === "error" ? null : prev));
    try {
      const res = await fetch(`${API_BASE}/sales/suspended`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        setHeldInvoices(Array.isArray(data.data) ? data.data : data.data?.data ?? []);
      } else {
        setBanner({ type: "error", text: data?.message || "تعذر تحميل الفواتير المعلقة." });
      }
    } catch {
      setBanner({ type: "error", text: "تعذر الاتصال بالخادم لتحميل الفواتير المعلقة." });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHeldInvoices();
  }, [fetchHeldInvoices]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (selectedInvoice) setSelectedInvoice(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, deleting, selectedInvoice]);

  const handleConfirmDeleteHeld = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/sales/suspended/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setHeldInvoices((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        if (selectedInvoice?.id === deleteTarget.id) setSelectedInvoice(null);
        setBanner({ type: "success", text: `تم حذف الفاتورة المعلقة #${deleteTarget.hold_ref_number || deleteTarget.id} بنجاح.` });
        setDeleteTarget(null);
      } else {
        setBanner({ type: "error", text: data?.message || "تعذر حذف الفاتورة المعلقة." });
      }
    } catch {
      setBanner({ type: "error", text: "تعذر الاتصال بالخادم لحذف الفاتورة المعلقة." });
    } finally {
      setDeleting(false);
    }
  };

  const handleRestoreToPos = (invoice: any) => {
    try {
      const items = parseHeldItems(invoice);
      localStorage.setItem(
        "restored_suspended_invoice",
        JSON.stringify({
          ...invoice,
          items_data: items,
          customer_name: invoice.customer_name || invoice.client_name || "عميل نقدي",
        })
      );
    } catch {
      // Fall back to query-param restore
    }
    router.push(`/admin/pos?restore_id=${invoice.id}`);
  };

  const filteredInvoices = heldInvoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const customerName = String(inv.customer_name ?? inv.client_name ?? "").toLowerCase();
    const holdReason = String(inv.hold_reason ?? inv.reference_note ?? "").toLowerCase();
    const refNo = String(inv.hold_ref_number ?? "").toLowerCase();
    return (
      customerName.includes(q) ||
      holdReason.includes(q) ||
      refNo.includes(q) ||
      String(inv.id).includes(q)
    );
  });

  const totalHeldAmount = heldInvoices.reduce(
    (sum, item) => sum + (Number(item.total_amount) || 0),
    0
  );

  return (
    <div className="space-y-6 pb-12">
      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border-[#BBF7D0] dark:border-[#0F4C3A] text-[#0A3A2C] dark:text-[#86EFAC]"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="إغلاق التنبيه"
            className="min-w-8 min-h-8 flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 rounded-xl flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">إدارة الفواتير المعلقة</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              متابعة واسترجاع الفواتير المؤجلة والمحفوظة مؤقتاً أثناء عمل الكاشير
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={fetchHeldInvoices}
            aria-label="تحديث الفواتير المعلقة"
            className="min-w-11 min-h-11 flex items-center justify-center bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-amber-600 dark:text-amber-400" : ""}`} />
          </button>
          <Link
            href="/admin/pos"
            className="flex-1 sm:flex-none justify-center bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 min-h-11 rounded-lg text-xs font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Play className="w-4 h-4" />
            الانتقال لشاشة الكاشير (POS)
          </Link>
        </div>
      </div>

      {/* KPI & Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">عدد الفواتير المعلقة</span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400">
              {formatArNumber(heldInvoices.length)} فاتورة
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0F4C3A] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">إجمالي قيمة الفواتير المعلقة</span>
            <span className="text-xl font-black text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">
              {formatCurrency(totalHeldAmount, currencyCode)}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Barcode className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">اختصار الكاشير السريع</span>
            <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
              اضغط F9 في شاشة البيع للحفظ/الاسترجاع
            </span>
          </div>
        </div>
      </div>

      {/* Held Invoices Cards Grid */}
      <div className="space-y-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم العميل، رقم المرجع، أو سبب التعليق..."
              className="w-full min-h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-10 pe-4 py-2 text-base sm:text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-amber-500"
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            عرض {formatArNumber(filteredInvoices.length)} من أصل {formatArNumber(heldInvoices.length)}
          </span>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Skeleton className="size-8 rounded-lg" />
                    <div className="space-y-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-2 py-1">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Skeleton className="h-6 w-20" />
                  <div className="flex gap-2">
                    <Skeleton className="size-9 rounded-lg" />
                    <Skeleton className="h-9 w-24 rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-400">
            <Clock className="w-12 h-12 stroke-1 mx-auto mb-3 text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">لا توجد فواتير معلقة مطابقة</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              عندما يقوم الكاشير بتعليق فاتورة عبر مفتاح F9، ستظهر هنا فوراً
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredInvoices.map((inv) => {
              const items = parseHeldItems(inv);
              const itemsCount = items.length || Number(inv.items_count) || 0;
              const customerLabel = inv.customer_name || inv.client_name || "عميل بدون اسم";
              const holdReason = inv.hold_reason || inv.reference_note;
              const refLabel = inv.hold_ref_number || `#${inv.id}`;

              return (
                <div
                  key={inv.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-md transition-all p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="px-2 min-w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold text-[11px] font-mono shrink-0" dir="ltr">
                          {refLabel}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">{customerLabel}</p>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {formatArDate(inv.created_at, true)}
                          </span>
                        </div>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900 shrink-0">
                        معلقة
                      </span>
                    </div>

                    {holdReason && (
                      <div className="text-xs bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        <span className="font-bold text-slate-500 dark:text-slate-400 block text-[11px]">سبب التعليق:</span>
                        {holdReason}
                      </div>
                    )}

                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                        <span>عدد الأصناف:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                          {formatArNumber(itemsCount)} صنف
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                        <span>إجمالي القيمة:</span>
                        <span className="font-bold text-[#0F4C3A] dark:text-[#4ADE80] text-sm font-mono tabular-nums">
                          {formatCurrency(Number(inv.total_amount) || 0, currencyCode)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleRestoreToPos(inv)}
                      className="flex-1 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white min-h-11 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      استرجاع للـ POS
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      aria-label={`عرض تفاصيل الفاتورة المعلقة ${refLabel}`}
                      className="min-w-11 min-h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      title="عرض التفاصيل"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(inv)}
                      aria-label={`حذف الفاتورة المعلقة ${refLabel}`}
                      className="min-w-11 min-h-11 flex items-center justify-center text-rose-600 dark:text-rose-400 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-lg border border-rose-200 dark:border-rose-900 transition-colors cursor-pointer"
                      title="حذف الفاتورة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Invoice Details Modal */}
      {selectedInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تفاصيل الفاتورة المعلقة"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
                  تفاصيل الفاتورة المعلقة{" "}
                  <span dir="ltr" className="font-mono">
                    {selectedInvoice.hold_ref_number || `#${selectedInvoice.id}`}
                  </span>
                </h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق النافذة"
                onClick={() => setSelectedInvoice(null)}
                className="min-w-10 min-h-10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs space-y-1.5">
              <p>
                <strong className="text-slate-500 dark:text-slate-400">العميل:</strong>{" "}
                {selectedInvoice.customer_name || selectedInvoice.client_name || "نقدي"}
              </p>
              <p>
                <strong className="text-slate-500 dark:text-slate-400">وقت التعليق:</strong>{" "}
                <span className="font-mono">{formatArDate(selectedInvoice.created_at, true)}</span>
              </p>
              {(selectedInvoice.hold_reason || selectedInvoice.reference_note) && (
                <p>
                  <strong className="text-slate-500 dark:text-slate-400">سبب التعليق:</strong>{" "}
                  {selectedInvoice.hold_reason || selectedInvoice.reference_note}
                </p>
              )}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-start text-xs min-w-[360px]">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5 text-start">الصنف</th>
                    <th className="p-2.5 text-center">الكمية</th>
                    <th className="p-2.5 text-center">السعر</th>
                    <th className="p-2.5 text-center">الخصم</th>
                    <th className="p-2.5 text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {parseHeldItems(selectedInvoice).map((item: any, idx: number) => {
                    const qty = Number(item.quantity ?? item.qty ?? 0);
                    const price = Number(item.price ?? item.unit_price ?? 0);
                    const discount = Number(item.discount_amount ?? item.discount ?? 0);
                    return (
                      <tr key={idx}>
                        <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {item.product_name || item.name}
                        </td>
                        <td className="p-2.5 text-center font-mono">{formatArNumber(qty)}</td>
                        <td className="p-2.5 text-center font-mono tabular-nums">
                          {formatCurrency(price, currencyCode)}
                        </td>
                        <td className="p-2.5 text-center font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {discount > 0 ? `-${formatCurrency(discount, currencyCode)}` : "—"}
                        </td>
                        <td className="p-2.5 text-center font-bold text-[#0F4C3A] dark:text-[#4ADE80] font-mono tabular-nums">
                          {formatCurrency(getLineSubtotal(item), currencyCode)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-300">الإجمالي الكلي:</span>
              <span className="font-black text-[#0F4C3A] dark:text-[#4ADE80] text-base font-mono tabular-nums">
                {formatCurrency(Number(selectedInvoice.total_amount) || 0, currencyCode)}
              </span>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleRestoreToPos(selectedInvoice)}
                className="flex-1 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white min-h-11 rounded-lg font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                استرجاع للـ POS الآن
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-5 min-h-11 rounded-lg font-bold text-xs cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Styled Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد حذف الفاتورة المعلقة"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                حذف الفاتورة المعلقة؟
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                هل أنت متأكد من حذف الفاتورة{" "}
                <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {deleteTarget.hold_ref_number || `#${deleteTarget.id}`}
                </span>{" "}
                نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteHeld()}
                className="flex-1 min-h-11 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                {deleting ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-bold cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

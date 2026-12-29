"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Plus,
  Search,
  Eye,
  Printer,
  Ban,
  TrendingDown,
  ReceiptText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { SupervisorOverrideModal } from "@/components/supervisor-override-modal";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";

const REFUND_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي",
  card: "بطاقة",
  voucher: "قسيمة شراء",
  client_credit: "رصيد دائن للعميل",
  credit: "رصيد دائن للعميل",
};

const CONDITION_META: Record<string, { label: string; className: string }> = {
  good: {
    label: "سليم",
    className: "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0A3A2C] dark:text-[#86EFAC]",
  },
  damaged: {
    label: "تالف",
    className: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300",
  },
  expired: {
    label: "منتهي الصلاحية",
    className: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300",
  },
};

export default function SalesReturnsListPage() {
  const { currencyCode } = useStoreCurrency();
  const [pdfOpen, setPdfOpen] = useState(false);
  const money = (v: number) => formatCurrency(v, currencyCode);

  const [returns, setReturns] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedReturn, setSelectedReturn] = useState<any | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  // Supervisor Override Modal for Voiding Return
  const [voidReturnTarget, setVoidReturnTarget] = useState<any | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pdfOpen) setPdfOpen(false);
        else if (isViewModalOpen && !voidReturnTarget) setIsViewModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pdfOpen, isViewModalOpen, voidReturnTarget]);

  const fetchReturns = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "25",
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`${API_BASE}/sales/returns?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        const pager = data.data;
        const rows = Array.isArray(pager?.data) ? pager.data : Array.isArray(pager) ? pager : [];
        setReturns(rows);
        setLastPage(Math.max(1, Number(pager?.last_page ?? 1)));
        setTotalCount(Number(pager?.total ?? rows.length));
      } else {
        setReturns([]);
        setFetchError(data?.message || "تعذر تحميل سجل المرتجعات.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setReturns([]);
      setFetchError("تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.");
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [page, debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchReturns();
    return () => abortRef.current?.abort();
  }, [fetchReturns]);

  const handleAuthorizedVoid = async (overrideData: { override_token?: string; override?: { reason?: string | null } }) => {
    if (!voidReturnTarget) return;
    setBanner(null);
    try {
      const res = await fetch(`${API_BASE}/sales/returns/${voidReturnTarget.id}/void`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          override_token: overrideData.override_token,
          reason: overrideData.override?.reason || "إلغاء مرتجع بواسطة الإدارة",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "success") {
        setBanner({
          type: "success",
          text: `تم إلغاء المرتجع ${voidReturnTarget.return_no || voidReturnTarget.return_number || `#${voidReturnTarget.id}`} بنجاح.`,
        });
        setVoidReturnTarget(null);
        setIsViewModalOpen(false);
        fetchReturns();
      } else {
        setBanner({ type: "error", text: data?.message || "تعذر إلغاء المرتجع." });
      }
    } catch {
      setBanner({ type: "error", text: "تعذر الاتصال بالخادم." });
    }
  };

  const totalReturnsAmount = returns
    .filter((r) => r.status !== "voided")
    .reduce((sum, r) => sum + Number(r.net_refund ?? r.total_amount ?? 0), 0);
  const freeReturnsCount = returns.filter(
    (r) => !r.original_invoice_id && r.return_type !== "linked" && r.status !== "voided"
  ).length;
  const linkedReturnsCount = returns.filter(
    (r) => (Boolean(r.original_invoice_id) || r.return_type === "linked") && r.status !== "voided"
  ).length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-slate-100">سجل فواتير المرتجعات</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              متابعة واستعراض بضائع المرتجعات والتسويات المالية وإلغاء المرتجعات الخاطئة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={fetchReturns}
            aria-label="تحديث البيانات"
            className="min-w-11 min-h-11 flex items-center justify-center bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-rose-600" : ""}`} />
          </button>
          <Link
            href="/admin/sales/returns/new"
            className="flex-1 sm:flex-none justify-center bg-rose-600 hover:bg-rose-700 text-white px-4 min-h-11 rounded-lg text-xs font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            إنشاء فاتورة مرتجع جديدة
          </Link>
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            banner.type === "success"
              ? "bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border-[#BBF7D0] dark:border-[#0F4C3A] text-[#0A3A2C] dark:text-[#86EFAC]"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="إغلاق التنبيه"
            className="min-w-8 min-h-8 flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {fetchError && (
        <div role="alert" className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchReturns}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">قيمة الصفحة الحالية</span>
            {isLoading ? (
              <Skeleton className="h-6 w-20 mt-1" />
            ) : (
              <span className="text-lg font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                {money(totalReturnsAmount)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
            <ReceiptText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">إجمالي المرتجعات</span>
            {isLoading ? (
              <Skeleton className="h-6 w-16 mt-1" />
            ) : (
              <span className="text-lg font-black text-slate-900 dark:text-slate-100">
                {formatArNumber(totalCount)} فاتورة
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">بفاتورة أصل</span>
            {isLoading ? (
              <Skeleton className="h-6 w-14 mt-1" />
            ) : (
              <span className="text-lg font-black text-blue-700 dark:text-blue-300 font-mono">
                {formatArNumber(linkedReturnsCount)}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">مرتجعات حرة</span>
            {isLoading ? (
              <Skeleton className="h-6 w-14 mt-1" />
            ) : (
              <span className="text-lg font-black text-amber-700 dark:text-amber-300 font-mono">
                {formatArNumber(freeReturnsCount)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30">
          <div className="flex flex-col sm:flex-row gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم المرتجع، الفاتورة الأصلية، أو العميل..."
                className="w-full min-h-11 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg ps-10 pe-4 py-2 text-base sm:text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-rose-500"
              />
            </div>

            <select
              aria-label="تصفية حسب الحالة"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-11 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-rose-500"
            >
              <option value="all">كل الحالات</option>
              <option value="completed">معتمدة</option>
              <option value="voided">ملغاة</option>
            </select>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            عرض {formatArNumber(returns.length)} من أصل {formatArNumber(totalCount)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs min-w-[760px]">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3.5 text-start">رقم المرتجع</th>
                <th className="p-3.5 text-start">النوع</th>
                <th className="p-3.5 text-start">الفاتورة الأصلية</th>
                <th className="p-3.5 text-start">العميل</th>
                <th className="p-3.5 text-start">التاريخ والوقت</th>
                <th className="p-3.5 text-start">طريقة الرد</th>
                <th className="p-3.5 text-center">المبلغ المسترد</th>
                <th className="p-3.5 text-center">الحالة</th>
                <th className="p-3.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-5 w-16 rounded-full" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-20" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-28" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-24" /></td>
                    <td className="p-3.5"><Skeleton className="h-4 w-16" /></td>
                    <td className="p-3.5 text-center"><Skeleton className="h-4 w-20 mx-auto" /></td>
                    <td className="p-3.5 text-center"><Skeleton className="h-5 w-14 rounded-full mx-auto" /></td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Skeleton className="size-8 rounded-lg" />
                        <Skeleton className="size-8 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : returns.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-slate-400">
                    <RotateCcw className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                    لا توجد فواتير مرتجعات مطابقة
                  </td>
                </tr>
              ) : (
                returns.map((ret) => {
                  const isVoided = ret.status === "voided";
                  const isLinked = Boolean(ret.original_invoice_id) || ret.return_type === "linked";
                  const returnNo = ret.return_no || ret.return_number || `#${ret.id}`;
                  const origNo =
                    ret.original_invoice?.invoice_no ||
                    ret.original_invoice?.invoice_number ||
                    ret.original_invoice_no ||
                    "—";
                  const customer = ret.client_name || ret.customer_name || "عميل نقدي";
                  const amount = Number(ret.net_refund ?? ret.total_amount ?? 0);
                  const refundLabel = REFUND_METHOD_LABELS[String(ret.refund_method ?? "")] ?? String(ret.refund_method ?? "—");

                  return (
                    <tr
                      key={ret.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        isVoided ? "opacity-65 bg-slate-50/40 dark:bg-slate-800/20" : ""
                      }`}
                    >
                      <td className={`p-3.5 font-mono font-bold text-slate-900 dark:text-slate-100 ${isVoided ? "line-through" : ""}`}>
                        <span dir="ltr">{returnNo}</span>
                      </td>
                      <td className="p-3.5">
                        {isLinked ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                            بفاتورة
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                            مرتجع حر
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-slate-600 dark:text-slate-400">
                        <span dir="ltr">{origNo}</span>
                      </td>
                      <td className="p-3.5 font-medium text-slate-900 dark:text-slate-100">{customer}</td>
                      <td className="p-3.5 text-slate-500 dark:text-slate-400 font-mono">
                        {formatArDate(ret.created_at, true)}
                      </td>
                      <td className="p-3.5">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">{refundLabel}</span>
                      </td>
                      <td className={`p-3.5 text-center font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums ${isVoided ? "line-through" : ""}`}>
                        {money(amount)}
                      </td>
                      <td className="p-3.5 text-center">
                        {isVoided ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                            ملغاة
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0A3A2C] dark:text-[#86EFAC] border border-[#BBF7D0] dark:border-[#0F4C3A]">
                            معتمدة
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            aria-label={`معاينة المرتجع ${returnNo}`}
                            onClick={() => {
                              setSelectedReturn(ret);
                              setIsViewModalOpen(true);
                            }}
                            className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="معاينة التفاصيل"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`طباعة المرتجع ${returnNo}`}
                            onClick={() => {
                              setSelectedReturn(ret);
                              setPdfOpen(true);
                            }}
                            className="min-w-9 min-h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-[#4ADE80] hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/30 rounded-lg transition-colors cursor-pointer"
                            title="طباعة PDF"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {!isVoided && (
                            <button
                              type="button"
                              aria-label={`إلغاء المرتجع ${returnNo}`}
                              onClick={() => {
                                setBanner(null);
                                setVoidReturnTarget(ret);
                              }}
                              className="min-w-9 min-h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                              title="إلغاء المرتجع (مدير)"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {lastPage > 1 && (
          <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-semibold">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                السابق
              </button>
              <button
                type="button"
                disabled={page >= lastPage || isLoading}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                className="inline-flex items-center gap-1 px-3 min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                التالي
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Return Details Modal */}
      {isViewModalOpen && selectedReturn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تفاصيل فاتورة المرتجع"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
                    تفاصيل فاتورة المرتجع{" "}
                    <span dir="ltr" className="font-mono">
                      #{selectedReturn.return_no || selectedReturn.return_number || selectedReturn.id}
                    </span>
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {formatArDate(selectedReturn.created_at, true)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق النافذة"
                onClick={() => setIsViewModalOpen(false)}
                className="min-w-10 min-h-10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">نوع المرتجع:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {selectedReturn.original_invoice_id || selectedReturn.return_type === "linked"
                    ? "مرتبط بفاتورة أصل"
                    : "مرتجع حر"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">العميل:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {selectedReturn.client_name || selectedReturn.customer_name || "نقدي"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">طريقة الرد:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {REFUND_METHOD_LABELS[String(selectedReturn.refund_method ?? "")] ?? String(selectedReturn.refund_method ?? "—")}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">الكاشير:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{selectedReturn.cashier?.name || "—"}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">الأصناف المرتجعة</h4>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-start text-xs min-w-[520px]">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5 text-start">الصنف</th>
                      <th className="p-2.5 text-center">الكمية</th>
                      <th className="p-2.5 text-center">السعر الصافي</th>
                      <th className="p-2.5 text-center">الحالة</th>
                      <th className="p-2.5 text-start">السبب</th>
                      <th className="p-2.5 text-center">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(selectedReturn.items || []).map((item: any) => {
                      const cond = CONDITION_META[String(item.condition ?? "good")] ?? {
                        label: String(item.condition ?? "—"),
                        className: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
                      };
                      return (
                        <tr key={item.id}>
                          <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100">{item.product_name}</td>
                          <td className="p-2.5 text-center font-mono">
                            {formatArNumber(item.quantity)} {item.unit_name || item.unit || "قطعة"}
                          </td>
                          <td className="p-2.5 text-center font-mono tabular-nums">
                            {money(Number(item.unit_price ?? item.net_price ?? 0))}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${cond.className}`}>
                              {cond.label}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-600 dark:text-slate-400">{item.reason || selectedReturn.reason || "—"}</td>
                          <td className="p-2.5 text-center font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                            {money(Number(item.refund_amount ?? item.subtotal ?? 0))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-between items-center p-3.5 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl text-xs">
              <span className="font-bold text-rose-900 dark:text-rose-200">إجمالي المبلغ المسترد:</span>
              <span className="font-black text-rose-700 dark:text-rose-300 text-base font-mono tabular-nums">
                {money(Number(selectedReturn.net_refund ?? selectedReturn.total_amount ?? 0))}
              </span>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
              {selectedReturn.status !== "voided" ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedReturn;
                    setIsViewModalOpen(false);
                    setVoidReturnTarget(target);
                  }}
                  className="px-4 min-h-11 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-bold cursor-pointer"
                >
                  إلغاء المرتجع
                </button>
              ) : (
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">هذا المرتجع ملغى</span>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 min-h-11 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  طباعة / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setIsViewModalOpen(false)}
                  className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-5 min-h-11 rounded-lg text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SupervisorOverrideModal
        isOpen={Boolean(voidReturnTarget)}
        onClose={() => setVoidReturnTarget(null)}
        actionCode="void_sales_return"
        actionName="إلغاء فاتورة مرتجع"
        actionDescription={
          voidReturnTarget
            ? `سيتم إلغاء المرتجع ${voidReturnTarget.return_no || voidReturnTarget.return_number} وعكس أرصدة الأصناف`
            : undefined
        }
        onSuccess={handleAuthorizedVoid}
      />

      {selectedReturn && (
        <PdfPrintModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          documentType="sales_return"
          documentId={selectedReturn.id}
          title={`مرتجع مبيعات ${selectedReturn.return_no || selectedReturn.return_number || selectedReturn.id}`}
          filename={`sales-return-${selectedReturn.return_no || selectedReturn.return_number || selectedReturn.id}.pdf`}
        />
      )}
    </div>
  );
}

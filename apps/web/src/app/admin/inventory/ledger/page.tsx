"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";

type LedgerRow = {
  id: number;
  type: "in" | "out" | "adjust" | string;
  quantity: number | string;
  balance_after: number | string;
  reference_type?: string | null;
  reference_id?: number | null;
  notes?: string | null;
  created_at: string;
  warehouse?: { id: number; code: string; name: string } | null;
  product?: { id: number; name: string; barcode?: string | null; unit?: string | null } | null;
  creator?: { id: number; name: string } | null;
};

type LedgerSummary = {
  total_count: number;
  in_count: number;
  out_count: number;
  adjust_count: number;
  total_in_qty: number;
  total_out_qty: number;
  total_adjust_qty: number;
};

const EMPTY_SUMMARY: LedgerSummary = {
  total_count: 0,
  in_count: 0,
  out_count: 0,
  adjust_count: 0,
  total_in_qty: 0,
  total_out_qty: 0,
  total_adjust_qty: 0,
};

const REFERENCE_META: Record<string, { label: string; href?: string }> = {
  sale: { label: "فاتورة بيع", href: "/admin/sales" },
  invoice: { label: "فاتورة بيع", href: "/admin/sales" },
  sale_return: { label: "مرتجع بيع", href: "/admin/sales/returns" },
  purchase: { label: "مشتريات" },
  warehouse_transfer: { label: "تحويل مخزني", href: "/admin/inventory/transfers" },
  transfer: { label: "تحويل مخزني", href: "/admin/inventory/transfers" },
  stock_audit: { label: "جرد فعلي", href: "/admin/inventory/audits" },
  damaged_goods: { label: "هالك وتالف", href: "/admin/inventory/waste" },
  damaged_goods_reversal: { label: "عكس هالك", href: "/admin/inventory/waste" },
  batch_receipt: { label: "توريد دفعة", href: "/admin/inventory/batches" },
  manual_adjustment: { label: "تسوية يدوية", href: "/admin/inventory/warehouses" },
};

const TYPE_META: Record<string, { label: string; cls: string }> = {
  in: {
    label: "وارد",
    cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
  },
  out: {
    label: "منصرف",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
  },
  adjust: {
    label: "تسوية",
    cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60",
  },
};

export default function InventoryLedgerPage() {
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [summary, setSummary] = useState<LedgerSummary>(EMPTY_SUMMARY);
  const [warehouses, setWarehouses] = useState<Array<{ id: number; name: string }>>([]);
  const [creators, setCreators] = useState<Array<{ id: number; name: string }>>([]);

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [referenceType, setReferenceType] = useState("all");
  const [creatorId, setCreatorId] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) {
          setWarehouses(json.data);
        }
      })
      .catch(() => {});
  }, []);

  const buildParams = useCallback(
    (includePagination = true) => {
      const params = new URLSearchParams();
      if (includePagination) {
        params.set("page", String(page));
        params.set("per_page", "50");
      }
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (warehouseId !== "all") params.set("warehouse_id", warehouseId);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (referenceType !== "all") params.set("reference_type", referenceType);
      if (creatorId !== "all") params.set("created_by", creatorId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      return params;
    },
    [page, debouncedSearch, warehouseId, typeFilter, referenceType, creatorId, dateFrom, dateTo]
  );

  const loadLedger = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);

    try {
      const res = await fetch(`${API_BASE}/inventory/transactions?${buildParams(true).toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر تحميل سجل حركات المخزون.");
      }

      setRows(Array.isArray(json.data) ? json.data : []);
      setSummary(json.summary ?? EMPTY_SUMMARY);
      setLastPage(Number(json.meta?.last_page ?? 1));
      setTotal(Number(json.meta?.total ?? 0));
      if (Array.isArray(json.creators)) {
        setCreators(json.creators);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setLoadError((err as Error)?.message || "حدث خطأ أثناء تحميل البيانات.");
    } finally {
      setIsLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    loadLedger();
    return () => abortRef.current?.abort();
  }, [loadLedger]);

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setWarehouseId("all");
    setTypeFilter("all");
    setReferenceType("all");
    setCreatorId("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(
        `${API_BASE}/inventory/transactions/export?${buildParams(false).toString()}`,
        { headers: getAuthHeaders() }
      );
      if (!res.ok) throw new Error("فشل تصدير ملف CSV.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stock_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setLoadError((err as Error)?.message || "تعذّر تصدير السجل.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5 p-4 md:p-6">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
            <History className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white md:text-xl">
              سجل حركات المخزون الموحّد
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
              تدقيق شامل لجميع حركات الوارد والمنصرف والتسويات مع فلاتر المرجع والمستخدم والتاريخ والتصدير لـ Excel
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
          >
            <Download className="size-3.5" />
            <span>{isExporting ? "جارٍ التصدير..." : "تصدير CSV"}</span>
          </button>
          <button
            type="button"
            onClick={loadLedger}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div data-tour="ledger-kpis" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d]">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الحركات</div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-slate-900 dark:text-white">
            {formatArNumber(summary.total_count)}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/25">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300">
            <ArrowDownLeft className="size-4" />
            <span>الوارد ({formatArNumber(summary.in_count)})</span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-[#0F4C3A] dark:text-emerald-200">
            +{formatArNumber(summary.total_in_qty)}
          </div>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-4 dark:border-rose-800/60 dark:bg-rose-950/25">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
            <ArrowUpRight className="size-4" />
            <span>المنصرف ({formatArNumber(summary.out_count)})</span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-rose-800 dark:text-rose-200">
            -{formatArNumber(summary.total_out_qty)}
          </div>
        </div>
        <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 dark:border-sky-800/60 dark:bg-sky-950/25">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
            <SlidersHorizontal className="size-4" />
            <span>التسويات ({formatArNumber(summary.adjust_count)})</span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-sky-800 dark:text-sky-200">
            {formatArNumber(summary.total_adjust_qty)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div data-tour="ledger-filters" className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d] sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="بحث باسم الصنف، الباركود، الملاحظات أو رقم المرجع..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
          />
        </div>

        <select
          value={warehouseId}
          onChange={(e) => {
            setWarehouseId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل المستودعات</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل الأنواع</option>
          <option value="in">وارد (+)</option>
          <option value="out">منصرف (-)</option>
          <option value="adjust">تسوية / جرد</option>
        </select>

        <select
          value={referenceType}
          onChange={(e) => {
            setReferenceType(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل المراجع</option>
          <option value="warehouse_transfer">تحويل مخزني</option>
          <option value="stock_audit">جرد فعلي</option>
          <option value="damaged_goods">هالك وتالف</option>
          <option value="batch_receipt">توريد دفعة</option>
          <option value="manual_adjustment">تسوية يدوية</option>
          <option value="sale">مبيعات</option>
          <option value="sale_return">مرتجعات بيع</option>
        </select>

        <select
          value={creatorId}
          onChange={(e) => {
            setCreatorId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل المستخدمين</option>
          {creators.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          aria-label="من تاريخ"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        />

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="إلى تاريخ"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
          />
          <button
            type="button"
            onClick={resetFilters}
            title="إعادة تعيين الفلاتر"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-300"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>
      </div>

      {/* Table */}
      <div data-tour="ledger-table" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        {loadError ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <AlertCircle className="size-8 text-rose-500" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">{loadError}</p>
            <button
              type="button"
              onClick={loadLedger}
              className="rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <History className="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-black text-slate-700 dark:text-slate-200">
              لا توجد حركات مخزنية مطابقة للبحث
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                  <th className="px-4 py-3 font-black">التاريخ</th>
                  <th className="px-3 py-3 font-black">الصنف</th>
                  <th className="px-3 py-3 font-black">المستودع</th>
                  <th className="px-3 py-3 text-center font-black">النوع</th>
                  <th className="px-3 py-3 text-center font-black">الكمية</th>
                  <th className="px-3 py-3 text-center font-black">الرصيد بعد</th>
                  <th className="px-3 py-3 font-black">المرجع</th>
                  <th className="px-3 py-3 font-black">المستخدم</th>
                  <th className="px-3 py-3 font-black">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((tx) => {
                  const tMeta = TYPE_META[tx.type] ?? {
                    label: tx.type,
                    cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200",
                  };
                  const refMeta = tx.reference_type ? REFERENCE_META[tx.reference_type] : undefined;

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/40">
                      <td className="whitespace-nowrap px-4 py-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <div>{formatArDate(tx.created_at)}</div>
                        <div className="text-[10px] font-normal text-slate-400" dir="ltr">
                          #{tx.id}
                        </div>
                      </td>
                      <td className="min-w-[170px] px-3 py-3">
                        <div className="font-black text-slate-900 dark:text-white">
                          {tx.product?.name || `صنف`}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
                          {tx.product?.barcode || "—"}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-bold text-slate-700 dark:text-slate-200">
                        {tx.warehouse?.name || "—"}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${tMeta.cls}`}>
                          {tMeta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center text-sm font-black tabular-nums text-slate-900 dark:text-white">
                        {tx.type === "out" ? "-" : tx.type === "in" ? "+" : ""}
                        {formatArNumber(Number(tx.quantity))}
                      </td>
                      <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {formatArNumber(Number(tx.balance_after))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {refMeta?.href ? (
                          <Link
                            href={refMeta.href}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-[#0F4C3A] hover:bg-emerald-50 dark:bg-[#133327] dark:text-emerald-300"
                          >
                            <span>
                              {refMeta.label}
                              {tx.reference_id ? ` #${tx.reference_id}` : ""}
                            </span>
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            {refMeta?.label || tx.reference_type || "—"}
                            {tx.reference_id ? ` #${tx.reference_id}` : ""}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-600 dark:text-slate-300">
                        {tx.creator?.name || "النظام"}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-3 text-slate-500 dark:text-slate-400" title={tx.notes || ""}>
                        {tx.notes || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!isLoading && !loadError && lastPage > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-700/80">
            <span className="font-bold text-slate-500 dark:text-slate-400">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)} ({formatArNumber(total)} حركة)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold disabled:opacity-40 dark:border-slate-700 dark:text-white"
              >
                <ChevronRight className="size-3.5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold disabled:opacity-40 dark:border-slate-700 dark:text-white"
              >
                <span>التالي</span>
                <ChevronLeft className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { RecordWasteModal } from "@/components/inventory/RecordWasteModal";
import { WasteDetailsModal } from "@/components/inventory/WasteDetailsModal";
import { WasteVoucherModal } from "@/components/inventory/WasteVoucherModal";
import {
  EMPTY_WASTE_STATS,
  REASON_OPTIONS,
  getReasonBadgeClass,
  getReasonLabel,
  getStatusBadgeClass,
  getStatusLabel,
  getVoucherStatusBadgeClass,
  getVoucherStatusLabel,
  type WastePaginationMeta,
  type WasteStatsData,
  type WasteVoucher,
} from "@/components/inventory/waste-types";
import type { DamagedGoods, Warehouse } from "@/lib/domain-types";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Download,
  Eye,
  Filter,
  List,
  Loader2,
  PlusCircle,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";

type SortKey = "newest" | "oldest" | "highest_loss" | "lowest_loss" | "highest_qty";
type ViewMode = "vouchers" | "items";

export default function WastePage() {
  const { symbol: currencySymbol } = useStoreCurrency();

  const [viewMode, setViewMode] = useState<ViewMode>("vouchers");
  const [vouchers, setVouchers] = useState<WasteVoucher[]>([]);
  const [wasteItems, setWasteItems] = useState<DamagedGoods[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stats, setStats] = useState<WasteStatsData>(EMPTY_WASTE_STATS);
  const [meta, setMeta] = useState<WastePaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 25,
    total: 0,
  });

  // Filters & Pagination
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // UI & Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<WasteVoucher | null>(null);
  const [returnToVoucher, setReturnToVoucher] = useState<WasteVoucher | null>(null);
  const [selectedItem, setSelectedItem] = useState<DamagedGoods | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warehouseError, setWarehouseError] = useState<string | null>(null);

  const listAbortRef = useRef<AbortController | null>(null);
  const statsAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const statsSeqRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);
  const searchDidMountRef = useRef(false);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current != null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackMsg(null);
      feedbackTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      listAbortRef.current?.abort();
      statsAbortRef.current?.abort();
      if (feedbackTimerRef.current != null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Read optional ?warehouse_id= query param once on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const wh = new URLSearchParams(window.location.search).get("warehouse_id");
    if (wh && /^\d+$/.test(wh)) {
      setWarehouseFilter(wh);
    }
  }, []);

  // Debounce server search (skip initial mount to avoid double-reset)
  useEffect(() => {
    if (!searchDidMountRef.current) {
      searchDidMountRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch only lightweight warehouses list on mount (never dump the full product catalog!)
  const fetchWarehouses = useCallback(async () => {
    setWarehouseError(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل قائمة المستودعات");
      }
      const list = Array.isArray(json?.data) ? (json.data as Warehouse[]) : [];
      setWarehouses(list);
    } catch (err: unknown) {
      setWarehouseError((err as Error)?.message || "تعذر الاتصال بالخادم لتحميل المستودعات");
      setWarehouses([]);
    }
  }, []);

  // Fetch SQL-aggregated KPI stats scoped by warehouse & date range (independent of table reason filter)
  const fetchStats = useCallback(async () => {
    statsAbortRef.current?.abort();
    const controller = new AbortController();
    statsAbortRef.current = controller;
    const seq = ++statsSeqRef.current;

    setIsStatsLoading(true);
    try {
      const params = new URLSearchParams();
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);

      const qs = params.toString();
      const res = await fetch(`${API_BASE}/inventory/waste/stats${qs ? `?${qs}` : ""}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل إحصائيات الهالك");
      }
      if (seq === statsSeqRef.current && json?.data) {
        setStats({
          ...EMPTY_WASTE_STATS,
          ...json.data,
          by_reason: {
            ...EMPTY_WASTE_STATS.by_reason,
            ...(json.data.by_reason || {}),
          },
        });
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === "AbortError") return;
      if (seq === statsSeqRef.current) {
        setStats(EMPTY_WASTE_STATS);
      }
    } finally {
      if (seq === statsSeqRef.current) {
        setIsStatsLoading(false);
      }
    }
  }, [warehouseFilter, dateFrom, dateTo]);

  // Fetch paginated, filtered, sorted waste vouchers or line items from server
  const fetchWasteItems = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = ++listSeqRef.current;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(perPage),
        sort: sortBy,
      });
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (reasonFilter !== "all") params.set("reason", reasonFilter);
      if (statusFilter !== "all") params.set("disposal_status", statusFilter);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const endpoint = viewMode === "vouchers" ? "/inventory/waste/vouchers" : "/inventory/waste";
      const res = await fetch(`${API_BASE}${endpoint}?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل سجلات الهالك والتالف");
      }
      if (seq === listSeqRef.current) {
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (viewMode === "vouchers") {
          setVouchers(rows as WasteVoucher[]);
        } else {
          setWasteItems(rows as DamagedGoods[]);
        }
        if (json?.meta) {
          setMeta({
            current_page: Number(json.meta.current_page ?? page),
            last_page: Math.max(1, Number(json.meta.last_page ?? 1)),
            per_page: Number(json.meta.per_page ?? perPage),
            total: Number(json.meta.total ?? 0),
          });
        } else {
          setMeta({ current_page: 1, last_page: 1, per_page: rows.length || perPage, total: rows.length });
        }
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === "AbortError") return;
      if (seq === listSeqRef.current) {
        setErrorMsg((err as Error)?.message || "تعذر الاتصال بالخادم");
        if (viewMode === "vouchers") {
          setVouchers([]);
        } else {
          setWasteItems([]);
        }
      }
    } finally {
      if (seq === listSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [viewMode, page, perPage, sortBy, warehouseFilter, reasonFilter, statusFilter, dateFrom, dateTo, debouncedSearch]);

  useEffect(() => {
    fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    fetchWasteItems();
  }, [fetchWasteItems]);

  const handleRefreshAll = useCallback(() => {
    fetchWarehouses();
    fetchStats();
    fetchWasteItems();
  }, [fetchWarehouses, fetchStats, fetchWasteItems]);

  const handleMutationSuccess = useCallback(
    (msg: string) => {
      showFeedback(msg);
      fetchStats();
      fetchWasteItems();
    },
    [showFeedback, fetchStats, fetchWasteItems]
  );

  const hasActiveFilters =
    warehouseFilter !== "all" ||
    reasonFilter !== "all" ||
    statusFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    searchInput.trim() !== "";

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setWarehouseFilter("all");
    setReasonFilter("all");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortBy("newest");
    setPage(1);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (reasonFilter !== "all") params.set("reason", reasonFilter);
      if (statusFilter !== "all") params.set("disposal_status", statusFilter);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const qs = params.toString();
      const headers = getAuthHeaders({ omitContentType: true });
      headers.Accept = "text/csv";
      const res = await fetch(`${API_BASE}/inventory/waste/export${qs ? `?${qs}` : ""}`, { headers });
      if (!res.ok) {
        throw new Error("تعذر تصدير ملف CSV");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `waste-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showFeedback("تم تصدير تقرير الهالك بصيغة CSV بنجاح");
    } catch (err: unknown) {
      setErrorMsg((err as Error)?.message || "حدث خطأ أثناء تصدير التقرير");
    } finally {
      setIsExporting(false);
    }
  };

  const formatMoney = (val: number | string | null | undefined) =>
    `${formatArNumber(val ?? 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`;

  const rangeStart = meta.total === 0 ? 0 : (meta.current_page - 1) * meta.per_page + 1;
  const rangeEnd = Math.min(meta.total, meta.current_page * meta.per_page);

  return (
    <div className="space-y-5">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Link
              href="/admin/inventory"
              className="transition-colors hover:text-[#0F4C3A] dark:hover:text-emerald-300"
            >
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              التالف ومنتهي الصلاحية والهوالك
            </span>
          </div>
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-slate-100">
            <AlertTriangle className="size-5 text-red-600 dark:text-red-400" />
            <span>إدارة البضاعة التالفة والهوالك</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            إعداد فواتير هالك متعددة الأصناف بمسح باركود متتالٍ، خصمها الذرّي من المخزن، متابعة الاعتماد المحاسبي، وعكس الفواتير الخاطئة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            <ArrowRight className="size-3.5" />
            <span>المؤشرات</span>
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExporting}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            {isExporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            <span>تصدير CSV</span>
          </button>
          <button
            type="button"
            aria-label="تحديث البيانات"
            onClick={handleRefreshAll}
            disabled={isLoading || isStatsLoading}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            <RefreshCw className={`size-4 ${isLoading || isStatsLoading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setIsRecordOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F4C3A] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0A3A2C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <PlusCircle className="size-4" />
            <span>فاتورة هالك جديدة</span>
          </button>
        </div>
      </div>

      {/* Banners */}
      {feedbackMsg && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#0F4C3A] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <span>{feedbackMsg}</span>
          <button
            type="button"
            aria-label="إغلاق الإشعار"
            onClick={() => setFeedbackMsg(null)}
            className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {warehouseError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{warehouseError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchWarehouses()}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
          >
            إعادة تحميل المستودعات
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
            >
              إعادة المحاولة
            </button>
            <button
              type="button"
              aria-label="إغلاق رسالة الخطأ"
              onClick={() => setErrorMsg(null)}
              className="rounded p-1 hover:opacity-70"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {stats.pending_count > 0 && statusFilter !== "pending" && (
        <button
          type="button"
          onClick={() => {
            setStatusFilter("pending");
            setPage(1);
          }}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-right text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100/70 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <Clock className="size-4 shrink-0" />
            <span>
              يوجد <span className="tabular-nums">{formatArNumber(stats.pending_count)}</span> بند هالك قيد المراجعة لم يُخصم من المخزون بعد. اضغط لعرضها واعتمادها.
            </span>
          </div>
          <span className="shrink-0 underline underline-offset-2">عرض المحاضر</span>
        </button>
      )}

      {/* KPI Cards (Server SQL Aggregates — independent of reason filter) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="إجمالي الخسارة المالية"
          value={formatMoney(stats.total_financial_loss)}
          subtitle={
            stats.reversed_count > 0
              ? `${formatArNumber(stats.total_vouchers)} فاتورة · باستثناء ${formatArNumber(stats.reversed_count)} بند ملغى`
              : `${formatArNumber(stats.total_vouchers)} فاتورة · ${formatArNumber(stats.total_records)} صنف فعّال`
          }
          icon={Coins}
          tone="danger"
          loading={isStatsLoading}
        />
        <KpiCard
          title="إجمالي الكميات الهالكة"
          value={`${formatArNumber(stats.total_units_lost)} وحدة`}
          subtitle="بالوحدة الأساسية للصنف"
          icon={Trash2}
          tone="amber"
          loading={isStatsLoading}
        />
        <KpiCard
          title="منتهي الصلاحية"
          value={`${formatArNumber(stats.by_reason.expired?.count ?? 0)} حالات`}
          subtitle={`خسارة: ${formatMoney(stats.by_reason.expired?.loss ?? 0)}`}
          icon={Calendar}
          tone="purple"
          loading={isStatsLoading}
          onClick={() => {
            setReasonFilter((prev) => (prev === "expired" ? "all" : "expired"));
            setPage(1);
          }}
          active={reasonFilter === "expired"}
        />
        <KpiCard
          title="تلف وكسر مادي"
          value={`${formatArNumber(stats.by_reason.damaged?.count ?? 0)} حالات`}
          subtitle={`خسارة: ${formatMoney(stats.by_reason.damaged?.loss ?? 0)}`}
          icon={AlertTriangle}
          tone="pine"
          loading={isStatsLoading}
          onClick={() => {
            setReasonFilter((prev) => (prev === "damaged" ? "all" : "damaged"));
            setPage(1);
          }}
          active={reasonFilter === "damaged"}
        />
      </div>

      {/* Filter & Search Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="بحث برقم المحضر، الصنف، الباركود، SKU، أو المستودع..."
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-8 pr-9 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setSearchInput("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="تصفية حسب المستودع"
              value={warehouseFilter}
              onChange={(e) => {
                setWarehouseFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            >
              <option value="all">كل المستودعات</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={String(wh.id)}>
                  {wh.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="تصفية حسب حالة التخلص"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            >
              <option value="all">كل الحالات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="disposed">تم الإعدام</option>
              <option value="written_off">شطب دفتري</option>
              <option value="repaired">تم الاسترداد</option>
              <option value="reversed">ملغى ومسترجع</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="waste-date-from" className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
              من تاريخ
            </label>
            <input
              id="waste-date-from"
              type="date"
              aria-label="من تاريخ"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="waste-date-to" className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
              إلى تاريخ
            </label>
            <input
              id="waste-date-to"
              type="date"
              aria-label="إلى تاريخ"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            />
          </div>
        </div>

        {dateFrom && dateTo && dateFrom > dateTo && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span>تنبيه: تاريخ «من» أحدث من تاريخ «إلى» — قد لا تظهر أي نتائج حتى تصحيح النطاق الزمني.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="size-3.5 text-slate-400" />
            <span className="text-xs text-slate-500 dark:text-slate-400">السبب:</span>
            <button
              type="button"
              onClick={() => {
                setReasonFilter("all");
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                reasonFilter === "all"
                  ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#133327] dark:text-slate-300 dark:hover:bg-[#164233]"
              }`}
            >
              الكل
            </button>
            {REASON_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setReasonFilter(opt.value);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  reasonFilter === opt.value
                    ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#133327] dark:text-slate-300 dark:hover:bg-[#164233]"
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="ترتيب النتائج"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortKey);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-800 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
            >
              <option value="newest">الأحدث أولاً</option>
              <option value="oldest">الأقدم أولاً</option>
              <option value="highest_loss">الأعلى خسارة</option>
              <option value="lowest_loss">الأقل خسارة</option>
              <option value="highest_qty">الأعلى كمية</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-300"
              >
                <RotateCcw className="size-3.5" />
                <span>مسح</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Card with View Switcher */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 dark:border-slate-700/80 dark:bg-[#133327]/50">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-[#0e261d]">
            <button
              type="button"
              onClick={() => {
                setViewMode("vouchers");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "vouchers"
                  ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <ReceiptText className="size-3.5" />
              <span>الفواتير / المحاضر</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("items");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "items"
                  ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <List className="size-3.5" />
              <span>تفصيل الأصناف</span>
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {viewMode === "vouchers"
              ? `${formatArNumber(meta.total)} فاتورة / محضر`
              : `${formatArNumber(meta.total)} بند هالك`}
          </span>
        </div>

        <div className="overflow-x-auto">
          {viewMode === "vouchers" ? (
            <table className="w-full min-w-[820px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                  <th className="px-4 py-3 font-bold">رقم الفاتورة / المحضر</th>
                  <th className="px-4 py-3 font-bold">المستودع</th>
                  <th className="px-4 py-3 font-bold">الأصناف</th>
                  <th className="px-4 py-3 text-center font-bold">إجمالي الكمية</th>
                  <th className="px-4 py-3 font-bold">إجمالي الخسارة</th>
                  <th className="px-4 py-3 font-bold">الأسباب</th>
                  <th className="px-4 py-3 font-bold">الحالة</th>
                  <th className="px-4 py-3 text-center font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={8} className="px-4 py-3.5">
                        <Skeleton className="h-5 w-full rounded-md" />
                      </td>
                    </tr>
                  ))
                ) : vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon={ReceiptText}
                        title={hasActiveFilters ? "لا توجد فواتير مطابقة للفلاتر" : "لا توجد فواتير هالك أو تالف"}
                        description={
                          hasActiveFilters
                            ? "جرّب تعديل كلمات البحث أو مسح الفلاتر لعرض جميع الفواتير."
                            : "أنشئ فاتورة هالك جديدة وامسح الأصناف المتضررة تباعاً ليتم خصمها دفعة واحدة من المخزن."
                        }
                        actionLabel={hasActiveFilters ? "مسح الفلاتر" : "فاتورة هالك جديدة"}
                        onAction={hasActiveFilters ? clearFilters : () => setIsRecordOpen(true)}
                        compact
                      />
                    </td>
                  </tr>
                ) : (
                  vouchers.map((voucher) => {
                    const previewNames = voucher.items
                      .slice(0, 2)
                      .map((it) => it.product?.name)
                      .filter(Boolean)
                      .join("، ");
                    const extraCount = Math.max(0, voucher.items_count - 2);
                    return (
                      <tr
                        key={voucher.voucher_number}
                        className={`cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-[#133327]/60 ${
                          voucher.all_reversed ? "opacity-65" : ""
                        }`}
                        onClick={() => setSelectedVoucher(voucher)}
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {voucher.voucher_number}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-slate-400">
                            {formatArDate(voucher.created_at, true)}
                          </span>
                          {voucher.source_audit && (
                            <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              جرد: {voucher.source_audit.audit_number}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">
                          {voucher.warehouse?.name || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#0F4C3A]/10 px-2 py-0.5 text-[10px] font-bold text-[#0F4C3A] tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
                              {formatArNumber(voucher.items_count)} صنف
                            </span>
                            {voucher.pending_count > 0 && voucher.status_summary === "mixed" && (
                              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 tabular-nums dark:bg-amber-950/60 dark:text-amber-300">
                                {formatArNumber(voucher.pending_count)} معلق
                              </span>
                            )}
                          </div>
                          {previewNames && (
                            <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {previewNames}
                              {extraCount > 0 ? ` +${formatArNumber(extraCount)} أخرى` : ""}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          <span
                            className={`font-black ${
                              voucher.all_reversed
                                ? "text-slate-500 line-through dark:text-slate-400"
                                : "text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {formatArNumber(voucher.total_base_quantity)} وحدة
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-sm font-black tabular-nums ${
                            voucher.all_reversed
                              ? "text-slate-500 line-through dark:text-slate-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {formatMoney(voucher.total_cost)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {voucher.reasons.map((r) => (
                              <span
                                key={r}
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(r)}`}
                              >
                                {getReasonLabel(r)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getVoucherStatusBadgeClass(
                              voucher.status_summary
                            )}`}
                          >
                            {getVoucherStatusLabel(voucher.status_summary)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            aria-label={`عرض وإدارة فاتورة ${voucher.voucher_number}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedVoucher(voucher);
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
                          >
                            <Eye className="size-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
          <table className="w-full min-w-[820px] text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                <th className="px-4 py-3 font-bold">رقم البند / الفاتورة</th>
                <th className="px-4 py-3 font-bold">المستودع</th>
                <th className="px-4 py-3 font-bold">الصنف المتضرر</th>
                <th className="px-4 py-3 text-center font-bold">الكمية</th>
                <th className="px-4 py-3 font-bold">تكلفة الوحدة</th>
                <th className="px-4 py-3 font-bold">إجمالي الخسارة</th>
                <th className="px-4 py-3 font-bold">السبب</th>
                <th className="px-4 py-3 font-bold">الحالة</th>
                <th className="px-4 py-3 text-center font-bold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-3.5">
                      <Skeleton className="h-5 w-full rounded-md" />
                    </td>
                  </tr>
                ))
              ) : wasteItems.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={AlertTriangle}
                      title={hasActiveFilters ? "لا توجد نتائج مطابقة للفلاتر" : "لا توجد سجلات هالك أو تالف"}
                      description={
                        hasActiveFilters
                          ? "جرّب تعديل كلمات البحث أو مسح الفلاتر لعرض جميع المحاضر."
                          : "سجّل البضاعة التالفة أو منتهية الصلاحية ليتم خصمها من المخزن وتتبع أثرها المالي."
                      }
                      actionLabel={hasActiveFilters ? "مسح الفلاتر" : "فاتورة هالك جديدة"}
                      onAction={hasActiveFilters ? clearFilters : () => setIsRecordOpen(true)}
                      compact
                    />
                  </td>
                </tr>
              ) : (
                wasteItems.map((item) => {
                  const isReversed = Boolean(item.reversed_at);
                  const unitLabel = item.unit_name || item.product?.unit || "وحدة";
                  const hasConversion =
                    Number(item.conversion_factor ?? 1) !== 1 && item.base_quantity != null;
                  const showVoucherRef =
                    item.voucher_number && item.voucher_number !== item.tracking_number;
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-[#133327]/60 ${
                        isReversed ? "opacity-65" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.tracking_number}
                        </span>
                        {showVoucherRef && (
                          <span className="mt-0.5 block font-mono text-[10px] font-semibold text-[#0F4C3A] dark:text-emerald-300">
                            فاتورة: {item.voucher_number}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-slate-400">
                          {formatArDate(item.created_at, true)}
                        </span>
                        {item.source_audit && (
                          <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            جرد: {item.source_audit.audit_number}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">
                        {item.warehouse?.name || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {item.product?.name || "—"}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {item.product?.barcode || item.product?.sku || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums">
                        <span
                          className={`font-black ${
                            isReversed
                              ? "text-slate-500 line-through dark:text-slate-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {formatArNumber(item.quantity)} {unitLabel}
                        </span>
                        {hasConversion && (
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            = {formatArNumber(item.base_quantity)} {item.product?.unit || "وحدة"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMoney(item.cost_value)}
                      </td>
                      <td
                        className={`px-4 py-3 text-sm font-black tabular-nums ${
                          isReversed
                            ? "text-slate-500 line-through dark:text-slate-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {formatMoney(item.total_cost)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(
                            item.reason
                          )}`}
                        >
                          {getReasonLabel(item.reason)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                            item
                          )}`}
                        >
                          {getStatusLabel(item)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          aria-label={`عرض وإدارة محضر ${item.tracking_number}`}
                          onClick={() => setSelectedItem(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
                        >
                          <Eye className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          )}
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs sm:flex-row dark:border-slate-700/80 dark:bg-[#133327]/50">
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
            <span className="tabular-nums">
              عرض {formatArNumber(rangeStart)}–{formatArNumber(rangeEnd)} من {formatArNumber(meta.total)}{" "}
              {viewMode === "vouchers" ? "فاتورة" : "سجل"}
            </span>
            <select
              aria-label="عدد الصفوف لكل صفحة"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-200"
            >
              {[15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / صفحة
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={meta.current_page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-200"
            >
              <ChevronRight className="size-3.5" />
              <span>السابق</span>
            </button>
            <span className="px-2 font-bold tabular-nums text-slate-700 dark:text-slate-200">
              {formatArNumber(meta.current_page)} / {formatArNumber(meta.last_page)}
            </span>
            <button
              type="button"
              disabled={meta.current_page >= meta.last_page || isLoading}
              onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-200"
            >
              <span>التالي</span>
              <ChevronLeft className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Item Waste Invoice Builder Modal */}
      {(() => {
        const activeWarehouses = warehouses.filter((wh) => !wh.status || wh.status === "active");
        const defaultModalWarehouseId =
          warehouseFilter !== "all" && activeWarehouses.some((wh) => String(wh.id) === warehouseFilter)
            ? warehouseFilter
            : activeWarehouses[0]
            ? String(activeWarehouses[0].id)
            : "";
        return (
          <RecordWasteModal
            open={isRecordOpen}
            warehouses={activeWarehouses}
            warehouseError={warehouseError}
            currencySymbol={currencySymbol}
            defaultWarehouseId={defaultModalWarehouseId}
            onClose={() => setIsRecordOpen(false)}
            onSuccess={handleMutationSuccess}
          />
        );
      })()}

      {/* Full Voucher Details & Bulk Lifecycle Modal */}
      <WasteVoucherModal
        voucher={selectedVoucher}
        currencySymbol={currencySymbol}
        onClose={() => setSelectedVoucher(null)}
        onUpdated={handleMutationSuccess}
        onSelectLineItem={(line) => {
          setReturnToVoucher(selectedVoucher);
          setSelectedVoucher(null);
          setSelectedItem(line);
        }}
      />

      {/* Single Line-Item Details & Lifecycle Actions Modal */}
      <WasteDetailsModal
        item={selectedItem}
        currencySymbol={currencySymbol}
        onClose={() => {
          setSelectedItem(null);
          setReturnToVoucher(null);
        }}
        onBackToVoucher={
          returnToVoucher
            ? () => {
                setSelectedItem(null);
                setSelectedVoucher(returnToVoucher);
                setReturnToVoucher(null);
              }
            : undefined
        }
        onUpdated={(msg) => {
          setReturnToVoucher(null);
          handleMutationSuccess(msg);
        }}
      />
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
  loading,
  onClick,
  active,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "danger" | "amber" | "purple" | "pine";
  loading: boolean;
  onClick?: () => void;
  active?: boolean;
}) {
  const toneClasses = {
    danger: {
      value: "text-red-600 dark:text-red-400",
      iconBg: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
    },
    amber: {
      value: "text-slate-900 dark:text-slate-100",
      iconBg: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
    },
    purple: {
      value: "text-purple-700 dark:text-purple-300",
      iconBg: "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300",
    },
    pine: {
      value: "text-[#0F4C3A] dark:text-emerald-300",
      iconBg: "bg-emerald-50 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300",
    },
  }[tone];

  const baseClass = `flex w-full items-center justify-between gap-3 rounded-2xl border bg-white p-5 text-right shadow-xs transition-colors dark:bg-[#0e261d] ${
    active
      ? "border-[#0F4C3A] ring-2 ring-[#0F4C3A]/15 dark:border-emerald-500 dark:ring-emerald-500/20"
      : "border-slate-200 dark:border-slate-700/80"
  } ${onClick ? "cursor-pointer hover:border-slate-300 dark:hover:border-slate-600" : ""}`;

  const content = (
    <>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <div className={`mt-1 text-xl font-black tabular-nums ${toneClasses.value}`}>
          {loading ? <Skeleton className="h-7 w-28" /> : value}
        </div>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
          {subtitle}
        </span>
      </div>
      <div className={`shrink-0 rounded-xl p-3 ${toneClasses.iconBg}`}>
        <Icon className="size-6" />
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

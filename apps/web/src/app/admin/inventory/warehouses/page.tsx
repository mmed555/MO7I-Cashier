"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { DisplayGapAlertsPanel } from "@/components/inventory/warehouses/DisplayGapAlertsPanel";
import {
  WarehouseFormModal,
  StockViewerModal,
  QuickTransferModal,
  BulkQuickTransferModal,
  DeleteWarehouseModal,
} from "@/components/inventory/warehouses/WarehouseModals";
import type {
  Warehouse as WarehouseType,
  WarehouseSummaryStats,
  WarehouseType as WarehouseRole,
  DisplayGapAlertItem,
} from "@/lib/domain-types";
import {
  Warehouse,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Phone,
  MapPin,
  User,
  Eye,
  X,
  AlertCircle,
  Store,
  Pencil,
  Trash2,
  Star,
  ArrowLeftRight,
  ClipboardCheck,
  PackageX,
  RefreshCw,
} from "lucide-react";

type KeeperOption = { id: number; name: string };

const TYPE_META: Record<
  WarehouseRole,
  { label: string; badgeCls: string; iconBg: string }
> = {
  regular: {
    label: "مخزن عادي",
    badgeCls:
      "bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    iconBg: "bg-primary/10 text-primary dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  display: {
    label: "محل عرض",
    badgeCls:
      "bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    iconBg: "bg-emerald-100 dark:bg-emerald-950/60 text-[#0F4C3A] dark:text-emerald-300",
  },
  branch: {
    label: "مخزن فرع",
    badgeCls:
      "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
    iconBg: "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300",
  },
};

export default function WarehousesPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<"warehouses" | "display-gaps">("warehouses");
  const [warehouses, setWarehouses] = useState<WarehouseType[]>([]);
  const [summary, setSummary] = useState<WarehouseSummaryStats | null>(null);
  const [keepers, setKeepers] = useState<KeeperOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseType | null>(null);
  const [selectedWarehouseForStock, setSelectedWarehouseForStock] = useState<WarehouseType | null>(null);
  const [warehouseToDelete, setWarehouseToDelete] = useState<WarehouseType | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [quickTransferItem, setQuickTransferItem] = useState<DisplayGapAlertItem | null>(null);
  const [quickTransferTarget, setQuickTransferTarget] = useState<{
    id: number;
    code: string;
    name: string;
  } | null>(null);
  const [bulkTransferItems, setBulkTransferItems] = useState<DisplayGapAlertItem[]>([]);
  const [bulkTransferTarget, setBulkTransferTarget] = useState<{
    id: number;
    code: string;
    name: string;
  } | null>(null);
  const [alertsRefreshSignal, setAlertsRefreshSignal] = useState(0);
  const [liveGapBadge, setLiveGapBadge] = useState<number | null>(null);

  const [safetyAlertMessage, setSafetyAlertMessage] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedbackMsg(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchKeepers = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/keepers`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === "success" && Array.isArray(json.data)) {
        setKeepers(json.data);
      }
    } catch {
      // Non-blocking: keeper dropdown remains optional if request fails
    }
  }, []);

  const fetchWarehouses = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (typeFilter !== "all") params.set("warehouse_type", typeFilter);

      const res = await fetch(`${API_BASE}/inventory/warehouses?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل قائمة المستودعات");
      }

      setWarehouses(Array.isArray(json?.data) ? (json.data as WarehouseType[]) : []);
      if (json?.summary) {
        setSummary(json.summary as WarehouseSummaryStats);
        setLiveGapBadge(Number(json.summary.display_gap_count ?? 0));
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setLoadError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل المستودعات");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [debouncedSearch, statusFilter, typeFilter]);

  useEffect(() => {
    fetchKeepers();
  }, [fetchKeepers]);

  useEffect(() => {
    fetchWarehouses();
    return () => abortRef.current?.abort();
  }, [fetchWarehouses]);

  const handleStatusToggle = async (
    wh: WarehouseType,
    targetStatus: "active" | "suspended" | "archived"
  ) => {
    if (
      (targetStatus === "suspended" || targetStatus === "archived") &&
      (Number(wh.total_stock ?? 0) > 0 ||
        Number(wh.reserved_stock ?? 0) > 0 ||
        Number(wh.open_transfers_count ?? 0) > 0 ||
        Number(wh.open_audits_count ?? 0) > 0)
    ) {
      const reasons: string[] = [];
      if (Number(wh.total_stock ?? 0) > 0 || Number(wh.reserved_stock ?? 0) > 0) {
        reasons.push(
          `أرصدة أو كميات محجوزة (${formatArNumber(wh.total_stock ?? 0)} كلي / ${formatArNumber(
            wh.reserved_stock ?? 0
          )} محجوز)`
        );
      }
      if (Number(wh.open_transfers_count ?? 0) > 0) {
        reasons.push(`${formatArNumber(wh.open_transfers_count ?? 0)} تحويل مخزني مفتوح`);
      }
      if (Number(wh.open_audits_count ?? 0) > 0) {
        reasons.push(`${formatArNumber(wh.open_audits_count ?? 0)} جلسة جرد قيد التنفيذ`);
      }
      setSafetyAlertMessage(
        `قاعدة أمان المخازن: لا يمكن تحويل المخزن (${wh.name}) إلى حالة "${
          targetStatus === "suspended" ? "موقوف" : "مؤرشف"
        }" لوجود ${reasons.join(" و")}. يرجى الإغلاق أو النقل/التسوية أولاً.`
      );
      return;
    }

    setBusyId(wh.id);
    setSafetyAlertMessage(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${wh.id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: targetStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        setSafetyAlertMessage(json?.message || "تعذر تحديث حالة المستودع");
        return;
      }
      showFeedback(json?.message || "تم تحديث حالة المستودع بنجاح");
      await fetchWarehouses();
      setAlertsRefreshSignal((s) => s + 1);
    } catch {
      setSafetyAlertMessage("حدث خطأ أثناء الاتصال بالخادم لتحديث حالة المستودع");
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefaultDisplay = async (wh: WarehouseType) => {
    setBusyId(wh.id);
    setSafetyAlertMessage(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${wh.id}/set-default-display`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        setSafetyAlertMessage(json?.message || "تعذر تعيين المخزن كمحل عرض افتراضي");
        return;
      }
      showFeedback(json?.message || `تم تعيين «${wh.name}» كمحل العرض الافتراضي`);
      await fetchWarehouses();
      setAlertsRefreshSignal((s) => s + 1);
    } catch {
      setSafetyAlertMessage("حدث خطأ أثناء تعيين محل العرض الافتراضي");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!warehouseToDelete) return;
    setIsDeleting(true);
    setSafetyAlertMessage(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${warehouseToDelete.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        setSafetyAlertMessage(json?.message || "تعذر حذف المخزن");
        setWarehouseToDelete(null);
        return;
      }
      setWarehouseToDelete(null);
      showFeedback(json?.message || "تم حذف المخزن بنجاح");
      await fetchWarehouses();
      setAlertsRefreshSignal((s) => s + 1);
    } catch {
      setSafetyAlertMessage("حدث خطأ أثناء محاولة حذف المخزن");
      setWarehouseToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const gapCount = liveGapBadge ?? summary?.display_gap_count ?? 0;
  const hasFilters = Boolean(debouncedSearch) || statusFilter !== "all" || typeFilter !== "all";
  const hasDisplayConfigured = (summary?.display_warehouses ?? 0) > 0;

  return (
    <div className="space-y-5">
      <InventorySubNav />

      {/* Feedback Toast */}
      {feedbackMsg && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#0F4C3A] dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            aria-label="إغلاق الإشعار"
            className="text-[#0F4C3A] dark:text-emerald-200 hover:opacity-70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">دليل المستودعات ومحلات العرض</span>
          </div>
          <h1 className="text-xl font-black text-foreground flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <span>إدارة المستودعات ومحلات العرض</span>
          </h1>
          <p className="text-xs text-text-muted mt-1">
            تعريف المخازن العادية ومحلات العرض، تعيين أمناء العهدة، ضبط حدود التنبيه وإعادة الطلب، ومتابعة نواقص الرف
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-muted bg-background hover:bg-muted/60 transition-colors border border-border"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>لوحة المخزون</span>
          </Link>
          <Link
            href="/admin/inventory/transfers"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-muted bg-background hover:bg-muted/60 transition-colors border border-border"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>التحويلات</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditingWarehouse(null);
              setIsFormOpen(true);
            }}
            className="flex items-center gap-2 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-[#0F4C3A]/15 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة مستودع</span>
          </button>
        </div>
      </div>

      {/* Safety Alert Banner */}
      {safetyAlertMessage && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 p-4 rounded-2xl flex items-start justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-black">تنبيه حماية سلامة المخزون والسجلات</h4>
              <p className="text-xs mt-1 leading-relaxed opacity-90">{safetyAlertMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSafetyAlertMessage(null)}
            aria-label="إغلاق التنبيه"
            className="p-1 hover:opacity-70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Prompt when no display warehouse is assigned */}
      {summary && !hasDisplayConfigured && activeTab === "warehouses" && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Store className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-black text-[#0F4C3A] dark:text-emerald-200">
                فعّل تنبيهات نواقص محل العرض
              </h4>
              <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                اضغط زر <strong>«عرض رئيسي»</strong> على بطاقة المحل ليكتشف النظام تلقائياً أي صنف متوفر بالمخزن العادي وغير موجود في صالة العرض.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Unfiltered Server-Side KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي المستودعات</p>
            <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
              {formatArNumber(summary?.total_warehouses ?? 0)}
            </p>
            <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
              {formatArNumber(summary?.active_warehouses ?? 0)} نشط ·{" "}
              {formatArNumber((summary?.suspended_warehouses ?? 0) + (summary?.archived_warehouses ?? 0))} موقوف/مؤرشف
            </span>
          </div>
          <div className="p-3 bg-primary/10 dark:bg-emerald-950/50 text-primary dark:text-emerald-300 rounded-xl">
            <Warehouse className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">محلات العرض (المحل)</p>
            <p className="text-2xl font-black text-[#0F4C3A] dark:text-emerald-300 mt-1 tabular-nums">
              {formatArNumber(summary?.display_warehouses ?? 0)}
            </p>
            <span className="text-[11px] text-text-muted truncate block max-w-[170px]">
              {summary?.default_display_warehouse
                ? `الافتراضي: ${summary.default_display_warehouse.name}`
                : "لم يُعيّن محل عرض بعد"}
            </span>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300 rounded-xl">
            <Store className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-card dark:bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي الرصيد والقيمة</p>
            <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
              {formatArNumber(summary?.total_stock ?? 0)}
            </p>
            <span className="text-[11px] text-text-muted tabular-nums">
              {formatArNumber(summary?.total_value ?? 0)} {currencySymbol}
              {(summary?.total_reserved ?? 0) > 0 && ` · محجوز ${formatArNumber(summary?.total_reserved ?? 0)}`}
            </span>
          </div>
          <div className="p-3 bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 rounded-xl">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("display-gaps")}
          className="text-right bg-card dark:bg-card p-5 rounded-2xl border border-border hover:border-rose-300 dark:hover:border-rose-700 shadow-sm flex items-center justify-between transition-all"
        >
          <div>
            <p className="text-xs text-text-muted font-medium">نواقص محل العرض</p>
            <p
              className={`text-2xl font-black mt-1 tabular-nums ${
                gapCount > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {formatArNumber(gapCount)}
            </p>
            <span className="text-[11px] font-semibold text-text-muted">
              {gapCount > 0 ? "اضغط للمراجعة والتحويل الفوري" : "العرض مكتمل حالياً"}
            </span>
          </div>
          <div
            className={`p-3 rounded-xl ${
              gapCount > 0
                ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("warehouses")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${
            activeTab === "warehouses"
              ? "bg-[#0F4C3A] text-white shadow-sm"
              : "bg-card dark:bg-card border border-border text-text-muted hover:text-foreground"
          }`}
        >
          <Warehouse className="w-4 h-4" />
          <span>دليل المستودعات</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("display-gaps")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${
            activeTab === "display-gaps"
              ? "bg-[#0F4C3A] text-white shadow-sm"
              : "bg-card dark:bg-card border border-border text-text-muted hover:text-foreground"
          }`}
        >
          <Store className="w-4 h-4" />
          <span>تنبيهات نواقص محل العرض</span>
          {gapCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                activeTab === "display-gaps"
                  ? "bg-rose-500 text-white"
                  : "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300"
              }`}
            >
              {formatArNumber(gapCount)}
            </span>
          )}
        </button>
      </div>

      {activeTab === "display-gaps" ? (
        <DisplayGapAlertsPanel
          refreshSignal={alertsRefreshSignal}
          onSummaryChange={(count) => setLiveGapBadge(count)}
          onAssignDisplayClick={() => setActiveTab("warehouses")}
          onQuickTransfer={(item, dw) => {
            setQuickTransferItem(item);
            setQuickTransferTarget(dw);
          }}
          onBulkTransfer={(items, dw) => {
            setBulkTransferItems(items);
            setBulkTransferTarget(dw);
          }}
        />
      ) : (
        <>
          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 bg-card dark:bg-card p-4 rounded-2xl border border-border shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="البحث باسم المستودع، الكود، أو العنوان..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <button
                type="button"
                onClick={fetchWarehouses}
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-border bg-background hover:bg-muted/60 text-foreground self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                <span>تحديث</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-text-muted ml-1" />
                <span className="text-xs text-text-muted ml-1">الحالة:</span>
                {(
                  [
                    { key: "all", label: "الكل" },
                    { key: "active", label: "نشط" },
                    { key: "suspended", label: "موقوف" },
                    { key: "archived", label: "مؤرشف" },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStatusFilter(s.key)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                      statusFilter === s.key
                        ? "bg-[#0F4C3A] text-white shadow-sm"
                        : "bg-background border border-border text-text-muted hover:text-foreground"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-text-muted ml-1">النوع:</span>
                {(
                  [
                    { key: "all", label: "الكل" },
                    { key: "regular", label: "عادي" },
                    { key: "display", label: "محل عرض" },
                    { key: "branch", label: "فرع" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTypeFilter(t.key)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                      typeFilter === t.key
                        ? "bg-emerald-700 text-white shadow-sm"
                        : "bg-background border border-border text-text-muted hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Error state */}
          {loadError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={fetchWarehouses}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {/* Warehouses Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-card dark:bg-card rounded-2xl border border-border p-5 space-y-3"
                >
                  <Skeleton className="h-10 w-3/4" />
                  <Skeleton className="h-28 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))
            ) : warehouses.length === 0 ? (
              <div className="col-span-full bg-card dark:bg-card rounded-2xl border border-border py-14 px-4 text-center text-text-muted">
                <Warehouse className="w-10 h-10 text-border mx-auto mb-3" />
                <p className="font-black text-foreground">
                  {hasFilters
                    ? "لا توجد مستودعات تطابق البحث أو الفلتر الحالي"
                    : "لا توجد مستودعات مسجلة حتى الآن"}
                </p>
                {hasFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setStatusFilter("all");
                      setTypeFilter("all");
                    }}
                    className="mt-3 text-xs font-bold text-primary hover:underline"
                  >
                    مسح جميع الفلاتر
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWarehouse(null);
                      setIsFormOpen(true);
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 bg-[#0F4C3A] text-white px-4 py-2 rounded-xl text-xs font-bold"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>إضافة أول مستودع</span>
                  </button>
                )}
              </div>
            ) : (
              warehouses.map((wh) => {
                const role: WarehouseRole = wh.warehouse_type || "regular";
                const roleInfo = TYPE_META[role];
                const isBusy = busyId === wh.id;
                const reserved = Number(wh.reserved_stock ?? 0);
                const lowCount = Number(wh.low_stock_count ?? 0);

                return (
                  <div
                    key={wh.id}
                    className={`bg-card dark:bg-card rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${
                      wh.is_default_display
                        ? "border-[#0F4C3A]/50 dark:border-emerald-600/60 ring-1 ring-[#0F4C3A]/10"
                        : "border-border"
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-[11px] font-mono shrink-0 px-1 text-center ${roleInfo.iconBg}`}
                          >
                            {wh.code}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-black text-foreground leading-tight truncate">
                              {wh.name}
                            </h3>
                            <p className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{wh.address || "لا يوجد عنوان مسجل"}</span>
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                            wh.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#0F4C3A] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                              : wh.status === "suspended"
                              ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {wh.status === "active"
                            ? "نشط"
                            : wh.status === "suspended"
                            ? "موقوف"
                            : "مؤرشف"}
                        </span>
                      </div>

                      {/* Role & Alert Badges */}
                      <div className="flex flex-wrap items-center gap-1.5 mb-3">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-lg border ${roleInfo.badgeCls}`}
                        >
                          {role === "display" ? (
                            <Store className="w-3 h-3" />
                          ) : (
                            <Warehouse className="w-3 h-3" />
                          )}
                          <span>{roleInfo.label}</span>
                        </span>

                        {wh.is_default_display && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-lg bg-[#0F4C3A] text-white">
                            <Star className="w-3 h-3 fill-current" />
                            <span>افتراضي للعرض</span>
                          </span>
                        )}

                        {lowCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 tabular-nums">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{formatArNumber(lowCount)} تحت الحد</span>
                          </span>
                        )}

                        {(wh.open_transfers_count ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 tabular-nums">
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>{formatArNumber(wh.open_transfers_count ?? 0)} تحويل مفتوح</span>
                          </span>
                        )}
                      </div>

                      {/* Details Box */}
                      <div className="bg-background rounded-xl p-3 space-y-2 mb-3 border border-border/60 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-text-muted flex items-center gap-1">
                            <User className="w-3 h-3" />
                            <span>أمين العهدة:</span>
                          </span>
                          <span className="font-bold text-foreground truncate">
                            {wh.keeper?.name || "غير محدد"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-text-muted flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            <span>هاتف التواصل:</span>
                          </span>
                          <span className="font-medium text-foreground tabular-nums" dir="ltr">
                            {wh.phone || "—"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between border-t border-border/60 pt-2">
                          <span className="text-text-muted">الرصيد والأصناف:</span>
                          <span className="font-black text-[#0F4C3A] dark:text-emerald-300 tabular-nums">
                            {formatArNumber(wh.total_stock ?? 0)} قطعة ({formatArNumber(wh.inventory_count ?? 0)} صنف)
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-text-muted">القيمة التقديرية:</span>
                          <span className="font-bold text-foreground tabular-nums">
                            {formatArNumber(wh.total_value ?? 0)} {currencySymbol}
                            {reserved > 0 && (
                              <span className="text-amber-600 dark:text-amber-400 mr-1.5">
                                (محجوز {formatArNumber(reserved)})
                              </span>
                            )}
                          </span>
                        </div>
                      </div>

                      {wh.notes && (
                        <p className="text-[11px] text-text-muted line-clamp-2 mb-3 italic bg-muted/40 p-2 rounded-lg">
                          &quot;{wh.notes}&quot;
                        </p>
                      )}

                      {/* Quick Navigation Links */}
                      <div className="flex flex-wrap items-center gap-1.5 mb-3">
                        <Link
                          href={`/admin/inventory/transfers?warehouse_id=${wh.id}`}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-muted/50 hover:bg-muted text-text-muted hover:text-foreground transition-colors"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>تحويل</span>
                        </Link>
                        <Link
                          href={`/admin/inventory/audits?warehouse_id=${wh.id}`}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-muted/50 hover:bg-muted text-text-muted hover:text-foreground transition-colors"
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          <span>جرد فعلي</span>
                        </Link>
                        <Link
                          href={`/admin/inventory/waste?warehouse_id=${wh.id}`}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-muted/50 hover:bg-muted text-text-muted hover:text-foreground transition-colors"
                        >
                          <PackageX className="w-3 h-3" />
                          <span>الهالك</span>
                        </Link>
                      </div>
                    </div>

                    {/* Actions Bar */}
                    <div className="pt-3 border-t border-border space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedWarehouseForStock(wh)}
                          className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>الجرد والحدود</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWarehouse(wh);
                              setIsFormOpen(true);
                            }}
                            aria-label={`تعديل ${wh.name}`}
                            title="تعديل بيانات المستودع"
                            className="p-1.5 rounded-lg text-text-muted hover:text-foreground hover:bg-muted/70 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          {!wh.is_default_display && wh.status === "active" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetDefaultDisplay(wh)}
                              title="تعيين كمحل العرض الرئيسي (المحل)"
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-1 rounded-lg transition-colors disabled:opacity-50"
                            >
                              <Store className="w-3 h-3" />
                              <span>عرض رئيسي</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          {wh.status === "active" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusToggle(wh, "suspended")}
                              className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50"
                            >
                              إيقاف
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusToggle(wh, "active")}
                              className="text-[11px] font-semibold text-[#0F4C3A] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50"
                            >
                              تفعيل
                            </button>
                          )}

                          {wh.status !== "archived" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusToggle(wh, "archived")}
                              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50"
                            >
                              أرشفة
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setWarehouseToDelete(wh)}
                          aria-label={`حذف ${wh.name}`}
                          title={
                            wh.has_history
                              ? "يحتوي على سجل تاريخي — استخدم أرشفة بدلاً من الحذف"
                              : "حذف المستودع"
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2 py-1 rounded-lg transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Modals */}
      <WarehouseFormModal
        isOpen={isFormOpen}
        editingWarehouse={editingWarehouse}
        keepers={keepers}
        onClose={() => {
          setIsFormOpen(false);
          setEditingWarehouse(null);
        }}
        onSaved={(msg) => {
          showFeedback(msg);
          fetchWarehouses();
          setAlertsRefreshSignal((s) => s + 1);
        }}
      />

      <StockViewerModal
        warehouse={selectedWarehouseForStock}
        currencySymbol={currencySymbol}
        onClose={() => setSelectedWarehouseForStock(null)}
        onThresholdsUpdated={() => {
          fetchWarehouses();
          setAlertsRefreshSignal((s) => s + 1);
        }}
      />

      <QuickTransferModal
        item={quickTransferItem}
        displayWarehouse={quickTransferTarget}
        onClose={() => {
          setQuickTransferItem(null);
          setQuickTransferTarget(null);
        }}
        onTransferred={(msg) => {
          showFeedback(msg);
          fetchWarehouses();
          setAlertsRefreshSignal((s) => s + 1);
        }}
      />

      <BulkQuickTransferModal
        items={bulkTransferItems}
        displayWarehouse={bulkTransferTarget}
        onClose={() => {
          setBulkTransferItems([]);
          setBulkTransferTarget(null);
        }}
        onTransferred={(msg) => {
          showFeedback(msg);
          fetchWarehouses();
          setAlertsRefreshSignal((s) => s + 1);
        }}
      />

      <DeleteWarehouseModal
        warehouse={warehouseToDelete}
        deleting={isDeleting}
        onClose={() => setWarehouseToDelete(null)}
        onConfirm={handleConfirmDelete}
        onArchive={(w) => {
          setWarehouseToDelete(null);
          void handleStatusToggle(w, "archived");
        }}
      />
    </div>
  );
}

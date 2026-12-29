"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  DisplayGapAlertItem,
  DisplayGapAlertSummary,
  WarehouseType,
} from "@/lib/domain-types";
import {
  Store,
  AlertTriangle,
  Search,
  RefreshCw,
  ArrowLeftRight,
  HelpCircle,
  CheckCircle2,
  AlertCircle,
  PackageOpen,
  ChevronRight,
  ChevronLeft,
  Layers,
} from "lucide-react";

type DisplayWarehouseOption = {
  id: number;
  code: string;
  name: string;
  is_default_display: boolean;
};

type Props = {
  onQuickTransfer: (item: DisplayGapAlertItem, displayWarehouse: DisplayWarehouseOption) => void;
  onBulkTransfer?: (items: DisplayGapAlertItem[], displayWarehouse: DisplayWarehouseOption) => void;
  onAssignDisplayClick: () => void;
  onSummaryChange?: (totalGaps: number) => void;
  refreshSignal: number;
};

const EMPTY_SUMMARY: DisplayGapAlertSummary = {
  total_gaps: 0,
  missing_count: 0,
  low_count: 0,
  reorder_count: 0,
  total_suggested_units: 0,
};

const TYPE_LABEL: Record<WarehouseType, string> = {
  regular: "مخزن عادي",
  display: "محل عرض",
  branch: "فرع",
};

export function DisplayGapAlertsPanel({
  onQuickTransfer,
  onBulkTransfer,
  onAssignDisplayClick,
  onSummaryChange,
  refreshSignal,
}: Props) {
  const [items, setItems] = useState<DisplayGapAlertItem[]>([]);
  const [summary, setSummary] = useState<DisplayGapAlertSummary>(EMPTY_SUMMARY);
  const [displayWarehouses, setDisplayWarehouses] = useState<DisplayWarehouseOption[]>([]);
  const [selectedDisplay, setSelectedDisplay] = useState<DisplayWarehouseOption | null>(null);
  const [hasDisplayWarehouse, setHasDisplayWarehouse] = useState<boolean>(true);
  const [selectedDisplayId, setSelectedDisplayId] = useState<string>("");
  const [severity, setSeverity] = useState<"all" | "missing" | "low" | "reorder">("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, per_page: 20, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedMap, setSelectedMap] = useState<Map<number, DisplayGapAlertItem>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const searchDidMountRef = useRef(false);
  useEffect(() => {
    if (!searchDidMountRef.current) {
      searchDidMountRef.current = true;
      return;
    }
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchAlerts = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        severity,
        page: String(page),
        per_page: "20",
      });
      if (selectedDisplayId) params.set("display_warehouse_id", selectedDisplayId);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(`${API_BASE}/inventory/alerts/display-gaps?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل تنبيهات نواقص محل العرض");
      }

      setHasDisplayWarehouse(Boolean(json?.has_display_warehouse));
      setDisplayWarehouses(Array.isArray(json?.display_warehouses) ? json.display_warehouses : []);
      setSelectedDisplay(json?.selected_display_warehouse ?? null);
      setItems(Array.isArray(json?.data) ? json.data : []);
      const nextSummary = json?.summary ?? EMPTY_SUMMARY;
      setSummary(nextSummary);
      setMeta(json?.meta ?? { current_page: 1, last_page: 1, per_page: 20, total: 0 });
      onSummaryChange?.(Number(nextSummary.missing_count ?? 0) + Number(nextSummary.low_count ?? 0));
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء جلب التنبيهات");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [severity, page, selectedDisplayId, debouncedSearch, onSummaryChange]);

  useEffect(() => {
    fetchAlerts();
    return () => abortRef.current?.abort();
  }, [fetchAlerts, refreshSignal]);

  useEffect(() => {
    setSelectedMap(new Map());
  }, [refreshSignal, selectedDisplayId]);

  const selectableItems = items.filter((item) => Boolean(item.primary_source_warehouse));
  const allPageSelected =
    selectableItems.length > 0 && selectableItems.every((item) => selectedMap.has(item.product.id));
  const selectedItems = Array.from(selectedMap.values());
  const selectedSuggestedUnits = selectedItems.reduce(
    (sum, item) => sum + Number(item.suggested_transfer_qty || 0),
    0
  );

  const toggleItem = (item: DisplayGapAlertItem) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(item.product.id)) {
        next.delete(item.product.id);
      } else {
        next.set(item.product.id, item);
      }
      return next;
    });
  };

  const toggleAllOnPage = () => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allPageSelected) {
        for (const item of selectableItems) next.delete(item.product.id);
      } else {
        for (const item of selectableItems) next.set(item.product.id, item);
      }
      return next;
    });
  };

  if (!isLoading && !hasDisplayWarehouse) {
    return (
      <div className="bg-card dark:bg-card rounded-2xl border border-amber-200 dark:border-amber-800/60 p-8 text-center shadow-sm">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-4">
          <Store className="w-7 h-7" />
        </div>
        <h3 className="text-base font-black text-foreground mb-2">
          لم يتم تعيين أي «محل عرض» حتى الآن
        </h3>
        <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed mb-5">
          لتفعيل التنبيهات التلقائية للأصناف المتوفرة في المخازن العادية وغير الموجودة أو المنخفضة في المحل، عيّن مخزناً واحداً على الأقل كـ <strong>محل عرض</strong>.
        </p>
        <button
          type="button"
          onClick={onAssignDisplayClick}
          className="inline-flex items-center gap-2 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-colors"
        >
          <Store className="w-4 h-4" />
          <span>الانتقال لتعيين محل عرض</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact educational explainer for min_stock_level vs reorder_point */}
      <details className="group bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-2xl px-4 py-3 text-xs">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-bold text-[#0F4C3A] dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>ما الفرق بين «مفقود من العرض» و«حد التنبيه» و«حد إعادة الطلب»؟</span>
          </span>
          <span className="text-[11px] font-semibold opacity-75 group-open:hidden">عرض الشرح</span>
          <span className="text-[11px] font-semibold opacity-75 hidden group-open:inline">إخفاء</span>
        </summary>
        <div className="mt-3 pt-3 border-t border-emerald-200/70 dark:border-emerald-800/50 grid grid-cols-1 md:grid-cols-3 gap-3 text-foreground/90 leading-relaxed">
          <div className="bg-white/80 dark:bg-black/20 rounded-xl p-3 border border-rose-200/70 dark:border-rose-800/40">
            <p className="font-black text-rose-700 dark:text-rose-300 mb-1">1. مفقود من العرض (0)</p>
            <p>الصنف متاح في مخزن عادي لكنه غير معروض بالمحل إطلاقاً — أولوية قصوى للتحويل الفوري.</p>
          </div>
          <div className="bg-white/80 dark:bg-black/20 rounded-xl p-3 border border-amber-200/70 dark:border-amber-800/40">
            <p className="font-black text-amber-700 dark:text-amber-300 mb-1">2. حد التنبيه (حد الأمان)</p>
            <p>أقل رصيد آمن لا يجب النزول تحته قبل نفاد الصنف. الوصول إليه يطلق إنذاراً عاجلاً.</p>
          </div>
          <div className="bg-white/80 dark:bg-black/20 rounded-xl p-3 border border-sky-200/70 dark:border-sky-800/40">
            <p className="font-black text-sky-700 dark:text-sky-300 mb-1">3. حد إعادة الطلب</p>
            <p>رقم أعلى من حد التنبيه؛ عند وصول الرصيد له تبدأ التحويل أو الشراء قبل الوصول لمنطقة الخطر.</p>
          </div>
        </div>
      </details>

      {/* Toolbar: display warehouse selector + severity chips + search */}
      <div className="bg-card dark:bg-card p-4 rounded-2xl border border-border shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {displayWarehouses.length > 1 && (
              <div className="flex items-center gap-2">
                <label htmlFor="display-wh-select" className="text-xs font-bold text-text-muted whitespace-nowrap">
                  محل العرض:
                </label>
                <select
                  id="display-wh-select"
                  value={selectedDisplayId || String(selectedDisplay?.id ?? "")}
                  onChange={(e) => {
                    setSelectedDisplayId(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl border border-border bg-background text-foreground focus:outline-none focus:border-primary"
                >
                  {displayWarehouses.map((dw) => (
                    <option key={dw.id} value={String(dw.id)}>
                      {dw.name} ({dw.code}){dw.is_default_display ? " — الافتراضي" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="بحث باسم الصنف أو الباركود..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-3 pr-9 py-1.5 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-text-muted hidden sm:inline">
              إجمالي المقترح تحويله:{" "}
              <strong className="text-foreground tabular-nums">
                {formatArNumber(summary.total_suggested_units)}
              </strong>{" "}
              وحدة
            </span>
            <button
              type="button"
              onClick={fetchAlerts}
              disabled={isLoading}
              aria-label="تحديث تنبيهات العرض"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-border bg-background hover:bg-muted/60 text-foreground transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: "الكل", count: summary.total_gaps, cls: "bg-[#0F4C3A] text-white" },
              { key: "missing", label: "مفقود تماماً (0)", count: summary.missing_count, cls: "bg-rose-600 text-white" },
              { key: "low", label: "تحت حد التنبيه", count: summary.low_count, cls: "bg-amber-600 text-white" },
              { key: "reorder", label: "حد إعادة الطلب", count: summary.reorder_count, cls: "bg-sky-600 text-white" },
            ] as const
          ).map((pill) => {
            const active = severity === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => {
                  setSeverity(pill.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors border ${
                  active
                    ? `${pill.cls} border-transparent shadow-sm`
                    : "bg-background border-border text-text-muted hover:text-foreground hover:bg-muted/50"
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-muted text-foreground"
                  }`}
                >
                  {formatArNumber(pill.count)}
                </span>
              </button>
            );
          })}
        </div>
        {summary.reorder_count > 0 && (
          <p className="text-[11px] text-text-muted">
            ملاحظة: شارة العدد في التبويب تعرض الحالات العاجلة فقط (مفقود + تحت حد التنبيه:{" "}
            <strong className="text-foreground tabular-nums">
              {formatArNumber(summary.missing_count + summary.low_count)}
            </strong>
            ) ولا تشمل أصناف حد إعادة الطلب ({formatArNumber(summary.reorder_count)}).
          </p>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchAlerts}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Bulk selection bar */}
      {onBulkTransfer && selectedDisplay && selectedItems.length > 0 && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-200 tabular-nums">
            تم تحديد <strong>{formatArNumber(selectedItems.length)}</strong> صنف · إجمالي الكمية المقترحة:{" "}
            <strong>{formatArNumber(selectedSuggestedUnits)}</strong> وحدة
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMap(new Map())}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/60"
            >
              إلغاء التحديد
            </button>
            <button
              type="button"
              onClick={() => onBulkTransfer(selectedItems, selectedDisplay)}
              className="inline-flex items-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 py-1.5 rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>تحويل المحدد للعرض ({formatArNumber(selectedItems.length)})</span>
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="bg-card dark:bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-black text-foreground">
              {debouncedSearch || severity !== "all"
                ? "لا توجد أصناف تطابق شروط البحث الحالية"
                : "ممتاز! جميع الأصناف المتوفرة بالمخازن العادية معروضة وبأرصدة كافية"}
            </p>
            <p className="text-xs text-text-muted mt-1">
              {selectedDisplay
                ? `تمت المقارنة مع محل العرض: ${selectedDisplay.name} (${selectedDisplay.code})`
                : ""}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-muted/50 dark:bg-muted/20 text-text-muted border-b border-border">
                    {onBulkTransfer && (
                      <th className="py-3 pr-4 pl-2 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleAllOnPage}
                          disabled={selectableItems.length === 0}
                          aria-label="تحديد جميع أصناف الصفحة"
                          className="h-4 w-4 rounded border-border accent-[#0F4C3A]"
                        />
                      </th>
                    )}
                    <th className="py-3 px-4 font-bold">الصنف</th>
                    <th className="py-3 px-3 font-bold">الحالة</th>
                    <th className="py-3 px-3 font-bold">المتاح بالعرض</th>
                    <th className="py-3 px-3 font-bold">الحدود (تنبيه / طلب)</th>
                    <th className="py-3 px-3 font-bold">المتوفر بالمخازن العادية</th>
                    <th className="py-3 px-3 font-bold">المقترح</th>
                    <th className="py-3 px-4 font-bold text-left">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => {
                    const isSelected = selectedMap.has(item.product.id);
                    const canSelect = Boolean(item.primary_source_warehouse);
                    return (
                    <tr
                      key={item.product.id}
                      className={`hover:bg-muted/30 dark:hover:bg-muted/10 transition-colors ${
                        isSelected ? "bg-emerald-50/40 dark:bg-emerald-950/20" : ""
                      }`}
                    >
                      {onBulkTransfer && (
                        <td className="py-3 pr-4 pl-2 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!canSelect}
                            onChange={() => toggleItem(item)}
                            aria-label={`تحديد ${item.product.name}`}
                            className="h-4 w-4 rounded border-border accent-[#0F4C3A] disabled:opacity-40"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <p className="font-bold text-foreground">{item.product.name}</p>
                        <p className="text-[11px] text-text-muted font-mono mt-0.5" dir="ltr">
                          {item.product.barcode || "—"}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {item.gap_type === "missing" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                            <PackageOpen className="w-3 h-3" />
                            <span>مفقود بالعرض</span>
                          </span>
                        ) : item.gap_type === "low" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <AlertTriangle className="w-3 h-3" />
                            <span>تحت حد التنبيه</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                            <span>إعادة طلب</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                        <span
                          className={`font-black ${
                            item.display_available <= 0
                              ? "text-rose-600 dark:text-rose-400"
                              : item.gap_type === "low"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          {formatArNumber(item.display_available)} {item.product.unit}
                        </span>
                        {item.display_reserved > 0 && (
                          <p className="text-[10px] text-text-muted">
                            محجوز: {formatArNumber(item.display_reserved)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums text-text-muted">
                        <span>{item.effective_min_stock_level > 0 ? formatArNumber(item.effective_min_stock_level) : "—"}</span>
                        <span className="mx-1">/</span>
                        <span>{item.effective_reorder_point > 0 ? formatArNumber(item.effective_reorder_point) : "—"}</span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {item.source_warehouses.map((sw) => (
                            <span
                              key={sw.warehouse_id}
                              title={`${sw.name} (${TYPE_LABEL[sw.warehouse_type]})`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[10px] font-bold tabular-nums"
                            >
                              <span>{sw.name}:</span>
                              <span className="font-black">{formatArNumber(sw.available_stock)}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-black text-foreground tabular-nums">
                        {formatArNumber(item.suggested_transfer_qty)} {item.product.unit}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        {selectedDisplay && item.primary_source_warehouse && (
                          <button
                            type="button"
                            onClick={() => onQuickTransfer(item, selectedDisplay)}
                            className="inline-flex items-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-3 py-1.5 rounded-xl text-[11px] font-bold shadow-sm transition-colors"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>تحويل للعرض</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-border">
              {items.map((item) => {
                const isSelected = selectedMap.has(item.product.id);
                const canSelect = Boolean(item.primary_source_warehouse);
                return (
                <div
                  key={item.product.id}
                  className={`p-4 space-y-2.5 ${isSelected ? "bg-emerald-50/40 dark:bg-emerald-950/20" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {onBulkTransfer && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!canSelect}
                          onChange={() => toggleItem(item)}
                          aria-label={`تحديد ${item.product.name}`}
                          className="mt-0.5 h-4 w-4 rounded border-border accent-[#0F4C3A] disabled:opacity-40"
                        />
                      )}
                      <div>
                        <p className="font-bold text-foreground text-xs">{item.product.name}</p>
                        <p className="text-[11px] text-text-muted font-mono" dir="ltr">
                          {item.product.barcode || "—"}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full whitespace-nowrap ${
                        item.gap_type === "missing"
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                          : item.gap_type === "low"
                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                          : "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300"
                      }`}
                    >
                      {item.gap_type === "missing"
                        ? "مفقود بالعرض"
                        : item.gap_type === "low"
                        ? "تحت الحد"
                        : "إعادة طلب"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-text-muted">
                      بالعرض:{" "}
                      <strong className="text-foreground">
                        {formatArNumber(item.display_available)} {item.product.unit}
                      </strong>
                    </span>
                    <span className="text-text-muted">
                      بالمخازن:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {formatArNumber(item.source_available)} {item.product.unit}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {item.source_warehouses.map((sw) => (
                      <span
                        key={sw.warehouse_id}
                        className="px-2 py-0.5 rounded-md bg-muted text-foreground text-[10px] font-bold tabular-nums"
                      >
                        {sw.name}: {formatArNumber(sw.available_stock)}
                      </span>
                    ))}
                  </div>
                  {selectedDisplay && item.primary_source_warehouse && (
                    <button
                      type="button"
                      onClick={() => onQuickTransfer(item, selectedDisplay)}
                      className="w-full inline-flex items-center justify-center gap-1.5 bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-3 py-2 rounded-xl text-xs font-bold"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>
                        تحويل {formatArNumber(item.suggested_transfer_qty)} {item.product.unit} إلى {selectedDisplay.name}
                      </span>
                    </button>
                  )}
                </div>
                );
              })}
            </div>

            {/* Pagination */}
            {meta.last_page > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs">
                <span className="text-text-muted tabular-nums">
                  صفحة {formatArNumber(meta.current_page)} من {formatArNumber(meta.last_page)} ({formatArNumber(meta.total)} صنف)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="الصفحة السابقة"
                    className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= meta.last_page}
                    onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                    aria-label="الصفحة التالية"
                    className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

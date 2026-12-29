"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Barcode,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Warehouse as WarehouseIcon,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { useInventoryPermissions } from "@/lib/use-inventory-permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { BarcodeLabelModal, type BarcodeLabelItem } from "@/components/inventory/BarcodeLabelModal";

type MatrixWarehouse = {
  id: number;
  code: string;
  name: string;
  warehouse_type?: string;
  is_default_display?: boolean;
  status: string;
};

type MatrixCell = {
  quantity: number;
  reserved: number;
  available: number;
  min_stock: number;
  reorder_point: number;
  location_bin?: string | null;
  status: "ok" | "low" | "reorder" | "out";
};

type SuggestedTransfer = {
  from_warehouse_id: number;
  from_warehouse_name: string;
  to_warehouse_id: number;
  to_warehouse_name: string;
  quantity: number;
};

type MatrixRow = {
  product: {
    id: number;
    name: string;
    barcode?: string | null;
    unit: string;
    category?: string | null;
    price: number;
    purchase_price: number;
    min_stock_level: number;
    reorder_point: number;
  };
  cells: Record<string, MatrixCell>;
  total_quantity: number;
  total_reserved: number;
  total_available: number;
  has_imbalance: boolean;
  suggested_transfer: SuggestedTransfer | null;
};

type MatrixSummary = {
  total_products: number;
  total_warehouses: number;
  imbalanced_count: number;
  out_everywhere_count: number;
  total_units: number;
};

const EMPTY_SUMMARY: MatrixSummary = {
  total_products: 0,
  total_warehouses: 0,
  imbalanced_count: 0,
  out_everywhere_count: 0,
  total_units: 0,
};

const CELL_STYLES: Record<MatrixCell["status"], string> = {
  ok: "bg-emerald-50/70 text-[#0F4C3A] border-emerald-200/80 dark:bg-emerald-950/35 dark:text-emerald-300 dark:border-emerald-800/60",
  reorder: "bg-sky-50/80 text-sky-700 border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60",
  low: "bg-amber-50/80 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
  out: "bg-rose-50/80 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
};

export default function StockMatrixPage() {
  const { can } = useInventoryPermissions();
  const [warehouses, setWarehouses] = useState<MatrixWarehouse[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [summary, setSummary] = useState<MatrixSummary>(EMPTY_SUMMARY);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [filterMode, setFilterMode] = useState<"all" | "imbalanced" | "out">("all");

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Quick transfer modal
  const [transferTarget, setTransferTarget] = useState<MatrixRow | null>(null);
  const [fromWhId, setFromWhId] = useState("");
  const [toWhId, setToWhId] = useState("");
  const [transferQty, setTransferQty] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [autoComplete, setAutoComplete] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Barcode labels modal
  const [labelItems, setLabelItems] = useState<BarcodeLabelItem[] | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!transferTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) setTransferTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [transferTarget, isSubmitting]);

  const loadMatrix = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);

    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("per_page", "35");
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (category !== "all") params.set("category", category);
      if (filterMode !== "all") params.set("filter", filterMode);

      const res = await fetch(`${API_BASE}/inventory/matrix?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر تحميل مصفوفة أرصدة المستودعات.");
      }

      setWarehouses(Array.isArray(json.warehouses) ? json.warehouses : []);
      setCategories(Array.isArray(json.categories) ? json.categories : []);
      setRows(Array.isArray(json.data) ? json.data : []);
      setSummary(json.summary ?? EMPTY_SUMMARY);
      setLastPage(Number(json.meta?.last_page ?? 1));
      setTotal(Number(json.meta?.total ?? 0));
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setLoadError((err as Error)?.message || "حدث خطأ أثناء تحميل البيانات.");
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch, category, filterMode]);

  useEffect(() => {
    loadMatrix();
    return () => abortRef.current?.abort();
  }, [loadMatrix]);

  const openQuickTransfer = (row: MatrixRow) => {
    const sug = row.suggested_transfer;
    setTransferTarget(row);
    setFromWhId(sug ? String(sug.from_warehouse_id) : warehouses[0] ? String(warehouses[0].id) : "");
    setToWhId(sug ? String(sug.to_warehouse_id) : warehouses[1] ? String(warehouses[1].id) : "");
    setTransferQty(sug ? String(sug.quantity) : "1");
    setTransferNotes(`إعادة توازن سريعة من مصفوفة الأرصدة — ${row.product.name}`);
    setAutoComplete(can("inventory_approve_transfer"));
    setModalError(null);
  };

  const handleQuickTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;

    const qty = Number(transferQty);
    if (!fromWhId || !toWhId || fromWhId === toWhId) {
      setModalError("يرجى اختيار مستودع مصدر ووجهة مختلفين.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError("يرجى إدخال كمية صالحة أكبر من صفر.");
      return;
    }

    setIsSubmitting(true);
    setModalError(null);

    try {
      const res = await fetch(`${API_BASE}/inventory/transfers`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from_warehouse_id: Number(fromWhId),
          to_warehouse_id: Number(toWhId),
          notes: transferNotes.trim() || undefined,
          auto_complete: autoComplete && can("inventory_approve_transfer"),
          items: [
            {
              product_id: transferTarget.product.id,
              quantity: qty,
            },
          ],
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "فشل إنشاء التحويل السريع.");
      }

      setFeedback({ type: "success", text: json.message || "تم تنفيذ التحويل السريع بنجاح." });
      setTransferTarget(null);
      loadMatrix();
    } catch (err) {
      setModalError((err as Error)?.message || "حدث خطأ غير متوقع.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPageBarcodes = () => {
    setLabelItems(
      rows.map((r) => ({
        id: r.product.id,
        name: r.product.name,
        barcode: r.product.barcode,
        price: r.product.price,
        unit: r.product.unit,
      }))
    );
  };

  return (
    <div className="space-y-5 p-4 md:p-6">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
            <Layers className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white md:text-xl">
              مصفوفة أرصدة عبر المستودعات
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
              مقارنة فورية لرصيد كل صنف في جميع المستودعات مع اكتشاف الفائض والعجز والتحويل السريع بضغطة واحدة
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={openPageBarcodes}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#184031]"
          >
            <Barcode className="size-3.5" />
            <span>ملصقات باركود الصفحة</span>
          </button>
          <button
            type="button"
            onClick={loadMatrix}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="إغلاق الرسالة">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div data-tour="matrix-kpis" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d]">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <Boxes className="size-4 text-[#0F4C3A] dark:text-emerald-400" />
            <span>الأصناف المعروضة</span>
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-slate-900 dark:text-white">
            {formatArNumber(summary.total_products)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d]">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <WarehouseIcon className="size-4 text-sky-600 dark:text-sky-400" />
            <span>المستودعات النشطة</span>
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-slate-900 dark:text-white">
            {formatArNumber(summary.total_warehouses)}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <ArrowLeftRight className="size-4" />
            <span>تحتاج إعادة توازن</span>
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-amber-900 dark:text-amber-200">
            {formatArNumber(summary.imbalanced_count)}
          </div>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-4 dark:border-rose-800/60 dark:bg-rose-950/25">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
            <AlertCircle className="size-4" />
            <span>نافدة من الكل</span>
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-rose-800 dark:text-rose-200">
            {formatArNumber(summary.out_everywhere_count)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div data-tour="matrix-filters" className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="بحث باسم الصنف أو الباركود..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs font-bold text-slate-800 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-white"
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل التصنيفات</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#133327]">
          {(
            [
              { id: "all", label: "الكل" },
              { id: "imbalanced", label: "فائض/عجز" },
              { id: "out", label: "نافد بالكامل" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterMode(tab.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                filterMode === tab.id
                  ? "bg-[#0F4C3A] text-white dark:bg-emerald-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div data-tour="matrix-table" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        {loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <AlertCircle className="size-8 text-rose-500" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">{loadError}</p>
            <button
              type="button"
              onClick={loadMatrix}
              className="rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <Layers className="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-black text-slate-700 dark:text-slate-200">
              لا توجد أصناف مطابقة للفلتر المحدد
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                  <th className="sticky right-0 z-10 min-w-[210px] border-l border-slate-200 bg-slate-50 px-4 py-3 font-black dark:border-slate-700/80 dark:bg-[#133327]">
                    الصنف
                  </th>
                  {warehouses.map((wh) => (
                    <th key={wh.id} className="min-w-[110px] px-3 py-3 text-center font-black">
                      <div className="truncate">{wh.name}</div>
                      <div className="text-[10px] font-medium text-slate-400" dir="ltr">
                        {wh.code}
                      </div>
                    </th>
                  ))}
                  <th className="min-w-[90px] px-3 py-3 text-center font-black">الإجمالي</th>
                  <th className="min-w-[155px] px-3 py-3 text-center font-black">إجراء سريع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row) => (
                  <tr key={row.product.id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/50">
                    <td className="sticky right-0 z-10 border-l border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0e261d]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-black text-slate-900 dark:text-white">
                            {row.product.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                            <span dir="ltr" className="font-mono">
                              {row.product.barcode || "بدون باركود"}
                            </span>
                            {row.product.category && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                {row.product.category}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          title="طباعة باركود الصنف"
                          onClick={() =>
                            setLabelItems([
                              {
                                id: row.product.id,
                                name: row.product.name,
                                barcode: row.product.barcode,
                                price: row.product.price,
                                unit: row.product.unit,
                              },
                            ])
                          }
                          className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0F4C3A] dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                        >
                          <Barcode className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {warehouses.map((wh) => {
                      const cell = row.cells[String(wh.id)] ?? {
                        quantity: 0,
                        reserved: 0,
                        available: 0,
                        min_stock: 0,
                        reorder_point: 0,
                        status: "out" as const,
                      };
                      return (
                        <td key={wh.id} className="px-2 py-2 text-center">
                          <div className={`rounded-xl border px-2 py-1.5 ${CELL_STYLES[cell.status]}`}>
                            <div className="text-sm font-black tabular-nums">
                              {formatArNumber(cell.available)}
                            </div>
                            {cell.reserved > 0 && (
                              <div className="text-[9px] font-bold opacity-80 tabular-nums">
                                محجوز: {formatArNumber(cell.reserved)}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td className="px-3 py-3 text-center">
                      <div className="text-sm font-black tabular-nums text-slate-900 dark:text-white">
                        {formatArNumber(row.total_available)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {row.product.unit}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-center">
                      {row.suggested_transfer ? (
                        <button
                          type="button"
                          disabled={!can("inventory_create_transfer")}
                          onClick={() => openQuickTransfer(row)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black text-white shadow-xs transition-colors hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ArrowLeftRight className="size-3" />
                          <span>تحويل {formatArNumber(row.suggested_transfer.quantity)}</span>
                        </button>
                      ) : warehouses.length >= 2 && row.total_available > 0 ? (
                        <button
                          type="button"
                          disabled={!can("inventory_create_transfer")}
                          onClick={() => openQuickTransfer(row)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
                        >
                          <ArrowLeftRight className="size-3" />
                          <span>تحويل</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!isLoading && !loadError && lastPage > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-700/80">
            <span className="font-bold text-slate-500 dark:text-slate-400">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)} ({formatArNumber(total)} صنف)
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

      {/* Quick Transfer Modal */}
      {transferTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !isSubmitting && setTransferTarget(null)}
        >
          <form
            onSubmit={handleQuickTransfer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  تحويل مخزني سريع
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
                  {transferTarget.product.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  من (المصدر)
                </label>
                <select
                  value={fromWhId}
                  onChange={(e) => setFromWhId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (متاح: {formatArNumber(transferTarget.cells[String(w.id)]?.available ?? 0)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  إلى (الوجهة)
                </label>
                <select
                  value={toWhId}
                  onChange={(e) => setToWhId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (متاح: {formatArNumber(transferTarget.cells[String(w.id)]?.available ?? 0)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                الكمية المراد تحويلها ({transferTarget.product.unit})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-black tabular-nums outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                ملاحظات
              </label>
              <input
                type="text"
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
              />
            </div>

            {can("inventory_approve_transfer") && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-[#0F4C3A] dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={autoComplete}
                  onChange={(e) => setAutoComplete(e.target.checked)}
                  className="size-4 rounded accent-[#0F4C3A]"
                />
                <span>اعتماد واستلام ونقل الرصيد فوراً</span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setTransferTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-5 py-2 text-xs font-bold text-white hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600"
              >
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                <span>تنفيذ التحويل</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeLabelModal
        open={labelItems !== null}
        items={labelItems ?? []}
        onClose={() => setLabelItems(null)}
      />
    </div>
  );
}

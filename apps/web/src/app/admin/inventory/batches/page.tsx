"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { useInventoryPermissions } from "@/lib/use-inventory-permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";

type WarehouseOption = { id: number; code: string; name: string; status: string };
type ProductOption = { id: number; name: string; barcode?: string | null; purchase_price?: number; unit?: string };

type BatchRow = {
  id: number;
  warehouse_id: number;
  product_id: number;
  batch_number: string;
  manufacture_date?: string | null;
  expiry_date?: string | null;
  days_until_expiry?: number | null;
  expiry_state: "expired" | "urgent" | "critical" | "warning" | "good" | "none" | "exhausted" | "disposed" | "quarantined";
  quantity: number;
  remaining_quantity: number;
  unit_cost: number;
  remaining_value: number;
  supplier_name?: string | null;
  status: string;
  notes?: string | null;
  warehouse?: { id: number; code: string; name: string } | null;
  product?: { id: number; name: string; barcode?: string | null; unit: string } | null;
};

type BatchSummary = {
  total_active_batches: number;
  expired_count: number;
  urgent_10_count: number;
  critical_30_count: number;
  warning_90_count: number;
  total_remaining_qty: number;
  at_risk_value: number;
};

const EMPTY_SUMMARY: BatchSummary = {
  total_active_batches: 0,
  expired_count: 0,
  urgent_10_count: 0,
  critical_30_count: 0,
  warning_90_count: 0,
  total_remaining_qty: 0,
  at_risk_value: 0,
};

const STATE_BADGE: Record<BatchRow["expiry_state"], { label: string; cls: string }> = {
  expired: { label: "منتهي الصلاحية", cls: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800" },
  urgent: { label: "عاجل (≤10 أيام)", cls: "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800" },
  critical: { label: "حرج (≤30 يوم)", cls: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800" },
  warning: { label: "قريب (≤90 يوم)", cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800" },
  good: { label: "صلاحية جيدة", cls: "bg-emerald-50 text-[#0F4C3A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800" },
  none: { label: "بدون تاريخ انتهاء", cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700" },
  quarantined: { label: "محجوز / فحص", cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800" },
  disposed: { label: "تم إتلافها كـ هالك", cls: "bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
  exhausted: { label: "نفدت الكمية", cls: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
};

export default function InventoryBatchesPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const { can } = useInventoryPermissions();

  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [summary, setSummary] = useState<BatchSummary>(EMPTY_SUMMARY);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [windowFilter, setWindowFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string; wasteLink?: boolean } | null>(null);

  // Add batch modal
  const [createOpen, setCreateOpen] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const [productResults, setProductResults] = useState<ProductOption[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<ProductOption | null>(null);
  const [formWhId, setFormWhId] = useState("");
  const [formBatchNo, setFormBatchNo] = useState("");
  const [formMfgDate, setFormMfgDate] = useState("");
  const [formExpDate, setFormExpDate] = useState("");
  const [formQty, setFormQty] = useState("");
  const [formUnitCost, setFormUnitCost] = useState("");
  const [formSupplier, setFormSupplier] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formSyncStock, setFormSyncStock] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Dispose to waste modal
  const [disposeTarget, setDisposeTarget] = useState<BatchRow | null>(null);
  const [disposeQty, setDisposeQty] = useState("");
  const [disposeReason, setDisposeReason] = useState<"expired" | "damaged" | "lost" | "other">("expired");
  const [disposeNotes, setDisposeNotes] = useState("");
  const [isDisposing, setIsDisposing] = useState(false);
  const [disposeError, setDisposeError] = useState<string | null>(null);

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
        if (Array.isArray(json?.data)) setWarehouses(json.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    const t = setTimeout(() => {
      const q = productQuery.trim();
      fetch(`${API_BASE}/inventory/waste/products?q=${encodeURIComponent(q)}&limit=15`, {
        headers: getAuthHeaders(),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (Array.isArray(json?.data)) {
            setProductResults(json.data);
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [createOpen, productQuery]);

  const loadBatches = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);

    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("per_page", "35");
      if (warehouseFilter !== "all") params.set("warehouse_id", warehouseFilter);
      if (windowFilter !== "all") params.set("expiry_window", windowFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(`${API_BASE}/inventory/batches?${params.toString()}`, {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر تحميل بيانات الدُفعات وتواريخ الصلاحية.");
      }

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
  }, [page, warehouseFilter, windowFilter, debouncedSearch]);

  useEffect(() => {
    loadBatches();
    return () => abortRef.current?.abort();
  }, [loadBatches]);

  const openCreateModal = () => {
    const activeWh = warehouses.find((w) => w.status === "active") ?? warehouses[0];
    setFormWhId(activeWh ? String(activeWh.id) : "");
    setSelectedProduct(null);
    setProductQuery("");
    setFormBatchNo("");
    setFormMfgDate("");
    setFormExpDate("");
    setFormQty("");
    setFormUnitCost("");
    setFormSupplier("");
    setFormNotes("");
    setFormSyncStock(false);
    setFormError(null);
    setCreateOpen(true);
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formWhId || !selectedProduct) {
      setFormError("يرجى اختيار المستودع والصنف.");
      return;
    }
    const qty = Number(formQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError("يرجى إدخال كمية أكبر من صفر.");
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const res = await fetch(`${API_BASE}/inventory/batches`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          warehouse_id: Number(formWhId),
          product_id: selectedProduct.id,
          batch_number: formBatchNo.trim() || undefined,
          manufacture_date: formMfgDate || null,
          expiry_date: formExpDate || null,
          quantity: qty,
          unit_cost: formUnitCost !== "" ? Number(formUnitCost) : undefined,
          supplier_name: formSupplier.trim() || null,
          notes: formNotes.trim() || null,
          sync_stock: formSyncStock,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر تسجيل الدُفعة.");
      }

      setFeedback({ type: "success", text: json.message || "تم تسجيل الدُفعة بنجاح." });
      setCreateOpen(false);
      loadBatches();
    } catch (err) {
      setFormError((err as Error)?.message || "حدث خطأ غير متوقع.");
    } finally {
      setIsSaving(false);
    }
  };

  const openDisposeModal = (row: BatchRow) => {
    setDisposeTarget(row);
    setDisposeQty(String(row.remaining_quantity));
    setDisposeReason(row.expiry_state === "expired" || row.expiry_state === "urgent" ? "expired" : "damaged");
    setDisposeNotes("");
    setDisposeError(null);
  };

  const handleDispose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeTarget) return;
    const qty = Number(disposeQty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > disposeTarget.remaining_quantity + 0.0001) {
      setDisposeError(`الكمية يجب أن تكون بين 0.01 و ${disposeTarget.remaining_quantity}.`);
      return;
    }

    setIsDisposing(true);
    setDisposeError(null);

    try {
      const res = await fetch(`${API_BASE}/inventory/batches/${disposeTarget.id}/dispose`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          quantity: qty,
          reason: disposeReason,
          disposal_status: "disposed",
          notes: disposeNotes.trim() || undefined,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "تعذّر إنشاء سند الهالك من الدُفعة.");
      }

      setFeedback({
        type: "success",
        text: json.message || "تم إنشاء سند الهالك وخصم الكمية بنجاح.",
        wasteLink: true,
      });
      setDisposeTarget(null);
      loadBatches();
    } catch (err) {
      setDisposeError((err as Error)?.message || "حدث خطأ.");
    } finally {
      setIsDisposing(false);
    }
  };

  return (
    <div className="space-y-5 p-4 md:p-6">
      <InventorySubNav />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#0F4C3A] text-white shadow-sm dark:bg-emerald-600">
            <PackageCheck className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white md:text-xl">
              تتبّع الدُفعات وتواريخ الصلاحية
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
              مراقبة دقيقة لكل تشغيلة في كل مستودع مع تنبيهات قرب الانتهاء والتحويل التلقائي لسند هالك رسمي
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!can("inventory_manage_batches")}
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600"
          >
            <Plus className="size-3.5" />
            <span>إضافة دفعة جديدة</span>
          </button>
          <button
            type="button"
            onClick={loadBatches}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
            aria-label="تحديث"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
            <span>{feedback.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {feedback.wasteLink && (
              <Link
                href="/admin/inventory/waste"
                className="rounded-lg bg-[#0F4C3A] px-3 py-1 text-[11px] font-bold text-white"
              >
                عرض سند الهالك ←
              </Link>
            )}
            <button type="button" onClick={() => setFeedback(null)} aria-label="إغلاق">
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div data-tour="batches-kpis" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d]">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">دفعات نشطة</div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-slate-900 dark:text-white">
            {formatArNumber(summary.total_active_batches)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => { setWindowFilter("expired"); setPage(1); }}
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-right transition-colors hover:bg-rose-100/70 dark:border-rose-800/70 dark:bg-rose-950/30"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="size-3.5" />
            <span>منتهية</span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-rose-800 dark:text-rose-200">
            {formatArNumber(summary.expired_count)}
          </div>
        </button>
        <button
          type="button"
          onClick={() => { setWindowFilter("10"); setPage(1); }}
          className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-right transition-colors hover:bg-orange-100/70 dark:border-orange-800/70 dark:bg-orange-950/30"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-orange-700 dark:text-orange-300">
            <Clock className="size-3.5" />
            <span>خلال 10 أيام</span>
          </div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-orange-800 dark:text-orange-200">
            {formatArNumber(summary.urgent_10_count)}
          </div>
        </button>
        <button
          type="button"
          onClick={() => { setWindowFilter("30"); setPage(1); }}
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-right transition-colors hover:bg-amber-100/70 dark:border-amber-800/70 dark:bg-amber-950/30"
        >
          <div className="text-xs font-bold text-amber-800 dark:text-amber-300">خلال 30 يوم</div>
          <div className="mt-1.5 text-2xl font-black tabular-nums text-amber-900 dark:text-amber-200">
            {formatArNumber(summary.critical_30_count)}
          </div>
        </button>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d] lg:col-span-1">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">قيمة المعرّض للانتهاء</div>
          <div className="mt-1.5 text-xl font-black tabular-nums text-rose-700 dark:text-rose-300">
            {formatArNumber(summary.at_risk_value)} {currencySymbol}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-700/80 dark:bg-[#0e261d]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="بحث برقم التشغيلة، الصنف، الباركود أو المورد..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
          />
        </div>

        <select
          value={warehouseFilter}
          onChange={(e) => { setWarehouseFilter(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل المستودعات</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>

        <select
          value={windowFilter}
          onChange={(e) => { setWindowFilter(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
        >
          <option value="all">كل الدُفعات</option>
          <option value="expired">منتهية الصلاحية فقط</option>
          <option value="10">تنتهي خلال 10 أيام</option>
          <option value="30">تنتهي خلال 30 يوماً</option>
          <option value="90">تنتهي خلال 90 يوماً</option>
          <option value="no_expiry">بدون تاريخ انتهاء</option>
        </select>
      </div>

      {/* Table */}
      <div data-tour="batches-table" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-700/80 dark:bg-[#0e261d]">
        {loadError ? (
          <div className="p-10 text-center text-sm font-bold text-rose-600">{loadError}</div>
        ) : isLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <PackageCheck className="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-black text-slate-700 dark:text-slate-200">
              لا توجد دفعات مطابقة للفلتر
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#133327] dark:text-slate-300">
                  <th className="px-4 py-3 font-black">التشغيلة / الصنف</th>
                  <th className="px-3 py-3 font-black">المستودع</th>
                  <th className="px-3 py-3 text-center font-black">تاريخ الانتهاء</th>
                  <th className="px-3 py-3 text-center font-black">الحالة</th>
                  <th className="px-3 py-3 text-center font-black">المتبقي</th>
                  <th className="px-3 py-3 text-center font-black">القيمة</th>
                  <th className="px-3 py-3 text-center font-black">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row) => {
                  const badge = STATE_BADGE[row.expiry_state] ?? STATE_BADGE.none;
                  const canDispose = row.status !== "disposed" && row.remaining_quantity > 0;

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-[#133327]/40">
                      <td className="px-4 py-3">
                        <div className="font-black text-slate-900 dark:text-white">
                          {row.product?.name || `صنف #${row.product_id}`}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">
                            {row.batch_number}
                          </span>
                          {row.supplier_name && <span>المورد: {row.supplier_name}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold text-slate-700 dark:text-slate-200">
                        {row.warehouse?.name || "—"}
                      </td>
                      <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        <div>{row.expiry_date ? formatArDate(row.expiry_date) : "—"}</div>
                        {row.days_until_expiry !== null && row.days_until_expiry !== undefined && row.status !== "disposed" && (
                          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {row.days_until_expiry < 0
                              ? `منذ ${formatArNumber(Math.abs(row.days_until_expiry))} يوم`
                              : `متبقي ${formatArNumber(row.days_until_expiry)} يوم`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-black tabular-nums text-slate-900 dark:text-white">
                        {formatArNumber(row.remaining_quantity)}
                        <span className="mr-1 text-[10px] font-normal text-slate-400">
                          / {formatArNumber(row.quantity)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {formatArNumber(row.remaining_value)} {currencySymbol}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {canDispose ? (
                          <button
                            type="button"
                            disabled={!can("inventory_record_waste")}
                            onClick={() => openDisposeModal(row)}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <Trash2 className="size-3" />
                            <span>تحويل لهالك</span>
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400">مُغلقة</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && !loadError && lastPage > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-700/80">
            <span className="font-bold text-slate-500">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)} ({formatArNumber(total)} دفعة)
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

      {/* Add Batch Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !isSaving && setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateBatch}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                تسجيل دفعة / تشغيلة جديدة
              </h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl p-1.5 text-slate-400">
                <X className="size-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  الصنف
                </label>
                {selectedProduct ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#0F4C3A] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <span>{selectedProduct.name}</span>
                    <button type="button" onClick={() => setSelectedProduct(null)} className="text-rose-600">
                      تغيير
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder="ابحث باسم الصنف أو الباركود..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                    />
                    {productResults.length > 0 && (
                      <div className="max-h-32 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:divide-slate-800">
                        {productResults.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedProduct(p);
                              if (p.purchase_price !== null && p.purchase_price !== undefined) {
                                setFormUnitCost(String(p.purchase_price));
                              } else {
                                setFormUnitCost("");
                              }
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-right text-xs font-bold hover:bg-emerald-50 dark:hover:bg-[#184031]"
                          >
                            <span className="text-slate-900 dark:text-white">{p.name}</span>
                            <span className="font-mono text-[10px] text-slate-400" dir="ltr">{p.barcode || ""}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">المستودع</label>
                <select
                  value={formWhId}
                  onChange={(e) => setFormWhId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  رقم التشغيلة (اتركه فارغاً للتوليد التلقائي)
                </label>
                <input
                  type="text"
                  value={formBatchNo}
                  onChange={(e) => setFormBatchNo(e.target.value)}
                  placeholder="LOT-..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">تاريخ الإنتاج</label>
                <input
                  type="date"
                  value={formMfgDate}
                  onChange={(e) => setFormMfgDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">تاريخ الانتهاء</label>
                <input
                  type="date"
                  value={formExpDate}
                  onChange={(e) => setFormExpDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">الكمية</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={formQty}
                  onChange={(e) => setFormQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  تكلفة الوحدة ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formUnitCost}
                  onChange={(e) => setFormUnitCost(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">المورد (اختياري)</label>
                <input
                  type="text"
                  value={formSupplier}
                  onChange={(e) => setFormSupplier(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-[#0F4C3A] dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              <input
                type="checkbox"
                checked={formSyncStock}
                onChange={(e) => setFormSyncStock(e.target.checked)}
                className="size-4 accent-[#0F4C3A]"
              />
              <span>إضافة هذه الكمية لرصيد المستودع فوراً (حركة وارد في السجل)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-5 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-emerald-600"
              >
                {isSaving && <Loader2 className="size-3.5 animate-spin" />}
                <span>حفظ الدُفعة</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispose to Waste Modal */}
      {disposeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !isDisposing && setDisposeTarget(null)}
        >
          <form
            onSubmit={handleDispose}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-rose-700 dark:text-rose-300">
                  تحويل الدُفعة إلى سند هالك رسمي
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
                  {disposeTarget.product?.name} · تشغيلة{" "}
                  <span className="font-mono" dir="ltr">{disposeTarget.batch_number}</span>
                </p>
              </div>
              <button type="button" onClick={() => setDisposeTarget(null)} className="rounded-xl p-1.5 text-slate-400">
                <X className="size-4" />
              </button>
            </div>

            {disposeError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {disposeError}
              </div>
            )}

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              سيتم إنشاء سند هالك (DMG) وخصم الكمية فوراً من المستودع وسجل الحركات وترحيل القيد المحاسبي.
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                الكمية المراد إتلافها (المتبقي: {formatArNumber(disposeTarget.remaining_quantity)})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={disposeTarget.remaining_quantity}
                value={disposeQty}
                onChange={(e) => setDisposeQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-black tabular-nums dark:border-slate-700 dark:bg-[#133327] dark:text-white"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">السبب</label>
              <select
                value={disposeReason}
                onChange={(e) => setDisposeReason(e.target.value as typeof disposeReason)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
              >
                <option value="expired">انتهاء صلاحية</option>
                <option value="damaged">تلف تخزين / نقل</option>
                <option value="lost">فقد / عجز</option>
                <option value="other">أخرى</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">ملاحظات</label>
              <input
                type="text"
                value={disposeNotes}
                onChange={(e) => setDisposeNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#133327] dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDisposing}
                onClick={() => setDisposeTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-slate-700 dark:text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isDisposing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isDisposing && <Loader2 className="size-3.5 animate-spin" />}
                <span>تأكيد الإتلاف وإنشاء السند</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

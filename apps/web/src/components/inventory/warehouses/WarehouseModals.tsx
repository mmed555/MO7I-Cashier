"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  Warehouse as WarehouseType,
  WarehouseType as WarehouseRole,
  DisplayGapAlertItem,
} from "@/lib/domain-types";
import {
  Warehouse,
  Boxes,
  X,
  AlertCircle,
  Search,
  Download,
  SlidersHorizontal,
  ArrowLeftRight,
  Trash2,
  Store,
  Check,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";

type KeeperOption = { id: number; name: string };

type StockRow = {
  id: number;
  warehouse_id: number;
  product_id: number;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  location_bin?: string | null;
  min_stock_level?: number | null;
  reorder_point?: number | null;
  effective_min_stock_level: number;
  effective_reorder_point: number;
  stock_status: "out" | "low" | "reorder" | "ok";
  stock_value: number;
  product?: {
    id: number;
    name: string;
    barcode?: string | null;
    unit?: string | null;
    min_stock_level?: number;
    reorder_point?: number | null;
  } | null;
};

function useEscapeClose(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);
}

/* -------------------------------------------------------------------------- */
/* Create / Edit Warehouse Modal                                              */
/* -------------------------------------------------------------------------- */
type FormModalProps = {
  isOpen: boolean;
  editingWarehouse: WarehouseType | null;
  keepers: KeeperOption[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

export function WarehouseFormModal({
  isOpen,
  editingWarehouse,
  keepers,
  onClose,
  onSaved,
}: FormModalProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [keeperId, setKeeperId] = useState("");
  const [warehouseType, setWarehouseType] = useState<WarehouseRole>("regular");
  const [isDefaultDisplay, setIsDefaultDisplay] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingWarehouse) {
      setName(editingWarehouse.name || "");
      setCode(editingWarehouse.code || "");
      setAddress(editingWarehouse.address || "");
      setPhone(editingWarehouse.phone || "");
      setKeeperId(editingWarehouse.keeper_id ? String(editingWarehouse.keeper_id) : "");
      setWarehouseType(editingWarehouse.warehouse_type || "regular");
      setIsDefaultDisplay(Boolean(editingWarehouse.is_default_display));
      setNotes(editingWarehouse.notes || "");
    } else {
      setName("");
      setCode("");
      setAddress("");
      setPhone("");
      setKeeperId("");
      setWarehouseType("regular");
      setIsDefaultDisplay(false);
      setNotes("");
    }
  }, [isOpen, editingWarehouse]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        code: code.trim() || undefined,
        address: address.trim() || null,
        phone: phone.trim() || null,
        keeper_id: keeperId ? Number(keeperId) : null,
        warehouse_type: warehouseType,
        is_default_display: warehouseType === "display" ? isDefaultDisplay : false,
        notes: notes.trim() || null,
      };

      const url = editingWarehouse
        ? `${API_BASE}/inventory/warehouses/${editingWarehouse.id}`
        : `${API_BASE}/inventory/warehouses`;
      const res = await fetch(url, {
        method: editingWarehouse ? "PUT" : "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر حفظ بيانات المخزن");
      }
      onSaved(json?.message || (editingWarehouse ? "تم تحديث المخزن بنجاح" : "تم إنشاء المخزن بنجاح"));
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء حفظ المخزن");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="warehouse-form-title"
        className="bg-card dark:bg-card w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
          <h3 id="warehouse-form-title" className="text-base font-black text-foreground flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <span>{editingWarehouse ? "تعديل بيانات المستودع" : "تعريف مستودع أو محل عرض جديد"}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="text-text-muted hover:text-foreground p-1 rounded-lg hover:bg-muted/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">اسم المستودع *</label>
              <input
                type="text"
                required
                placeholder="مثال: المحل الرئيسي"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">كود المستودع</label>
              <input
                type="text"
                dir="ltr"
                placeholder="WH-001 (تلقائي عند الترك)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground font-mono"
              />
            </div>
          </div>

          {/* Warehouse Role / Type */}
          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">دور / نوع المخزن *</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "regular", label: "مخزن عادي", desc: "تخزين وجملة" },
                  { key: "display", label: "محل عرض", desc: "صالة البيع" },
                  { key: "branch", label: "مخزن فرع", desc: "توزيع فرعي" },
                ] as const
              ).map((opt) => {
                const active = warehouseType === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setWarehouseType(opt.key);
                      if (opt.key !== "display") setIsDefaultDisplay(false);
                    }}
                    className={`p-2.5 rounded-xl border text-right transition-all ${
                      active
                        ? "border-[#0F4C3A] bg-emerald-50 dark:bg-emerald-950/40 text-[#0F4C3A] dark:text-emerald-300 ring-1 ring-[#0F4C3A]/20"
                        : "border-border bg-background text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <p className="text-xs font-black">{opt.label}</p>
                    <p className="text-[10px] text-text-muted mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            {warehouseType === "display" && (
              <label className="mt-2.5 flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefaultDisplay}
                  onChange={(e) => setIsDefaultDisplay(e.target.checked)}
                  className="rounded border-border text-[#0F4C3A] focus:ring-[#0F4C3A]"
                />
                <span className="text-xs font-bold text-[#0F4C3A] dark:text-emerald-300 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5" />
                  <span>تعيين كمحل العرض الافتراضي للمقارنة والتنبيهات التلقائية</span>
                </span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">أمين العهدة (المسؤول)</label>
              <select
                value={keeperId}
                onChange={(e) => setKeeperId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
              >
                <option value="">غير محدد</option>
                {keepers.map((k) => (
                  <option key={k.id} value={String(k.id)}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">هاتف التواصل</label>
              <input
                type="text"
                dir="ltr"
                placeholder="+20 / 05xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">العنوان والموقع</label>
            <input
              type="text"
              placeholder="المدينة، الحي، الشارع..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">ملاحظات تشغيلية</label>
            <textarea
              rows={2}
              placeholder="ملاحظات حول سعة المخزن أو شروط التخزين..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground rounded-xl hover:bg-muted/50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md transition-colors disabled:opacity-60"
            >
              {submitting ? "جاري الحفظ..." : editingWarehouse ? "حفظ التعديلات" : "إنشاء المستودع"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stock Viewer Modal (Paginated + Search + Filter + Per-Warehouse Thresholds)*/
/* -------------------------------------------------------------------------- */
type StockModalProps = {
  warehouse: WarehouseType | null;
  currencySymbol: string;
  onClose: () => void;
  onThresholdsUpdated: () => void;
};

export function StockViewerModal({
  warehouse,
  currencySymbol,
  onClose,
  onThresholdsUpdated,
}: StockModalProps) {
  const [items, setItems] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [editingRowId, setEditingRowId] = useState<number | null>(null);
  const [thresholdForm, setThresholdForm] = useState({ min: "", reorder: "", bin: "" });
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEscapeClose(Boolean(warehouse), onClose);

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

  useEffect(() => {
    if (!warehouse) return;
    setSearchInput("");
    setDebouncedSearch("");
    setStockFilter("all");
    setSort("latest");
    setPage(1);
    setEditingRowId(null);
  }, [warehouse?.id]);

  const fetchStock = useCallback(async () => {
    if (!warehouse) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "25",
        stock_filter: stockFilter,
        sort,
      });
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(
        `${API_BASE}/inventory/warehouses/${warehouse.id}/stock?${params.toString()}`,
        { headers: getAuthHeaders(), signal: controller.signal }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تحميل جرد المخزن");
      }
      setItems(Array.isArray(json?.data) ? json.data : []);
      setMeta(json?.meta ?? { current_page: 1, last_page: 1, per_page: 25, total: 0 });
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMsg(err instanceof Error ? err.message : "خطأ أثناء تحميل أرصدة المخزن");
      setItems([]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [warehouse, page, stockFilter, sort, debouncedSearch]);

  useEffect(() => {
    fetchStock();
    return () => abortRef.current?.abort();
  }, [fetchStock]);

  if (!warehouse) return null;

  const startEditThreshold = (row: StockRow) => {
    setEditingRowId(row.id);
    setThresholdError(null);
    setThresholdForm({
      min: row.min_stock_level !== null && row.min_stock_level !== undefined ? String(row.min_stock_level) : "",
      reorder: row.reorder_point !== null && row.reorder_point !== undefined ? String(row.reorder_point) : "",
      bin: row.location_bin ?? "",
    });
  };

  const handleSaveThreshold = async (row: StockRow) => {
    setSavingThreshold(true);
    setThresholdError(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses/${warehouse.id}/thresholds`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          product_id: row.product_id,
          min_stock_level: thresholdForm.min.trim() === "" ? null : Number(thresholdForm.min),
          reorder_point: thresholdForm.reorder.trim() === "" ? null : Number(thresholdForm.reorder),
          location_bin: thresholdForm.bin.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر حفظ الحدود");
      }
      setEditingRowId(null);
      await fetchStock();
      onThresholdsUpdated();
    } catch (err: unknown) {
      setThresholdError(err instanceof Error ? err.message : "خطأ في حفظ الحدود");
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        stock_filter: stockFilter,
        sort,
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      const res = await fetch(
        `${API_BASE}/inventory/warehouses/${warehouse.id}/stock/export?${params.toString()}`,
        { headers: getAuthHeaders({ omitContentType: true }) }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.message || "تعذر تصدير ملف جرد المخزن");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stock-${warehouse.code}-all.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء تصدير ملف CSV");
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-modal-title"
        className="bg-card dark:bg-card w-full max-w-5xl rounded-2xl shadow-2xl border border-border p-5 max-h-[88vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border mb-3">
          <div className="min-w-0">
            <h3 id="stock-modal-title" className="text-base font-black text-foreground flex items-center gap-2">
              <Boxes className="w-5 h-5 text-primary shrink-0" />
              <span className="truncate">أرصدة وحدود المخزن: {warehouse.name}</span>
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              الكود: <span className="font-mono">{warehouse.code}</span> | المسؤول: {warehouse.keeper?.name || "غير محدد"} | الإجمالي: <strong className="tabular-nums">{formatArNumber(meta.total)}</strong> صنف
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={meta.total === 0 || exportingCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold text-foreground whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{exportingCsv ? "جاري التصدير..." : "تصدير CSV كامل"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الجرد"
              className="shrink-0 text-text-muted hover:text-foreground p-1.5 rounded-xl border border-border bg-background hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search / Filter / Sort */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="بحث باسم الصنف، الباركود، أو الرف..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-3 pr-9 py-1.5 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "all", label: "الكل" },
                { key: "out_of_stock", label: "نفد (0)" },
                { key: "low", label: "تحت التنبيه" },
                { key: "reorder", label: "إعادة طلب" },
                { key: "reserved", label: "محجوز" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setStockFilter(f.key);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  stockFilter === f.key
                    ? "bg-[#0F4C3A] text-white border-transparent"
                    : "bg-background text-text-muted border-border hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}

            <select
              aria-label="ترتيب الأصناف"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1 text-[11px] font-bold bg-background border border-border rounded-lg text-foreground"
            >
              <option value="latest">الأحدث</option>
              <option value="name">الاسم</option>
              <option value="qty_asc">الأقل رصيداً</option>
              <option value="qty_desc">الأعلى رصيداً</option>
              <option value="value_desc">الأعلى قيمة</option>
            </select>
          </div>
        </div>

        {(errorMsg || thresholdError) && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg || thresholdError}</span>
          </div>
        )}

        <div className="overflow-auto flex-1 border border-border rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="sticky top-0 bg-muted dark:bg-muted z-10">
              <tr className="text-text-muted border-b border-border">
                <th className="py-2.5 px-3 font-bold">الصنف</th>
                <th className="py-2.5 px-2 font-bold">الرف</th>
                <th className="py-2.5 px-2 font-bold">الكلي</th>
                <th className="py-2.5 px-2 font-bold">المحجوز</th>
                <th className="py-2.5 px-2 font-bold">المتاح</th>
                <th className="py-2.5 px-2 font-bold">حد التنبيه</th>
                <th className="py-2.5 px-2 font-bold">إعادة الطلب</th>
                <th className="py-2.5 px-2 font-bold">القيمة</th>
                <th className="py-2.5 px-3 font-bold text-left">تخصيص</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-4 space-y-2">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-text-muted font-semibold">
                    لا توجد أصناف مطابقة في هذا المستودع.
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const isEditing = editingRowId === row.id;
                  const unit = row.product?.unit || "وحدة";
                  return (
                    <tr key={row.id} className="hover:bg-muted/25">
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-foreground">{row.product?.name || "صنف"}</p>
                        <p className="text-[10px] text-text-muted font-mono" dir="ltr">
                          {row.product?.barcode || "—"}
                        </p>
                      </td>
                      <td className="py-2.5 px-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={thresholdForm.bin}
                            onChange={(e) => setThresholdForm((f) => ({ ...f, bin: e.target.value }))}
                            placeholder="A-01"
                            className="w-16 px-1.5 py-1 text-[11px] bg-background border border-primary rounded-md"
                          />
                        ) : (
                          <span className="font-mono text-text-muted">{row.location_bin || "—"}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums font-bold text-foreground whitespace-nowrap">
                        {formatArNumber(row.quantity)} {unit}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-amber-600 dark:text-amber-400 font-bold whitespace-nowrap">
                        {formatArNumber(row.reserved_quantity)}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums font-black whitespace-nowrap">
                        <span
                          className={
                            row.stock_status === "out"
                              ? "text-rose-600 dark:text-rose-400"
                              : row.stock_status === "low"
                              ? "text-amber-600 dark:text-amber-400"
                              : row.stock_status === "reorder"
                              ? "text-sky-600 dark:text-sky-400"
                              : "text-emerald-700 dark:text-emerald-300"
                          }
                        >
                          {formatArNumber(row.available_quantity)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={thresholdForm.min}
                            onChange={(e) => setThresholdForm((f) => ({ ...f, min: e.target.value }))}
                            placeholder={String(row.product?.min_stock_level ?? 0)}
                            className="w-16 px-1.5 py-1 text-[11px] bg-background border border-primary rounded-md"
                          />
                        ) : (
                          <span title={row.min_stock_level !== null ? "حد مخصص لهذا المخزن" : "الحد العام للمنتج"}>
                            {row.effective_min_stock_level > 0 ? formatArNumber(row.effective_min_stock_level) : "—"}
                            {row.min_stock_level !== null && (
                              <span className="text-[9px] text-primary mr-1">★</span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={thresholdForm.reorder}
                            onChange={(e) => setThresholdForm((f) => ({ ...f, reorder: e.target.value }))}
                            placeholder={String(row.product?.reorder_point ?? 0)}
                            className="w-16 px-1.5 py-1 text-[11px] bg-background border border-primary rounded-md"
                          />
                        ) : (
                          <span title={row.reorder_point !== null ? "حد مخصص لهذا المخزن" : "الحد العام للمنتج"}>
                            {row.effective_reorder_point > 0 ? formatArNumber(row.effective_reorder_point) : "—"}
                            {row.reorder_point !== null && (
                              <span className="text-[9px] text-primary mr-1">★</span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-text-muted whitespace-nowrap">
                        {formatArNumber(row.stock_value)} {currencySymbol}
                      </td>
                      <td className="py-2.5 px-3 text-left whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={savingThreshold}
                              onClick={() => handleSaveThreshold(row)}
                              aria-label="حفظ الحدود"
                              className="p-1.5 rounded-lg bg-[#0F4C3A] text-white hover:bg-[#0A3A2C] disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRowId(null);
                                setThresholdError(null);
                              }}
                              aria-label="إلغاء التعديل"
                              className="p-1.5 rounded-lg border border-border text-text-muted hover:text-foreground"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditThreshold(row)}
                            title="تخصيص حد التنبيه وحد إعادة الطلب وموقع الرف داخل هذا المخزن"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border border-border hover:border-primary hover:text-primary text-text-muted transition-colors"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>الحدود</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pt-3 mt-3 border-t border-border flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {meta.last_page > 1 && (
              <>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="الصفحة السابقة"
                  className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="text-text-muted tabular-nums">
                  {formatArNumber(meta.current_page)} / {formatArNumber(meta.last_page)}
                </span>
                <button
                  type="button"
                  disabled={page >= meta.last_page}
                  onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                  aria-label="الصفحة التالية"
                  className="p-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </>
            )}
            <span className="text-[11px] text-text-muted hidden sm:inline">
              علامة ★ تعني حداً مخصصاً يتغلب على الحد العام للمنتج.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 py-2 rounded-xl text-xs font-bold"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Quick Transfer Modal (from Display Gap Alerts)                             */
/* -------------------------------------------------------------------------- */
type QuickTransferProps = {
  item: DisplayGapAlertItem | null;
  displayWarehouse: { id: number; code: string; name: string } | null;
  onClose: () => void;
  onTransferred: (message: string) => void;
};

export function QuickTransferModal({
  item,
  displayWarehouse,
  onClose,
  onTransferred,
}: QuickTransferProps) {
  const [fromId, setFromId] = useState("");
  const [qty, setQty] = useState("");
  const [notes, setNotes] = useState("");
  const [autoComplete, setAutoComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(Boolean(item), onClose);

  useEffect(() => {
    if (!item || !displayWarehouse) return;
    setError(null);
    const primary = item.primary_source_warehouse ?? item.source_warehouses[0];
    setFromId(primary ? String(primary.warehouse_id) : "");
    setQty(String(item.suggested_transfer_qty || 1));
    setNotes(`تغذية محل العرض (${displayWarehouse.name}) تلقائياً من تنبيه النواقص`);
    setAutoComplete(false);
  }, [item, displayWarehouse]);

  if (!item || !displayWarehouse) return null;

  const selectedSource = item.source_warehouses.find((s) => String(s.warehouse_id) === fromId);
  const maxQty = selectedSource?.available_stock ?? item.source_available;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericQty = Number(qty);
    if (!fromId || !Number.isFinite(numericQty) || numericQty <= 0) {
      setError("يرجى اختيار المخزن المصدر وإدخال كمية صحيحة أكبر من صفر.");
      return;
    }
    if (numericQty > maxQty + 0.0001) {
      setError(`الكمية المطلوبة أكبر من المتاح في المخزن المصدر (${formatArNumber(maxQty)}).`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/inventory/transfers`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_warehouse_id: Number(fromId),
          to_warehouse_id: displayWarehouse.id,
          notes: notes.trim() || undefined,
          auto_complete: autoComplete,
          items: [
            {
              product_id: item.product.id,
              quantity: numericQty,
            },
          ],
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إنشاء طلب التحويل");
      }
      onTransferred(
        json?.message ||
          (autoComplete
            ? `تم تحويل واستلام ${formatArNumber(numericQty)} ${item.product.unit} من «${item.product.name}» إلى «${displayWarehouse.name}» فوراً.`
            : `تم إنشاء طلب تحويل ${formatArNumber(numericQty)} ${item.product.unit} من «${item.product.name}» إلى «${displayWarehouse.name}» بنجاح.`)
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "خطأ أثناء إنشاء طلب التحويل");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-transfer-title"
        className="bg-card dark:bg-card w-full max-w-md rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
          <h3 id="quick-transfer-title" className="text-base font-black text-foreground flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-primary" />
            <span>تحويل سريع إلى محل العرض</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التحويل"
            className="text-text-muted hover:text-foreground p-1 rounded-lg hover:bg-muted/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-4 p-3 rounded-xl bg-muted/40 border border-border text-xs space-y-1">
          <p className="font-black text-foreground">{item.product.name}</p>
          <p className="text-text-muted tabular-nums">
            إلى: <strong className="text-foreground">{displayWarehouse.name}</strong> (المتاح حالياً:{" "}
            {formatArNumber(item.display_available)} {item.product.unit})
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-foreground mb-1">المخزن المصدر *</label>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            >
              {item.source_warehouses.map((sw) => (
                <option key={sw.warehouse_id} value={String(sw.warehouse_id)}>
                  {sw.name} ({sw.code}) — متاح: {formatArNumber(sw.available_stock)} {item.product.unit}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">
              الكمية المطلوب تحويلها * (الحد الأقصى: {formatArNumber(maxQty)})
            </label>
            <input
              type="number"
              required
              min="0.01"
              max={maxQty}
              step="any"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">ملاحظة</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer">
            <input
              type="checkbox"
              checked={autoComplete}
              onChange={(e) => setAutoComplete(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-[#0F4C3A]"
            />
            <span className="text-xs leading-relaxed">
              <strong className="block text-[#0F4C3A] dark:text-emerald-300 font-black">
                إنشاء واعتماد واستلام فوري
              </strong>
              <span className="text-[11px] text-text-muted">
                ينقل الرصيد مباشرة بين المخزنين دون انتظار خطوات الموافقة والاستلام المنفصلة.
              </span>
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground rounded-xl hover:bg-muted/50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 py-2 rounded-xl text-xs font-bold shadow-sm disabled:opacity-60"
            >
              {submitting
                ? "جاري التنفيذ..."
                : autoComplete
                ? "تحويل واستلام فوري"
                : "إنشاء طلب التحويل"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Bulk Quick Transfer Modal (multiple Display Gap Alerts)                    */
/* -------------------------------------------------------------------------- */
type BulkQuickTransferProps = {
  items: DisplayGapAlertItem[];
  displayWarehouse: { id: number; code: string; name: string } | null;
  onClose: () => void;
  onTransferred: (message: string) => void;
};

type BulkDraftRow = {
  fromWarehouseId: string;
  qty: string;
};

export function BulkQuickTransferModal({
  items,
  displayWarehouse,
  onClose,
  onTransferred,
}: BulkQuickTransferProps) {
  const [drafts, setDrafts] = useState<Record<number, BulkDraftRow>>({});
  const [notes, setNotes] = useState("");
  const [autoComplete, setAutoComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialSummary, setPartialSummary] = useState<string | null>(null);

  const isOpen = items.length > 0 && Boolean(displayWarehouse);
  useEscapeClose(isOpen, () => {
    if (!submitting) onClose();
  });

  useEffect(() => {
    if (!items.length || !displayWarehouse) return;
    setError(null);
    setPartialSummary(null);
    setAutoComplete(false);
    setNotes(`تغذية جماعية لمحل العرض (${displayWarehouse.name}) من تنبيهات النواقص`);
    const initial: Record<number, BulkDraftRow> = {};
    for (const item of items) {
      const primary = item.primary_source_warehouse ?? item.source_warehouses[0];
      initial[item.product.id] = {
        fromWarehouseId: primary ? String(primary.warehouse_id) : "",
        qty: String(item.suggested_transfer_qty || 1),
      };
    }
    setDrafts(initial);
  }, [items, displayWarehouse]);

  if (!isOpen || !displayWarehouse) return null;

  const groupedPreview = new Map<number, { name: string; code: string; count: number; totalQty: number }>();
  for (const item of items) {
    const d = drafts[item.product.id];
    const fromIdNum = Number(d?.fromWarehouseId || 0);
    if (!fromIdNum) continue;
    const sw = item.source_warehouses.find((s) => s.warehouse_id === fromIdNum);
    const qtyNum = Number(d?.qty || 0);
    const prev = groupedPreview.get(fromIdNum);
    if (prev) {
      prev.count += 1;
      prev.totalQty += Number.isFinite(qtyNum) ? qtyNum : 0;
    } else {
      groupedPreview.set(fromIdNum, {
        name: sw?.name || `مخزن #${fromIdNum}`,
        code: sw?.code || "",
        count: 1,
        totalQty: Number.isFinite(qtyNum) ? qtyNum : 0,
      });
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPartialSummary(null);

    const groups = new Map<number, { warehouseName: string; lines: Array<{ product_id: number; quantity: number }> }>();
    for (const item of items) {
      const d = drafts[item.product.id];
      const fromIdNum = Number(d?.fromWarehouseId || 0);
      const qtyNum = Number(d?.qty || 0);
      const sw = item.source_warehouses.find((s) => s.warehouse_id === fromIdNum);

      if (!fromIdNum || !sw) {
        setError(`يرجى اختيار مخزن مصدر صالح للصنف «${item.product.name}».`);
        return;
      }
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        setError(`يرجى إدخال كمية صحيحة أكبر من صفر للصنف «${item.product.name}».`);
        return;
      }
      if (qtyNum > sw.available_stock + 0.0001) {
        setError(
          `الكمية المطلوبة للصنف «${item.product.name}» أكبر من المتاح في «${sw.name}» (${formatArNumber(sw.available_stock)}).`
        );
        return;
      }

      const existing = groups.get(fromIdNum);
      if (existing) {
        existing.lines.push({ product_id: item.product.id, quantity: qtyNum });
      } else {
        groups.set(fromIdNum, {
          warehouseName: sw.name,
          lines: [{ product_id: item.product.id, quantity: qtyNum }],
        });
      }
    }

    if (groups.size === 0) {
      setError("لا توجد أصناف صالحة للتحويل.");
      return;
    }

    setSubmitting(true);
    const succeeded: string[] = [];
    const failed: string[] = [];

    try {
      for (const [fromWarehouseId, group] of groups.entries()) {
        try {
          const res = await fetch(`${API_BASE}/inventory/transfers`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              from_warehouse_id: fromWarehouseId,
              to_warehouse_id: displayWarehouse.id,
              notes: notes.trim() || undefined,
              auto_complete: autoComplete,
              items: group.lines,
            }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || json?.status === "error") {
            throw new Error(json?.message || "تعذر إنشاء التحويل");
          }
          const num = json?.data?.transfer_number ? ` (${json.data.transfer_number})` : "";
          succeeded.push(`${group.warehouseName}${num}: ${formatArNumber(group.lines.length)} صنف`);
        } catch (err: unknown) {
          failed.push(
            `${group.warehouseName}: ${err instanceof Error ? err.message : "خطأ غير متوقع"}`
          );
        }
      }

      if (failed.length === 0) {
        onTransferred(
          autoComplete
            ? `تم إنشاء واعتماد واستلام ${formatArNumber(succeeded.length)} تحويل فوري بنجاح (${succeeded.join(" · ")}).`
            : `تم إنشاء ${formatArNumber(succeeded.length)} طلب تحويل موحد بنجاح (${succeeded.join(" · ")}).`
        );
        onClose();
        return;
      }

      if (succeeded.length > 0) {
        setPartialSummary(`تم تنفيذ: ${succeeded.join(" · ")}`);
        onTransferred(
          `تم تنفيذ جزء من التحويلات (${succeeded.join(" · ")}) بينما تعذّر الباقي — راجع الرسالة.`
        );
      }
      setError(`تعذر تنفيذ: ${failed.join(" | ")}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-transfer-title"
        className="bg-card dark:bg-card w-full max-w-3xl rounded-2xl shadow-2xl border border-border p-6 max-h-[90dvh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
          <div>
            <h3 id="bulk-transfer-title" className="text-base font-black text-foreground flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-primary" />
              <span>تحويل جماعي موحد إلى محل العرض</span>
            </h3>
            <p className="text-[11px] text-text-muted mt-0.5">
              الوجهة: <strong className="text-foreground">{displayWarehouse.name}</strong> ({displayWarehouse.code}) ·{" "}
              {formatArNumber(items.length)} صنف محدد · سيتم تجميع الأصناف في إذن واحد لكل مخزن مصدر
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="إغلاق نافذة التحويل الجماعي"
            className="text-text-muted hover:text-foreground p-1 rounded-lg hover:bg-muted/60 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {partialSummary && (
          <div className="mb-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#0F4C3A] dark:text-emerald-300 text-xs font-bold">
            {partialSummary}
          </div>
        )}

        {error && (
          <div className="mb-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 gap-4">
          <div className="overflow-auto flex-1 border border-border rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-muted dark:bg-muted z-10 border-b border-border text-text-muted">
                <tr>
                  <th className="py-2.5 px-3 font-bold">الصنف</th>
                  <th className="py-2.5 px-3 font-bold">المخزن المصدر</th>
                  <th className="py-2.5 px-3 font-bold w-32">الكمية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const rowDraft = drafts[item.product.id] ?? { fromWarehouseId: "", qty: "1" };
                  const selectedSw = item.source_warehouses.find(
                    (s) => String(s.warehouse_id) === rowDraft.fromWarehouseId
                  );
                  const maxQty = selectedSw?.available_stock ?? item.source_available;
                  return (
                    <tr key={item.product.id} className="hover:bg-muted/25">
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-foreground">{item.product.name}</p>
                        <p className="text-[10px] text-text-muted tabular-nums">
                          متاح بالعرض: {formatArNumber(item.display_available)} {item.product.unit} · مقترح:{" "}
                          {formatArNumber(item.suggested_transfer_qty)}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`المخزن المصدر للصنف ${item.product.name}`}
                          value={rowDraft.fromWarehouseId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setDrafts((prev) => ({
                              ...prev,
                              [item.product.id]: {
                                ...rowDraft,
                                fromWarehouseId: nextId,
                              },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-foreground"
                        >
                          {item.source_warehouses.map((sw) => (
                            <option key={sw.warehouse_id} value={String(sw.warehouse_id)}>
                              {sw.name} ({sw.code}) — متاح: {formatArNumber(sw.available_stock)} {item.product.unit}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          aria-label={`كمية التحويل للصنف ${item.product.name}`}
                          required
                          min="0.01"
                          max={maxQty}
                          step="any"
                          value={rowDraft.qty}
                          onChange={(e) => {
                            const nextQty = e.target.value;
                            setDrafts((prev) => ({
                              ...prev,
                              [item.product.id]: {
                                ...rowDraft,
                                qty: nextQty,
                              },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-foreground tabular-nums"
                        />
                        <p className="text-[10px] text-text-muted mt-0.5 tabular-nums">
                          الحد: {formatArNumber(maxQty)}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {groupedPreview.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-bold text-text-muted">الأذونات التي ستُنشأ:</span>
              {Array.from(groupedPreview.entries()).map(([whId, g]) => (
                <span
                  key={whId}
                  className="px-2.5 py-1 rounded-lg bg-muted border border-border font-bold text-foreground tabular-nums"
                >
                  {g.name} ({formatArNumber(g.count)} صنف · {formatArNumber(g.totalQty)} وحدة)
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">ملاحظة موحدة للأذونات</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer h-fit">
              <input
                type="checkbox"
                checked={autoComplete}
                onChange={(e) => setAutoComplete(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#0F4C3A]"
              />
              <span className="text-xs leading-relaxed">
                <strong className="block text-[#0F4C3A] dark:text-emerald-300 font-black">
                  إنشاء واعتماد واستلام فوري
                </strong>
                <span className="text-[11px] text-text-muted">
                  ينقل أرصدة جميع الأصناف مباشرة بين المخازن دون خطوة استلام منفصلة.
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground rounded-xl hover:bg-muted/50 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-5 py-2 rounded-xl text-xs font-bold shadow-sm disabled:opacity-60"
            >
              {submitting
                ? "جاري تنفيذ التحويلات..."
                : autoComplete
                ? `تحويل واستلام فوري (${formatArNumber(groupedPreview.size)} إذن)`
                : `إنشاء ${formatArNumber(groupedPreview.size)} طلب تحويل`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Delete Confirmation Modal                                                  */
/* -------------------------------------------------------------------------- */
type DeleteModalProps = {
  warehouse: WarehouseType | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onArchive?: (warehouse: WarehouseType) => void;
};

export function DeleteWarehouseModal({
  warehouse,
  deleting,
  onClose,
  onConfirm,
  onArchive,
}: DeleteModalProps) {
  useEscapeClose(Boolean(warehouse) && !deleting, onClose);
  if (!warehouse) return null;

  const hasStock = Number(warehouse.total_stock ?? 0) > 0;
  const hasReserved = Number(warehouse.reserved_stock ?? 0) > 0;
  const hasHistory = Boolean(warehouse.has_history);
  const blocked = hasStock || hasReserved || hasHistory;
  const canArchive = Boolean(onArchive) && warehouse.status !== "archived" && !hasStock && !hasReserved;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-wh-title"
        className="bg-card dark:bg-card w-full max-w-md rounded-2xl shadow-2xl border border-border p-6"
      >
        <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
          <Trash2 className="w-5 h-5" />
        </div>
        <h3 id="delete-wh-title" className="text-base font-black text-foreground mb-1">
          {blocked ? "لا يمكن حذف هذا المخزن" : "تأكيد حذف المخزن"}
        </h3>
        <p className="text-xs text-text-muted leading-relaxed mb-4">
          المخزن: <strong className="text-foreground">«{warehouse.name}»</strong> ({warehouse.code}).
        </p>

        {blocked ? (
          <div className="mb-5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs leading-relaxed space-y-1">
            {hasStock || hasReserved ? (
              <p>
                يحتوي المخزن على أرصدة أو كميات محجوزة حالياً (
                <span className="font-bold tabular-nums">{formatArNumber(warehouse.total_stock ?? 0)}</span> كلي /{" "}
                <span className="font-bold tabular-nums">{formatArNumber(warehouse.reserved_stock ?? 0)}</span> محجوز).
                انقل الأرصدة أو سوِّها أولاً قبل الحذف أو الأرشفة.
              </p>
            ) : null}
            {hasHistory ? (
              <p>
                يحتوي هذا المخزن على سجل تاريخي (تحويلات/جرد/حركات/هالك)، لذلك يمنع النظام حذفه نهائياً حفاظاً على سلامة السجلات المحاسبية. يُنصح باستخدام «أرشفة».
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-text-muted leading-relaxed mb-5">
            لا توجد أرصدة أو حركات مسجلة على هذا المخزن. سيتم حذفه نهائياً ولا يمكن التراجع عن ذلك.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground rounded-xl hover:bg-muted/50 disabled:opacity-50"
          >
            إغلاق
          </button>
          {canArchive && onArchive && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                onClose();
                onArchive(warehouse);
              }}
              className="bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-60"
            >
              أرشفة بدلاً من الحذف
            </button>
          )}
          <button
            type="button"
            disabled={deleting || blocked}
            onClick={onConfirm}
            title={blocked ? "الحذف غير متاح لوجود أرصدة أو سجل تاريخي" : "تأكيد الحذف النهائي"}
            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {deleting ? "جاري الحذف..." : "تأكيد الحذف"}
          </button>
        </div>
      </div>
    </div>
  );
}

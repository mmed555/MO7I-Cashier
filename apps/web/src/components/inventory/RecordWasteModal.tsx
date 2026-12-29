"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import type { DamagedGoodsReason, Warehouse } from "@/lib/domain-types";
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  Loader2,
  Package,
  Search,
  X,
} from "lucide-react";
import {
  REASON_OPTIONS,
  isRecordDeductedStatus,
  type WasteProductLookupItem,
  type WasteProductUnitOption,
} from "./waste-types";

interface RecordWasteModalProps {
  open: boolean;
  warehouses: Warehouse[];
  warehouseError: string | null;
  currencySymbol: string;
  defaultWarehouseId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function RecordWasteModal({
  open,
  warehouses,
  warehouseError,
  currencySymbol,
  defaultWarehouseId,
  onClose,
  onSuccess,
}: RecordWasteModalProps) {
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [searchQuery, setSearchQuery] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [products, setProducts] = useState<WasteProductLookupItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<WasteProductLookupItem | null>(null);
  const [selectedUnitKey, setSelectedUnitKey] = useState<string>("base");
  const [quantity, setQuantity] = useState("1");
  const [costValue, setCostValue] = useState("0");
  const [reason, setReason] = useState<DamagedGoodsReason>("damaged");
  const [disposalStatus, setDisposalStatus] = useState<"disposed" | "written_off" | "pending">("disposed");
  const [notes, setNotes] = useState("");

  const [isSearching, setIsSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProductListOpen, setIsProductListOpen] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const productPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isProductListOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!productPickerRef.current?.contains(e.target as Node)) {
        setIsProductListOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [isProductListOpen]);

  // Reset clean state whenever modal opens
  useEffect(() => {
    if (!open) {
      searchAbortRef.current?.abort();
      return;
    }
    const nextWh = defaultWarehouseId || (warehouses[0] ? String(warehouses[0].id) : "");
    setWarehouseId(nextWh);
    setSearchQuery("");
    setBarcodeInput("");
    setSelectedProduct(null);
    setSelectedUnitKey("base");
    setQuantity("1");
    setCostValue("0");
    setReason("damaged");
    setDisposalStatus("disposed");
    setNotes("");
    setModalError(null);
    setLookupError(null);
    setIsProductListOpen(false);
  }, [open, defaultWarehouseId, warehouses]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, onClose]);

  const applyProductSelection = (item: WasteProductLookupItem, preferredUnitId?: number | null) => {
    setSelectedProduct(item);
    setSearchQuery(item.name);
    setIsProductListOpen(false);
    setModalError(null);
    setLookupError(null);

    const units = item.units?.length > 0 ? item.units : [];
    const matchedUnit =
      preferredUnitId != null
        ? units.find((u) => u.unit_id === preferredUnitId)
        : units.find((u) => u.is_base) ?? units[0];

    const unitKey = matchedUnit?.unit_id != null ? String(matchedUnit.unit_id) : "base";
    setSelectedUnitKey(unitKey);

    // Explicitly reset cost_value to the selected product's purchase_price (or 0 if missing).
    // Never carry over the previous product's cost_value and never substitute selling price.
    const nextCost =
      matchedUnit?.purchase_price != null
        ? matchedUnit.purchase_price
        : item.purchase_price != null
        ? item.purchase_price
        : 0;
    setCostValue(String(nextCost));
  };

  // Lazy, debounced, abortable product search scoped to the selected warehouse
  useEffect(() => {
    if (!open || !warehouseId) return;

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsSearching(true);
      setLookupError(null);
      try {
        const params = new URLSearchParams({
          warehouse_id: warehouseId,
          limit: "25",
        });
        if (searchQuery.trim() && (!selectedProduct || searchQuery.trim() !== selectedProduct.name)) {
          params.set("q", searchQuery.trim());
        }
        const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر تحميل قائمة الأصناف");
        }
        const rows = Array.isArray(json?.data) ? (json.data as WasteProductLookupItem[]) : [];
        setProducts(rows);

        // Keep available_stock fresh if the selected product is in the result set
        if (selectedProduct) {
          const fresh = rows.find((r) => r.id === selectedProduct.id);
          if (fresh && fresh.available_stock !== selectedProduct.available_stock) {
            setSelectedProduct(fresh);
          }
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setLookupError((err as Error)?.message || "تعذر البحث عن الأصناف");
        setProducts([]);
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, warehouseId, searchQuery]);

  // Refresh selected product stock when warehouse changes
  const handleWarehouseChange = async (nextWarehouseId: string) => {
    setWarehouseId(nextWarehouseId);
    setModalError(null);
    if (!selectedProduct || !nextWarehouseId) return;

    try {
      const params = new URLSearchParams({
        warehouse_id: nextWarehouseId,
        q: selectedProduct.barcode || selectedProduct.name,
        limit: "10",
      });
      const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && Array.isArray(json?.data)) {
        const fresh = (json.data as WasteProductLookupItem[]).find((p) => p.id === selectedProduct.id);
        setSelectedProduct((prev) =>
          prev ? { ...prev, available_stock: fresh ? fresh.available_stock : 0 } : null
        );
      }
    } catch {
      // Non-fatal: server validates stock atomically on submit
    }
  };

  const handleBarcodeLookup = async () => {
    const code = barcodeInput.trim();
    if (!code || !warehouseId) return;
    setLookupError(null);
    setModalError(null);
    setIsSearching(true);
    try {
      const params = new URLSearchParams({
        warehouse_id: warehouseId,
        barcode: code,
      });
      const res = await fetch(`${API_BASE}/inventory/waste/products?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "لم يتم العثور على صنف بهذا الباركود");
      }
      const rows = Array.isArray(json?.data) ? (json.data as WasteProductLookupItem[]) : [];
      if (rows.length > 0) {
        applyProductSelection(rows[0], rows[0].matched_unit_id ?? null);
        setBarcodeInput("");
      } else {
        setLookupError("لم يتم العثور على صنف بهذا الباركود");
      }
    } catch (err: unknown) {
      setLookupError((err as Error)?.message || "تعذر البحث بالباركود");
    } finally {
      setIsSearching(false);
    }
  };

  const selectedUnit: WasteProductUnitOption | null = useMemo(() => {
    if (!selectedProduct) return null;
    if (!selectedProduct.units || selectedProduct.units.length === 0) return null;
    if (selectedUnitKey === "base") {
      return selectedProduct.units.find((u) => u.is_base) ?? selectedProduct.units[0];
    }
    const id = Number(selectedUnitKey);
    return selectedProduct.units.find((u) => u.unit_id === id) ?? selectedProduct.units[0];
  }, [selectedProduct, selectedUnitKey]);

  const handleUnitChange = (nextKey: string) => {
    setSelectedUnitKey(nextKey);
    if (!selectedProduct) return;
    const matched =
      nextKey === "base"
        ? selectedProduct.units.find((u) => u.is_base)
        : selectedProduct.units.find((u) => String(u.unit_id) === nextKey);

    const nextCost =
      matched?.purchase_price != null
        ? matched.purchase_price
        : selectedProduct.purchase_price != null
        ? round2(selectedProduct.purchase_price * (matched?.factor ?? 1))
        : 0;
    setCostValue(String(nextCost));
  };

  const parsedQty = Number.parseFloat(quantity);
  const parsedCost = Number.parseFloat(costValue);
  const safeQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const safeCost = Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : 0;
  const conversionFactor = selectedUnit?.factor ?? 1;
  const baseQty = Math.round(safeQty * conversionFactor * 10000) / 10000;
  const totalLoss = Math.round(safeQty * safeCost * 100) / 100;
  const deductsNow = isRecordDeductedStatus(disposalStatus);
  const exceedsStock =
    Boolean(selectedProduct) && deductsNow && baseQty > (selectedProduct?.available_stock ?? 0) + 0.0001;
  const missingPurchasePrice =
    Boolean(selectedProduct) &&
    selectedProduct?.purchase_price == null &&
    (selectedUnit?.purchase_price == null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!warehouseId) {
      setModalError("يرجى اختيار المستودع");
      return;
    }
    if (!selectedProduct) {
      setModalError("يرجى البحث واختيار الصنف المتضرر");
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setModalError("يرجى إدخال كمية تالفة صحيحة أكبر من الصفر");
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setModalError("يرجى إدخال تكلفة وحدة صحيحة (صفر أو أكثر)");
      return;
    }
    if (exceedsStock) {
      setModalError(
        `الكمية المطلوبة (${formatArNumber(baseQty)} وحدة أساسية) تتجاوز الرصيد المتاح (${formatArNumber(selectedProduct?.available_stock ?? 0)}). يمكنك اختيار حالة «قيد المراجعة» لحفظ المحضر بدون خصم.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/waste`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          warehouse_id: Number(warehouseId),
          product_id: selectedProduct.id,
          product_unit_id: selectedUnit?.unit_id ?? null,
          quantity: parsedQty,
          cost_value: parsedCost,
          reason,
          disposal_status: disposalStatus,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تسجيل محضر الهالك");
      }
      onSuccess(json?.message || "تم تسجيل البضاعة التالفة بنجاح");
      onClose();
    } catch (err: unknown) {
      setModalError((err as Error)?.message || "حدث خطأ أثناء تسجيل الهالك");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-waste-title"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0e261d]"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700/80">
          <h3
            id="record-waste-title"
            className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-slate-100"
          >
            <AlertTriangle className="size-5 text-red-600 dark:text-red-400" />
            <span>إثبات بضاعة تالفة أو هالكة</span>
          </h3>
          <button
            type="button"
            aria-label="إغلاق النافذة"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {warehouseError && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="size-4 shrink-0" />
              <span>{warehouseError}</span>
            </div>
          )}

          {modalError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Warehouse + Quick Barcode */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="waste-warehouse"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                المستودع *
              </label>
              <select
                id="waste-warehouse"
                required
                value={warehouseId}
                onChange={(e) => handleWarehouseChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
              >
                {warehouses.length === 0 ? (
                  <option value="">لا توجد مستودعات مسجلة</option>
                ) : (
                  warehouses.map((wh) => (
                    <option key={wh.id} value={String(wh.id)}>
                      {wh.code} | {wh.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="waste-barcode"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                مسح أو إدخال باركود
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={barcodeInputRef}
                    id="waste-barcode"
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleBarcodeLookup();
                      }
                    }}
                    placeholder="امسح الباركود واضغط Enter"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-2 pr-8 font-mono text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleBarcodeLookup}
                  disabled={!barcodeInput.trim() || !warehouseId || isSearching}
                  className="h-10 shrink-0 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
                >
                  بحث
                </button>
              </div>
            </div>
          </div>

          {/* Searchable Server-Backed Product Picker */}
          <div ref={productPickerRef} className="relative">
            <label
              htmlFor="waste-product-search"
              className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              الصنف المتضرر *
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                id="waste-product-search"
                type="text"
                autoComplete="off"
                value={searchQuery}
                onFocus={() => setIsProductListOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsProductListOpen(true);
                  if (selectedProduct && e.target.value !== selectedProduct.name) {
                    setSelectedProduct(null);
                  }
                }}
                placeholder="ابحث بالاسم أو الباركود أو رمز SKU..."
                className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-9 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
              />
              {isSearching ? (
                <Loader2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-slate-400" />
              ) : searchQuery ? (
                <button
                  type="button"
                  aria-label="مسح البحث"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedProduct(null);
                    setCostValue("0");
                    setIsProductListOpen(true);
                  }}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>

            {isProductListOpen && (
              <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#081b14]">
                {lookupError ? (
                  <div className="p-3 text-center text-xs font-medium text-red-600 dark:text-red-400">
                    {lookupError}
                  </div>
                ) : isSearching && products.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 p-4 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="size-4 animate-spin" />
                    <span>جاري البحث...</span>
                  </div>
                ) : products.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا توجد أصناف مطابقة للبحث
                  </div>
                ) : (
                  products.map((item) => {
                    const outOfStock = item.available_stock <= 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => applyProductSelection(item)}
                        className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-right text-xs transition-colors last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-[#133327]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {item.barcode || item.sku || "بدون باركود"}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                            outOfStock
                              ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                              : "bg-emerald-50 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          متاح: {formatArNumber(item.available_stock)} {item.unit}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {lookupError && !isProductListOpen && (
              <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">{lookupError}</p>
            )}

            {/* Selected Product Summary */}
            {selectedProduct && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2 text-[#0F4C3A] dark:text-emerald-300">
                  <Package className="size-4 shrink-0" />
                  <span className="font-bold">{selectedProduct.name}</span>
                </div>
                <span
                  className={`font-bold tabular-nums ${
                    selectedProduct.available_stock <= 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-[#0F4C3A] dark:text-emerald-300"
                  }`}
                >
                  الرصيد بالمستودع: {formatArNumber(selectedProduct.available_stock)} {selectedProduct.unit}
                </span>
              </div>
            )}
          </div>

          {/* Unit Selector (shown when multi-unit options exist) */}
          {selectedProduct && selectedProduct.units.length > 1 && (
            <div>
              <label
                htmlFor="waste-unit"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                الوحدة
              </label>
              <select
                id="waste-unit"
                value={selectedUnitKey}
                onChange={(e) => handleUnitChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
              >
                {selectedProduct.units.map((u) => {
                  const key = u.unit_id != null ? String(u.unit_id) : "base";
                  return (
                    <option key={key} value={key}>
                      {u.name} {u.is_base ? "(وحدة أساسية)" : `(× ${formatArNumber(u.factor)} ${selectedProduct.unit})`}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Qty, Cost, Reason */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="waste-qty"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                الكمية التالفة *
              </label>
              <input
                id="waste-qty"
                type="number"
                min="0.01"
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`h-10 w-full rounded-xl border bg-slate-50 px-3 text-xs tabular-nums text-slate-900 focus:outline-none dark:bg-[#133327] dark:text-slate-100 ${
                  exceedsStock
                    ? "border-red-500 focus:border-red-500"
                    : "border-slate-300 focus:border-[#0F4C3A] dark:border-slate-700"
                }`}
              />
              {conversionFactor !== 1 && safeQty > 0 && (
                <p className="mt-1 text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  يُخصم: {formatArNumber(baseQty)} {selectedProduct?.unit}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="waste-cost"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                تكلفة شراء الوحدة *
              </label>
              <input
                id="waste-cost"
                type="number"
                min="0"
                step="0.01"
                required
                value={costValue}
                onChange={(e) => setCostValue(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs tabular-nums text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
              />
              {missingPurchasePrice && (
                <p className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  لا توجد تكلفة شراء مسجلة؛ أدخلها يدوياً
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="waste-reason"
                className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                سبب الإتلاف *
              </label>
              <select
                id="waste-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as DamagedGoodsReason)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Disposal Mode */}
          <div>
            <span className="mb-1.5 block text-xs font-bold text-slate-800 dark:text-slate-200">
              طريقة التنفيذ
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { value: "disposed" as const, title: "إعدام فوري", desc: "خصم مباشر من المخزن" },
                { value: "written_off" as const, title: "شطب دفتري", desc: "خصم وتسوية خسارة" },
                { value: "pending" as const, title: "قيد المراجعة", desc: "بدون خصم حتى الاعتماد" },
              ].map((opt) => {
                const active = disposalStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDisposalStatus(opt.value)}
                    className={`rounded-xl border px-3 py-2 text-right transition-colors ${
                      active
                        ? "border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-300 dark:hover:bg-[#164233]"
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="mt-0.5 text-[10px] opacity-80">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {exceedsStock && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                الكمية تتجاوز الرصيد المتاح ({formatArNumber(selectedProduct?.available_stock ?? 0)}). قلّل الكمية أو اختر «قيد المراجعة».
              </span>
            </div>
          )}

          {/* Total Loss Preview */}
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs dark:border-red-900/60 dark:bg-red-950/30">
            <span className="font-medium text-red-800 dark:text-red-200">
              الخسارة المالية الإجمالية المقدرة:
            </span>
            <span className="text-sm font-black tabular-nums text-red-600 dark:text-red-300">
              {formatArNumber(totalLoss, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
            </span>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="waste-notes"
              className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              تفاصيل الواقعة أو الملاحظات
            </label>
            <textarea
              id="waste-notes"
              rows={2}
              maxLength={2000}
              placeholder="رقم التشغيلة، سبب الكسر، اسم الموظف المسؤول..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C3A] focus:outline-none dark:border-slate-700 dark:bg-[#133327] dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-11 rounded-xl px-4 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting || warehouses.length === 0 || !selectedProduct || exceedsStock}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F4C3A] px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0A3A2C] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              <span>
                {isSubmitting
                  ? "جاري التسجيل..."
                  : deductsNow
                  ? "تسجيل وخصم من المخزن"
                  : "حفظ قيد المراجعة"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer, X, Barcode, AlertTriangle } from "lucide-react";
import { BarcodeSvg } from "@/components/inventory/BarcodeSvg";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export type BarcodeLabelItem = {
  id: number;
  name: string;
  barcode?: string | null;
  price?: number | null;
  unit?: string | null;
};

type LabelLayout = "thermal_50x30" | "thermal_40x25" | "a4_grid_24";

function buildFallbackCode(id: number): string {
  return `INT${String(id).padStart(7, "0")}`;
}

export function BarcodeLabelModal({
  open,
  items,
  title = "طباعة ملصقات الباركود",
  onClose,
}: {
  open: boolean;
  items: BarcodeLabelItem[];
  title?: string;
  onClose: () => void;
}) {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [layout, setLayout] = useState<LabelLayout>("a4_grid_24");
  const [copiesMap, setCopiesMap] = useState<Record<number, number>>({});
  const [showPrice, setShowPrice] = useState(true);
  const [showUnit, setShowUnit] = useState(false);
  const [useFallbackForMissing, setUseFallbackForMissing] = useState(true);
  const [storeLabel, setStoreLabel] = useState("");

  useEffect(() => {
    if (!open) return;
    const initial: Record<number, number> = {};
    items.forEach((it) => {
      initial[it.id] = 1;
    });
    setCopiesMap(initial);
  }, [open, items]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const missingCount = useMemo(
    () => items.filter((it) => !it.barcode || !it.barcode.trim()).length,
    [items]
  );

  const expandedLabels = useMemo(() => {
    const out: Array<{ key: string; name: string; code: string; isFallback: boolean; price?: number | null; unit?: string | null }> = [];
    items.forEach((it) => {
      const hasBarcode = Boolean(it.barcode && it.barcode.trim());
      if (!hasBarcode && !useFallbackForMissing) return;
      const copies = Math.min(50, Math.max(0, Number(copiesMap[it.id] ?? 1)));
      const code = hasBarcode ? it.barcode!.trim() : buildFallbackCode(it.id);
      for (let i = 0; i < copies; i++) {
        out.push({
          key: `${it.id}-${i}`,
          name: it.name,
          code,
          isFallback: !hasBarcode,
          price: it.price,
          unit: it.unit,
        });
      }
    });
    return out;
  }, [items, copiesMap, useFallbackForMissing]);

  if (!open) return null;

  const setAllCopies = (val: number) => {
    const next: Record<number, number> = {};
    items.forEach((it) => {
      next[it.id] = val;
    });
    setCopiesMap(next);
  };

  const gridClass =
    layout === "a4_grid_24"
      ? "grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5"
      : layout === "thermal_50x30"
        ? "grid-cols-1 sm:grid-cols-2 print:grid-cols-1 gap-3"
        : "grid-cols-2 sm:grid-cols-3 print:grid-cols-1 gap-2";

  const cardSizeClass =
    layout === "thermal_50x30"
      ? "w-full max-w-[240px] mx-auto p-2.5 print:max-w-[50mm] print:min-h-[30mm] print:break-after-page"
      : layout === "thermal_40x25"
        ? "w-full max-w-[190px] mx-auto p-2 print:max-w-[40mm] print:min-h-[25mm] print:break-after-page"
        : "p-2.5 print:break-inside-avoid";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0e261d] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-700/80 dark:bg-[#133327] print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-[#0F4C3A] text-white dark:bg-emerald-600">
              <Barcode className="size-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">{title}</h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-300">
                {formatArNumber(items.length)} صنف محدد · {formatArNumber(expandedLabels.length)} ملصق جاهز للطباعة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={expandedLabels.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0b3a2c] disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Printer className="size-3.5" />
              <span>طباعة الملصقات</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex size-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-[#0e261d] dark:text-slate-300"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Controls (hidden on print) */}
        <div className="space-y-3 border-b border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-[#0e261d] print:hidden">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                مقاس الورق / الطابعة
              </label>
              <select
                value={layout}
                onChange={(e) => setLayout(e.target.value as LabelLayout)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-white"
              >
                <option value="a4_grid_24">ورق A4 — شبكة 3 أعمدة</option>
                <option value="thermal_50x30">ملصق حراري 50×30 مم</option>
                <option value="thermal_40x25">ملصق حراري 40×25 مم</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                اسم المتجر أعلى الملصق (اختياري)
              </label>
              <input
                type="text"
                value={storeLabel}
                onChange={(e) => setStoreLabel(e.target.value)}
                placeholder="مثال: متجر محيي"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#0F4C3A] dark:border-slate-700 dark:bg-[#133327] dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <button
                type="button"
                onClick={() => setAllCopies(1)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
              >
                نسخة لكل صنف
              </button>
              <button
                type="button"
                onClick={() => setAllCopies(3)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#133327] dark:text-slate-200"
              >
                3 نسخ للكل
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700 dark:text-slate-200">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="size-3.5 rounded accent-[#0F4C3A]"
              />
              <span>إظهار السعر</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showUnit}
                onChange={(e) => setShowUnit(e.target.checked)}
                className="size-3.5 rounded accent-[#0F4C3A]"
              />
              <span>إظهار الوحدة</span>
            </label>
            {missingCount > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={useFallbackForMissing}
                  onChange={(e) => setUseFallbackForMissing(e.target.checked)}
                  className="size-3.5 rounded accent-amber-600"
                />
                <AlertTriangle className="size-3.5" />
                <span>توليد كود داخلي للأصناف بدون باركود ({formatArNumber(missingCount)})</span>
              </label>
            )}
          </div>

          {/* Per-item copies list */}
          <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-700 dark:bg-[#133327]/50">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-[#0e261d]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-slate-800 dark:text-white">{it.name}</div>
                    <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
                      {it.barcode?.trim() ? it.barcode : `داخلي: ${buildFallbackCode(it.id)}`}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={copiesMap[it.id] ?? 1}
                    onChange={(e) =>
                      setCopiesMap((prev) => ({
                        ...prev,
                        [it.id]: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-12 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-center text-xs font-bold tabular-nums dark:border-slate-600 dark:bg-[#133327] dark:text-white"
                    aria-label={`عدد نسخ ${it.name}`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Preview / Print Area */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 dark:bg-[#081a14] print:overflow-visible print:bg-white print:p-2">
          {expandedLabels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs font-bold text-slate-500 dark:border-slate-700 dark:bg-[#0e261d] dark:text-slate-400">
              لا توجد ملصقات محددة للطباعة. تأكد من عدد النسخ أو تفعيل الكود الداخلي.
            </div>
          ) : (
            <div className={`grid ${gridClass}`}>
              {expandedLabels.map((lbl) => (
                <div
                  key={lbl.key}
                  className={`flex flex-col items-center justify-between rounded-xl border border-slate-300 bg-white text-center text-slate-900 ${cardSizeClass}`}
                >
                  {storeLabel.trim() && (
                    <div className="w-full truncate text-[9px] font-bold text-slate-500">
                      {storeLabel}
                    </div>
                  )}
                  <div className="w-full truncate text-[11px] font-black text-slate-900">
                    {lbl.name}
                  </div>
                  <div className="my-1 w-full">
                    <BarcodeSvg value={lbl.code} height={layout === "thermal_40x25" ? 30 : 38} showText />
                  </div>
                  <div className="flex w-full items-center justify-center gap-2 text-[11px] font-black text-slate-900">
                    {showPrice && lbl.price !== undefined && lbl.price !== null && (
                      <span className="tabular-nums">
                        {formatArNumber(Number(lbl.price))} {currencySymbol}
                      </span>
                    )}
                    {showUnit && lbl.unit && (
                      <span className="text-[10px] font-bold text-slate-500">/ {lbl.unit}</span>
                    )}
                  </div>
                  {lbl.isFallback && (
                    <div className="mt-0.5 text-[8px] font-bold text-amber-700 print:hidden">
                      كود داخلي مؤقت
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

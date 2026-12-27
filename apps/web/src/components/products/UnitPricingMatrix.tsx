"use client";

import { useMemo, useState } from "react";
import {
  Coins,
  Calculator,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Percent,
  CheckCircle2,
  Info,
} from "lucide-react";
import DecimalInput from "@/components/products/DecimalInput";
import { calcTax, formatArNumber, type VatMode } from "@/lib/store-currency";

export type PricingField =
  | "costPrice"
  | "salePriceRetail"
  | "salePriceSemiWholesale"
  | "salePriceWholesale"
  | "minSalePrice";

export interface PricingMatrixUnit {
  id: string;
  name: string;
  type: "base" | "large";
  factor: number;
  isDefaultSale: boolean;
  costPrice: number;
  salePriceRetail: number;
  salePriceSemiWholesale: number;
  salePriceWholesale: number;
  minSalePrice: number;
}

interface UnitPricingMatrixProps {
  units: PricingMatrixUnit[];
  symbol: string;
  vatRate: number;
  vatMode: VatMode;
  isTaxable: boolean;
  onIsTaxableChange: (value: boolean) => void;
  autoCalc: boolean;
  onAutoCalcChange: (value: boolean) => void;
  onChangeUnitPrices: (updater: (prev: PricingMatrixUnit[]) => PricingMatrixUnit[]) => void;
  errorMsg?: string;
}

const PRICE_FIELDS: PricingField[] = [
  "costPrice",
  "salePriceRetail",
  "salePriceSemiWholesale",
  "salePriceWholesale",
  "minSalePrice",
];

const COLUMN_META: Array<{
  field: PricingField;
  label: string;
  shortLabel: string;
  highlight?: "retail" | "min";
}> = [
  { field: "costPrice", label: "سعر الشراء / التكلفة", shortLabel: "التكلفة" },
  { field: "salePriceRetail", label: "سعر البيع قطاعي", shortLabel: "قطاعي", highlight: "retail" },
  { field: "salePriceSemiWholesale", label: "نصف جملة", shortLabel: "نصف جملة" },
  { field: "salePriceWholesale", label: "سعر الجملة", shortLabel: "جملة" },
  { field: "minSalePrice", label: "أقل سعر مسموح", shortLabel: "أقل سعر", highlight: "min" },
];

export function roundMoney(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val < 1) return Math.round(val * 10000) / 10000;
  return Math.round(val * 100) / 100;
}

function safeFactor(factor: number): number {
  const n = Number(factor);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export default function UnitPricingMatrix({
  units,
  symbol,
  vatRate,
  vatMode,
  isTaxable,
  onIsTaxableChange,
  autoCalc,
  onAutoCalcChange,
  onChangeUnitPrices,
}: UnitPricingMatrixProps) {
  const [lastSyncedNote, setLastSyncedNote] = useState<string>("");

  const baseUnit = useMemo(
    () => units.find((u) => u.type === "base") ?? units[0],
    [units],
  );
  const baseUnitName = baseUnit?.name?.trim() || "قطعة";
  const hasMultipleUnits = units.length > 1;

  const defaultSaleUnit = useMemo(
    () => units.find((u) => u.isDefaultSale) ?? baseUnit ?? units[0],
    [units, baseUnit],
  );

  const taxPreview = useMemo(() => {
    const retail = Number(defaultSaleUnit?.salePriceRetail) || 0;
    if (retail <= 0) return null;
    if (!isTaxable || vatRate <= 0) {
      return { net: retail, tax: 0, gross: retail };
    }
    return calcTax(retail, vatRate, vatMode);
  }, [defaultSaleUnit, isTaxable, vatRate, vatMode]);

  const handleFieldChange = (unitId: string, field: PricingField, rawValue: number) => {
    const nextVal = Number.isFinite(rawValue) && rawValue >= 0 ? rawValue : 0;
    setLastSyncedNote("");

    onChangeUnitPrices((prev) => {
      const source = prev.find((u) => u.id === unitId);
      if (!source) return prev;

      if (!autoCalc || prev.length <= 1) {
        return prev.map((u) => (u.id === unitId ? { ...u, [field]: nextVal } : u));
      }

      if (source.type === "base") {
        return prev.map((u) => {
          if (u.id === unitId) {
            return { ...u, [field]: nextVal };
          }
          if (u.type === "large") {
            const f = safeFactor(u.factor);
            return { ...u, [field]: nextVal > 0 ? roundMoney(nextVal * f) : 0 };
          }
          return u;
        });
      }

      const sourceFactor = safeFactor(source.factor);
      const derivedBase = nextVal > 0 ? roundMoney(nextVal / sourceFactor) : 0;

      return prev.map((u) => {
        if (u.id === unitId) {
          return { ...u, [field]: nextVal };
        }
        if (u.type === "base") {
          return { ...u, [field]: derivedBase };
        }
        const f = safeFactor(u.factor);
        return { ...u, [field]: derivedBase > 0 ? roundMoney(derivedBase * f) : 0 };
      });
    });
  };

  const syncUnitFromBase = (targetUnitId: string) => {
    onChangeUnitPrices((prev) => {
      const base = prev.find((u) => u.type === "base") ?? prev[0];
      if (!base) return prev;
      return prev.map((u) => {
        if (u.id !== targetUnitId || u.type === "base") return u;
        const f = safeFactor(u.factor);
        const patch: Partial<PricingMatrixUnit> = {};
        for (const field of PRICE_FIELDS) {
          patch[field] = base[field] > 0 ? roundMoney(base[field] * f) : 0;
        }
        return { ...u, ...patch };
      });
    });
    const target = units.find((u) => u.id === targetUnitId);
    if (target) {
      setLastSyncedNote(`تم حساب أسعار "${target.name || "الوحدة"}" تلقائياً من "${baseUnitName}"`);
    }
  };

  const syncBaseFromUnit = (sourceUnitId: string) => {
    const source = units.find((u) => u.id === sourceUnitId);
    if (!source || source.type === "base") return;
    const f = safeFactor(source.factor);

    onChangeUnitPrices((prev) => {
      const src = prev.find((u) => u.id === sourceUnitId);
      if (!src) return prev;
      return prev.map((u) => {
        if (u.type !== "base") return u;
        const patch: Partial<PricingMatrixUnit> = {};
        for (const field of PRICE_FIELDS) {
          if (src[field] > 0) {
            patch[field] = roundMoney(src[field] / f);
          }
        }
        return { ...u, ...patch };
      });
    });
    setLastSyncedNote(`تم حساب أسعار "${baseUnitName}" بالقسمة على معامل ${source.name || "الوحدة"} (${formatArNumber(f)})`);
  };

  const syncAllFromBase = () => {
    onChangeUnitPrices((prev) => {
      const base = prev.find((u) => u.type === "base") ?? prev[0];
      if (!base) return prev;
      return prev.map((u) => {
        if (u.id === base.id || u.type === "base") return u;
        const f = safeFactor(u.factor);
        const patch: Partial<PricingMatrixUnit> = {};
        for (const field of PRICE_FIELDS) {
          patch[field] = base[field] > 0 ? roundMoney(base[field] * f) : 0;
        }
        return { ...u, ...patch };
      });
    });
    setLastSyncedNote(`تمت مزامنة أسعار جميع الوحدات الكبرى من "${baseUnitName}"`);
  };

  const renderFieldHint = (unit: PricingMatrixUnit, field: PricingField) => {
    if (!baseUnit || unit.type === "base") return null;
    const f = safeFactor(unit.factor);
    const val = unit[field];
    const baseVal = baseUnit[field];

    if (val <= 0) {
      if (baseVal > 0) {
        return (
          <span className="mt-1 block text-[10px] text-slate-500 dark:text-slate-400 tabular-nums" dir="ltr">
            ≈ {formatArNumber(roundMoney(baseVal * f), { maximumFractionDigits: 2 })} {symbol}
          </span>
        );
      }
      return null;
    }

    const perBase = roundMoney(val / f);
    const expected = baseVal > 0 ? baseVal * f : 0;
    const diff = expected > 0 ? val - expected : 0;
    const pctDiff = expected > 0 ? (Math.abs(diff) / expected) * 100 : 0;

    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] leading-tight">
        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
          = <span dir="ltr">{formatArNumber(perBase, { maximumFractionDigits: 4 })}</span> / {baseUnitName}
        </span>
        {pctDiff >= 0.5 && diff < 0 && (
          <span className="rounded bg-emerald-50 px-1 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 tabular-nums">
            خصم {formatArNumber(pctDiff, { maximumFractionDigits: 1 })}%
          </span>
        )}
        {pctDiff >= 0.5 && diff > 0 && (
          <span className="rounded bg-amber-50 px-1 py-0.5 font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 tabular-nums">
            +{formatArNumber(pctDiff, { maximumFractionDigits: 1 })}%
          </span>
        )}
      </div>
    );
  };

  const renderMarginCell = (unit: PricingMatrixUnit) => {
    const cost = Number(unit.costPrice) || 0;
    const retail = Number(unit.salePriceRetail) || 0;
    const margin = retail - cost;
    const marginPercent = cost > 0 ? (margin / cost) * 100 : 0;

    if (retail <= 0 && cost <= 0) {
      return (
        <div className="text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums">
          —
        </div>
      );
    }

    if (retail <= 0 && cost > 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          حدد سعر البيع
        </span>
      );
    }

    const isLoss = margin < -0.001;
    const isZero = Math.abs(margin) <= 0.001;

    return (
      <div className="space-y-0.5">
        <div
          dir="ltr"
          className={`inline-flex items-center gap-1 text-xs font-black tabular-nums ${
            isLoss
              ? "text-red-600 dark:text-red-400"
              : isZero
                ? "text-slate-600 dark:text-slate-300"
                : "text-[#0F4C3A] dark:text-[#22C55E]"
          }`}
        >
          <span>
            {margin > 0.001 ? "+" : margin < -0.001 ? "-" : ""}
            {formatArNumber(Math.abs(margin), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] font-bold opacity-80">{symbol}</span>
        </div>
        {cost > 0 && (
          <div
            dir="ltr"
            className={`text-[11px] font-bold tabular-nums ${
              isLoss
                ? "text-red-600/90 dark:text-red-400/90"
                : isZero
                  ? "text-slate-500 dark:text-slate-400"
                  : "text-emerald-700 dark:text-emerald-300"
            }`}
          >
            ({marginPercent > 0 ? "+" : ""}
            {formatArNumber(marginPercent, { maximumFractionDigits: 1 })}%)
          </div>
        )}
      </div>
    );
  };

  const getRowWarnings = (unit: PricingMatrixUnit): string[] => {
    const warnings: string[] = [];
    const cost = Number(unit.costPrice) || 0;
    const retail = Number(unit.salePriceRetail) || 0;
    const min = Number(unit.minSalePrice) || 0;

    if (retail > 0 && cost > retail) {
      warnings.push("سعر البيع القطاعي أقل من التكلفة");
    }
    if (min > 0 && retail > 0 && min > retail) {
      warnings.push("أقل سعر مسموح أعلى من سعر البيع القطاعي");
    } else if (min > 0 && cost > 0 && min < cost) {
      warnings.push("أقل سعر مسموح أقل من التكلفة");
    }
    return warnings;
  };

  return (
    <div className="space-y-5">
      {/* Pricing Matrix Card */}
      <div className="rounded-2xl border border-border bg-white p-5 sm:p-6 shadow-sm space-y-5 dark:border-emerald-900/40 dark:bg-[#0e261d]">
        {/* Header & Auto-Calc Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-border dark:border-emerald-900/40">
          <div>
            <h3 className="text-sm font-black text-foreground flex items-center gap-2 dark:text-white">
              <Coins className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" />
              <span>مصفوفة التسعير وهوامش الربح لكل وحدة</span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#133327] dark:text-[#22C55E]">
                {symbol}
              </span>
            </h3>
            <p className="text-xs text-text-muted mt-1 dark:text-slate-300">
              تقبل الكسور العشرية والأرقام العربية/الإنجليزية (مثال:{" "}
              <span dir="ltr" className="font-mono font-bold tabular-nums">12.75</span>)
            </p>
          </div>

          {hasMultipleUnits && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-50 dark:border-emerald-800 dark:bg-[#133327] dark:text-emerald-200">
                <input
                  type="checkbox"
                  checked={autoCalc}
                  onChange={(e) => onAutoCalcChange(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <Calculator className="h-3.5 w-3.5 shrink-0" />
                <span>حساب تلقائي بين الوحدات</span>
              </label>

              <button
                type="button"
                onClick={syncAllFromBase}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-slate-50 px-3 py-2 text-xs font-bold text-foreground transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]"
                title={`ضرب أسعار ${baseUnitName} في معامل كل وحدة كبرى`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>مزامنة الكل من ({baseUnitName})</span>
              </button>
            </div>
          )}
        </div>

        {/* Helper Status Banner */}
        {hasMultipleUnits && (
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-[11px] font-medium text-slate-700 dark:border-emerald-900/40 dark:bg-[#081b14]/70 dark:text-slate-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C3A] dark:text-[#22C55E]" />
            <span>
              {autoCalc
                ? `الحساب التلقائي مفعّل: تعديل سعر "${baseUnitName}" يحدّث الوحدات الكبرى بالضرب في المعامل، وتعديل سعر الوحدة الكبرى يحدّث "${baseUnitName}" بالقسمة. عطّل الخيار لعمل خصم خاص للكرتونة.`
                : "الحساب التلقائي متوقف: يمكنك تسعير كل وحدة بحرية (مثل خصم الكرتونة)، واستخدام أزرار الحساب السريع لكل وحدة عند الحاجة."}
            </span>
          </div>
        )}

        {lastSyncedNote && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{lastSyncedNote}</span>
          </div>
        )}

        {/* Desktop Table View */}
        <div className="hidden lg:block overflow-x-auto rounded-xl border border-border dark:border-emerald-900/40">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-text-muted font-bold border-b border-border dark:bg-[#081b14] dark:text-slate-300 dark:border-emerald-900/40">
              <tr>
                <th className="py-3 px-3 min-w-[175px] sticky right-0 z-10 bg-slate-50 dark:bg-[#081b14]">
                  الوحدة
                </th>
                {COLUMN_META.map((col) => (
                  <th key={col.field} className="py-3 px-2.5 min-w-[126px]">
                    <span className={col.highlight === "retail" ? "text-[#0F4C3A] dark:text-[#22C55E]" : col.highlight === "min" ? "text-red-600 dark:text-red-400" : ""}>
                      {col.label}
                    </span>
                    <span className="mr-1 text-[10px] font-medium opacity-70">({symbol})</span>
                  </th>
                ))}
                <th className="py-3 px-3 min-w-[115px]">هامش الربح (قطاعي)</th>
                {hasMultipleUnits && <th className="py-3 px-3 min-w-[128px] text-center">حساب سريع</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium dark:divide-emerald-900/40">
              {units.map((unit) => {
                const warnings = getRowWarnings(unit);
                const f = safeFactor(unit.factor);
                return (
                  <tr
                    key={unit.id}
                    className={`align-top transition-colors ${
                      unit.isDefaultSale
                        ? "bg-emerald-50/25 hover:bg-emerald-50/45 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35"
                        : "hover:bg-slate-50/80 dark:hover:bg-[#133327]/40"
                    }`}
                  >
                    <td className="py-3 px-3 sticky right-0 z-10 bg-white/95 backdrop-blur-sm dark:bg-[#0e261d]/95">
                      <div className="font-black text-foreground dark:text-white">
                        {unit.name || "وحدة"}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {unit.type === "base" ? (
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#0F4C3A] border border-[#BBF7D0] dark:bg-[#133327] dark:text-[#22C55E] dark:border-emerald-800">
                            أساسية
                          </span>
                        ) : (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 tabular-nums">
                            = {formatArNumber(f)} {baseUnitName}
                          </span>
                        )}
                        {unit.isDefaultSale && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                            افتراضي للبيع
                          </span>
                        )}
                      </div>
                      {warnings.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {warnings.map((w) => (
                            <div
                              key={w}
                              className="flex items-start gap-1 rounded-md bg-red-50 px-1.5 py-1 text-[10px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300"
                            >
                              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                              <span>{w}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    {COLUMN_META.map((col) => (
                      <td key={col.field} className="py-3 px-2.5">
                        <DecimalInput
                          value={unit[col.field]}
                          onChange={(val) => handleFieldChange(unit.id, col.field, val)}
                          min={0}
                          placeholder="0.00"
                          aria-label={`${col.label} - ${unit.name || "وحدة"}`}
                          className={`h-9 w-full min-w-[104px] rounded-lg border px-2.5 text-left text-xs font-bold tabular-nums outline-none transition-colors focus:ring-2 ${
                            col.highlight === "retail"
                              ? "border-[#0F4C3A]/40 bg-emerald-50/40 text-[#0F4C3A] focus:border-[#0F4C3A] focus:ring-[#0F4C3A]/15 dark:border-[#22C55E]/40 dark:bg-[#133327] dark:text-[#22C55E]"
                              : col.highlight === "min"
                                ? "border-border bg-slate-50 text-red-600 focus:border-red-400 focus:ring-red-500/15 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-red-300"
                                : "border-border bg-slate-50 text-foreground focus:border-primary focus:ring-primary/15 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100"
                          }`}
                        />
                        {renderFieldHint(unit, col.field)}
                      </td>
                    ))}

                    <td className="py-3 px-3">{renderMarginCell(unit)}</td>

                    {hasMultipleUnits && (
                      <td className="py-3 px-2.5 text-center">
                        {unit.type === "base" ? (
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                            مرجع التحويل
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              onClick={() => syncUnitFromBase(unit.id)}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-[#0F4C3A] hover:bg-emerald-100 transition-colors dark:border-emerald-800 dark:bg-[#133327] dark:text-emerald-200"
                              title={`ضرب أسعار ${baseUnitName} في ${formatArNumber(f)}`}
                            >
                              <ArrowUpRight className="h-3 w-3 shrink-0" />
                              <span>من الأساسية ×{formatArNumber(f)}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => syncBaseFromUnit(unit.id)}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 transition-colors dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-200"
                              title={`قسمة أسعار ${unit.name} على ${formatArNumber(f)} لتحديث ${baseUnitName}`}
                            >
                              <ArrowDownLeft className="h-3 w-3 shrink-0" />
                              <span>إلى الأساسية ÷{formatArNumber(f)}</span>
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile / Tablet Stacked Cards */}
        <div className="space-y-4 lg:hidden">
          {units.map((unit) => {
            const warnings = getRowWarnings(unit);
            const f = safeFactor(unit.factor);
            return (
              <div
                key={`mobile-${unit.id}`}
                className="rounded-xl border border-border bg-slate-50/40 p-4 space-y-3 dark:border-emerald-900/40 dark:bg-[#081b14]/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border dark:border-emerald-900/40">
                  <div>
                    <div className="font-black text-sm text-foreground dark:text-white">
                      {unit.name || "وحدة"}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {unit.type === "base" ? (
                        <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#0F4C3A] border border-[#BBF7D0] dark:bg-[#133327] dark:text-[#22C55E] dark:border-emerald-800">
                          أساسية
                        </span>
                      ) : (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 tabular-nums">
                          1 {unit.name} = {formatArNumber(f)} {baseUnitName}
                        </span>
                      )}
                      {unit.isDefaultSale && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                          افتراضي للبيع
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-[10px] font-bold text-text-muted dark:text-slate-400">
                      هامش الربح (قطاعي)
                    </div>
                    {renderMarginCell(unit)}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {COLUMN_META.map((col) => (
                    <div key={col.field}>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {col.shortLabel} ({symbol})
                      </label>
                      <DecimalInput
                        value={unit[col.field]}
                        onChange={(val) => handleFieldChange(unit.id, col.field, val)}
                        min={0}
                        placeholder="0.00"
                        aria-label={`${col.label} - ${unit.name || "وحدة"}`}
                        className={`h-10 w-full rounded-lg border px-2.5 text-left text-xs font-bold tabular-nums outline-none focus:ring-2 ${
                          col.highlight === "retail"
                            ? "border-[#0F4C3A]/40 bg-emerald-50/40 text-[#0F4C3A] focus:border-[#0F4C3A] dark:border-[#22C55E]/40 dark:bg-[#133327] dark:text-[#22C55E]"
                            : col.highlight === "min"
                              ? "border-border bg-white text-red-600 focus:border-red-400 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-red-300"
                              : "border-border bg-white text-foreground focus:border-primary dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100"
                        }`}
                      />
                      {renderFieldHint(unit, col.field)}
                    </div>
                  ))}
                </div>

                {warnings.length > 0 && (
                  <div className="space-y-1">
                    {warnings.map((w) => (
                      <div
                        key={w}
                        className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {hasMultipleUnits && unit.type !== "base" && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-border dark:border-emerald-900/40">
                    <button
                      type="button"
                      onClick={() => syncUnitFromBase(unit.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] font-bold text-[#0F4C3A] dark:border-emerald-800 dark:bg-[#133327] dark:text-emerald-200"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>من الأساسية ×{formatArNumber(f)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => syncBaseFromUnit(unit.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-200"
                    >
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                      <span>إلى الأساسية ÷{formatArNumber(f)}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tax Settings Card */}
      <div className="rounded-2xl border border-border bg-white p-5 sm:p-6 shadow-sm space-y-4 dark:border-emerald-900/40 dark:bg-[#0e261d]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border dark:border-emerald-900/40">
          <div>
            <h3 className="text-sm font-black text-foreground flex items-center gap-2 dark:text-white">
              <Percent className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" />
              <span>إعدادات ضريبة القيمة المضافة</span>
            </h3>
            <p className="text-xs text-text-muted mt-0.5 dark:text-slate-300">
              إعداد المتجر الحالي:{" "}
              <span className="font-bold text-foreground dark:text-white tabular-nums">
                {formatArNumber(vatRate)}% ({vatMode === "inclusive" ? "شامل الضريبة" : "يُضاف فوق السعر"})
              </span>
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-slate-50 px-4 py-2.5 text-xs font-bold text-foreground transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100">
            <input
              type="checkbox"
              checked={isTaxable}
              onChange={(e) => onIsTaxableChange(e.target.checked)}
              className="h-4 w-4 rounded accent-[#0F4C3A]"
            />
            <span>هذا الصنف خاضع للضريبة</span>
          </label>
        </div>

        {taxPreview ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-slate-50/70 p-3 dark:border-emerald-900/40 dark:bg-[#081b14]/60">
              <div className="text-[11px] font-bold text-text-muted dark:text-slate-400">
                السعر قبل الضريبة ({defaultSaleUnit?.name || baseUnitName})
              </div>
              <div dir="ltr" className="mt-1 text-sm font-black text-foreground tabular-nums dark:text-white text-right">
                {formatArNumber(taxPreview.net, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-slate-50/70 p-3 dark:border-emerald-900/40 dark:bg-[#081b14]/60">
              <div className="text-[11px] font-bold text-text-muted dark:text-slate-400">
                قيمة الضريبة ({isTaxable ? `${formatArNumber(vatRate)}%` : "معفى"})
              </div>
              <div dir="ltr" className="mt-1 text-sm font-black text-amber-700 tabular-nums dark:text-amber-300 text-right">
                {formatArNumber(taxPreview.tax, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800 dark:bg-[#133327]">
              <div className="text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-200">
                السعر النهائي للعميل
              </div>
              <div dir="ltr" className="mt-1 text-sm font-black text-[#0F4C3A] tabular-nums dark:text-[#22C55E] text-right">
                {formatArNumber(taxPreview.gross, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-text-muted dark:text-slate-400">
            أدخل سعر البيع القطاعي للوحدة الافتراضية ({defaultSaleUnit?.name || baseUnitName}) لعرض معاينة الضريبة تلقائياً.
          </p>
        )}
      </div>
    </div>
  );
}

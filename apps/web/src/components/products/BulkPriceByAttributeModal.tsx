"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Coins,
  Loader2,
  Package,
  Tags,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export interface ProductFamilyAttributeValueRef {
  attribute_id: number;
  attribute_name?: string;
  attribute_code?: string;
  attribute_value_id: number;
  value: string;
  color_hex?: string | null;
}

export interface ProductFamilyAxisValue {
  id: number;
  attribute_id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
}

export interface ProductFamilyAxis {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values: ProductFamilyAxisValue[];
}

export interface ProductFamilyUnitSummary {
  id?: number | null;
  product_id?: number;
  name: string;
  unit_type: "base" | "large" | string;
  factor: number;
  barcode?: string | null;
  purchase_price?: number;
  selling_price?: number;
  half_wholesale_price?: number | null;
  wholesale_price?: number | null;
  min_price?: number | null;
  available_stock?: number;
}

export interface ProductFamilyMemberSummary {
  id: number;
  name: string;
  sku?: string;
  barcode?: string | null;
  selling_price?: number;
  purchase_price?: number;
  stock_quantity?: number;
  is_active?: boolean;
  attribute_values?: ProductFamilyAttributeValueRef[];
  units?: ProductFamilyUnitSummary[];
}

export interface ProductFamilySummary {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string;
  brand_id?: number | null;
  brand?: {
    id: number;
    name: string;
    name_en?: string | null;
    logo_url?: string | null;
  } | null;
  category_id?: number | null;
  category?: {
    id: number;
    name: string;
  } | null;
  primary_image_url?: string | null;
  axes?: ProductFamilyAxis[];
  members_count: number;
  active_members_count?: number;
  total_stock_quantity: number;
  price_min?: number | null;
  price_max?: number | null;
  members?: ProductFamilyMemberSummary[];
}

interface BulkPriceByAttributeModalProps {
  open: boolean;
  family: ProductFamilySummary;
  onClose: () => void;
  onUpdated: () => void;
}

interface BasePriceInputs {
  selling_price: string;
  purchase_price: string;
  half_wholesale_price: string;
  wholesale_price: string;
  min_price: string;
}

interface LargePriceInputs {
  selling_price: string;
  purchase_price: string;
  factor: string;
}

const EMPTY_BASE: BasePriceInputs = {
  selling_price: "",
  purchase_price: "",
  half_wholesale_price: "",
  wholesale_price: "",
  min_price: "",
};

const EMPTY_LARGE: LargePriceInputs = {
  selling_price: "",
  purchase_price: "",
  factor: "",
};

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  return num;
}

export default function BulkPriceByAttributeModal({
  open,
  family,
  onClose,
  onUpdated,
}: BulkPriceByAttributeModalProps) {
  const { symbol } = useStoreCurrency();
  const axes = useMemo(() => family.axes ?? [], [family.axes]);
  const members = useMemo(() => family.members ?? [], [family.members]);

  const [selectedValueId, setSelectedValueId] = useState<number | null>(null);
  const [baseInputs, setBaseInputs] = useState<BasePriceInputs>(EMPTY_BASE);
  const [largeInputs, setLargeInputs] = useState<LargePriceInputs>(EMPTY_LARGE);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrorMsg("");
    setSuccessMsg("");
    setBaseInputs(EMPTY_BASE);
    setLargeInputs(EMPTY_LARGE);

    // Prefer second axis (usually Size like "50جم") if it has values, else first axis.
    const preferredAxis =
      axes.length > 1 && axes[1].values.length > 0
        ? axes[1]
        : axes.find((a) => a.values.length > 0);
    setSelectedValueId(preferredAxis?.values[0]?.id ?? null);
  }, [open, family.id, axes]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isSubmitting, onClose]);

  const selectedMeta = useMemo(() => {
    if (selectedValueId === null) return null;
    for (const axis of axes) {
      const val = axis.values.find((v) => v.id === selectedValueId);
      if (val) {
        return { axisName: axis.name, valueLabel: val.value };
      }
    }
    return null;
  }, [axes, selectedValueId]);

  const affectedSkus = useMemo(() => {
    if (selectedValueId === null) return [];
    return members.filter((m) =>
      (m.attribute_values ?? []).some(
        (av) => Number(av.attribute_value_id) === Number(selectedValueId),
      ),
    );
  }, [members, selectedValueId]);

  const hasLargeUnitInAffected = useMemo(
    () =>
      affectedSkus.some((sku) =>
        (sku.units ?? []).some((u) => u.unit_type === "large"),
      ),
    [affectedSkus],
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!selectedValueId) {
      setErrorMsg("يرجى اختيار قيمة خاصية (مثل الحجم) أولاً.");
      return;
    }

    const baseRule: Record<string, string | number> = {
      unit_type_or_name: "base",
    };
    const baseFields: Array<keyof BasePriceInputs> = [
      "selling_price",
      "purchase_price",
      "half_wholesale_price",
      "wholesale_price",
      "min_price",
    ];
    let hasBaseChange = false;
    for (const field of baseFields) {
      const parsed = parseOptionalNumber(baseInputs[field]);
      if (parsed !== undefined) {
        if (parsed < 0) {
          setErrorMsg("يجب أن تكون أسعار الوحدة الأساسية صفرًا أو رقمًا موجبًا.");
          return;
        }
        baseRule[field] = parsed;
        hasBaseChange = true;
      }
    }

    const largeRule: Record<string, string | number> = {
      unit_type_or_name: "large",
    };
    let hasLargeChange = false;
    const largeSell = parseOptionalNumber(largeInputs.selling_price);
    const largeBuy = parseOptionalNumber(largeInputs.purchase_price);
    const largeFactor = parseOptionalNumber(largeInputs.factor);

    if (largeSell !== undefined) {
      if (largeSell < 0) {
        setErrorMsg("سعر بيع الكرتونة يجب أن يكون رقمًا موجبًا.");
        return;
      }
      largeRule.selling_price = largeSell;
      hasLargeChange = true;
    }
    if (largeBuy !== undefined) {
      if (largeBuy < 0) {
        setErrorMsg("سعر شراء الكرتونة يجب أن يكون رقمًا موجبًا.");
        return;
      }
      largeRule.purchase_price = largeBuy;
      hasLargeChange = true;
    }
    if (largeFactor !== undefined) {
      if (largeFactor < 0.0001) {
        setErrorMsg("معامل تحويل الكرتونة يجب أن يكون أكبر من صفر.");
        return;
      }
      largeRule.factor = largeFactor;
      hasLargeChange = true;
    }

    const rules: Array<Record<string, string | number>> = [];
    if (hasBaseChange) rules.push(baseRule);
    if (hasLargeChange) rules.push(largeRule);

    if (rules.length === 0) {
      setErrorMsg("أدخل سعرًا واحدًا على الأقل للوحدة الأساسية أو الكرتونة قبل التطبيق.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/product-families/${family.id}/bulk-price`, {
        method: "POST",
        body: JSON.stringify({
          attribute_value_id: selectedValueId,
          rules,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        const validation =
          json?.errors && typeof json.errors === "object"
            ? Object.values(json.errors as Record<string, string[]>).flat().join(" — ")
            : "";
        throw new Error(validation || json?.message || "تعذر تطبيق تعديل الأسعار الجماعي.");
      }

      const updatedProductsCount = Number(json?.data?.updated_products_count ?? affectedSkus.length);
      const updatedUnitsCount = Number(json?.data?.updated_units_count ?? 0);
      setSuccessMsg(
        `تم تحديث ${formatArNumber(updatedProductsCount)} صنف (${formatArNumber(updatedUnitsCount)} وحدة) بنجاح.`,
      );
      onUpdated();
      setTimeout(() => {
        onClose();
      }, 450);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تحديث الأسعار.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-price-modal-title"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-emerald-900/50 dark:bg-[#0e261d] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-emerald-900/40">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="bulk-price-modal-title"
                className="text-base font-bold text-ink dark:text-slate-100"
              >
                تعديل أسعار جماعي بالخاصية — {family.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                اختر قيمة (مثل الحجم) لتحديث أسعار جميع الأصناف المطابقة في عملية واحدة دون المساس بباقي الخيارات.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="إغلاق النافذة"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:text-slate-300 dark:hover:bg-[#133327] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Attribute Value Picker */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-slate-100">
                <Tags className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                اختر المحور والقيمة المستهدفة
              </span>
              {selectedMeta && (
                <span className="rounded-lg bg-[#0F4C3A]/10 px-2.5 py-1 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
                  {selectedMeta.axisName} = {selectedMeta.valueLabel}
                </span>
              )}
            </div>

            {axes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-600 dark:border-emerald-900/50 dark:bg-[#133327]/60 dark:text-slate-300">
                لا توجد محاور خصائص مسجلة لهذه العائلة بعد.
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-emerald-900/40 dark:bg-[#081b14]/60">
                {axes.map((axis) => (
                  <div key={axis.id} className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {axis.name}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {axis.values.map((val) => {
                        const isSelected = selectedValueId === val.id;
                        return (
                          <button
                            key={val.id}
                            type="button"
                            onClick={() => setSelectedValueId(val.id)}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                              isSelected
                                ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                                : "border-slate-200 bg-white text-slate-700 hover:border-[#0F4C3A]/50 hover:text-[#0F4C3A] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200 dark:hover:border-[#22C55E]"
                            }`}
                          >
                            {val.color_hex && (
                              <span
                                className="h-3 w-3 rounded-full border border-black/15"
                                style={{ backgroundColor: val.color_hex }}
                              />
                            )}
                            <span>{val.value}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Affected SKUs Preview */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-emerald-900/40 dark:bg-[#133327]/50">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-slate-100">
                <Package className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                الأصناف التي سيتأثر سعرها
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/20 dark:text-[#22C55E]">
                {formatArNumber(affectedSkus.length)} أصناف
              </span>
            </div>

            {affectedSkus.length === 0 ? (
              <p className="py-2 text-xs text-slate-500 dark:text-slate-300">
                لا توجد أصناف مطابقة للقيمة المختارة.
              </p>
            ) : (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-900/40">
                {affectedSkus.map((sku) => {
                  const baseUnit = sku.units?.find((u) => u.unit_type === "base") ?? sku.units?.[0];
                  const largeUnit = sku.units?.find((u) => u.unit_type === "large");
                  return (
                    <div
                      key={sku.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-ink dark:text-slate-100">{sku.name}</span>
                        {sku.sku && (
                          <span className="ms-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-[#081b14] dark:text-slate-300">
                            {sku.sku}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                        <span>
                          {baseUnit?.name || "أساسي"}:{" "}
                          <strong className="text-ink dark:text-white">
                            {formatArNumber(baseUnit?.selling_price ?? sku.selling_price ?? 0, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            {symbol}
                          </strong>
                        </span>
                        {largeUnit && (
                          <span>
                            {largeUnit.name} ({formatArNumber(largeUnit.factor)}):{" "}
                            <strong className="text-[#0F4C3A] dark:text-[#22C55E]">
                              {formatArNumber(largeUnit.selling_price ?? 0, {
                                maximumFractionDigits: 2,
                              })}{" "}
                              {symbol}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pricing Inputs */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Base unit rule */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-emerald-900/40 dark:bg-[#081b14]/50">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-emerald-900/40">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-slate-100">
                  <Package className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                  الوحدة الأساسية (base)
                </h4>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  اترك الخانة فارغة للإبقاء على السعر الحالي
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    سعر البيع ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={baseInputs.selling_price}
                    onChange={(e) =>
                      setBaseInputs((prev) => ({ ...prev, selling_price: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    سعر الشراء ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={baseInputs.purchase_price}
                    onChange={(e) =>
                      setBaseInputs((prev) => ({ ...prev, purchase_price: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    نص جملة ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={baseInputs.half_wholesale_price}
                    onChange={(e) =>
                      setBaseInputs((prev) => ({
                        ...prev,
                        half_wholesale_price: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    جملة ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={baseInputs.wholesale_price}
                    onChange={(e) =>
                      setBaseInputs((prev) => ({
                        ...prev,
                        wholesale_price: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    أقل سعر مسموح للبيع ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={baseInputs.min_price}
                    onChange={(e) =>
                      setBaseInputs((prev) => ({ ...prev, min_price: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-red-600 outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-red-300"
                  />
                </div>
              </div>
            </div>

            {/* Large carton unit rule */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-emerald-900/40 dark:bg-[#081b14]/50">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-emerald-900/40">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink dark:text-slate-100">
                  <Boxes className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                  الوحدة الكبرى / الكرتونة (large)
                </h4>
                {!hasLargeUnitInAffected && affectedSkus.length > 0 && (
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    لا توجد كرتونة مرتبطة ببعض الأصناف
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    سعر بيع الكرتونة ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={largeInputs.selling_price}
                    onChange={(e) =>
                      setLargeInputs((prev) => ({
                        ...prev,
                        selling_price: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    سعر شراء الكرتونة ({symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="بدون تغيير"
                    value={largeInputs.purchase_price}
                    onChange={(e) =>
                      setLargeInputs((prev) => ({
                        ...prev,
                        purchase_price: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    معامل التحويل (عدد القطع في الكرتونة)
                  </label>
                  <input
                    type="number"
                    min="0.0001"
                    step="any"
                    placeholder="بدون تغيير (مثال: 24)"
                    value={largeInputs.factor}
                    onChange={(e) =>
                      setLargeInputs((prev) => ({ ...prev, factor: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-emerald-900/40">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-60 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedValueId || affectedSkus.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-6 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {isSubmitting
                  ? "جاري تحديث الأسعار..."
                  : `تطبيق على ${formatArNumber(affectedSkus.length)} أصناف`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Layers,
  Package,
  Plus,
  ShoppingCart,
  Tag,
  X,
} from "lucide-react";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber } from "@/lib/store-currency";

export interface PosProductImage {
  id?: number;
  product_unit_id?: number | null;
  url: string;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  is_primary?: boolean;
}

export interface PosProductBarcode {
  id?: number | null;
  product_unit_id?: number | null;
  barcode: string;
  type?: string;
  is_primary?: boolean;
}

export interface PosProductUnit {
  id?: number | null;
  product_id?: number;
  name: string;
  unit_type?: string;
  parent_unit_name?: string | null;
  factor: number;
  barcode?: string | null;
  barcodes?: PosProductBarcode[];
  is_default_sale?: boolean;
  selling_price: number;
  price?: number;
  wholesale_price?: number | null;
  half_wholesale_price?: number | null;
  min_price?: number | null;
  image?: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: PosProductImage[];
  available_stock?: number;
  stock_in_unit?: number;
}

export interface PosBrand {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string | null;
  logo_url?: string | null;
  products_count?: number;
  families_count?: number;
}

export interface PosFamilyAxisValue {
  id: number;
  attribute_id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
}

export interface PosFamilyAxis {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values: PosFamilyAxisValue[];
}

export interface PosFamilyAttributeAssignment {
  attribute_id: number;
  attribute_name: string;
  attribute_code: string;
  attribute_value_id: number;
  value: string;
  color_hex?: string | null;
}

export interface PosProductFamilyMember {
  id: number;
  product_family_id?: number | null;
  variant_signature?: string | null;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  brand_id?: number | null;
  brand?: string | { id?: number; name?: string; logo_url?: string | null } | null;
  category_id?: number | null;
  category?: string | { name?: string } | null;
  unit?: string | null;
  price?: number;
  selling_price?: number;
  sale_price: number;
  purchase_price?: number;
  wholesale_price?: number | null;
  half_wholesale_price?: number | null;
  min_price?: number | null;
  stock_quantity?: number;
  is_active?: boolean;
  is_scale_item?: boolean;
  image?: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: PosProductImage[];
  attribute_values?: PosFamilyAttributeAssignment[];
  units?: PosProductUnit[];
  barcodes?: PosProductBarcode[];
}

export interface PosProductFamily {
  id: number;
  tenant_id?: number;
  name: string;
  name_en?: string | null;
  slug?: string;
  description?: string | null;
  category_id?: number | null;
  category?: { id: number; name: string; name_en?: string | null; slug?: string | null } | null;
  brand_id?: number | null;
  brand?: PosBrand | null;
  primary_image_url?: string | null;
  is_taxable?: boolean;
  show_in_store?: boolean;
  is_active?: boolean;
  axes: PosFamilyAxis[];
  members_count: number;
  active_members_count?: number;
  total_stock_quantity?: number;
  price_min: number | null;
  price_max: number | null;
  members: PosProductFamilyMember[];
}

export interface FamilyVariantPickerDrawerProps {
  open: boolean;
  family: PosProductFamily | null;
  invoiceType: "retail" | "wholesale" | "delivery";
  currencySymbol: string;
  onClose: () => void;
  onSelect: (memberProduct: PosProductFamilyMember, selectedUnit: PosProductUnit) => void;
}

function getUnitKey(unit: Pick<PosProductUnit, "id" | "name">): string {
  return unit.id !== undefined && unit.id !== null ? String(unit.id) : unit.name;
}

function getMemberUnits(member: PosProductFamilyMember): PosProductUnit[] {
  if (Array.isArray(member.units) && member.units.length > 0) {
    return member.units;
  }
  const basePrice = Number(member.sale_price ?? member.selling_price ?? member.price ?? 0);
  const stock = Number(member.stock_quantity ?? 0);
  return [
    {
      id: null,
      product_id: member.id,
      name: member.unit || "قطعة",
      unit_type: "base",
      factor: 1,
      barcode: member.barcode ?? null,
      is_default_sale: true,
      selling_price: basePrice,
      price: basePrice,
      wholesale_price: member.wholesale_price ?? basePrice,
      image_url: member.image_url ?? member.image ?? null,
      thumbnail_url: member.thumbnail_url ?? member.image_url ?? member.image ?? null,
      images: member.images ?? [],
      available_stock: stock,
    },
  ];
}

function getUnitDisplayPrice(
  member: PosProductFamilyMember,
  unit: PosProductUnit,
  invoiceType: "retail" | "wholesale" | "delivery",
): number {
  if (invoiceType === "wholesale") {
    if (unit.wholesale_price !== undefined && unit.wholesale_price !== null && unit.wholesale_price > 0) {
      return Number(unit.wholesale_price);
    }
    if (member.wholesale_price && member.wholesale_price > 0) {
      return Number((member.wholesale_price * Math.max(0.0001, unit.factor || 1)).toFixed(2));
    }
  }
  return Number(unit.selling_price ?? unit.price ?? member.sale_price ?? member.selling_price ?? member.price ?? 0);
}

function getMemberAttrMap(member: PosProductFamilyMember): Record<number, number> {
  const map: Record<number, number> = {};
  for (const assignment of member.attribute_values ?? []) {
    map[assignment.attribute_id] = assignment.attribute_value_id;
  }
  return map;
}

function buildInitialSelection(
  members: PosProductFamilyMember[],
  axes: PosFamilyAxis[],
): Record<number, number> {
  const initial: Record<number, number> = {};
  const preferredMember = members.find((m) => Number(m.stock_quantity ?? 0) > 0) ?? members[0];
  if (preferredMember) {
    for (const assignment of preferredMember.attribute_values ?? []) {
      initial[assignment.attribute_id] = assignment.attribute_value_id;
    }
  }
  for (const axis of axes) {
    if (initial[axis.id] === undefined && axis.values.length > 0) {
      initial[axis.id] = axis.values[0].id;
    }
  }
  return initial;
}

function FamilyVariantPickerContent({
  family,
  invoiceType,
  currencySymbol,
  onClose,
  onSelect,
}: Omit<FamilyVariantPickerDrawerProps, "open" | "family"> & { family: PosProductFamily }) {
  const activeMembers = useMemo(() => {
    const active = (family.members ?? []).filter((m) => m.is_active !== false);
    return active.length > 0 ? active : (family.members ?? []);
  }, [family.members]);

  const axes = useMemo<PosFamilyAxis[]>(() => {
    if (Array.isArray(family.axes) && family.axes.length > 0) {
      return family.axes;
    }
    return [];
  }, [family.axes]);

  const [selectedValues, setSelectedValues] = useState<Record<number, number>>(() =>
    buildInitialSelection(activeMembers, axes),
  );
  const [selectedUnitKey, setSelectedUnitKey] = useState<string>("");
  const [keepOpen, setKeepOpen] = useState<boolean>(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState<number>(0);

  const matchedMember = useMemo<PosProductFamilyMember | null>(() => {
    if (activeMembers.length === 0) return null;
    if (axes.length === 0) return activeMembers[0];

    const exact = activeMembers.find((member) => {
      const attrMap = getMemberAttrMap(member);
      return axes.every((axis) => {
        const picked = selectedValues[axis.id];
        return picked !== undefined && attrMap[axis.id] === picked;
      });
    });

    return exact ?? null;
  }, [activeMembers, axes, selectedValues]);

  const memberUnits = useMemo<PosProductUnit[]>(() => {
    return matchedMember ? getMemberUnits(matchedMember) : [];
  }, [matchedMember]);

  const activeUnit = useMemo<PosProductUnit | null>(() => {
    if (memberUnits.length === 0) return null;
    if (selectedUnitKey) {
      const found = memberUnits.find((u) => getUnitKey(u) === selectedUnitKey);
      if (found) return found;
    }
    return memberUnits.find((u) => u.is_default_sale) ?? memberUnits[0];
  }, [memberUnits, selectedUnitKey]);

  const handleSelectAxisValue = (axisId: number, valueId: number) => {
    const nextSelection = { ...selectedValues, [axisId]: valueId };

    // If the new tuple matches an active member, keep it directly.
    const exactMatch = activeMembers.find((member) => {
      const attrMap = getMemberAttrMap(member);
      return axes.every((axis) => nextSelection[axis.id] !== undefined && attrMap[axis.id] === nextSelection[axis.id]);
    });

    if (exactMatch) {
      setSelectedValues(nextSelection);
      return;
    }

    // Otherwise snap to the closest valid member that contains the newly clicked value.
    const candidates = activeMembers.filter((member) => getMemberAttrMap(member)[axisId] === valueId);
    if (candidates.length > 0) {
      let bestCandidate = candidates[0];
      let bestScore = -1;
      for (const candidate of candidates) {
        const attrMap = getMemberAttrMap(candidate);
        let score = 0;
        for (const axis of axes) {
          if (axis.id !== axisId && attrMap[axis.id] === selectedValues[axis.id]) {
            score += 1;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestCandidate = candidate;
        }
      }
      setSelectedValues({ ...nextSelection, ...getMemberAttrMap(bestCandidate) });
      return;
    }

    setSelectedValues(nextSelection);
  };

  const isValueAvailable = (axisId: number, valueId: number): boolean => {
    return activeMembers.some((member) => getMemberAttrMap(member)[axisId] === valueId);
  };

  const isValueInCurrentCombination = (axisId: number, valueId: number): boolean => {
    if (axes.length <= 1) return isValueAvailable(axisId, valueId);
    return activeMembers.some((member) => {
      const attrMap = getMemberAttrMap(member);
      if (attrMap[axisId] !== valueId) return false;
      return axes.every((axis) => {
        if (axis.id === axisId) return true;
        const picked = selectedValues[axis.id];
        return picked === undefined || attrMap[axis.id] === picked;
      });
    });
  };

  const activePrice = matchedMember && activeUnit
    ? getUnitDisplayPrice(matchedMember, activeUnit, invoiceType)
    : 0;

  const activeBaseStock = Number(matchedMember?.stock_quantity ?? 0);
  const activeUnitStock = activeUnit
    ? activeUnit.available_stock !== undefined
      ? Number(activeUnit.available_stock)
      : Number((activeBaseStock / Math.max(0.0001, activeUnit.factor || 1)).toFixed(2))
    : 0;

  const rawThumb =
    activeUnit?.thumbnail_url ||
    activeUnit?.image_url ||
    activeUnit?.images?.[0]?.thumbnail_url ||
    activeUnit?.images?.[0]?.url ||
    matchedMember?.thumbnail_url ||
    matchedMember?.image_url ||
    matchedMember?.image ||
    matchedMember?.images?.[0]?.thumbnail_url ||
    matchedMember?.images?.[0]?.url ||
    family.primary_image_url ||
    null;
  const displayThumb = resolveMediaPreviewUrl(rawThumb);

  const brandLogo = resolveMediaPreviewUrl(family.brand?.logo_url ?? null);

  const handleConfirmAdd = () => {
    if (!matchedMember || !activeUnit) return;
    onSelect(matchedMember, activeUnit);
    if (keepOpen) {
      setAddedCount((c) => c + 1);
      setAddedFeedback(`تمت إضافة ${matchedMember.name} (${activeUnit.name})`);
      window.setTimeout(() => {
        setAddedFeedback(null);
      }, 1500);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200 motion-reduce:transition-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`اختيار خيارات ${family.name}`}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200 motion-reduce:animate-none"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 flex items-start gap-3">
          <div className="w-16 h-16 rounded-[8px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
            {displayThumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayThumb}
                alt={matchedMember?.name || family.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <Package className="w-7 h-7 text-slate-300 dark:text-slate-600" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center flex-wrap gap-1.5 mb-1">
              {family.brand?.name && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] text-[11px] font-bold">
                  {brandLogo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={brandLogo}
                      alt={family.brand.name}
                      className="w-3.5 h-3.5 rounded-sm object-cover shrink-0"
                    />
                  )}
                  {!brandLogo && <Tag className="w-3 h-3 shrink-0" />}
                  <span>{family.brand.name}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                <Layers className="w-3 h-3 shrink-0" />
                <span>{`${formatArNumber(activeMembers.length)} خيارات`}</span>
              </span>
            </div>

            <h2 className="text-base font-black text-[#1F2937] dark:text-slate-100 truncate">
              {family.name}
            </h2>

            {family.category?.name && (
              <p className="text-xs text-[#334155] dark:text-slate-400 truncate">
                {family.category.name}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الخيارات"
            className="w-11 h-11 rounded-[8px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Selected SKU Live Summary */}
          {matchedMember ? (
            <div className="p-3 rounded-[8px] bg-[#ECFDF5]/70 dark:bg-[#0F4C3A]/25 border border-[#22C55E]/40 dark:border-[#22C55E]/30 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black text-[#0F4C3A] dark:text-emerald-200 truncate">
                  {matchedMember.name}
                </p>
                <p className="text-[11px] font-mono text-[#334155] dark:text-slate-300 mt-0.5 truncate">
                  {activeUnit?.barcode || matchedMember.barcode || matchedMember.sku || `#${matchedMember.id}`}
                </p>
              </div>
              <div className="text-end shrink-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-[8px] text-[11px] font-bold ${
                    activeUnitStock <= 0
                      ? "bg-[#ef4444]/15 text-[#ef4444] dark:text-rose-300"
                      : activeUnitStock <= 5
                        ? "bg-[#f59e0b]/15 text-amber-700 dark:text-amber-300"
                        : "bg-[#22C55E]/15 text-[#16A34A] dark:text-emerald-300"
                  }`}
                >
                  {activeUnitStock <= 0
                    ? "نفد المخزون"
                    : `متوفر: ${formatArNumber(activeUnitStock)} ${activeUnit?.name || ""}`}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-[8px] bg-[#f59e0b]/10 border border-[#f59e0b]/40 text-amber-800 dark:text-amber-200 text-xs font-bold">
              هذه التركيبة غير متوفرة حالياً، يرجى اختيار توليفة أخرى.
            </div>
          )}

          {/* Attribute Axes Touch Pill Rows */}
          {axes.length > 0 ? (
            axes.map((axis) => (
              <div key={axis.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#1F2937] dark:text-slate-100">
                    {axis.name}
                  </span>
                  <span className="text-[11px] text-[#334155] dark:text-slate-400">
                    {axis.values.find((v) => v.id === selectedValues[axis.id])?.value ?? "اختر"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {axis.values.map((val) => {
                    const isSelected = selectedValues[axis.id] === val.id;
                    const existsAnywhere = isValueAvailable(axis.id, val.id);
                    const existsInCombo = isValueInCurrentCombination(axis.id, val.id);
                    return (
                      <button
                        key={val.id}
                        type="button"
                        disabled={!existsAnywhere}
                        onClick={() => handleSelectAxisValue(axis.id, val.id)}
                        className={`min-h-[44px] px-4 py-2 rounded-[8px] border text-sm font-bold flex items-center gap-2 transition-all duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] disabled:opacity-35 disabled:cursor-not-allowed ${
                          isSelected
                            ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-xs"
                            : existsInCombo
                              ? "bg-white dark:bg-slate-800 text-[#1F2937] dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A] dark:hover:border-[#22C55E]"
                              : "bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0F4C3A]/60"
                        }`}
                      >
                        {val.color_hex && (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: val.color_hex }}
                          />
                        )}
                        <span>{val.value}</span>
                        {isSelected && <Check className="w-4 h-4 text-[#22C55E] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            /* Fallback direct SKU pills if family has no axes defined */
            <div className="space-y-2">
              <span className="text-xs font-black text-[#1F2937] dark:text-slate-100">
                اختر الصنف
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeMembers.map((member) => {
                  const isSelected = matchedMember?.id === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        setSelectedValues(getMemberAttrMap(member));
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-[8px] border text-xs font-bold text-start transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] ${
                        isSelected
                          ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                          : "bg-white dark:bg-slate-800 text-[#1F2937] dark:text-slate-100 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {member.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unit Selector Pills */}
          {matchedMember && memberUnits.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#1F2937] dark:text-slate-100">
                  وحدة البيع
                </span>
                <span className="text-[11px] text-[#334155] dark:text-slate-400">
                  {invoiceType === "wholesale" ? "تسعيرة الجملة" : "تسعيرة القطاعي"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {memberUnits.map((unit) => {
                  const uKey = getUnitKey(unit);
                  const isSelected = activeUnit ? getUnitKey(activeUnit) === uKey : false;
                  const unitPrice = getUnitDisplayPrice(matchedMember, unit, invoiceType);
                  const factor = Math.max(0.0001, Number(unit.factor || 1));
                  const stockInUnit =
                    unit.available_stock !== undefined
                      ? Number(unit.available_stock)
                      : Number((activeBaseStock / factor).toFixed(2));

                  return (
                    <button
                      key={uKey}
                      type="button"
                      onClick={() => setSelectedUnitKey(uKey)}
                      className={`min-h-[48px] p-3 rounded-[8px] border text-start flex items-center justify-between gap-2 transition-all duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] ${
                        isSelected
                          ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-xs"
                          : "bg-white dark:bg-slate-800 text-[#1F2937] dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A] dark:hover:border-[#22C55E]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold">{unit.name}</span>
                          {factor > 1 && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] ${
                                isSelected
                                  ? "bg-white/20 text-emerald-100"
                                  : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {`×${formatArNumber(factor)}`}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold block mt-0.5 ${
                            isSelected
                              ? "text-emerald-100"
                              : stockInUnit <= 0
                                ? "text-[#ef4444] dark:text-rose-400"
                                : "text-[#16A34A] dark:text-emerald-400"
                          }`}
                        >
                          {stockInUnit <= 0
                            ? "نفد المخزون"
                            : `متاح: ${formatArNumber(stockInUnit)}`}
                        </span>
                      </div>

                      <div className="text-end shrink-0">
                        <span
                          className={`font-black font-mono text-sm block ${
                            isSelected ? "text-[#22C55E]" : "text-[#0F4C3A] dark:text-emerald-300"
                          }`}
                        >
                          {`${unitPrice.toFixed(2)} ${currencySymbol}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {addedFeedback && (
            <div className="p-2.5 rounded-[8px] bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#0F4C3A] dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
              <span>{addedFeedback}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <span className="text-xs font-bold text-[#334155] dark:text-slate-300">
              البقاء مفتوحاً لإضافة أطعم متعددة
            </span>
            <input
              type="checkbox"
              checked={keepOpen}
              onChange={(e) => setKeepOpen(e.target.checked)}
              className="w-5 h-5 rounded accent-[#0F4C3A] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A]"
            />
          </label>

          <button
            type="button"
            disabled={!matchedMember || !activeUnit}
            onClick={handleConfirmAdd}
            className="w-full h-12 rounded-[8px] bg-[#0F4C3A] hover:bg-[#0D3F31] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#22C55E]"
          >
            {addedFeedback ? (
              <Check className="w-5 h-5 text-[#22C55E]" />
            ) : (
              <ShoppingCart className="w-5 h-5" />
            )}
            <span>
              {matchedMember && activeUnit
                ? `إضافة للفاتورة • ${activePrice.toFixed(2)} ${currencySymbol}`
                : "إضافة للفاتورة"}
            </span>
            {addedCount > 0 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#22C55E] text-[#0F4C3A] text-[11px] font-black">
                <Plus className="w-3 h-3" />
                {formatArNumber(addedCount)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FamilyVariantPickerDrawer({
  open,
  family,
  invoiceType,
  currencySymbol,
  onClose,
  onSelect,
}: FamilyVariantPickerDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !family) return null;

  return (
    <FamilyVariantPickerContent
      key={family.id}
      family={family}
      invoiceType={invoiceType}
      currencySymbol={currencySymbol}
      onClose={onClose}
      onSelect={onSelect}
    />
  );
}

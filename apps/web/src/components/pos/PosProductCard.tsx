"use client";

import React from "react";
import { Package, Scale, ZoomIn } from "lucide-react";
import type { PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import {
  getDefaultUnit,
  getUnitKey,
  getUnitPrice,
  resolveUnitImage,
  type PosInvoiceType,
  type PosProduct,
} from "@/lib/pos-helpers";
import { formatArNumber } from "@/lib/store-currency";

interface PosProductCardProps {
  product: PosProduct;
  selectedUnitKey?: string;
  invoiceType: PosInvoiceType;
  currencySymbol: string;
  onAddToCart: (product: PosProduct, unit: PosProductUnit) => void;
  onSelectUnit: (productId: number, unitKey: string) => void;
  onPreview: (product: PosProduct, unitKey: string) => void;
}

export const PosProductCard = React.memo(function PosProductCard({
  product,
  selectedUnitKey,
  invoiceType,
  currencySymbol,
  onAddToCart,
  onSelectUnit,
  onPreview,
}: PosProductCardProps) {
  const activeUnit =
    (selectedUnitKey && product.units?.find((u) => getUnitKey(u) === selectedUnitKey)) ||
    getDefaultUnit(product);
  const price = getUnitPrice(product, activeUnit, invoiceType);
  const cardImage = resolveUnitImage(product, activeUnit);
  const unitStock =
    activeUnit.available_stock !== undefined
      ? activeUnit.available_stock
      : Number(((product.stock ?? 0) / Math.max(0.0001, activeUnit.factor || 1)).toFixed(2));
  const unitCount = product.units?.length ?? 0;
  const activeKey = getUnitKey(activeUnit);

  return (
    <div
      role="button"
      tabIndex={0}
      style={{ contentVisibility: "auto", containIntrinsicSize: "215px" }}
      onClick={() => onAddToCart(product, activeUnit)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onAddToCart(product, activeUnit);
        }
      }}
      className="p-2.5 bg-slate-50/75 dark:bg-slate-800/70 hover:bg-[#ECFDF5]/65 dark:hover:bg-[#0F4C3A]/35 hover:border-[#22C55E] dark:hover:border-[#22C55E] border border-slate-200 dark:border-slate-700 rounded-[8px] text-start flex flex-col justify-between transition-colors duration-150 motion-reduce:transition-none cursor-pointer group active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E]"
    >
      <div>
        {/* Thumbnail Banner */}
        <div className="relative h-20 rounded-[8px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 mb-2 overflow-hidden flex items-center justify-center">
          {cardImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cardImage}
              alt={`${product.name} - ${activeUnit.name}`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <Package className="w-7 h-7 text-slate-300 dark:text-slate-600" />
          )}

          {product.is_scale_item && (
            <span className="absolute top-1 right-1 p-1 bg-blue-600 text-white rounded-[6px] text-[9px] font-bold shadow-xs">
              <Scale className="w-3 h-3" />
            </span>
          )}

          <button
            type="button"
            title="معاينة صور الصنف والوحدات"
            aria-label={`معاينة صور ${product.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onPreview(product, activeKey);
            }}
            className="absolute top-1 left-1 p-1.5 rounded-[6px] bg-white/90 dark:bg-slate-900/90 hover:bg-[#0F4C3A] text-slate-600 dark:text-slate-200 hover:text-white border border-slate-200/80 dark:border-slate-700 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shadow-xs cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <span
            className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded-[6px] text-white text-[9px] font-bold ${
              unitStock <= 0 ? "bg-rose-700/90" : "bg-black/65"
            }`}
          >
            {unitStock <= 0 ? "نفد" : `متاح: ${formatArNumber(unitStock)}`}
          </span>
        </div>

        <div className="flex items-center justify-between mb-1 gap-1">
          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate">
            {activeUnit.barcode || product.barcode || `#${product.id}`}
          </span>
          {unitCount > 1 && (
            <span className="text-[9px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] bg-[#ECFDF5] dark:bg-[#0F4C3A]/35 px-1.5 py-0.5 rounded-[6px]">
              {formatArNumber(unitCount)} وحدات
            </span>
          )}
        </div>

        <p className="font-bold text-xs text-[#1F2937] dark:text-slate-100 line-clamp-2 group-hover:text-[#0F4C3A] dark:group-hover:text-[#4ADE80]">
          {product.name}
        </p>

        {/* Unit Switcher Pills */}
        {product.units && product.units.length > 1 && (
          <div className="flex flex-wrap gap-1 mt-1.5" onClick={(e) => e.stopPropagation()}>
            {product.units.map((u) => {
              const uKey = getUnitKey(u);
              const isSelected = activeKey === uKey;
              return (
                <button
                  key={uKey}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectUnit(product.id, uKey);
                  }}
                  className={`px-1.5 py-0.5 rounded-[6px] text-[10px] font-bold transition-colors cursor-pointer border ${
                    isSelected
                      ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-2xs"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#22C55E]"
                  }`}
                >
                  {u.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-baseline justify-between gap-1">
        <span className="text-[10px] font-bold text-[#334155] dark:text-slate-400 truncate">
          {activeUnit.name}
          {activeUnit.factor > 1 ? ` (${activeUnit.factor})` : ""}
        </span>
        <span className="font-black text-xs text-[#0F4C3A] dark:text-[#4ADE80] font-mono shrink-0">
          {price.toFixed(2)} {currencySymbol}
        </span>
      </div>
    </div>
  );
});

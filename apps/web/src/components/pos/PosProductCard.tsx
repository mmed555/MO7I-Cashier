"use client";

import React from "react";
import { Package, Scale, ZoomIn } from "lucide-react";
import type { PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import {
  getDefaultUnit,
  getUnitAvailableStock,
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
  const unitStock = getUnitAvailableStock(product, activeUnit);
  const unitCount = product.units?.length ?? 0;
  const activeKey = getUnitKey(activeUnit);

  return (
    <div
      role="button"
      tabIndex={0}
      style={{ contentVisibility: "auto", containIntrinsicSize: "132px" }}
      onClick={() => onAddToCart(product, activeUnit)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onAddToCart(product, activeUnit);
        }
      }}
      className="p-2 bg-slate-50/75 dark:bg-slate-800/70 hover:bg-[#ECFDF5]/65 dark:hover:bg-[#0F4C3A]/35 hover:border-[#22C55E] border border-slate-200 dark:border-slate-700 rounded-[8px] text-start flex flex-col justify-between transition-colors duration-150 motion-reduce:transition-none cursor-pointer group focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E]"
    >
      <div className="flex gap-2">
        <div className="relative w-10 h-10 rounded-[8px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
          {cardImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cardImage}
              alt={`${product.name} - ${activeUnit.name}`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          ) : (
            <Package className="w-4 h-4 text-slate-300 dark:text-slate-600" />
          )}
          {product.is_scale_item && (
            <span className="absolute top-0.5 end-0.5 p-0.5 bg-blue-600 text-white rounded-[4px]">
              <Scale className="w-2.5 h-2.5" />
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
            className="absolute bottom-0 start-0 p-0.5 rounded-[4px] bg-white/90 dark:bg-slate-900/90 text-slate-500 hover:text-[#0F4C3A]"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>

        <p className="min-w-0 flex-1 font-bold text-xs text-[#1F2937] dark:text-slate-100 line-clamp-2 group-hover:text-[#0F4C3A] dark:group-hover:text-[#4ADE80]">
          {product.name}
        </p>
      </div>
      <div className="mt-2 flex items-center justify-between gap-1.5">
        <span
          className={`text-[10px] font-bold ${
            unitStock <= 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"
          }`}
        >
          {unitStock <= 0 ? "نفد" : `متاح: ${formatArNumber(unitStock)}`}
        </span>
        <span className="px-2 py-0.5 rounded-[6px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/50 border border-[#BBF7D0]/80 dark:border-[#22C55E]/30 font-black text-[13px] text-[#0F4C3A] dark:text-[#4ADE80] font-mono shrink-0 whitespace-nowrap leading-tight">
          {price.toFixed(2)}{" "}
          <span className="text-[10px] font-bold opacity-85">{currencySymbol}</span>
        </span>
      </div>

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
                  onAddToCart(product, u);
                }}
                className={`px-1.5 py-0.5 rounded-[6px] text-[10px] font-bold transition-colors cursor-pointer border ${
                  isSelected
                    ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {u.name}
              </button>
            );
          })}
        </div>
      )}
      {unitCount <= 1 && (
        <span className="sr-only">{activeUnit.name}</span>
      )}
    </div>
  );
});

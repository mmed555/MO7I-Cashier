"use client";

import React, { useEffect, useState } from "react";
import { Package, X, Zap } from "lucide-react";
import type { PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import { getUnitKey, resolveCartLinePriceMode, type PosCartItem, type PosInvoiceType } from "@/lib/pos-helpers";

interface PosCartItemRowProps {
  item: PosCartItem;
  liveUnits?: PosProductUnit[];
  invoiceType: PosInvoiceType;
  currencySymbol: string;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onSetQuantity: (cartKey: string, nextQty: number) => void;
  onSwitchUnit: (cartKey: string, nextUnitKey: string) => void;
  onChangePrice: (cartKey: string, price: number) => void;
  onToggleWholesale: (cartKey: string) => void;
  onRemove: (cartKey: string) => void;
}

export const PosCartItemRow = React.memo(function PosCartItemRow({
  item,
  liveUnits,
  invoiceType,
  currencySymbol,
  onUpdateQuantity,
  onSetQuantity,
  onSwitchUnit,
  onChangePrice,
  onToggleWholesale,
  onRemove,
}: PosCartItemRowProps) {
  const [priceDraft, setPriceDraft] = useState<string>(item.unit_price.toFixed(2));
  const isDigitalService = item.item_type === "digital_service";
  const unitOptions = liveUnits && liveUnits.length > 0 ? liveUnits : item.available_units ?? [];
  const currentUnitKey =
    item.product_unit_id !== undefined && item.product_unit_id !== null
      ? String(item.product_unit_id)
      : item.unit;
  const isWholesaleLine = resolveCartLinePriceMode(item, invoiceType) === "wholesale";

  const [qtyDraft, setQtyDraft] = useState<string>(String(item.quantity));

  useEffect(() => {
    setQtyDraft(String(item.quantity));
  }, [item.quantity]);

  useEffect(() => {
    setPriceDraft(item.unit_price.toFixed(2));
  }, [item.unit_price]);

  const commitPriceDraft = () => {
    const parsed = Number.parseFloat(priceDraft);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setPriceDraft(item.unit_price.toFixed(2));
      return;
    }
    const rounded = Number(parsed.toFixed(2));
    if (rounded !== item.unit_price) {
      onChangePrice(item.cart_key, rounded);
    } else {
      setPriceDraft(rounded.toFixed(2));
    }
  };

  const commitQtyDraft = () => {
    const parsed = Number.parseFloat(qtyDraft);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQtyDraft(String(item.quantity));
      return;
    }
    const rounded = item.is_scale
      ? Math.round(parsed * 1000) / 1000
      : Math.max(0.001, Math.round(parsed * 100) / 100);
    if (rounded !== item.quantity) {
      onSetQuantity(item.cart_key, rounded);
    } else {
      setQtyDraft(String(rounded));
    }
  };

  if (isDigitalService) {
    return (
      <div className="p-2.5 bg-sky-50/40 dark:bg-sky-950/20 hover:bg-sky-50/80 dark:hover:bg-sky-950/35 transition-colors flex items-center justify-between gap-2">
        <div className="w-10 h-10 rounded-[8px] bg-sky-100 dark:bg-sky-900/50 border border-sky-200 dark:border-sky-800 shrink-0 flex items-center justify-center text-sky-600 dark:text-sky-400">
          <Zap className="w-4 h-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="font-bold text-xs text-[#1F2937] dark:text-slate-100 truncate">
              {item.name}
            </p>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 shrink-0">
              خدمة رقمية
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 flex-wrap">
            {item.customer_identifier && (
              <>
                <span dir="ltr" className="font-mono font-bold text-slate-700 dark:text-slate-200">
                  {item.customer_identifier}
                </span>
                <span>•</span>
              </>
            )}
            <span className="font-mono">
              تكلفة {(item.service_amount ?? item.unit_price).toFixed(2)}
              {(item.service_fee ?? 0) > 0 ? ` • ربح +${(item.service_fee ?? 0).toFixed(2)}` : ""}{" "}
              {currencySymbol}
            </span>
          </div>
        </div>

        <div className="px-2.5 py-1 rounded-[8px] bg-sky-100/70 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[10px] font-bold shrink-0">
          1 عملية
        </div>

        <div className="text-left min-w-[4.5rem] shrink-0">
          <span className="font-black text-xs text-[#0F4C3A] dark:text-[#4ADE80] font-mono block">
            {item.subtotal.toFixed(2)} {currencySymbol}
          </span>
        </div>

        <button
          type="button"
          aria-label={`حذف ${item.name}`}
          onClick={() => onRemove(item.cart_key)}
          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer rounded-[6px]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="p-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      {/* Row 1 on mobile: Thumbnail + Name/Price + Mobile Delete */}
      <div className="flex items-start sm:items-center gap-2 flex-1 min-w-0">
        {/* Unit Thumbnail */}
        <div className="w-10 h-10 rounded-[8px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
          {item.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.image_url}
              alt={item.name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          ) : (
            <Package className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-xs text-[#1F2937] dark:text-slate-100 line-clamp-2 sm:truncate">
              {item.name}
            </p>
            <button
              type="button"
              aria-label={`حذف ${item.name}`}
              onClick={() => onRemove(item.cart_key)}
              className="sm:hidden size-8 -mt-1 -ms-1 flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer rounded-[6px]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
            <label className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-[7px] px-1.5 py-0.5 focus-within:border-[#0F4C3A] dark:focus-within:border-[#22C55E]">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                السعر:
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                aria-label={`سعر ${item.name}`}
                value={priceDraft}
                onChange={(e) => setPriceDraft(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={commitPriceDraft}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitPriceDraft();
                    e.currentTarget.blur();
                  }
                }}
                className="w-16 h-6 text-center font-black text-xs font-mono bg-transparent text-slate-900 dark:text-white focus:outline-hidden [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {currencySymbol}
              </span>
            </label>
            {unitOptions.length > 1 ? (
              <select
                aria-label={`تغيير وحدة ${item.name}`}
                value={currentUnitKey}
                onChange={(e) => onSwitchUnit(item.cart_key, e.target.value)}
                className="min-h-[28px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[7px] px-2 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80] focus:outline-hidden cursor-pointer"
              >
                {unitOptions.map((u) => (
                  <option key={getUnitKey(u)} value={getUnitKey(u)}>
                    {u.name} — {Number(u.selling_price || 0).toFixed(2)} {currencySymbol}
                  </option>
                ))}
              </select>
            ) : (
              <span className="px-1.5 py-0.5 rounded-[6px] bg-slate-100 dark:bg-slate-800 font-bold text-[11px] text-[#0F4C3A] dark:text-[#4ADE80]">
                {item.unit}
              </span>
            )}
            {item.is_scale && (
              <span className="text-blue-600 dark:text-blue-400 font-bold text-[10px]">• ميزان</span>
            )}
            <button
              type="button"
              onClick={() => onToggleWholesale(item.cart_key)}
              className={`px-2 py-1 sm:px-2 sm:py-0.5 rounded-[6px] text-[10px] font-bold border cursor-pointer transition-colors ${
                isWholesaleLine
                  ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                  : "bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] border-slate-200 dark:border-slate-700 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/20"
              }`}
            >
              جملة
            </button>
          </div>
        </div>
      </div>

      {/* Row 2 on mobile: Quantity Controller + Total + Desktop Delete */}
      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
        {/* Quantity Controller with Direct Numeric Input */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-[8px] shrink-0 relative z-10 border border-slate-200/70 dark:border-slate-700">
          <button
            type="button"
            aria-label={`إنقاص كمية ${item.name}`}
            onClick={() => onUpdateQuantity(item.cart_key, -1)}
            className="w-9 h-9 sm:w-8 sm:h-8 shrink-0 rounded-[6px] bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center text-sm sm:text-xs transition-colors cursor-pointer select-none"
          >
            -
          </button>
          <input
            type="number"
            inputMode="decimal"
            aria-label={`كمية ${item.name}`}
            min={item.is_scale ? "0.001" : "1"}
            step={item.is_scale ? "0.001" : "1"}
            value={qtyDraft}
            onChange={(e) => setQtyDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commitQtyDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitQtyDraft();
                e.currentTarget.blur();
              }
            }}
            className="w-12 h-9 sm:h-8 text-center font-black text-sm sm:text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-[6px] text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            aria-label={`زيادة كمية ${item.name}`}
            onClick={() => onUpdateQuantity(item.cart_key, 1)}
            className="w-9 h-9 sm:w-8 sm:h-8 shrink-0 rounded-[6px] bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center text-sm sm:text-xs transition-colors cursor-pointer select-none"
          >
            +
          </button>
        </div>

        {/* Total Item Price */}
        <div className="text-left min-w-[5.25rem] px-2 py-1 rounded-[8px] bg-[#ECFDF5]/70 dark:bg-[#0F4C3A]/30 border border-[#BBF7D0]/60 dark:border-[#22C55E]/20 shrink-0">
          <span className="block text-[9px] font-bold text-slate-500 dark:text-emerald-200/70 leading-none mb-0.5">
            الإجمالي
          </span>
          <span className="font-black text-sm text-[#0F4C3A] dark:text-[#4ADE80] font-mono block leading-tight whitespace-nowrap">
            {item.subtotal.toFixed(2)}{" "}
            <span className="text-[10px] font-bold opacity-85">{currencySymbol}</span>
          </span>
        </div>

        {/* Desktop Delete Item */}
        <button
          type="button"
          aria-label={`حذف ${item.name}`}
          onClick={() => onRemove(item.cart_key)}
          className="hidden sm:flex p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer rounded-[6px]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
});

"use client";

import React from "react";
import { Layers, Package, Tag } from "lucide-react";
import type { PosProductFamily } from "@/components/pos/FamilyVariantPickerDrawer";
import type { PosInvoiceType } from "@/lib/pos-helpers";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber } from "@/lib/store-currency";

interface PosFamilyCardProps {
  family: PosProductFamily;
  invoiceType: PosInvoiceType;
  currencySymbol: string;
  onSelectFamily: (family: PosProductFamily) => void;
}

export const PosFamilyCard = React.memo(function PosFamilyCard({
  family,
  invoiceType,
  currencySymbol,
  onSelectFamily,
}: PosFamilyCardProps) {
  const famMembers = (family.members ?? []).filter((m) => m.is_active !== false);
  const activeCount = famMembers.length > 0 ? famMembers.length : (family.members ?? []).length;
  const firstMember = famMembers[0] ?? family.members?.[0];
  const famImage = resolveMediaPreviewUrl(
    family.primary_image_url ||
      firstMember?.thumbnail_url ||
      firstMember?.image_url ||
      firstMember?.image ||
      null,
  );
  const famBrandLogo = resolveMediaPreviewUrl(family.brand?.logo_url ?? null);

  const memberList = famMembers.length > 0 ? famMembers : family.members ?? [];
  const priceValues = memberList.map((m) => {
    if (invoiceType === "wholesale" && m.wholesale_price && Number(m.wholesale_price) > 0) {
      return Number(m.wholesale_price);
    }
    return Number(m.sale_price ?? m.selling_price ?? m.price ?? 0);
  });

  const priceMin =
    invoiceType !== "wholesale" && family.price_min !== null && family.price_min !== undefined
      ? Number(family.price_min)
      : priceValues.length > 0
        ? Math.min(...priceValues)
        : 0;
  const priceMax =
    invoiceType !== "wholesale" && family.price_max !== null && family.price_max !== undefined
      ? Number(family.price_max)
      : priceValues.length > 0
        ? Math.max(...priceValues)
        : priceMin;

  const priceRangeText =
    priceMax > priceMin
      ? `${priceMin.toFixed(0)} - ${priceMax.toFixed(0)} ${currencySymbol}`
      : `${priceMin.toFixed(2)} ${currencySymbol}`;
  const famStock =
    family.total_stock_quantity !== undefined && family.total_stock_quantity !== null
      ? Number(family.total_stock_quantity)
      : (family.members ?? []).reduce((sum, m) => sum + Number(m.stock_quantity ?? 0), 0);

  return (
    <button
      type="button"
      style={{ contentVisibility: "auto", containIntrinsicSize: "215px" }}
      onClick={() => onSelectFamily(family)}
      className="p-2.5 bg-[#ECFDF5]/45 dark:bg-[#0F4C3A]/20 hover:bg-[#ECFDF5] dark:hover:bg-[#0F4C3A]/35 border border-[#0F4C3A]/25 dark:border-[#22C55E]/35 hover:border-[#0F4C3A] dark:hover:border-[#22C55E] rounded-[8px] text-start flex flex-col justify-between transition-colors duration-150 motion-reduce:transition-none cursor-pointer group active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E]"
    >
      <div className="w-full">
        <div className="relative h-20 rounded-[8px] bg-white dark:bg-slate-900 border border-[#0F4C3A]/15 dark:border-slate-700 mb-2 overflow-hidden flex items-center justify-center">
          {famImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={famImage}
              alt={family.name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <Package className="w-7 h-7 text-[#0F4C3A]/40 dark:text-slate-500" />
          )}

          <span className="absolute top-1 start-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-[#0F4C3A] text-white text-[9px] font-bold shadow-xs">
            <Layers className="w-2.5 h-2.5 text-[#22C55E]" />
            <span>{`${formatArNumber(activeCount)} خيارات`}</span>
          </span>

          <span
            className={`absolute bottom-1 start-1 px-1.5 py-0.5 rounded-[6px] text-white text-[9px] font-bold ${
              famStock <= 0 ? "bg-rose-700/90" : "bg-black/65"
            }`}
          >
            {famStock <= 0 ? "نفد" : `متاح: ${formatArNumber(famStock)}`}
          </span>
        </div>

        <div className="flex items-center gap-1 mb-1 min-h-[1rem]">
          {family.brand?.name && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] text-[9px] font-bold max-w-full">
              {famBrandLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={famBrandLogo}
                  alt={family.brand.name}
                  loading="lazy"
                  decoding="async"
                  className="w-3 h-3 rounded-sm object-cover shrink-0"
                />
              ) : (
                <Tag className="w-2.5 h-2.5 shrink-0" />
              )}
              <span className="truncate">{family.brand.name}</span>
            </span>
          )}
        </div>

        <p className="font-bold text-xs text-[#1F2937] dark:text-slate-100 line-clamp-2 group-hover:text-[#0F4C3A] dark:group-hover:text-[#4ADE80]">
          {family.name}
        </p>
      </div>

      <div className="w-full mt-2.5 pt-2 border-t border-[#0F4C3A]/15 dark:border-slate-700 flex items-baseline justify-between gap-1">
        <span className="text-[10px] font-bold text-[#16A34A] dark:text-[#4ADE80]">
          اختر الخيار
        </span>
        <span className="font-black text-xs text-[#0F4C3A] dark:text-emerald-200 font-mono">
          {priceRangeText}
        </span>
      </div>
    </button>
  );
});

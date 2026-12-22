"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Barcode, Plus, RefreshCw, Tag, X } from "lucide-react";
import type { PosProductFamily, PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import { PosFamilyCard } from "@/components/pos/PosFamilyCard";
import { PosProductCard } from "@/components/pos/PosProductCard";
import { Skeleton } from "@/components/ui/skeleton";
import type { PosInvoiceType, PosProduct } from "@/lib/pos-helpers";
import { formatArNumber } from "@/lib/store-currency";

export type PosGridEntry =
  | { kind: "family"; key: string; family: PosProductFamily }
  | { kind: "product"; key: string; product: PosProduct };

export interface BrandFilterOption {
  key: string;
  label: string;
  brandId: number | null;
  logoUrl: string | null;
}

interface PosCatalogPanelProps {
  barcodeInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onBarcodeSubmit: (e: React.FormEvent) => void;
  isBarcodeLookupLoading: boolean;
  isSearchingServer: boolean;
  categories: string[];
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  brandFilterOptions: BrandFilterOption[];
  selectedBrand: string;
  onSelectBrand: (key: string) => void;
  isLoadingProducts: boolean;
  gridEntries: PosGridEntry[];
  selectedUnitKeyByProduct: Record<number, string>;
  invoiceType: PosInvoiceType;
  currencySymbol: string;
  onAddToCart: (product: PosProduct, unit: PosProductUnit) => void;
  onSelectUnit: (productId: number, unitKey: string) => void;
  onPreviewProduct: (product: PosProduct, unitKey: string) => void;
  onSelectFamily: (family: PosProductFamily) => void;
  hasMoreCatalogPages: boolean;
  isLoadingMoreCatalog: boolean;
  onLoadMoreCatalog: () => void;
}

const PROGRESSIVE_BATCH = 60;

export function PosCatalogPanel({
  barcodeInputRef,
  searchQuery,
  onSearchChange,
  onBarcodeSubmit,
  isBarcodeLookupLoading,
  isSearchingServer,
  categories,
  activeCategory,
  onSelectCategory,
  brandFilterOptions,
  selectedBrand,
  onSelectBrand,
  isLoadingProducts,
  gridEntries,
  selectedUnitKeyByProduct,
  invoiceType,
  currencySymbol,
  onAddToCart,
  onSelectUnit,
  onPreviewProduct,
  onSelectFamily,
  hasMoreCatalogPages,
  isLoadingMoreCatalog,
  onLoadMoreCatalog,
}: PosCatalogPanelProps) {
  const [visibleLimit, setVisibleLimit] = useState(PROGRESSIVE_BATCH);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const filterKey = `${activeCategory}::${selectedBrand ?? ""}::${searchQuery}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleLimit(PROGRESSIVE_BATCH);
  }

  const hasMoreLocal = visibleLimit < gridEntries.length;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMoreLocal) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((prev) => Math.min(gridEntries.length, prev + PROGRESSIVE_BATCH));
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreLocal, gridEntries.length]);

  const visibleEntries = gridEntries.slice(0, visibleLimit);

  return (
    <div className="lg:col-span-7 flex flex-col min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      {/* Barcode & Search Input */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 space-y-2">
        <form onSubmit={onBarcodeSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Barcode className="w-5 h-5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={barcodeInputRef}
              data-tour="pos-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="امسح الباركود السريع أو ابحث باسم الصنف (Enter للإضافة)..."
              className="w-full min-h-[44px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] pr-10 pl-9 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0F4C3A]/15 dark:focus:ring-[#22C55E]/20"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => {
                  onSearchChange("");
                  barcodeInputRef.current?.focus();
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-[6px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isBarcodeLookupLoading}
            className="min-h-[44px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-70 text-white px-4 py-2 rounded-[8px] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title="إضافة الصنف المطابق إلى السلة"
          >
            {isBarcodeLookupLoading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>إضافة للسلة</span>
          </button>
          <Link
            href="/admin/products/new"
            className="min-h-[44px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#0F4C3A]/30 dark:border-[#22C55E]/40 px-3.5 py-2 rounded-[8px] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title="إنشاء صنف جديد في الكتالوج"
          >
            صنف جديد
          </Link>
        </form>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeCategory === cat
                  ? "bg-[#0F4C3A] text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Brand Filter Chip Strip */}
        {brandFilterOptions.length > 0 && (
          <div
            data-tour="pos-brand-chips"
            aria-label="تصفية حسب الشركة أو العلامة التجارية"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0 pe-1">
              <Tag className="w-3 h-3 text-[#0F4C3A] dark:text-[#22C55E]" />
              <span>الشركة:</span>
            </span>
            <button
              type="button"
              onClick={() => onSelectBrand("all")}
              className={`min-h-[32px] px-3 py-1 rounded-[8px] text-[11px] font-bold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] ${
                selectedBrand === "all"
                  ? "bg-[#0F4C3A] text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A]/60"
              }`}
            >
              الكل
            </button>
            {brandFilterOptions.map((opt) => {
              const isSelected = selectedBrand === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onSelectBrand(opt.key)}
                  className={`min-h-[32px] px-3 py-1 rounded-[8px] text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F4C3A] dark:focus-visible:ring-[#22C55E] ${
                    isSelected
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0F4C3A]/60"
                  }`}
                >
                  {opt.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={opt.logoUrl}
                      alt={opt.label}
                      loading="lazy"
                      decoding="async"
                      className="w-3.5 h-3.5 rounded-sm object-cover shrink-0"
                    />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Products Grid */}
      <div
        data-tour="pos-products-grid"
        className="flex-1 p-3 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 content-start"
      >
        {isLoadingProducts ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] space-y-3"
            >
              <Skeleton className="h-20 w-full rounded-[8px]" />
              <Skeleton className="h-3.5 w-3/4" />
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-4 w-14" />
              </div>
            </div>
          ))
        ) : gridEntries.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 dark:text-slate-500">
            <Barcode className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {isSearchingServer ? "جاري البحث في الخادم..." : "لا توجد أصناف مطابقة للبحث"}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              امسح الباركود أو جرّب تغيير التصنيف أو كلمة البحث
            </p>
          </div>
        ) : (
          <>
            {visibleEntries.map((entry) =>
              entry.kind === "family" ? (
                <PosFamilyCard
                  key={entry.key}
                  family={entry.family}
                  invoiceType={invoiceType}
                  currencySymbol={currencySymbol}
                  onSelectFamily={onSelectFamily}
                />
              ) : (
                <PosProductCard
                  key={entry.key}
                  product={entry.product}
                  selectedUnitKey={selectedUnitKeyByProduct[entry.product.id]}
                  invoiceType={invoiceType}
                  currencySymbol={currencySymbol}
                  onAddToCart={onAddToCart}
                  onSelectUnit={onSelectUnit}
                  onPreview={onPreviewProduct}
                />
              ),
            )}

            {/* Progressive local load sentinel + button */}
            {hasMoreLocal && (
              <div ref={sentinelRef} className="col-span-full flex justify-center py-3">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) => Math.min(gridEntries.length, prev + PROGRESSIVE_BATCH))
                  }
                  className="min-h-[40px] px-4 py-2 rounded-[8px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  عرض المزيد ({formatArNumber(gridEntries.length - visibleLimit)} صنف متبقي)
                </button>
              </div>
            )}

            {/* Server pagination load more */}
            {!hasMoreLocal && hasMoreCatalogPages && !searchQuery.trim() && (
              <div className="col-span-full flex justify-center py-3">
                <button
                  type="button"
                  disabled={isLoadingMoreCatalog}
                  onClick={onLoadMoreCatalog}
                  className="min-h-[44px] px-5 py-2 rounded-[8px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 hover:bg-[#DCFCE7] dark:hover:bg-[#0F4C3A]/50 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#22C55E]/30 text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {isLoadingMoreCatalog && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>تحميل دفعة إضافية من الكتالوج</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

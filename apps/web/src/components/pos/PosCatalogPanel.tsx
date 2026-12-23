"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Barcode, CreditCard, Gamepad2, Plus, RefreshCw, Smartphone, Tag, Wallet, X, Zap } from "lucide-react";
import type { DigitalService } from "@mo7i/shared-types";
import type { PosProductFamily, PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import { PosFamilyCard } from "@/components/pos/PosFamilyCard";
import { PosProductCard } from "@/components/pos/PosProductCard";
import { Skeleton } from "@/components/ui/skeleton";
import type { PosInvoiceType, PosProduct } from "@/lib/pos-helpers";
import { formatArNumber } from "@/lib/store-currency";

export const DIGITAL_SERVICES_CATEGORY = "الخدمات الرقمية والشحن";

export type PosGridEntry =
  | { kind: "family"; key: string; family: PosProductFamily }
  | { kind: "product"; key: string; product: PosProduct }
  | { kind: "digital_service"; key: string; service: DigitalService };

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
  reservedWalletAmounts?: Record<number, number>;
  onAddToCart: (product: PosProduct, unit: PosProductUnit) => void;
  onSelectUnit: (productId: number, unitKey: string) => void;
  onPreviewProduct: (product: PosProduct, unitKey: string) => void;
  onSelectFamily: (family: PosProductFamily) => void;
  onSelectDigitalService: (service: DigitalService) => void;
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
  reservedWalletAmounts = {},
  onAddToCart,
  onSelectUnit,
  onPreviewProduct,
  onSelectFamily,
  onSelectDigitalService,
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
          {categories.map((cat) => {
            const isDigitalCat = cat === DIGITAL_SERVICES_CATEGORY;
            const isSelected = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? isDigitalCat
                      ? "bg-sky-600 text-white shadow-xs"
                      : "bg-[#0F4C3A] text-white shadow-xs"
                    : isDigitalCat
                      ? "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {isDigitalCat && <Zap className="w-3.5 h-3.5 shrink-0" />}
                <span>{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Brand Filter Chip Strip */}
        {brandFilterOptions.length > 0 && activeCategory !== DIGITAL_SERVICES_CATEGORY && (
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
            {activeCategory === DIGITAL_SERVICES_CATEGORY ? (
              <>
                <Zap className="w-10 h-10 stroke-1 mx-auto mb-2 text-sky-400" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  لا توجد خدمات رقمية مضافة بعد
                </p>
                <p className="text-[11px] text-slate-400 mt-1 mb-3">
                  أضف المحافظ والخدمات الرقمية لتظهر هنا وتُباع مباشرة في الفاتورة
                </p>
                <Link
                  href="/admin/digital-services"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>إدارة المحافظ والخدمات</span>
                </Link>
              </>
            ) : (
              <>
                <Barcode className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isSearchingServer ? "جاري البحث في الخادم..." : "لا توجد أصناف مطابقة للبحث"}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  امسح الباركود أو جرّب تغيير التصنيف أو كلمة البحث
                </p>
              </>
            )}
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
              ) : entry.kind === "digital_service" ? (
                (() => {
                  const srv = entry.service;
                  const walletBal = Number(srv.wallet?.current_balance ?? 0);
                  const reserved = reservedWalletAmounts[srv.wallet_id] ?? 0;
                  const available = Math.max(0, Number((walletBal - reserved).toFixed(2)));
                  const minAmt = Number(srv.min_amount ?? 1);
                  const fee = Number(srv.customer_fee ?? 0);
                  const canSell = Boolean(srv.wallet_id && srv.wallet?.is_active !== false && available >= minAmt);
                  const Icon =
                    srv.category === "mobile_recharge"
                      ? Smartphone
                      : srv.category === "gaming"
                        ? Gamepad2
                        : srv.category === "gift_card"
                          ? CreditCard
                          : Zap;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => onSelectDigitalService(srv)}
                      disabled={!canSell}
                      className={`text-right p-3 rounded-[10px] border transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                        canSell
                          ? "bg-gradient-to-b from-sky-50/70 to-white dark:from-sky-950/30 dark:to-slate-800 border-sky-200 dark:border-sky-800/70 hover:border-sky-500 hover:shadow-sm"
                          : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="w-8 h-8 rounded-[8px] bg-sky-600/10 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 truncate max-w-[90px]">
                            {srv.provider_name}
                          </span>
                        </div>
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {srv.name}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-sky-100 dark:border-slate-700/80 space-y-1 text-[10px]">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="truncate">{srv.wallet?.name || "محفظة"}</span>
                          <span className={`font-mono font-bold ${canSell ? "text-[#0F4C3A] dark:text-[#4ADE80]" : "text-rose-600 dark:text-rose-400"}`}>
                            {available.toFixed(0)} {currencySymbol}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">
                            {fee > 0 ? `رسوم: +${fee} ${currencySymbol}` : "بدون رسوم إضافية"}
                          </span>
                          <span className="font-bold text-sky-600 dark:text-sky-400">
                            {canSell ? "+ شحن" : "رصيد غير كافٍ"}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })()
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

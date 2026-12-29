"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Barcode,
  Camera,
  CreditCard,
  Gamepad2,
  RefreshCw,
  Smartphone,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import type {
  DigitalService,
  DigitalTransactionDirection,
  DigitalWallet,
} from "@mo7i/shared-types";
import type { PosProductFamily, PosProductUnit } from "@/components/pos/FamilyVariantPickerDrawer";
import { PosFamilyCard } from "@/components/pos/PosFamilyCard";
import { PosProductCard } from "@/components/pos/PosProductCard";
import { PosSearchableSelect } from "@/components/pos/PosSearchableSelect";
import { Skeleton } from "@/components/ui/skeleton";
import {
  looksLikeBarcodeQuery,
  POS_QUICK_PICK_CATEGORY,
  type PosInvoiceType,
  type PosProduct,
} from "@/lib/pos-helpers";
import { formatArNumber } from "@/lib/store-currency";

export const DIGITAL_SERVICES_CATEGORY = "الخدمات الرقمية والشحن";

export type PosGridEntry =
  | { kind: "family"; key: string; family: PosProductFamily }
  | { kind: "product"; key: string; product: PosProduct }
  | { kind: "digital_service"; key: string; service: DigitalService }
  | { kind: "digital_wallet"; key: string; wallet: DigitalWallet };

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
  onOpenCameraScanner?: () => void;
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
  digitalWallets?: DigitalWallet[];
  reservedWalletAmounts?: Record<number, number>;
  onAddToCart: (product: PosProduct, unit: PosProductUnit) => void;
  onSelectUnit: (productId: number, unitKey: string) => void;
  onPreviewProduct: (product: PosProduct, unitKey: string) => void;
  onSelectFamily: (family: PosProductFamily) => void;
  onSelectDigitalService: (service: DigitalService) => void;
  onSelectDigitalWallet?: (wallet: DigitalWallet, direction: DigitalTransactionDirection) => void;
  hasMoreCatalogPages: boolean;
  isLoadingMoreCatalog: boolean;
  onLoadMoreCatalog: () => void;
  className?: string;
}

const PROGRESSIVE_BATCH = 60;
const PINNED_CATEGORIES = [POS_QUICK_PICK_CATEGORY, "الكل", DIGITAL_SERVICES_CATEGORY];

export function PosCatalogPanel({
  barcodeInputRef,
  searchQuery,
  onSearchChange,
  onBarcodeSubmit,
  onOpenCameraScanner,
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
  digitalWallets = [],
  reservedWalletAmounts = {},
  onAddToCart,
  onSelectUnit,
  onPreviewProduct,
  onSelectFamily,
  onSelectDigitalService,
  onSelectDigitalWallet,
  hasMoreCatalogPages,
  isLoadingMoreCatalog,
  onLoadMoreCatalog,
  className = "",
}: PosCatalogPanelProps) {
  const [visibleLimit, setVisibleLimit] = useState(PROGRESSIVE_BATCH);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const extraCategories = categories.filter((cat) => !PINNED_CATEGORIES.includes(cat));
  const nameSearchActive = Boolean(searchQuery.trim()) && !looksLikeBarcodeQuery(searchQuery);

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
    <div className={`lg:col-span-6 flex flex-col min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden ${className}`}>
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 space-y-2">
        <form onSubmit={onBarcodeSubmit} className="flex items-stretch gap-2">
          <div className="relative flex-1 min-w-0">
            <Barcode className="w-5 h-5 text-slate-400 absolute end-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={barcodeInputRef}
              data-tour="pos-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="امسح الباركود أو ابحث ثم Enter..."
              aria-label="البحث عن صنف أو مسح الباركود"
              className="w-full min-h-[44px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] pe-10 ps-9 py-2 text-base sm:text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-hidden focus-visible:border-[#0F4C3A] dark:focus-visible:border-[#22C55E] focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/15 dark:focus-visible:ring-[#22C55E]/20"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => {
                  onSearchChange("");
                  barcodeInputRef.current?.focus();
                }}
                className="absolute start-1.5 top-1/2 -translate-y-1/2 size-8 flex items-center justify-center rounded-[6px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {onOpenCameraScanner && (
            <button
              type="button"
              onClick={onOpenCameraScanner}
              aria-label="مسح الباركود بالكاميرا"
              title="مسح الباركود بكاميرا الهاتف"
              className="min-h-[44px] min-w-[44px] px-3 rounded-[8px] bg-[#0F4C3A] hover:bg-[#0A3A2C] active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer shadow-xs"
            >
              <Camera className="w-5 h-5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">كاميرا</span>
            </button>
          )}
          <button type="submit" className="sr-only" disabled={isBarcodeLookupLoading}>
            إضافة للسلة
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {PINNED_CATEGORIES.map((cat) => {
            const isDigitalCat = cat === DIGITAL_SERVICES_CATEGORY;
            const isSelected = activeCategory === cat && !nameSearchActive;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`min-h-[36px] px-2.5 py-1 rounded-[8px] text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? isDigitalCat
                      ? "bg-sky-600 text-white"
                      : "bg-[#0F4C3A] text-white"
                    : isDigitalCat
                      ? "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {isDigitalCat && <Zap className="w-3.5 h-3.5 shrink-0" />}
                <span>{cat}</span>
              </button>
            );
          })}

          <PosSearchableSelect
            ariaLabel="تصفية حسب التصنيف"
            value={PINNED_CATEGORIES.includes(activeCategory) ? "" : activeCategory}
            defaultValue=""
            defaultLabel="باقي التصنيفات"
            searchPlaceholder="ابحث في التصنيفات..."
            emptyLabel="لا يوجد تصنيف مطابق"
            options={extraCategories.map((cat) => ({ value: cat, label: cat }))}
            onChange={(nextCat) => {
              onSelectCategory(nextCat || "الكل");
            }}
          />

          {brandFilterOptions.length > 0 && activeCategory !== DIGITAL_SERVICES_CATEGORY && (
            <div data-tour="pos-brand-chips" className="min-w-[165px] flex-1">
              <PosSearchableSelect
                className="w-full"
                ariaLabel="تصفية حسب الشركة أو العلامة التجارية"
                value={selectedBrand}
                defaultValue="all"
                defaultLabel="كل الشركات"
                searchPlaceholder="ابحث باسم الشركة..."
                emptyLabel="لا توجد شركة مطابقة"
                options={brandFilterOptions.map((opt) => ({
                  value: opt.key,
                  label: opt.label,
                }))}
                onChange={onSelectBrand}
              />
            </div>
          )}
        </div>
      </div>

      <div
        data-tour="pos-products-grid"
        className="flex-1 p-2 overflow-y-auto grid grid-cols-2 lg:grid-cols-3 gap-1.5 content-start"
      >
        {isLoadingProducts ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] space-y-2"
            >
              <Skeleton className="h-10 w-full rounded-[8px]" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))
        ) : gridEntries.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400 dark:text-slate-500">
            {activeCategory === DIGITAL_SERVICES_CATEGORY ? (
              <>
                <Zap className="w-10 h-10 stroke-1 mx-auto mb-2 text-sky-400" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  لا توجد خدمات رقمية أو محافظ إلكترونية مفعّلة بعد
                </p>
                <Link
                  href="/admin/digital-services"
                  className="inline-flex items-center gap-1.5 px-4 py-2 mt-3 rounded-[8px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>إدارة المحافظ والخدمات</span>
                </Link>
              </>
            ) : (
              <>
                <Barcode className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isSearchingServer
                    ? "جاري البحث في الخادم..."
                    : activeCategory === POS_QUICK_PICK_CATEGORY
                      ? "لا توجد أصناف بدون باركود متوفرة الآن"
                      : "لا توجد أصناف مطابقة للبحث"}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  امسح الباركود أو اختر تصنيفاً آخر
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
              ) : entry.kind === "digital_wallet" ? (
                (() => {
                  const wallet = entry.wallet;
                  const balance = Number(wallet.current_balance ?? 0);
                  const canSend = balance > 0;
                  const isLow = balance <= Number(wallet.alert_threshold ?? 0);
                  return (
                    <div
                      key={entry.key}
                      className={`p-2 rounded-[8px] border flex flex-col justify-between gap-2 ${
                        isLow
                          ? "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/70"
                          : "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="w-8 h-8 rounded-[8px] bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 truncate">
                          محفظة إلكترونية
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {wallet.name}
                        </p>
                        <div className="flex items-center justify-between gap-1 mt-1">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            الرصيد:
                          </span>
                          <span
                            dir="ltr"
                            className={`text-xs font-mono font-black tabular-nums ${
                              canSend
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatArNumber(balance)} {currencySymbol}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectDigitalWallet?.(wallet, "in")}
                          className="min-h-[30px] px-1.5 py-1 rounded-[6px] bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black flex items-center justify-center gap-0.5 cursor-pointer transition-colors"
                        >
                          <ArrowDownLeft className="w-3 h-3 shrink-0" />
                          <span>سحب</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canSend}
                          title={!canSend ? "رصيد المحفظة غير كافٍ للتحويل" : undefined}
                          onClick={() => onSelectDigitalWallet?.(wallet, "out")}
                          className="min-h-[30px] px-1.5 py-1 rounded-[6px] bg-rose-600 hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[10px] font-black flex items-center justify-center gap-0.5 cursor-pointer transition-colors"
                        >
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                          <span>تحويل</span>
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : entry.kind === "digital_service" ? (
                (() => {
                  const srv = entry.service;
                  const isShared = !srv.wallet_id;
                  const minAmt = Number(srv.min_amount ?? 1);
                  const presets = Array.isArray(srv.card_presets) ? srv.card_presets : [];
                  const presetCount = presets.length;
                  const minRequired =
                    presetCount > 0
                      ? Math.min(...presets.map((p) => Number(p.wallet_cost) || minAmt))
                      : minAmt;

                  const activeMachines = digitalWallets.filter(
                    (w) => w.is_active && (w.wallet_type ?? "machine") === "machine",
                  );
                  const poolWallets =
                    activeMachines.length > 0
                      ? activeMachines
                      : digitalWallets.filter((w) => w.is_active);
                  const maxPoolAvailable = poolWallets.reduce((max, w) => {
                    const avail = Math.max(
                      0,
                      Number(w.current_balance ?? 0) - (reservedWalletAmounts[w.id] ?? 0),
                    );
                    return Math.max(max, avail);
                  }, 0);

                  const liveWallet = srv.wallet_id
                    ? digitalWallets.find((w) => w.id === srv.wallet_id) ?? srv.wallet
                    : srv.wallet;
                  const walletBal = Number(liveWallet?.current_balance ?? 0);
                  const reserved = srv.wallet_id ? (reservedWalletAmounts[srv.wallet_id] ?? 0) : 0;
                  const available = isShared
                    ? maxPoolAvailable
                    : Math.max(0, Number((walletBal - reserved).toFixed(2)));

                  const fee = Number(srv.customer_fee ?? 0);
                  const canSell = isShared
                    ? poolWallets.length > 0
                      ? maxPoolAvailable >= minRequired
                      : digitalWallets.length === 0
                    : Boolean(liveWallet?.is_active !== false && available >= minRequired);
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
                      className={`text-right p-2 rounded-[8px] border transition-all flex flex-col justify-between gap-1.5 ${
                        canSell
                          ? "bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/70 hover:border-sky-400 cursor-pointer"
                          : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="w-8 h-8 rounded-[8px] bg-sky-600/10 text-sky-600 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 truncate max-w-[90px]">
                          {srv.provider_name}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {srv.name}
                      </p>
                      <div className="flex items-center justify-between text-[10px] gap-1">
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {presetCount > 0
                            ? `${presetCount} فئات كروت`
                            : srv.fee_mode === "inclusive"
                              ? "ربح شامل"
                              : srv.allow_variable_fee || srv.service_mode === "bill_payment"
                                ? "ربح متغير"
                                : fee > 0
                                  ? `+${fee} ${currencySymbol}`
                                  : isShared
                                    ? `${poolWallets.length} ماكينة`
                                    : "بدون رسوم"}
                        </span>
                        <span className={`font-bold shrink-0 ${canSell ? "text-[#0F4C3A] dark:text-[#4ADE80]" : "text-rose-500"}`}>
                          {canSell
                            ? presetCount > 0
                              ? "اختر كارت"
                              : "+ بيع سريع"
                            : isShared && poolWallets.length === 0
                              ? "لا توجد ماكينة"
                              : "رصيد غير كافٍ"}
                        </span>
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

            {hasMoreLocal && (
              <div ref={sentinelRef} className="col-span-full flex justify-center py-3">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) => Math.min(gridEntries.length, prev + PROGRESSIVE_BATCH))
                  }
                  className="min-h-[40px] px-4 py-2 rounded-[8px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  عرض المزيد ({formatArNumber(gridEntries.length - visibleLimit)} صنف متبقي)
                </button>
              </div>
            )}

            {!hasMoreLocal && hasMoreCatalogPages && !nameSearchActive && activeCategory !== POS_QUICK_PICK_CATEGORY && (
              <div className="col-span-full flex justify-center py-3">
                <button
                  type="button"
                  disabled={isLoadingMoreCatalog}
                  onClick={onLoadMoreCatalog}
                  className="min-h-[44px] px-5 py-2 rounded-[8px] bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#22C55E]/30 text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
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

"use client";

import React, { useMemo, useState } from "react";
import { Check, Eye, Heart, Images, Layers, Minus, Plus, Scale, X } from "lucide-react";
import {
  useStorefront,
  type StorefrontProduct,
  type StorefrontProductImage,
  type StorefrontProductUnit,
} from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

interface StorefrontProductCardProps {
  product: StorefrontProduct;
  variant?: "grid" | "list";
  showCompare?: boolean;
  showStoreSubtitle?: boolean;
}

function getUnitKey(unit: StorefrontProductUnit, index = 0): string {
  return unit.id != null ? `id:${unit.id}` : `name:${unit.name || index}`;
}

export default function StorefrontProductCard({
  product,
  variant = "grid",
  showCompare = true,
  showStoreSubtitle = false,
}: StorefrontProductCardProps) {
  const {
    store,
    addToCart,
    toggleWishlist,
    isWishlisted,
    toggleCompare,
    compareIds,
    formatPrice,
  } = useStorefront();

  const units = useMemo<StorefrontProductUnit[]>(() => {
    if (Array.isArray(product.units) && product.units.length > 0) {
      return product.units;
    }
    return [
      {
        id: null,
        product_id: product.id,
        name: product.unit || "قطعة",
        unit_type: "base",
        factor: 1,
        barcode: product.barcode,
        is_default_sale: true,
        show_in_store: true,
        price: Number(product.price ?? product.selling_price ?? product.sale_price ?? 0),
        selling_price: Number(product.price ?? product.selling_price ?? product.sale_price ?? 0),
        available_stock: Number(product.stock_quantity ?? 0),
        stock_in_unit: Number(product.stock_quantity ?? 0),
        image_url: product.image_url,
        thumbnail_url: product.thumbnail_url || product.image_url,
        images: product.images || [],
      },
    ];
  }, [product]);

  const defaultUnitKey = useMemo(() => {
    const defIdx = units.findIndex((u) => u.is_default_sale);
    const idx = defIdx >= 0 ? defIdx : 0;
    return getUnitKey(units[idx], idx);
  }, [units]);

  const [selectedUnitKey, setSelectedUnitKey] = useState<string>(defaultUnitKey);
  const [justAdded, setJustAdded] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [modalFilter, setModalFilter] = useState<string>("all");
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const activeUnit = useMemo(() => {
    return (
      units.find((u, idx) => getUnitKey(u, idx) === selectedUnitKey) ??
      units.find((u) => u.is_default_sale) ??
      units[0]
    );
  }, [units, selectedUnitKey]);

  const activePrice = Number(
    activeUnit?.price ?? activeUnit?.selling_price ?? product.price ?? product.selling_price ?? 0
  );

  const activeImageSrc = useMemo(() => {
    const raw =
      activeUnit?.thumbnail_url ||
      activeUnit?.image_url ||
      activeUnit?.images?.[0]?.thumbnail_url ||
      activeUnit?.images?.[0]?.url ||
      product.thumbnail_url ||
      product.image_url ||
      product.images?.[0]?.thumbnail_url ||
      product.images?.[0]?.url ||
      null;
    return resolveMediaPreviewUrl(raw);
  }, [activeUnit, product]);

  const activeUnitImages = useMemo(() => {
    const list: StorefrontProductImage[] = Array.isArray(activeUnit?.images)
      ? activeUnit.images
      : [];
    if (list.length > 0) return list;
    const raw = activeUnit?.image_url || activeUnit?.thumbnail_url;
    if (raw) {
      return [
        {
          url: raw,
          thumbnail_url: activeUnit?.thumbnail_url || raw,
          product_unit_id: activeUnit?.id ?? null,
          is_primary: true,
        },
      ];
    }
    return [];
  }, [activeUnit]);

  const allGalleryEntries = useMemo(() => {
    const entries: Array<{
      key: string;
      scope: string;
      scopeLabel: string;
      url: string;
      alt: string;
    }> = [];
    const seen = new Set<string>();

    const pushEntry = (scope: string, scopeLabel: string, rawUrl?: string | null, alt?: string | null) => {
      const resolved = resolveMediaPreviewUrl(rawUrl);
      if (!resolved) return;
      const dedupeKey = `${scope}::${resolved}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      entries.push({
        key: dedupeKey,
        scope,
        scopeLabel,
        url: resolved,
        alt: alt || `${product.name} - ${scopeLabel}`,
      });
    };

    (product.images || []).forEach((img) => {
      pushEntry("general", "صور عامة", img.url || img.thumbnail_url, img.alt_text);
    });
    if ((product.images || []).length === 0 && (product.image_url || product.thumbnail_url)) {
      pushEntry("general", "صور عامة", product.image_url || product.thumbnail_url, product.name);
    }

    units.forEach((u, idx) => {
      const uKey = getUnitKey(u, idx);
      const uLabel = u.name || "وحدة";
      if (Array.isArray(u.images) && u.images.length > 0) {
        u.images.forEach((img) => {
          pushEntry(uKey, uLabel, img.url || img.thumbnail_url, img.alt_text);
        });
      } else if (u.image_url || u.thumbnail_url) {
        pushEntry(uKey, uLabel, u.image_url || u.thumbnail_url, `${product.name} (${uLabel})`);
      }
    });

    return entries;
  }, [product, units]);

  const filteredModalImages = useMemo(() => {
    if (modalFilter === "all") return allGalleryEntries;
    return allGalleryEntries.filter((entry) => entry.scope === modalFilter);
  }, [allGalleryEntries, modalFilter]);

  const displayedModalMainUrl =
    activeImageUrl ||
    filteredModalImages[0]?.url ||
    activeImageSrc ||
    allGalleryEntries[0]?.url ||
    null;

  const wished = isWishlisted(product.id);
  const compared = compareIds.includes(product.id);
  const storeName = store?.name || "المتجر";
  const activeStock = Number(activeUnit?.stock_in_unit ?? activeUnit?.available_stock ?? product.stock_quantity ?? 0);
  const factor = Number(activeUnit?.factor ?? 1) || 1;
  const isOutOfStock = activeStock <= 0;

  const handleAdd = (unitToUse: StorefrontProductUnit = activeUnit, qty = 1) => {
    addToCart(product, qty, unitToUse);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const openQuickView = () => {
    const unitKey = activeUnit ? getUnitKey(activeUnit) : "all";
    const hasUnitPics = allGalleryEntries.some((e) => e.scope === unitKey);
    const initialFilter = hasUnitPics ? unitKey : "all";
    setModalFilter(initialFilter);
    setActiveImageUrl(
      allGalleryEntries.find((e) => e.scope === initialFilter)?.url ||
        activeImageSrc ||
        allGalleryEntries[0]?.url ||
        null
    );
    setModalQty(1);
    setGalleryOpen(true);
  };

  const selectUnit = (unit: StorefrontProductUnit, idx: number) => {
    const key = getUnitKey(unit, idx);
    setSelectedUnitKey(key);
  };

  const unitSelectorStrip = units.length > 1 && (
    <div className="flex flex-wrap gap-1.5 mb-2.5">
      {units.map((u, idx) => {
        const key = getUnitKey(u, idx);
        const isSelected = getUnitKey(activeUnit, 0) === key;
        const unitThumb = resolveMediaPreviewUrl(u.thumbnail_url || u.image_url || u.images?.[0]?.thumbnail_url || u.images?.[0]?.url);
        return (
          <button
            key={key}
            type="button"
            onClick={() => selectUnit(u, idx)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-all ${
              isSelected
                ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-xs"
                : "bg-gray-50 text-gray-700 border-gray-200 hover:border-[#0F4C3A]/50"
            }`}
          >
            {unitThumb && (
              <img
                src={unitThumb}
                alt={u.name}
                className="w-4 h-4 rounded object-cover border border-white/40 shrink-0"
              />
            )}
            <span>{u.name}</span>
            {Number(u.factor) > 1 && (
              <span className={`text-[10px] ${isSelected ? "text-emerald-100" : "text-gray-400"}`}>
                (×{u.factor})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      {variant === "list" ? (
        <div className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] transition-all flex flex-col sm:flex-row items-center gap-4">
          <button
            type="button"
            onClick={openQuickView}
            className="w-28 h-28 bg-[#f9fafb] rounded-xl flex items-center justify-center shrink-0 overflow-hidden relative group"
            aria-label={`معاينة صور ${product.name}`}
          >
            {activeImageSrc ? (
              <img
                src={activeImageSrc}
                alt={`${product.name} - ${activeUnit?.name || ""}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            ) : (
              <span className="text-4xl">📦</span>
            )}
            {allGalleryEntries.length > 1 && (
              <span className="absolute bottom-1.5 right-1.5 bg-black/65 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md flex items-center gap-1">
                <Images size={11} />
                <span>{allGalleryEntries.length}</span>
              </span>
            )}
          </button>

          <div className="flex-1 text-center sm:text-right min-w-0 w-full">
            <div className="flex items-center justify-center sm:justify-start gap-2 mb-1">
              <span className="text-xs text-gray-500">{product.category || storeName}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {isOutOfStock ? "نفد المخزون" : `متوفر: ${activeStock} ${activeUnit?.name || "قطعة"}`}
              </span>
            </div>

            <h4 className="font-bold text-gray-900 text-base truncate mb-2">{product.name}</h4>

            {unitSelectorStrip}

            <p className="text-base font-black text-[#0F4C3A]">
              {formatPrice(activePrice)}{" "}
              <span className="text-xs font-normal text-gray-500">
                / {activeUnit?.name || product.unit || "قطعة"}
                {factor > 1 ? ` (×${factor})` : ""}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openQuickView}
              aria-label="عرض التفاصيل والصور"
              className="p-2.5 rounded-xl border border-gray-200 text-gray-500 hover:text-[#0F4C3A] hover:border-[#0F4C3A]"
            >
              <Eye size={18} />
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="المفضلة"
              className={`p-2.5 rounded-xl border ${
                wished
                  ? "border-rose-200 bg-rose-50 text-rose-500"
                  : "border-gray-200 text-gray-400 hover:text-rose-500"
              }`}
            >
              <Heart size={18} className={wished ? "fill-rose-500" : ""} />
            </button>
            {showCompare && (
              <button
                type="button"
                onClick={() => toggleCompare(product.id)}
                aria-label="مقارنة"
                className={`p-2.5 rounded-xl border ${
                  compared
                    ? "border-emerald-200 bg-emerald-50 text-[#0F4C3A]"
                    : "border-gray-200 text-gray-400 hover:text-[#0F4C3A]"
                }`}
              >
                <Scale size={18} />
              </button>
            )}
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => handleAdd(activeUnit, 1)}
              className="bg-[#0F4C3A] text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] disabled:opacity-50 transition-colors flex items-center gap-1.5"
            >
              {justAdded ? <Check size={16} /> : <Plus size={16} />}
              <span>{justAdded ? "تمت الإضافة" : "إضافة للسلة"}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] hover:shadow-lg transition-all group flex flex-col relative">
          {/* Action Badges */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-semibold text-gray-500 truncate">
              {product.category || storeName}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="إضافة للمفضلة"
                className={`p-1.5 rounded-lg transition-colors ${
                  wished
                    ? "bg-rose-50 text-rose-500"
                    : "bg-gray-50 text-gray-400 hover:text-rose-500"
                }`}
              >
                <Heart size={15} className={wished ? "fill-rose-500" : ""} />
              </button>
              {showCompare && (
                <button
                  type="button"
                  onClick={() => toggleCompare(product.id)}
                  aria-label="مقارنة المنتج"
                  className={`p-1.5 rounded-lg transition-colors ${
                    compared
                      ? "bg-emerald-50 text-[#0F4C3A]"
                      : "bg-gray-50 text-gray-400 hover:text-[#0F4C3A]"
                  }`}
                >
                  <Scale size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Dynamic Unit Image */}
          <div className="h-44 bg-[#f9fafb] rounded-xl flex items-center justify-center mb-3 overflow-hidden relative">
            <button
              type="button"
              onClick={openQuickView}
              className="w-full h-full flex items-center justify-center cursor-zoom-in"
              aria-label={`عرض معرض صور ${product.name}`}
            >
              {activeImageSrc ? (
                <img
                  src={activeImageSrc}
                  alt={`${product.name} - ${activeUnit?.name || ""}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              ) : (
                <span className="text-5xl">📦</span>
              )}
            </button>

            <div className="absolute bottom-2 right-2 flex items-center gap-1 pointer-events-none">
              {units.length > 1 && (
                <span className="bg-white/90 backdrop-blur-xs text-[#0F4C3A] text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs border border-emerald-100 flex items-center gap-1">
                  <Layers size={10} />
                  <span>{units.length} وحدات</span>
                </span>
              )}
              {(activeUnitImages.length > 1 || allGalleryEntries.length > 1) && (
                <span className="bg-black/65 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Images size={10} />
                  <span>{allGalleryEntries.length}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={openQuickView}
              aria-label="تكبير الصورة"
              className="absolute top-2 left-2 p-1.5 rounded-lg bg-white/90 text-gray-600 hover:text-[#0F4C3A] shadow-xs opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <Eye size={14} />
            </button>
          </div>

          {/* Unit Switcher Pills */}
          {unitSelectorStrip}

          {/* Details */}
          <div className="flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-lg font-black text-[#0F4C3A]">
                {formatPrice(activePrice)}
              </span>
              <span className="text-xs text-gray-500">
                / {activeUnit?.name || product.unit || "قطعة"}
              </span>
            </div>

            <h4 className="font-bold text-gray-800 text-sm mb-1 line-clamp-2 min-h-[2.5rem]">
              {product.name}
            </h4>

            <div className="flex items-center justify-between text-[11px] text-gray-400 mb-3">
              {showStoreSubtitle ? (
                <span className="truncate">{storeName}</span>
              ) : (
                <span className="truncate">{factor > 1 ? `العبوة: ${factor} قطعة` : product.brand || storeName}</span>
              )}
              <span className={isOutOfStock ? "text-rose-500 font-bold" : "text-emerald-700 font-semibold"}>
                {isOutOfStock ? "نفد" : `متاح ${activeStock}`}
              </span>
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => handleAdd(activeUnit, 1)}
              className={`mt-auto w-full font-bold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 text-sm disabled:opacity-50 ${
                justAdded
                  ? "bg-[#0F4C3A] text-white"
                  : "bg-[#ECFDF5] text-[#0F4C3A] hover:bg-[#0F4C3A] hover:text-white"
              }`}
            >
              {justAdded ? (
                <>
                  <Check size={16} />
                  <span>تمت الإضافة ({activeUnit?.name})</span>
                </>
              ) : (
                <>
                  <Plus size={16} />
                  <span>إضافة {units.length > 1 ? `(${activeUnit?.name})` : "للسلة"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Quick View & Per-Unit Gallery Modal */}
      {galleryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setGalleryOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100 p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-gray-100 mb-5">
              <div>
                <span className="text-xs font-bold text-[#0F4C3A] bg-[#ECFDF5] px-2.5 py-1 rounded-full">
                  {product.category || storeName}
                </span>
                <h3 className="text-lg sm:text-xl font-black text-gray-900 mt-2">{product.name}</h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق المعاينة"
                onClick={() => setGalleryOpen(false)}
                className="p-2 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left / Gallery */}
              <div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setModalFilter("all");
                      setActiveImageUrl(allGalleryEntries[0]?.url || null);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      modalFilter === "all"
                        ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:border-[#0F4C3A]"
                    }`}
                  >
                    الكل ({allGalleryEntries.length})
                  </button>
                  {allGalleryEntries.some((e) => e.scope === "general") && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalFilter("general");
                        setActiveImageUrl(
                          allGalleryEntries.find((e) => e.scope === "general")?.url || null
                        );
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        modalFilter === "general"
                          ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                          : "bg-gray-50 text-gray-700 border-gray-200 hover:border-[#0F4C3A]"
                      }`}
                    >
                      صور عامة
                    </button>
                  )}
                  {units.map((u, idx) => {
                    const key = getUnitKey(u, idx);
                    const count = allGalleryEntries.filter((e) => e.scope === key).length;
                    if (count === 0) return null;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setModalFilter(key);
                          selectUnit(u, idx);
                          setActiveImageUrl(
                            allGalleryEntries.find((e) => e.scope === key)?.url || null
                          );
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                          modalFilter === key
                            ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:border-[#0F4C3A]"
                        }`}
                      >
                        {u.name} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="h-64 sm:h-72 bg-[#f9fafb] rounded-2xl border border-gray-100 flex items-center justify-center overflow-hidden mb-3">
                  {displayedModalMainUrl ? (
                    <img
                      src={displayedModalMainUrl}
                      alt={product.name}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-6xl">📦</span>
                  )}
                </div>

                {filteredModalImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {filteredModalImages.map((img) => {
                      const selected = displayedModalMainUrl === img.url;
                      return (
                        <button
                          key={img.key}
                          type="button"
                          onClick={() => setActiveImageUrl(img.url)}
                          className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                            selected ? "border-[#0F4C3A] shadow-sm" : "border-gray-200 opacity-75 hover:opacity-100"
                          }`}
                        >
                          <img src={img.url} alt={img.alt} className="w-full h-full object-cover" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right / Unit Details & Order */}
              <div className="flex flex-col">
                <div className="mb-4">
                  <div className="text-xs font-bold text-gray-500 mb-2">اختر وحدة الشراء:</div>
                  <div className="space-y-2">
                    {units.map((u, idx) => {
                      const key = getUnitKey(u, idx);
                      const isSelected = getUnitKey(activeUnit, 0) === key;
                      const unitPrice = Number(u.price ?? u.selling_price ?? product.price ?? 0);
                      const unitStock = Number(u.stock_in_unit ?? u.available_stock ?? 0);
                      const unitThumb = resolveMediaPreviewUrl(
                        u.thumbnail_url || u.image_url || u.images?.[0]?.thumbnail_url || u.images?.[0]?.url
                      );
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            selectUnit(u, idx);
                            const unitPic = allGalleryEntries.find((e) => e.scope === key);
                            if (unitPic) {
                              setModalFilter(key);
                              setActiveImageUrl(unitPic.url);
                            }
                          }}
                          className={`w-full p-3 rounded-2xl border text-right flex items-center justify-between gap-3 transition-all ${
                            isSelected
                              ? "border-[#0F4C3A] bg-[#ECFDF5]/60 shadow-xs"
                              : "border-gray-200 hover:border-[#0F4C3A]/50"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-gray-100 overflow-hidden flex items-center justify-center shrink-0">
                              {unitThumb ? (
                                <img src={unitThumb} alt={u.name} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-lg">📦</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-gray-900">
                                {u.name}
                                {Number(u.factor) > 1 ? ` (×${u.factor} قطعة)` : ""}
                              </div>
                              <div className="text-[11px] text-gray-500">
                                {unitStock > 0 ? `متوفر: ${unitStock}` : "نفد المخزون"}
                              </div>
                            </div>
                          </div>
                          <div className="font-black text-[#0F4C3A] text-sm shrink-0">
                            {formatPrice(unitPrice)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {product.description && (
                  <p className="text-xs text-gray-600 leading-relaxed mb-4 bg-gray-50 p-3 rounded-xl">
                    {product.description}
                  </p>
                )}

                <div className="mt-auto pt-4 border-t border-gray-100 flex items-center gap-3">
                  <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl">
                    <button
                      type="button"
                      aria-label="إنقاص"
                      onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                      className="w-10 h-10 flex items-center justify-center text-gray-600 hover:text-[#0F4C3A]"
                    >
                      <Minus size={15} />
                    </button>
                    <span className="w-9 text-center font-bold text-sm">{modalQty}</span>
                    <button
                      type="button"
                      aria-label="زيادة"
                      onClick={() => setModalQty((q) => q + 1)}
                      className="w-10 h-10 flex items-center justify-center text-gray-600 hover:text-[#0F4C3A]"
                    >
                      <Plus size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      handleAdd(activeUnit, modalQty);
                      setGalleryOpen(false);
                    }}
                    className="flex-1 bg-[#0F4C3A] text-white py-3 px-4 rounded-xl font-bold text-sm hover:bg-[#0D3F31] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus size={16} />
                    <span>
                      إضافة للسلة • {formatPrice(activePrice * modalQty)}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

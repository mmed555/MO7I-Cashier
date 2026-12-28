"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import StorefrontProductCard from "@/components/storefront/StorefrontProductCard";

const ITEMS_PER_PAGE = 12;

function ShopCatalogView({
  initialQuery,
  initialCategory,
}: {
  initialQuery: string;
  initialCategory: string;
}) {
  const {
    products,
    categories,
    loading,
    currencyLabel,
    storeHref,
  } = useStorefront();

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    initialCategory ? [initialCategory] : []
  );
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc" | "name_asc">("default");
  const [currentPage, setCurrentPage] = useState(1);
  const [customMaxPrice, setCustomMaxPrice] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileFiltersOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileFiltersOpen]);

  const activeFiltersCount =
    selectedCategories.length +
    selectedBrands.length +
    (searchQuery.trim() ? 1 : 0) +
    (customMaxPrice !== null ? 1 : 0);

  const maxCatalogPrice = useMemo(() => {
    if (products.length === 0) return 1000;
    const highest = Math.max(...products.map((p) => Number(p.price) || 0));
    return Math.max(100, Math.ceil(highest / 50) * 50);
  }, [products]);

  const maxPrice =
    customMaxPrice === null ? maxCatalogPrice : Math.min(customMaxPrice, maxCatalogPrice);

  const availableCategories = useMemo(() => {
    const names = new Set<string>();
    categories.forEach((c) => c.name && names.add(c.name));
    products.forEach((p) => p.category && names.add(p.category));
    return Array.from(names);
  }, [categories, products]);

  const availableBrands = useMemo(() => {
    const names = new Set<string>();
    products.forEach((p) => {
      if (p.brand && p.brand.trim()) names.add(p.brand.trim());
    });
    return Array.from(names);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const price = Number(p.price) || 0;
      if (price > maxPrice) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(p.category)) {
        return false;
      }
      if (selectedBrands.length > 0 && (!p.brand || !selectedBrands.includes(p.brand))) {
        return false;
      }
      if (q) {
        const unitTokens = (p.units || [])
          .map((u) => `${u.name || ""} ${u.barcode || ""}`)
          .join(" ");
        const hay = `${p.name} ${p.category || ""} ${p.brand || ""} ${p.sku || ""} ${p.barcode || ""} ${unitTokens}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price_asc") {
      return [...list].sort((a, b) => Number(a.price) - Number(b.price));
    }
    if (sortBy === "price_desc") {
      return [...list].sort((a, b) => Number(b.price) - Number(a.price));
    }
    if (sortBy === "name_asc") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, "ar"));
    }
    return list;
  }, [products, maxPrice, selectedCategories, selectedBrands, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, safePage]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
    setCurrentPage(1);
  };

  const toggleBrand = (brand: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((item) => item !== brand) : [...prev, brand]
    );
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedCategories([]);
    setSelectedBrands([]);
    setCustomMaxPrice(null);
    setCurrentPage(1);
  };

  const startIndex = filteredProducts.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const endIndex = Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length);

  const filtersContent = (
    <>
      {/* Search inside shop */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
        <h3 className="text-base font-bold text-gray-900 mb-3">بحث سريع</h3>
        <div className="relative">
          <Search size={16} className="text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="اسم المنتج أو التصنيف..."
            className="w-full pr-9 pl-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm outline-none focus:border-[#0F4C3A]"
          />
        </div>
      </div>

      {/* Categories Filter */}
      {availableCategories.length > 0 && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
          <h3 className="text-base font-bold text-gray-900 mb-3 border-b border-gray-100 pb-2">
            الأقسام
          </h3>
          <ul className="flex flex-col gap-2">
            {availableCategories.map((cat) => (
              <li key={cat}>
                <label className="flex items-center gap-2.5 cursor-pointer group text-sm py-1">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(cat)}
                    onChange={() => toggleCategory(cat)}
                    className="w-4 h-4 rounded border-gray-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
                  />
                  <span className="text-gray-700 group-hover:text-[#0F4C3A] transition-colors">
                    {cat}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Price Filter */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
        <h3 className="text-base font-bold text-gray-900 mb-3 border-b border-gray-100 pb-2">
          السعر الأقصى
        </h3>
        <div className="flex flex-col gap-3">
          <input
            type="range"
            min={0}
            max={maxCatalogPrice}
            value={maxPrice}
            onChange={(e) => {
              setCustomMaxPrice(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="w-full accent-[#0F4C3A]"
          />
          <div className="flex items-center justify-between text-xs font-bold text-gray-600">
            <span>0 {currencyLabel}</span>
            <span>
              حتى {maxPrice} {currencyLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Brands Filter */}
      {availableBrands.length > 0 && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
          <h3 className="text-base font-bold text-gray-900 mb-3 border-b border-gray-100 pb-2">
            العلامة التجارية
          </h3>
          <ul className="flex flex-col gap-2">
            {availableBrands.map((brand) => (
              <li key={brand}>
                <label className="flex items-center gap-2.5 cursor-pointer group text-sm py-1">
                  <input
                    type="checkbox"
                    checked={selectedBrands.includes(brand)}
                    onChange={() => toggleBrand(brand)}
                    className="w-4 h-4 rounded border-gray-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
                  />
                  <span className="text-gray-700 group-hover:text-[#0F4C3A] transition-colors">
                    {brand}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      <div className="bg-white border-b border-gray-100 py-3.5 sm:py-4 mb-5 sm:mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">المتجر</span>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="إغلاق الفلاتر"
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <div className="relative z-10 w-[min(22rem,88vw)] h-dvh bg-[#f9fafb] shadow-2xl flex flex-col">
            <div className="bg-white px-4 py-3.5 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-[#0F4C3A]" />
                <h2 className="font-bold text-gray-900">تصفية المنتجات</h2>
                {activeFiltersCount > 0 && (
                  <span className="bg-[#0F4C3A] text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {activeFiltersCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setMobileFiltersOpen(false)}
                className="size-10 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
              {filtersContent}
            </div>
            <div className="bg-white p-4 border-t border-gray-100 flex items-center gap-3 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50"
                >
                  إعادة ضبط
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
              >
                عرض النتائج ({filteredProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:flex w-full lg:w-1/4 flex-col gap-5 shrink-0">
          {filtersContent}
        </aside>

        {/* Main Content */}
        <div className="w-full lg:w-3/4 min-w-0">
          {/* Toolbar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-100 shadow-sm mb-5 sm:mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 min-h-10 px-3.5 rounded-xl border border-gray-200 bg-gray-50 text-gray-800 text-sm font-bold hover:border-[#0F4C3A] transition-colors"
              >
                <SlidersHorizontal size={16} className="text-[#0F4C3A]" />
                <span>تصفية</span>
                {activeFiltersCount > 0 && (
                  <span className="bg-[#0F4C3A] text-white text-[11px] font-bold px-1.5 py-0.5 rounded-full">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
              <p className="text-gray-600 text-xs sm:text-sm font-medium">
                {loading
                  ? "جاري تحميل المنتجات..."
                  : filteredProducts.length === 0
                    ? "لا توجد منتجات مطابقة"
                    : `عرض ${startIndex}-${endIndex} من أصل ${filteredProducts.length} منتج`}
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2 sm:gap-4 w-full sm:w-auto justify-between sm:justify-end">
              <div className="flex items-center gap-2 flex-1 sm:flex-initial min-w-0">
                <span className="text-xs sm:text-sm text-gray-500 shrink-0">ترتيب:</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as typeof sortBy);
                    setCurrentPage(1);
                  }}
                  className="flex-1 sm:flex-initial min-w-0 border border-gray-200 rounded-lg px-3 py-2 text-base sm:text-sm text-gray-700 outline-none focus:border-[#0F4C3A]"
                >
                  <option value="default">الافتراضي</option>
                  <option value="price_asc">السعر: من الأقل للأعلى</option>
                  <option value="price_desc">السعر: من الأعلى للأقل</option>
                  <option value="name_asc">الاسم: أ - ي</option>
                </select>
              </div>

              <div className="flex items-center gap-1 border-r border-gray-200 pr-2 sm:pr-3 shrink-0">
                <button
                  type="button"
                  aria-label="عرض شبكي"
                  onClick={() => setViewMode("grid")}
                  className={`size-10 flex items-center justify-center rounded-lg transition-colors ${
                    viewMode === "grid"
                      ? "bg-[#0F4C3A] text-white"
                      : "text-gray-400 hover:text-[#0F4C3A]"
                  }`}
                >
                  <LayoutGrid size={18} />
                </button>
                <button
                  type="button"
                  aria-label="عرض قائمة"
                  onClick={() => setViewMode("list")}
                  className={`size-10 flex items-center justify-center rounded-lg transition-colors ${
                    viewMode === "list"
                      ? "bg-[#0F4C3A] text-white"
                      : "text-gray-400 hover:text-[#0F4C3A]"
                  }`}
                >
                  <List size={18} />
                </button>
              </div>
            </div>
          </div>

          {/* Single Products Area */}
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 animate-pulse space-y-3">
                  <div className="h-36 sm:h-44 bg-gray-100 rounded-xl" />
                  <div className="h-4 bg-gray-100 rounded w-1/2" />
                  <div className="h-4 bg-gray-100 rounded w-3/4" />
                </div>
              ))}
            </div>
          ) : paginatedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 sm:p-12 text-center">
              <ShoppingBag className="mx-auto text-gray-300 mb-3" size={44} />
              <h3 className="text-lg font-bold text-gray-900 mb-2">لا توجد منتجات متاحة للعرض</h3>
              <p className="text-sm text-gray-500 mb-5">
                جرّب تعديل خيارات التصفية أو إعادة ضبط البحث.
              </p>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="bg-[#0F4C3A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
              {paginatedProducts.map((product) => (
                <StorefrontProductCard key={product.id} product={product} variant="grid" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedProducts.map((product) => (
                <StorefrontProductCard key={product.id} product={product} variant="list" />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center mt-8 sm:mt-10">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  aria-label="الصفحة السابقة"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#0F4C3A] hover:text-white disabled:opacity-40 transition-colors"
                >
                  <ChevronRight size={18} />
                </button>
                {Array.from({ length: totalPages }).map((_, i) => {
                  const pageNum = i + 1;
                  return (
                    <button
                      type="button"
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-colors ${
                        safePage === pageNum
                          ? "bg-[#0F4C3A] text-white shadow-sm"
                          : "border border-gray-200 text-gray-600 hover:bg-[#0F4C3A] hover:text-white"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="الصفحة التالية"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#0F4C3A] hover:text-white disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ShopContent() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "";
  const initialQuery = searchParams.get("q") || "";

  return (
    <ShopCatalogView
      key={`${initialQuery}::${initialCategory}`}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
    />
  );
}

export default function ShopPage() {
  return (
    <PageGuard pageKey="storefront_shop">
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#f9fafb] flex items-center justify-center text-sm font-bold text-gray-500">
            جاري تحميل المتجر...
          </div>
        }
      >
        <ShopContent />
      </Suspense>
    </PageGuard>
  );
}

"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Heart, LayoutGrid, List, Plus, Scale, Search, ShoppingBag } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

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
    store,
    currencyLabel,
    formatPrice,
    addToCart,
    toggleWishlist,
    isWishlisted,
    toggleCompare,
    compareIds,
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
  const [addedId, setAddedId] = useState<number | null>(null);
  const [customMaxPrice, setCustomMaxPrice] = useState<number | null>(null);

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
        const hay = `${p.name} ${p.category || ""} ${p.brand || ""} ${p.sku || ""}`.toLowerCase();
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

  const handleAdd = (product: (typeof products)[number]) => {
    addToCart(product, 1);
    setAddedId(product.id);
    setTimeout(() => {
      setAddedId((prev) => (prev === product.id ? null : prev));
    }, 1200);
  };

  const startIndex = filteredProducts.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const endIndex = Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length);
  const storeName = store?.name || "المتجر";

  return (
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">المتجر</span>
        </div>
      </div>

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
        {/* Sidebar Filters */}
        <aside className="w-full lg:w-1/4 flex flex-col gap-5">
          {/* Search inside shop */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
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
                className="w-full pr-9 pl-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-[#0F4C3A]"
              />
            </div>
          </div>

          {/* Categories Filter */}
          {availableCategories.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
              <h3 className="text-base font-bold text-gray-900 mb-3 border-b border-gray-100 pb-2">
                الأقسام
              </h3>
              <ul className="flex flex-col gap-2.5">
                {availableCategories.map((cat) => (
                  <li key={cat}>
                    <label className="flex items-center gap-2.5 cursor-pointer group text-sm">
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
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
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
            <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
              <h3 className="text-base font-bold text-gray-900 mb-3 border-b border-gray-100 pb-2">
                العلامة التجارية
              </h3>
              <ul className="flex flex-col gap-2.5">
                {availableBrands.map((brand) => (
                  <li key={brand}>
                    <label className="flex items-center gap-2.5 cursor-pointer group text-sm">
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
        </aside>

        {/* Main Content */}
        <main className="w-full lg:w-3/4">
          {/* Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mb-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-gray-600 text-sm font-medium">
              {loading
                ? "جاري تحميل المنتجات..."
                : filteredProducts.length === 0
                  ? "لا توجد منتجات مطابقة"
                  : `عرض ${startIndex}-${endIndex} من أصل ${filteredProducts.length} منتج`}
            </p>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm text-gray-500">ترتيب:</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as typeof sortBy);
                    setCurrentPage(1);
                  }}
                  className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-[#0F4C3A]"
                >
                  <option value="default">الافتراضي</option>
                  <option value="price_asc">السعر: من الأقل للأعلى</option>
                  <option value="price_desc">السعر: من الأعلى للأقل</option>
                  <option value="name_asc">الاسم: أ - ي</option>
                </select>
              </div>

              <div className="flex items-center gap-1 border-r border-gray-200 pr-3">
                <button
                  type="button"
                  aria-label="عرض شبكي"
                  onClick={() => setViewMode("grid")}
                  className={`p-2 rounded-md transition-colors ${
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
                  className={`p-2 rounded-md transition-colors ${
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl p-4 border border-gray-100 animate-pulse space-y-3">
                  <div className="h-44 bg-gray-100 rounded-xl" />
                  <div className="h-4 bg-gray-100 rounded w-1/2" />
                  <div className="h-4 bg-gray-100 rounded w-3/4" />
                </div>
              ))}
            </div>
          ) : paginatedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
              <ShoppingBag className="mx-auto text-gray-300 mb-3" size={44} />
              <h3 className="text-lg font-bold text-gray-900 mb-2">لا توجد منتجات متاحة للعرض</h3>
              <p className="text-sm text-gray-500 mb-5">
                جرّب تعديل خيارات التصفية أو إعادة ضبط البحث.
              </p>
              {(selectedCategories.length > 0 || selectedBrands.length > 0 || searchQuery || customMaxPrice !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategories([]);
                    setSelectedBrands([]);
                    setCustomMaxPrice(null);
                    setCurrentPage(1);
                  }}
                  className="bg-[#0F4C3A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {paginatedProducts.map((product) => {
                const wished = isWishlisted(product.id);
                const compared = compareIds.includes(product.id);
                const justAdded = addedId === product.id;

                return (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-gray-500 truncate">
                        {product.category || storeName}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleWishlist(product.id)}
                          aria-label="المفضلة"
                          className={`p-1.5 rounded-lg ${
                            wished
                              ? "bg-rose-50 text-rose-500"
                              : "bg-gray-50 text-gray-400 hover:text-rose-500"
                          }`}
                        >
                          <Heart size={15} className={wished ? "fill-rose-500" : ""} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCompare(product.id)}
                          aria-label="مقارنة"
                          className={`p-1.5 rounded-lg ${
                            compared
                              ? "bg-emerald-50 text-[#0F4C3A]"
                              : "bg-gray-50 text-gray-400 hover:text-[#0F4C3A]"
                          }`}
                        >
                          <Scale size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="h-44 bg-[#f9fafb] rounded-xl flex items-center justify-center mb-4 overflow-hidden">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-5xl">📦</span>
                      )}
                    </div>

                    <div className="flex-1 flex flex-col">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-lg font-black text-[#0F4C3A]">
                          {formatPrice(product.price)}
                        </span>
                        <span className="text-xs text-gray-500">/ {product.unit || "قطعة"}</span>
                      </div>
                      <h4 className="font-bold text-gray-800 text-sm mb-3 line-clamp-2">
                        {product.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => handleAdd(product)}
                        className={`mt-auto w-full font-bold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 text-sm ${
                          justAdded
                            ? "bg-[#0F4C3A] text-white"
                            : "bg-[#ECFDF5] text-[#0F4C3A] hover:bg-[#0F4C3A] hover:text-white"
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check size={16} />
                            <span>تمت الإضافة</span>
                          </>
                        ) : (
                          <>
                            <Plus size={16} />
                            <span>إضافة للسلة</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedProducts.map((product) => {
                const wished = isWishlisted(product.id);
                const justAdded = addedId === product.id;

                return (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] transition-all flex flex-col sm:flex-row items-center gap-4"
                  >
                    <div className="w-24 h-24 bg-[#f9fafb] rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                      {product.image_url ? (
                        <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-4xl">📦</span>
                      )}
                    </div>
                    <div className="flex-1 text-center sm:text-right min-w-0">
                      <span className="text-xs text-gray-500">{product.category}</span>
                      <h4 className="font-bold text-gray-900 text-base truncate">{product.name}</h4>
                      <p className="text-sm font-black text-[#0F4C3A] mt-1">
                        {formatPrice(product.price)}{" "}
                        <span className="text-xs font-normal text-gray-500">
                          / {product.unit || "قطعة"}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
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
                      <button
                        type="button"
                        onClick={() => handleAdd(product)}
                        className="bg-[#0F4C3A] text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors flex items-center gap-1.5"
                      >
                        {justAdded ? <Check size={16} /> : <Plus size={16} />}
                        <span>{justAdded ? "تمت الإضافة" : "إضافة للسلة"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center mt-10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#0F4C3A] hover:text-white disabled:opacity-40 transition-colors"
                >
                  &lt;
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
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#0F4C3A] hover:text-white disabled:opacity-40 transition-colors"
                >
                  &gt;
                </button>
              </div>
            </div>
          )}
        </main>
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

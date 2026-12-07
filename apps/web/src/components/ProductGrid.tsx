"use client";

import Link from "next/link";
import { useState } from "react";
import { Heart, Scale, ShoppingBag, Check, Plus } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

interface ProductGridProps {
  title?: string;
  limit?: number;
}

export default function ProductGrid({ title = "منتجات المتجر", limit = 10 }: ProductGridProps) {
  const {
    products,
    loading,
    store,
    addToCart,
    toggleWishlist,
    isWishlisted,
    toggleCompare,
    compareIds,
    formatPrice,
    storeHref,
  } = useStorefront();

  const [addedId, setAddedId] = useState<number | null>(null);
  const storeName = store?.name || "المتجر";
  const displayedProducts = products.slice(0, limit);

  const handleAdd = (product: (typeof products)[number]) => {
    addToCart(product, 1);
    setAddedId(product.id);
    setTimeout(() => {
      setAddedId((prev) => (prev === product.id ? null : prev));
    }, 1200);
  };

  return (
    <section className="my-12">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-2xl font-bold text-gray-900">{title}</h3>
        <Link
          href={storeHref("/shop")}
          className="text-sm font-bold text-[#0F4C3A] hover:underline"
        >
          عرض كل المنتجات
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl p-4 border border-gray-100 animate-pulse space-y-3"
            >
              <div className="h-44 bg-gray-100 rounded-xl" />
              <div className="h-4 bg-gray-100 rounded w-1/2" />
              <div className="h-4 bg-gray-100 rounded w-3/4" />
              <div className="h-9 bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
          <ShoppingBag className="mx-auto text-gray-300 mb-3" size={40} />
          <h4 className="font-bold text-gray-800 mb-1">لا توجد منتجات منشورة حالياً</h4>
          <p className="text-sm text-gray-500">
            يمكن لصاحب المتجر إضافة المنتجات وتفعيلها للعرض من لوحة التحكم.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {displayedProducts.map((product) => {
            const wished = isWishlisted(product.id);
            const compared = compareIds.includes(product.id);
            const justAdded = addedId === product.id;

            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] hover:shadow-lg transition-all group flex flex-col relative"
              >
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
                  </div>
                </div>

                {/* Image */}
                <div className="h-44 bg-[#f9fafb] rounded-xl flex items-center justify-center mb-4 overflow-hidden">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <span className="text-5xl">📦</span>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-lg font-black text-[#0F4C3A]">
                      {formatPrice(product.price)}
                    </span>
                    <span className="text-xs text-gray-500">/ {product.unit || "قطعة"}</span>
                  </div>

                  <h4 className="font-bold text-gray-800 text-sm mb-1 line-clamp-2 min-h-[2.5rem]">
                    {product.name}
                  </h4>
                  <p className="text-xs text-gray-400 mb-3 truncate">{storeName}</p>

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
      )}
    </section>
  );
}

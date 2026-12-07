"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Heart, Plus } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function WishlistPage() {
  const {
    wishlistIds,
    products,
    toggleWishlist,
    addToCart,
    formatPrice,
    storeHref,
  } = useStorefront();

  const [addedId, setAddedId] = useState<number | null>(null);
  const wishlistItems = products.filter((p) => wishlistIds.includes(p.id));

  const handleAdd = (product: (typeof products)[number]) => {
    addToCart(product, 1);
    setAddedId(product.id);
    setTimeout(() => setAddedId((prev) => (prev === product.id ? null : prev)), 1200);
  };

  return (
    <PageGuard pageKey="storefront_wishlist">
      <div className="bg-[#f9fafb] min-h-screen pb-16">
        <div className="bg-white border-b border-gray-100 py-4 mb-8">
          <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
            <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
              الرئيسية
            </Link>
            <span>/</span>
            <span className="text-gray-800 font-bold">المفضلة</span>
          </div>
        </div>

        <div className="container mx-auto px-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-8">
            قائمة المفضلة ({wishlistItems.length})
          </h2>

          {wishlistItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
              {wishlistItems.map((product) => {
                const justAdded = addedId === product.id;
                return (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#0F4C3A] hover:shadow-lg transition-all flex flex-col relative"
                  >
                    <button
                      type="button"
                      aria-label="إزالة من المفضلة"
                      onClick={() => toggleWishlist(product.id)}
                      className="absolute top-4 left-4 text-rose-500 hover:text-rose-600 z-10 p-1.5 bg-rose-50 rounded-full"
                    >
                      <Heart size={16} className="fill-rose-500" />
                    </button>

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
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-lg font-black text-[#0F4C3A]">
                          {formatPrice(product.price)}
                        </span>
                        <span className="text-xs text-gray-500">/ {product.unit || "قطعة"}</span>
                      </div>

                      <h4 className="font-bold text-gray-800 text-sm mb-4 line-clamp-2">
                        {product.name}
                      </h4>

                      <button
                        type="button"
                        onClick={() => handleAdd(product)}
                        className="mt-auto w-full bg-[#0F4C3A] text-white font-bold py-2.5 rounded-xl hover:bg-[#0D3F31] transition-colors flex items-center justify-center gap-1.5 text-sm"
                      >
                        {justAdded ? <Check size={16} /> : <Plus size={16} />}
                        <span>{justAdded ? "تمت الإضافة" : "إضافة للسلة"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-14 flex flex-col items-center justify-center text-center border border-gray-100">
              <Heart size={44} className="text-gray-300 mb-4" />
              <h3 className="text-xl font-bold text-gray-800 mb-2">قائمتك المفضلة فارغة</h3>
              <p className="text-sm text-gray-500 mb-6">
                لم تقم بإضافة أي منتجات إلى المفضلة حتى الآن.
              </p>
              <Link
                href={storeHref("/shop")}
                className="bg-[#0F4C3A] text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
              >
                تصفح المتجر
              </Link>
            </div>
          )}
        </div>
      </div>
    </PageGuard>
  );
}

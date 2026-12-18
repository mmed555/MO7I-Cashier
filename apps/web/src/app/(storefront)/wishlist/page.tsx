"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import StorefrontProductCard from "@/components/storefront/StorefrontProductCard";

export default function WishlistPage() {
  const { wishlistIds, products, storeHref } = useStorefront();

  const wishlistItems = products.filter((p) => wishlistIds.includes(p.id));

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
              {wishlistItems.map((product) => (
                <StorefrontProductCard key={product.id} product={product} />
              ))}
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

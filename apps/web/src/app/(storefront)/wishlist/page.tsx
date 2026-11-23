"use client";

import Link from "next/link";
import ProductGrid from "@/components/ProductGrid";
import PageGuard from "../../../components/PageGuard";

export default function WishlistPage() {
  const wishlistItems = [
    { id: 1, name: "بروكلي طازج مقطع", weight: "1 كيلو", price: "14.99", oldPrice: "28.00", rating: 4.8, reviews: "17k", img: "🥦" },
    { id: 2, name: "طماطم بلدي", weight: "1 كيلو", price: "14.99", oldPrice: "28.00", rating: 4.8, reviews: "17k", img: "🍅" },
  ];

  return (
    <PageGuard pageKey="storefront_wishlist">
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#008e5c]">الرئيسية</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">المفضلة</span>
        </div>
      </div>

      <div className="container mx-auto px-4">
        <h2 className="text-3xl font-bold text-gray-900 mb-8">قائمة المفضلة</h2>

        {wishlistItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
            {wishlistItems.map((product) => (
              <div key={product.id} className="bg-white rounded-2xl p-4 border border-gray-100 hover:border-[#008e5c] hover:shadow-lg transition-all group flex flex-col relative">
                
                {/* Remove from Wishlist Button */}
                <button className="absolute top-4 left-4 text-red-400 hover:text-red-600 z-10 p-1 bg-red-50 rounded-full">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                </button>

                {/* Image */}
                <div className="h-48 bg-[#f9fafb] rounded-xl flex items-center justify-center text-7xl mb-4 group-hover:scale-105 transition-transform">
                  {product.img}
                </div>
                
                {/* Details */}
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xl font-bold text-[#008e5c]">${product.price}</span>
                    {product.oldPrice && (
                      <span className="text-sm text-gray-400 line-through">${product.oldPrice}</span>
                    )}
                    <span className="text-xs text-gray-500 mr-auto">/ {product.weight}</span>
                  </div>
                  
                  <h4 className="font-bold text-gray-800 text-sm mb-4 line-clamp-2">{product.name}</h4>
                  
                  {/* Add Button */}
                  <button className="mt-auto w-full bg-[#008e5c] text-white font-bold py-2 rounded-xl hover:bg-[#0e8c56] transition-colors flex items-center justify-center gap-2">
                    <span>إضافة للسلة</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-16 flex flex-col items-center justify-center text-center border border-gray-100">
            <span className="text-6xl mb-4">💔</span>
            <h3 className="text-2xl font-bold text-gray-800 mb-2">قائمتك المفضلة فارغة!</h3>
            <p className="text-gray-500 mb-6">لم تقم بإضافة أي منتجات إلى المفضلة حتى الآن.</p>
            <Link href="/" className="bg-[#008e5c] text-white px-8 py-3 rounded-full font-bold hover:bg-[#0e8c56] transition-colors">
              تصفح المتجر
            </Link>
          </div>
        )}
      </div>
    </div>
    </PageGuard>
  );
}

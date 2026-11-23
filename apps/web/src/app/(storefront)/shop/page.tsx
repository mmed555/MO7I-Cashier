"use client";

import { useState } from "react";
import Link from "next/link";
import ProductGrid from "@/components/ProductGrid";
import PageGuard from "../../../components/PageGuard";

export default function ShopPage() {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const categories = ["خضروات", "فواكه", "لحوم وأسماك", "مخبوزات", "ألبان وأجبان", "حلويات"];
  const brands = ["المراعي", "نادك", "الصافي", "نستله", "لوزين"];

  return (
    <PageGuard pageKey="storefront_shop">
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#008e5c]">الرئيسية</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">المتجر</span>
        </div>
      </div>

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
        {/* Sidebar Filters */}
        <aside className="w-full lg:w-1/4 flex flex-col gap-6">
          {/* Categories Filter */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4 border-b border-gray-100 pb-2">الأقسام</h3>
            <ul className="flex flex-col gap-3">
              {categories.map((cat, idx) => (
                <li key={idx}>
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-[#008e5c] focus:ring-[#008e5c]" />
                    <span className="text-gray-600 group-hover:text-[#008e5c] transition-colors">{cat}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          {/* Price Filter */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4 border-b border-gray-100 pb-2">السعر</h3>
            <div className="flex flex-col gap-4">
              <input type="range" min="0" max="1000" className="w-full accent-[#008e5c]" />
              <div className="flex items-center justify-between text-sm text-gray-500">
                <span>0 ج.م</span>
                <span>1000+ ج.م</span>
              </div>
            </div>
          </div>

          {/* Brands Filter */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-4 border-b border-gray-100 pb-2">العلامة التجارية</h3>
            <ul className="flex flex-col gap-3">
              {brands.map((brand, idx) => (
                <li key={idx}>
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-[#008e5c] focus:ring-[#008e5c]" />
                    <span className="text-gray-600 group-hover:text-[#008e5c] transition-colors">{brand}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Main Content */}
        <main className="w-full lg:w-3/4">
          {/* Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mb-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-gray-500 text-sm">عرض 1-15 من أصل 120 منتج</p>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">ترتيب حسب:</span>
                <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-[#008e5c]">
                  <option>الأكثر مبيعاً</option>
                  <option>السعر: من الأقل للأعلى</option>
                  <option>السعر: من الأعلى للأقل</option>
                  <option>الأحدث</option>
                </select>
              </div>

              <div className="flex items-center gap-1 border-r border-gray-200 pr-4">
                <button 
                  onClick={() => setViewMode("grid")}
                  className={`p-2 rounded-md transition-colors ${viewMode === "grid" ? "bg-[#008e5c] text-white" : "text-gray-400 hover:text-[#008e5c]"}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
                </button>
                <button 
                  onClick={() => setViewMode("list")}
                  className={`p-2 rounded-md transition-colors ${viewMode === "list" ? "bg-[#008e5c] text-white" : "text-gray-400 hover:text-[#008e5c]"}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>
                </button>
              </div>
            </div>
          </div>

          {/* Products */}
          {/* Note: In a real app we would pass viewMode to ProductGrid or have a separate List view component. For now, we reuse ProductGrid which is inherently a grid. */}
          <div className={viewMode === "list" ? "opacity-50" : ""}>
            <ProductGrid />
            <ProductGrid />
          </div>

          {/* Pagination */}
          <div className="flex justify-center mt-12">
            <div className="flex items-center gap-2">
              <button className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#008e5c] hover:text-white transition-colors">&lt;</button>
              <button className="w-10 h-10 rounded-full bg-[#008e5c] text-white flex items-center justify-center font-bold shadow-md">1</button>
              <button className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#008e5c] hover:text-white transition-colors font-bold">2</button>
              <button className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-[#008e5c] hover:text-white transition-colors font-bold">3</button>
              <span className="text-gray-400 px-2">...</span>
              <button className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-[#008e5c] hover:text-white transition-colors">&gt;</button>
            </div>
          </div>
        </main>
      </div>
    </div>
    </PageGuard>
  );
}

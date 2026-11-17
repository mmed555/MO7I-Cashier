"use client";

import Link from "next/link";
import PageGuard from "../../../components/PageGuard";

export default function ComparePage() {
  const products = [
    { id: 1, name: "حليب طازج المراعي", price: "10.00", img: "🥛", brand: "المراعي", weight: "1 لتر", rating: 4.8 },
    { id: 2, name: "حليب طازج نادك", price: "9.50", img: "🥛", brand: "نادك", weight: "1 لتر", rating: 4.5 },
    { id: 3, name: "حليب طازج الصافي", price: "9.00", img: "🥛", brand: "الصافي", weight: "1 لتر", rating: 4.2 },
  ];

  return (
    <PageGuard pageKey="storefront_compare">
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#008e5c]">الرئيسية</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">المقارنة</span>
        </div>
      </div>

      <div className="container mx-auto px-4">
        <h2 className="text-3xl font-bold text-gray-900 mb-8">مقارنة المنتجات</h2>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full min-w-[800px] text-right border-collapse">
            <tbody>
              {/* Images & Basic Info */}
              <tr className="border-b border-gray-100">
                <th className="w-1/4 p-6 bg-gray-50 border-l border-gray-100 align-top">
                  <h3 className="text-xl font-bold text-gray-800 mb-2">المنتجات</h3>
                  <p className="text-sm text-gray-500 font-normal">تظهر هنا المنتجات التي اخترتها للمقارنة.</p>
                </th>
                {products.map(p => (
                  <td key={p.id} className="w-1/4 p-6 border-l border-gray-100 last:border-l-0 text-center relative group">
                    <button className="absolute top-4 left-4 w-8 h-8 rounded-full bg-red-50 text-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white">
                      ✖
                    </button>
                    <div className="h-40 bg-[#f9fafb] rounded-xl flex items-center justify-center text-7xl mb-4 mx-auto w-full max-w-[200px]">
                      {p.img}
                    </div>
                    <h4 className="font-bold text-gray-900 text-lg mb-2 line-clamp-2">{p.name}</h4>
                    <p className="text-[#008e5c] font-bold text-xl mb-4">{p.price} ج.م</p>
                    <button className="bg-[#e8f5e9] text-[#008e5c] font-bold py-2 px-6 rounded-xl hover:bg-[#008e5c] hover:text-white transition-colors inline-flex items-center gap-2">
                      <span>إضافة للسلة</span>
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>
                    </button>
                  </td>
                ))}
              </tr>

              {/* Brand */}
              <tr className="border-b border-gray-100">
                <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold">العلامة التجارية</th>
                {products.map(p => <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600">{p.brand}</td>)}
              </tr>

              {/* Weight */}
              <tr className="border-b border-gray-100">
                <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold">الوزن / الحجم</th>
                {products.map(p => <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600">{p.weight}</td>)}
              </tr>

              {/* Rating */}
              <tr>
                <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold">التقييم</th>
                {products.map(p => (
                  <td key={p.id} className="p-4 border-l border-gray-100 text-center">
                    <div className="flex items-center justify-center gap-1 text-sm">
                      <div className="flex text-yellow-400">
                        {"★".repeat(Math.floor(p.rating))}
                        <span className="text-gray-300">★</span>
                      </div>
                      <span className="text-gray-600 font-bold">{p.rating}</span>
                    </div>
                  </td>
                ))}
              </tr>

            </tbody>
          </table>
        </div>
      </div>
    </div>
    </PageGuard>
  );
}

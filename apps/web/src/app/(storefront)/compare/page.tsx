"use client";

import Link from "next/link";
import { Scale, Plus, X } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function ComparePage() {
  const {
    compareIds,
    products,
    removeFromCompare,
    addToCart,
    formatPrice,
    storeHref,
  } = useStorefront();

  const comparedProducts = products.filter((p) => compareIds.includes(p.id));

  return (
    <PageGuard pageKey="storefront_compare">
      <div className="bg-[#f9fafb] min-h-screen pb-16">
        <div className="bg-white border-b border-gray-100 py-4 mb-8">
          <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
            <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
              الرئيسية
            </Link>
            <span>/</span>
            <span className="text-gray-800 font-bold">المقارنة</span>
          </div>
        </div>

        <div className="container mx-auto px-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-8">
            مقارنة المنتجات ({comparedProducts.length})
          </h2>

          {comparedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl p-14 flex flex-col items-center justify-center text-center border border-gray-100">
              <Scale size={44} className="text-gray-300 mb-4" />
              <h3 className="text-xl font-bold text-gray-800 mb-2">لا توجد منتجات للمقارنة</h3>
              <p className="text-sm text-gray-500 mb-6">
                اختر منتجات من صفحة المتجر باستخدام أيقونة الميزان لمقارنتها جنباً إلى جنب.
              </p>
              <Link
                href={storeHref("/shop")}
                className="bg-[#0F4C3A] text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
              >
                تصفح المنتجات
              </Link>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
              <table className="w-full min-w-[700px] text-right border-collapse">
                <tbody>
                  <tr className="border-b border-gray-100">
                    <th className="w-1/4 p-6 bg-gray-50 border-l border-gray-100 align-top">
                      <h3 className="text-lg font-bold text-gray-800 mb-1">المنتجات</h3>
                      <p className="text-xs text-gray-500 font-normal">
                        المنتجات التي اخترتها للمقارنة.
                      </p>
                    </th>
                    {comparedProducts.map((p) => (
                      <td
                        key={p.id}
                        className="p-6 border-l border-gray-100 last:border-l-0 text-center relative"
                      >
                        <button
                          type="button"
                          aria-label="إزالة من المقارنة"
                          onClick={() => removeFromCompare(p.id)}
                          className="absolute top-3 left-3 w-7 h-7 rounded-full bg-red-50 text-red-500 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"
                        >
                          <X size={14} />
                        </button>
                        <div className="h-36 bg-[#f9fafb] rounded-xl flex items-center justify-center mb-4 mx-auto w-full max-w-[180px] overflow-hidden">
                          {p.image_url ? (
                            <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-5xl">📦</span>
                          )}
                        </div>
                        <h4 className="font-bold text-gray-900 text-base mb-1 line-clamp-2">
                          {p.name}
                        </h4>
                        <p className="text-[#0F4C3A] font-black text-lg mb-4">
                          {formatPrice(p.price)}
                        </p>
                        <button
                          type="button"
                          onClick={() => addToCart(p, 1)}
                          className="bg-[#ECFDF5] text-[#0F4C3A] font-bold py-2 px-5 rounded-xl hover:bg-[#0F4C3A] hover:text-white transition-colors inline-flex items-center gap-1.5 text-sm"
                        >
                          <Plus size={15} />
                          <span>إضافة للسلة</span>
                        </button>
                      </td>
                    ))}
                  </tr>

                  <tr className="border-b border-gray-100">
                    <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-sm">
                      القسم
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-sm">
                        {p.category || "عام"}
                      </td>
                    ))}
                  </tr>

                  <tr className="border-b border-gray-100">
                    <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-sm">
                      العلامة التجارية
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-sm">
                        {p.brand || "غير محدد"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <th className="p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-sm">
                      الوحدة
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-sm">
                        {p.unit || "قطعة"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PageGuard>
  );
}

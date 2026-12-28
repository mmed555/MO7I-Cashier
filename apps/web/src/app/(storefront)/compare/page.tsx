"use client";

import Link from "next/link";
import { useState } from "react";
import { Scale, Plus, X, Check } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { useStorefront, type StorefrontProductUnit } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

export default function ComparePage() {
  const {
    compareIds,
    products,
    removeFromCompare,
    addToCart,
    formatPrice,
    storeHref,
  } = useStorefront();

  const [selectedUnitByProduct, setSelectedUnitByProduct] = useState<Record<number, string>>({});
  const [addedProductId, setAddedProductId] = useState<number | null>(null);

  const comparedProducts = products.filter((p) => compareIds.includes(p.id));

  const getActiveUnit = (p: (typeof comparedProducts)[number]): StorefrontProductUnit | null => {
    const units = p.units || [];
    if (units.length === 0) return null;
    const picked = selectedUnitByProduct[p.id];
    if (picked) {
      const found = units.find((u, idx) => String(u.id ?? u.name ?? idx) === picked);
      if (found) return found;
    }
    return units.find((u) => u.is_default_sale) ?? units[0];
  };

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
              <table className="w-full min-w-[640px] text-right border-collapse">
                <tbody>
                  <tr className="border-b border-gray-100">
                    <th className="sticky right-0 z-10 w-32 sm:w-1/4 p-4 sm:p-6 bg-gray-50 border-l border-gray-100 align-top shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      <h3 className="text-base sm:text-lg font-bold text-gray-800 mb-1">المنتجات</h3>
                      <p className="text-xs text-gray-500 font-normal">
                        المنتجات التي اخترتها للمقارنة.
                      </p>
                    </th>
                    {comparedProducts.map((p) => {
                      const activeUnit = getActiveUnit(p);
                      const imgSrc = resolveMediaPreviewUrl(
                        activeUnit?.thumbnail_url ||
                          activeUnit?.image_url ||
                          activeUnit?.images?.[0]?.url ||
                          p.thumbnail_url ||
                          p.image_url
                      );
                      const activePrice = Number(activeUnit?.price ?? activeUnit?.selling_price ?? p.price);
                      const justAdded = addedProductId === p.id;
                      return (
                        <td
                          key={p.id}
                          className="p-4 sm:p-6 border-l border-gray-100 last:border-l-0 text-center relative align-top"
                        >
                          <button
                            type="button"
                            aria-label="إزالة من المقارنة"
                            onClick={() => removeFromCompare(p.id)}
                            className="absolute top-2.5 left-2.5 size-9 rounded-full bg-red-50 text-red-500 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"
                          >
                            <X size={16} />
                          </button>
                          <div className="h-32 sm:h-36 bg-[#f9fafb] rounded-xl flex items-center justify-center mb-4 mx-auto w-full max-w-[180px] overflow-hidden">
                            {imgSrc ? (
                              <img src={imgSrc} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-5xl">📦</span>
                            )}
                          </div>
                          <h4 className="font-bold text-gray-900 text-sm sm:text-base mb-1 line-clamp-2">
                            {p.name}
                          </h4>
                          <p className="text-[#0F4C3A] font-black text-base sm:text-lg mb-2">
                            {formatPrice(activePrice)}{" "}
                            <span className="text-xs font-normal text-gray-500">
                              / {activeUnit?.name || p.unit || "قطعة"}
                            </span>
                          </p>
                          {(p.units || []).length > 1 && (
                            <div className="flex flex-wrap justify-center gap-1 mb-3">
                              {(p.units || []).map((u, idx) => {
                                const uKey = String(u.id ?? u.name ?? idx);
                                const isSel = activeUnit && String(activeUnit.id ?? activeUnit.name ?? 0) === uKey;
                                return (
                                  <button
                                    key={uKey}
                                    type="button"
                                    onClick={() =>
                                      setSelectedUnitByProduct((prev) => ({ ...prev, [p.id]: uKey }))
                                    }
                                    className={`px-2 py-1 rounded-md text-[11px] font-bold border ${
                                      isSel
                                        ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                                        : "bg-gray-50 text-gray-600 border-gray-200"
                                    }`}
                                  >
                                    {u.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(p, 1, activeUnit);
                              setAddedProductId(p.id);
                              setTimeout(
                                () => setAddedProductId((prev) => (prev === p.id ? null : prev)),
                                1200
                              );
                            }}
                            className="bg-[#ECFDF5] text-[#0F4C3A] font-bold py-2.5 px-4 sm:px-5 rounded-xl hover:bg-[#0F4C3A] hover:text-white transition-colors inline-flex items-center gap-1.5 text-sm"
                          >
                            {justAdded ? <Check size={15} /> : <Plus size={15} />}
                            <span>{justAdded ? "تمت الإضافة" : "إضافة للسلة"}</span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>

                  <tr className="border-b border-gray-100">
                    <th className="sticky right-0 z-10 p-3.5 sm:p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-xs sm:text-sm shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      القسم
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-sm">
                        {p.category || "عام"}
                      </td>
                    ))}
                  </tr>

                  <tr className="border-b border-gray-100">
                    <th className="sticky right-0 z-10 p-3.5 sm:p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-xs sm:text-sm shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      العلامة التجارية
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-sm">
                        {p.brand || "غير محدد"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <th className="sticky right-0 z-10 p-3.5 sm:p-4 bg-gray-50 border-l border-gray-100 text-gray-700 font-bold text-xs sm:text-sm shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      الوحدات المتاحة
                    </th>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="p-4 border-l border-gray-100 text-center text-gray-600 text-xs">
                        {(p.units || []).length > 0 ? (
                          <div className="flex flex-col gap-1 items-center">
                            {(p.units || []).map((u, idx) => (
                              <span key={u.id ?? idx} className="bg-gray-50 px-2 py-0.5 rounded-md">
                                {u.name}
                                {Number(u.factor) > 1 ? ` (×${u.factor})` : ""} —{" "}
                                <strong className="text-[#0F4C3A]">
                                  {formatPrice(u.price ?? u.selling_price)}
                                </strong>
                              </span>
                            ))}
                          </div>
                        ) : (
                          p.unit || "قطعة"
                        )}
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

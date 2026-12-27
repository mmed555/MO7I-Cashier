"use client";

import Link from "next/link";
import { ArrowLeft, Loader2, ShoppingBag, Trash2 } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { getStorefrontCartKey, useStorefront } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

export default function CartPage() {
  const {
    cartItems,
    cartCount,
    cartSubtotal,
    cartTax,
    cartTotal,
    updateCartQty,
    removeFromCart,
    formatPrice,
    storeHref,
    store,
    storageReady,
  } = useStorefront();

  return (
    <PageGuard pageKey="storefront_cart">
      <div className="bg-[#f9fafb] min-h-screen pb-16">
        <div className="bg-white border-b border-gray-100 py-4 mb-8">
          <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
            <Link href={storeHref("/")} className="hover:text-[#0F4C3A]">
              الرئيسية
            </Link>
            <span>/</span>
            <span className="text-gray-800 font-bold">سلة المشتريات</span>
          </div>
        </div>

        <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
          {/* Cart Items List */}
          <div className="w-full lg:w-2/3">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">
              سلة المشتريات ({cartCount})
            </h2>

            {!storageReady ? (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                <Loader2 className="mx-auto text-[#0F4C3A] animate-spin mb-4" size={36} />
                <p className="text-sm font-bold text-gray-600">جاري تحميل سلة المشتريات...</p>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                <ShoppingBag className="mx-auto text-gray-300 mb-4" size={48} />
                <h3 className="text-xl font-bold text-gray-900 mb-2">سلة المشتريات فارغة</h3>
                <p className="text-sm text-gray-500 mb-6">
                  لم تقم بإضافة أي منتجات إلى سلة التسوق بعد.
                </p>
                <Link
                  href={storeHref("/shop")}
                  className="inline-flex items-center gap-2 bg-[#0F4C3A] text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
                >
                  <span>تصفح المنتجات</span>
                  <ArrowLeft size={16} />
                </Link>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="hidden sm:grid grid-cols-12 gap-4 p-4 bg-gray-50 border-b border-gray-100 text-sm font-bold text-gray-600 text-center">
                  <div className="col-span-5 text-right">المنتج</div>
                  <div className="col-span-2">السعر</div>
                  <div className="col-span-3">الكمية</div>
                  <div className="col-span-2">الإجمالي</div>
                </div>

                {cartItems.map((item) => {
                  const itemKey = getStorefrontCartKey(item);
                  const imgSrc = resolveMediaPreviewUrl(item.image_url);
                  const factor = Number(item.factor ?? 1) || 1;
                  return (
                    <div
                      key={itemKey}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 p-4 border-b border-gray-100 items-center sm:text-center"
                    >
                      <div className="sm:col-span-5 flex items-center gap-3.5 sm:gap-4 text-right">
                        <div className="w-16 h-16 bg-[#f9fafb] rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={`${item.name} - ${item.unit}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-2xl">📦</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-gray-800 line-clamp-2 sm:truncate">{item.name}</h4>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-xs font-bold text-[#0F4C3A] bg-[#ECFDF5] px-2 py-0.5 rounded-md">
                              {item.unit}
                            </span>
                            {factor > 1 && (
                              <span className="text-[11px] text-gray-500">
                                (×{factor} قطعة)
                              </span>
                            )}
                            <span className="sm:hidden text-xs font-bold text-gray-600 ms-auto">
                              {formatPrice(item.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="hidden sm:block sm:col-span-2 font-bold text-gray-600 text-sm">
                        {formatPrice(item.price)}
                      </div>

                      <div className="sm:col-span-3 flex items-center justify-between sm:justify-center gap-3">
                        <div className="flex items-center bg-gray-50 rounded-full border border-gray-200">
                          <button
                            type="button"
                            aria-label="إنقاص الكمية"
                            onClick={() => updateCartQty(itemKey, -1)}
                            className="size-10 flex items-center justify-center text-gray-600 hover:text-[#0F4C3A] font-bold text-lg"
                          >
                            -
                          </button>
                          <span className="w-8 text-center font-bold text-gray-800 text-sm">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label="زيادة الكمية"
                            onClick={() => updateCartQty(itemKey, 1)}
                            className="size-10 flex items-center justify-center text-gray-600 hover:text-[#0F4C3A] font-bold text-lg"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex sm:hidden items-center gap-2">
                          <span className="font-bold text-[#0F4C3A] text-base">
                            {formatPrice(item.price * item.qty)}
                          </span>
                          <button
                            type="button"
                            aria-label="حذف المنتج"
                            onClick={() => removeFromCart(itemKey)}
                            className="size-10 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>

                      <div className="hidden sm:flex sm:col-span-2 items-center justify-center gap-2">
                        <span className="font-bold text-[#0F4C3A]">
                          {formatPrice(item.price * item.qty)}
                        </span>
                        <button
                          type="button"
                          aria-label="حذف المنتج"
                          onClick={() => removeFromCart(itemKey)}
                          className="size-9 rounded-lg flex items-center justify-center text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="w-full lg:w-1/3">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
              <h3 className="text-xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">
                ملخص الطلب
              </h3>

              <div className="flex flex-col gap-3.5 mb-6 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>المجموع الفرعي:</span>
                  <span className="font-bold text-gray-800">{formatPrice(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>
                    الضريبة ({store?.vat_rate ?? 15}%{" "}
                    {store?.vat_mode === "exclusive" ? "مضافة" : "مشمولة"}):
                  </span>
                  <span className="font-bold text-gray-800">{formatPrice(cartTax.tax)}</span>
                </div>
                <div className="border-t border-gray-100 pt-4 flex justify-between items-center">
                  <span className="text-base font-bold text-gray-900">الإجمالي الكلي:</span>
                  <span className="text-2xl font-black text-[#0F4C3A]">
                    {formatPrice(cartTotal)}
                  </span>
                </div>
              </div>

              {cartItems.length > 0 ? (
                <Link
                  href={storeHref("/checkout")}
                  className="w-full bg-[#0F4C3A] text-white py-3.5 rounded-xl font-bold text-base hover:bg-[#0D3F31] transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>إتمام الطلب</span>
                  <ArrowLeft size={18} />
                </Link>
              ) : (
                <Link
                  href={storeHref("/shop")}
                  className="w-full bg-gray-100 text-gray-700 py-3.5 rounded-xl font-bold text-base hover:bg-gray-200 transition-colors flex items-center justify-center gap-2"
                >
                  <span>تصفح المنتجات</span>
                </Link>
              )}

              <p className="text-center text-xs text-gray-400 mt-4">
                بالضغط على &quot;إتمام الطلب&quot;، أنت توافق على{" "}
                <Link href={storeHref("/terms")} className="underline hover:text-[#0F4C3A]">
                  الشروط والأحكام
                </Link>{" "}
                و{" "}
                <Link href={storeHref("/privacy")} className="underline hover:text-[#0F4C3A]">
                  سياسة الخصوصية
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}

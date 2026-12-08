"use client";

import Link from "next/link";
import { MapPin, Phone, Store } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function Footer() {
  const { store, loading, categories, storeHref } = useStorefront();
  const storeName = store?.name || (loading ? "" : "المتجر الإلكتروني");

  return (
    <footer className="bg-[#f9fafb] border-t border-gray-200 pt-14 pb-8 mt-16">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Column 1: Brand */}
          <div>
            <Link href={storeHref("/")} className="inline-flex items-center gap-2.5 mb-4">
              {store?.logo_url ? (
                <img
                  src={store.logo_url}
                  alt={storeName}
                  className="h-12 w-12 rounded-xl object-cover border border-gray-200"
                />
              ) : (
                <div className="h-11 w-11 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                  <Store size={20} />
                </div>
              )}
              <span className="font-black text-lg text-gray-900">{storeName}</span>
            </Link>
            <p className="text-gray-500 text-sm leading-relaxed">
              متجر إلكتروني مدعوم من منصة مقترن كاشير — تجربة طلب سهلة وآمنة مع متابعة فورية لحالة الطلب.
            </p>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">روابط سريعة</h4>
            <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
              <li>
                <Link href={storeHref("/shop")} className="hover:text-[#0F4C3A] transition-colors">
                  تصفح المتجر
                </Link>
              </li>
              <li>
                <Link href={storeHref("/about")} className="hover:text-[#0F4C3A] transition-colors">
                  من نحن
                </Link>
              </li>
              <li>
                <Link href={storeHref("/account/orders")} className="hover:text-[#0F4C3A] transition-colors">
                  تتبع طلباتك
                </Link>
              </li>
              <li>
                <Link href={storeHref("/returns")} className="hover:text-[#0F4C3A] transition-colors">
                  سياسة الاستبدال والاسترجاع
                </Link>
              </li>
              <li>
                <Link href={storeHref("/privacy")} className="hover:text-[#0F4C3A] transition-colors">
                  سياسة الخصوصية
                </Link>
              </li>
              <li>
                <Link href={storeHref("/terms")} className="hover:text-[#0F4C3A] transition-colors">
                  الشروط والأحكام
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Dynamic Categories */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">الأقسام</h4>
            {categories.length > 0 ? (
              <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
                {categories.slice(0, 6).map((cat) => (
                  <li key={cat.id}>
                    <Link
                      href={storeHref(`/shop?category=${encodeURIComponent(cat.name)}`)}
                      className="hover:text-[#0F4C3A] transition-colors"
                    >
                      {cat.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flex flex-col gap-2.5 text-sm text-gray-600">
                <li>
                  <Link href={storeHref("/shop")} className="hover:text-[#0F4C3A] transition-colors">
                    جميع المنتجات
                  </Link>
                </li>
                <li>
                  <Link href={storeHref("/wishlist")} className="hover:text-[#0F4C3A] transition-colors">
                    قائمة المفضلة
                  </Link>
                </li>
                <li>
                  <Link href={storeHref("/cart")} className="hover:text-[#0F4C3A] transition-colors">
                    سلة المشتريات
                  </Link>
                </li>
              </ul>
            )}
          </div>

          {/* Column 4: Store Contact */}
          <div>
            <h4 className="text-base font-bold text-gray-900 mb-4">تواصل مع المتجر</h4>
            <ul className="flex flex-col gap-3 text-sm text-gray-600">
              {store?.address && (
                <li className="flex items-start gap-2.5">
                  <MapPin size={18} className="text-[#0F4C3A] mt-0.5 shrink-0" />
                  <span>{store.address}</span>
                </li>
              )}
              {store?.phone && (
                <li className="flex items-center gap-2.5">
                  <Phone size={18} className="text-[#0F4C3A] shrink-0" />
                  <a href={`tel:${store.phone}`} dir="ltr" className="hover:text-[#0F4C3A]">
                    {store.phone}
                  </a>
                </li>
              )}
              <li>
                <Link
                  href={storeHref("/contact")}
                  className="inline-flex items-center justify-center rounded-xl border border-[#0F4C3A] px-4 py-2 text-xs font-bold text-[#0F4C3A] hover:bg-[#0F4C3A] hover:text-white transition-colors"
                >
                  إرسال رسالة أو استفسار
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-gray-200 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-gray-500">
          <p>© {new Date().getFullYear()} {storeName} — مدعوم من مقترن كاشير.</p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-600">
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">الدفع عند الاستلام</span>
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">مدى / فيزا</span>
            <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200">تحويل بنكي</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

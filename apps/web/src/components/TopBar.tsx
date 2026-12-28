"use client";

import Link from "next/link";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function TopBar() {
  const { storeHref, currencyLabel, store } = useStorefront();

  return (
    <div className="hidden sm:block bg-[#0D3F31] text-white text-xs sm:text-sm py-2">
      <div className="container mx-auto px-4 flex flex-row justify-between items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <Link href={storeHref("/shop")} className="hover:text-gray-200 transition-colors whitespace-nowrap">
            تصفح المنتجات
          </Link>
          <span className="text-white/40">|</span>
          <Link href={storeHref("/about")} className="hover:text-gray-200 transition-colors whitespace-nowrap">
            من نحن
          </Link>
          <span className="text-white/40">|</span>
          <Link href={storeHref("/returns")} className="hover:text-gray-200 transition-colors whitespace-nowrap">
            سياسة الإرجاع
          </Link>
          <span className="text-white/40 hidden sm:inline">|</span>
          <Link href={storeHref("/contact")} className="hover:text-gray-200 transition-colors whitespace-nowrap hidden sm:inline">
            خدمة العملاء
          </Link>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm">
          {store?.contact?.working_hours && (
            <>
              <span className="hidden lg:inline text-white/85 whitespace-nowrap">
                {store.contact.working_hours}
              </span>
              <span className="hidden lg:inline text-white/40">|</span>
            </>
          )}
          <span className="text-white/80 whitespace-nowrap">العربية</span>
          <span className="text-white/40">|</span>
          <span className="text-white/90 font-semibold whitespace-nowrap" title={store?.currency || "SAR"}>
            {currencyLabel}
          </span>
          <span className="text-white/40">|</span>
          <Link
            href={storeHref("/account")}
            className="hover:text-gray-200 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <span>حسابي</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

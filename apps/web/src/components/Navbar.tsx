"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Phone } from "lucide-react";
import Dropdown from "./Dropdown";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function Navbar() {
  const router = useRouter();
  const { categories, store, storeHref } = useStorefront();
  const [selectedCategory, setSelectedCategory] = useState("all");

  const categoryOptions = useMemo(() => {
    const base = [{ value: "all", label: "جميع الأقسام" }];
    const dynamic = categories
      .filter((c) => c.name)
      .map((c) => ({ value: c.name, label: c.name }));
    return [...base, ...dynamic];
  }, [categories]);

  const handleCategoryChange = (value: string) => {
    setSelectedCategory(value);
    if (value === "all") {
      router.push(storeHref("/shop"));
    } else {
      router.push(storeHref(`/shop?category=${encodeURIComponent(value)}`));
    }
  };

  return (
    <nav className="bg-white border-b border-gray-100 hidden md:block relative z-40">
      <div className="container mx-auto px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 lg:gap-6 min-w-0">
          {/* Categories Dropdown */}
          <div className="w-44 lg:w-48 border-x border-gray-100 bg-gray-50 shrink-0">
            <Dropdown
              options={categoryOptions}
              value={selectedCategory}
              onChange={handleCategoryChange}
              className="w-full"
            />
          </div>

          {/* Nav Links */}
          <ul className="flex items-center gap-4 lg:gap-7 font-medium text-sm text-gray-700 whitespace-nowrap">
            <li>
              <Link href={storeHref("/")} className="text-[#0F4C3A] font-bold whitespace-nowrap">
                الرئيسية
              </Link>
            </li>
            <li>
              <Link href={storeHref("/shop")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                المتجر
              </Link>
            </li>
            <li>
              <Link href={storeHref("/wishlist")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                المفضلة
              </Link>
            </li>
            <li>
              <Link href={storeHref("/compare")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                المقارنة
              </Link>
            </li>
            <li>
              <Link href={storeHref("/about")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                من نحن
              </Link>
            </li>
            <li>
              <Link href={storeHref("/returns")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                سياسة الإرجاع
              </Link>
            </li>
            <li>
              <Link href={storeHref("/contact")} className="hover:text-[#0F4C3A] transition-colors whitespace-nowrap">
                اتصل بنا
              </Link>
            </li>
          </ul>
        </div>

        {/* Store Phone (only if configured for the tenant) */}
        {store?.phone && (
          <a
            href={`tel:${store.phone}`}
            dir="ltr"
            className="hidden lg:flex items-center gap-2 text-gray-800 hover:text-[#0F4C3A] transition-colors shrink-0 whitespace-nowrap"
          >
            <Phone size={18} className="text-[#0F4C3A]" />
            <span className="font-bold text-sm">{store.phone}</span>
          </a>
        )}
      </div>
    </nav>
  );
}

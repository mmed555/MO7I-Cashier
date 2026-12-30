"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Phone } from "lucide-react";
import Dropdown from "./Dropdown";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { categories, store, storeHref } = useStorefront();
  const [selectedCategory, setSelectedCategory] = useState("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      const cat = params.get("category")?.trim();
      setSelectedCategory(cat || "all");
    });
    return () => {
      active = false;
    };
  }, [pathname]);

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

  const navLinks = [
    { href: "/", label: "الرئيسية", active: pathname === "/" || pathname === "/store" },
    { href: "/shop", label: "المتجر", active: pathname.startsWith("/shop") },
    { href: "/wishlist", label: "المفضلة", active: pathname.startsWith("/wishlist") },
    { href: "/compare", label: "المقارنة", active: pathname.startsWith("/compare") },
    { href: "/about", label: "من نحن", active: pathname.startsWith("/about") },
    { href: "/returns", label: "سياسة الإرجاع", active: pathname.startsWith("/returns") || pathname.startsWith("/return-policy") },
    { href: "/contact", label: "اتصل بنا", active: pathname.startsWith("/contact") },
  ];

  return (
    <nav className="bg-white border-b border-gray-100 hidden md:block relative z-30">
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
          <ul className="flex items-center gap-4 lg:gap-7 font-medium text-sm text-gray-700 whitespace-nowrap overflow-x-auto hide-scrollbar">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={storeHref(link.href)}
                  aria-current={link.active ? "page" : undefined}
                  className={
                    link.active
                      ? "text-[#0F4C3A] font-bold whitespace-nowrap"
                      : "hover:text-[#0F4C3A] transition-colors whitespace-nowrap"
                  }
                >
                  {link.label}
                </Link>
              </li>
            ))}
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

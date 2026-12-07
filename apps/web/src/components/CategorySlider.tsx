"use client";

import Link from "next/link";
import { Tags } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function CategorySlider() {
  const { categories, products, storeHref } = useStorefront();

  if (categories.length === 0) {
    return null;
  }

  return (
    <section className="my-12">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-bold text-gray-900">تصفح حسب القسم</h3>
        <Link
          href={storeHref("/shop")}
          className="text-sm font-semibold text-[#0F4C3A] hover:underline"
        >
          عرض جميع المنتجات
        </Link>
      </div>

      <div className="flex items-center gap-4 overflow-x-auto pb-4 hide-scrollbar">
        {categories.map((cat) => {
          const count = products.filter(
            (p) => p.category_id === cat.id || p.category === cat.name
          ).length;

          return (
            <Link
              key={cat.id}
              href={storeHref(`/shop?category=${encodeURIComponent(cat.name)}`)}
              className="flex flex-col items-center min-w-[120px] cursor-pointer group shrink-0"
            >
              <div className="w-20 h-20 rounded-full bg-[#f4f7ec] flex items-center justify-center text-[#0F4C3A] mb-3 group-hover:shadow-md transition-all group-hover:-translate-y-1 border border-transparent group-hover:border-[#0F4C3A]/20">
                <Tags size={28} />
              </div>
              <span className="font-bold text-gray-800 text-sm group-hover:text-[#0F4C3A] transition-colors text-center">
                {cat.name}
              </span>
              <span className="text-xs text-gray-500 mt-1">{count} منتج</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import StorefrontProductCard from "@/components/storefront/StorefrontProductCard";

interface ProductGridProps {
  title?: string;
  limit?: number;
}

export default function ProductGrid({ title = "منتجات المتجر", limit = 10 }: ProductGridProps) {
  const { products, loading, storeHref } = useStorefront();

  const displayedProducts = products.slice(0, limit);

  return (
    <section className="my-12">
      <div className="flex justify-between items-center gap-3 mb-5 sm:mb-6">
        <h3 className="text-xl sm:text-2xl font-bold text-gray-900">{title}</h3>
        <Link
          href={storeHref("/shop")}
          className="text-sm font-bold text-[#0F4C3A] hover:underline shrink-0"
        >
          عرض كل المنتجات
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 animate-pulse space-y-3"
            >
              <div className="h-36 sm:h-44 bg-gray-100 rounded-xl" />
              <div className="h-4 bg-gray-100 rounded w-1/2" />
              <div className="h-4 bg-gray-100 rounded w-3/4" />
              <div className="h-9 bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 sm:p-10 text-center">
          <ShoppingBag className="mx-auto text-gray-300 mb-3" size={40} />
          <h4 className="font-bold text-gray-800 mb-1">لا توجد منتجات منشورة حالياً</h4>
          <p className="text-sm text-gray-500">
            يمكن لصاحب المتجر إضافة المنتجات وتفعيلها للعرض من لوحة التحكم.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-5">
          {displayedProducts.map((product) => (
            <StorefrontProductCard key={product.id} product={product} showStoreSubtitle />
          ))}
        </div>
      )}
    </section>
  );
}

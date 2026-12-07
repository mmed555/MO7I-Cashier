"use client";

import Link from "next/link";
import { Store } from "lucide-react";
import HeroSection from "@/components/HeroSection";
import CategorySlider from "@/components/CategorySlider";
import PromoBanners from "@/components/PromoBanners";
import ProductGrid from "@/components/ProductGrid";
import DiscountBanner from "@/components/DiscountBanner";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function StorefrontHomeView() {
  const { loading, storeUnavailable } = useStorefront();

  if (!loading && storeUnavailable) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <div className="max-w-lg mx-auto bg-white rounded-3xl border border-gray-100 p-10 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-[#ECFDF5] text-[#0F4C3A] flex items-center justify-center mx-auto mb-5">
            <Store size={32} />
          </div>
          <h1 className="text-2xl font-black text-gray-900 mb-3">المتجر غير متاح حالياً</h1>
          <p className="text-gray-600 text-sm leading-relaxed mb-6">
            تعذر العثور على هذا المتجر أو أن واجهة العرض غير مفعّلة في الوقت الحالي.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-[#0F4C3A] px-6 py-3 text-sm font-bold text-white hover:bg-[#0D3F31] transition-colors"
          >
            العودة للرئيسية
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4">
      <HeroSection />
      <CategorySlider />
      <PromoBanners />
      <ProductGrid title="أحدث المنتجات" limit={10} />
      <DiscountBanner />
    </div>
  );
}

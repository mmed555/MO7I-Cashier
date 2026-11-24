"use client";

import HeroSection from "@/components/HeroSection";
import CategorySlider from "@/components/CategorySlider";
import PromoBanners from "@/components/PromoBanners";
import ProductGrid from "@/components/ProductGrid";
import DiscountBanner from "@/components/DiscountBanner";

export default function StorefrontHomeView() {
  return (
    <div className="container mx-auto px-4">
      <HeroSection />
      <CategorySlider />
      <PromoBanners />
      <ProductGrid />
      <DiscountBanner />

      {/* Flash Sales Section */}
      <div className="mt-16">
        <div className="bg-[#fff8e1] dark:bg-amber-950/40 rounded-2xl p-6 mb-8 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">عروض حصرية وخصومات طازجة</h3>
            <div className="flex gap-4">
              <div className="bg-white dark:bg-slate-900 px-3 py-1 rounded-md text-[#008e5c] font-bold shadow-sm">
                <span className="block text-xl">71</span>
                <span className="text-[10px] text-gray-500 uppercase">أيام</span>
              </div>
              <div className="bg-white dark:bg-slate-900 px-3 py-1 rounded-md text-[#008e5c] font-bold shadow-sm">
                <span className="block text-xl">9</span>
                <span className="text-[10px] text-gray-500 uppercase">ساعات</span>
              </div>
              <div className="bg-white dark:bg-slate-900 px-3 py-1 rounded-md text-[#008e5c] font-bold shadow-sm">
                <span className="block text-xl">21</span>
                <span className="text-[10px] text-gray-500 uppercase">دقيقة</span>
              </div>
            </div>
          </div>
          <button className="bg-[#008e5c] text-white px-6 py-2 rounded-full font-bold flex items-center gap-2 hover:bg-[#0e8c56] transition-colors shadow-sm">
            تسوق الآن
          </button>
        </div>
        <ProductGrid />
      </div>
    </div>
  );
}

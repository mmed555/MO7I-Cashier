"use client";

import Link from "next/link";
import { ChevronRight, ChevronLeft, ShoppingCart, ChevronsDown, Store, Sparkles, PackageCheck } from "lucide-react";
import { useState } from "react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";

export default function HeroSection() {
  const { store, products, categories, storeHref } = useStorefront();
  const [currentSlide, setCurrentSlide] = useState(0);

  const storeName = store?.name || "المتجر الإلكتروني";
  const rawLogo = store?.logos?.logo_primary || store?.logo_url || null;
  const heroLogoSrc = rawLogo ? resolveMediaPreviewUrl(rawLogo) || rawLogo : null;
  const storeTagline = store?.tagline?.trim() || "";
  const storeLocation = [store?.contact?.city, store?.address]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")[0]
    ?.trim() || "";

  const slides = [
    {
      id: 1,
      badge: storeLocation || "تسوق مباشر من المتجر",
      title: `مرحباً بك في ${storeName}`,
      subtitle: storeTagline || "تصفح المنتجات المتوفرة وأضف طلبك للسلة بكل سهولة وبأسعار محدثة لحظياً.",
      buttonText: "تصفح المنتجات",
      href: storeHref("/shop"),
      gradient: "from-[#dff0d8] via-[#eaf6e6] to-[#d4ebd0]",
      icon: Store,
    },
    {
      id: 2,
      badge: categories.length > 0 ? `${categories.length} أقسام متاحة` : "تشكيلة متنوعة",
      title: "توصيل سريع واستلام فوري من الفرع",
      subtitle: "اطلب أونلاين وتابع حالة طلبك خطوة بخطوة مع خيارات دفع مرنة.",
      buttonText: "تسوق الآن",
      href: storeHref("/shop"),
      gradient: "from-[#e0f2fe] via-[#eff6ff] to-[#dbeafe]",
      icon: PackageCheck,
    },
    {
      id: 3,
      badge: products.length > 0 ? `${products.length} منتج متاح` : "جودة مضمونة",
      title: "تجربة طلب واضحة وآمنة",
      subtitle: "كل الأسعار والضرائب والكميات متزامنة مباشرة مع نظام المتجر.",
      buttonText: "استكشف العروض",
      href: storeHref("/shop"),
      gradient: "from-[#ecfdf5] via-[#f0fdf4] to-[#dcfce7]",
      icon: Sparkles,
    },
  ];

  const slide = slides[currentSlide];
  const SlideIcon = slide.icon;

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  return (
    <section className="relative mt-4 sm:mt-6 mb-10 sm:mb-16 w-full">
      <div
        className={`relative bg-gradient-to-l ${slide.gradient} rounded-3xl sm:rounded-[2rem] overflow-hidden w-full min-h-[260px] md:min-h-[420px] flex items-center transition-colors duration-500`}
      >
        <button
          type="button"
          onClick={prevSlide}
          aria-label="الشريحة السابقة"
          className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/85 hover:bg-white text-gray-800 rounded-full items-center justify-center shadow-md transition-all cursor-pointer"
        >
          <ChevronRight size={20} />
        </button>
        <button
          type="button"
          onClick={nextSlide}
          aria-label="الشريحة التالية"
          className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/85 hover:bg-white text-gray-800 rounded-full items-center justify-center shadow-md transition-all cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="w-full px-5 sm:px-14 lg:px-20 py-7 sm:py-10 flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-8">
          {/* Text */}
          <div className="z-20 w-full md:w-3/5 text-center md:text-start">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1 text-xs font-bold text-[#0F4C3A] mb-3 sm:mb-4 shadow-2xs">
              <Sparkles size={13} />
              {slide.badge}
            </span>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#1a2f33] leading-tight mb-3 sm:mb-4">
              {slide.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mb-5 sm:mb-7 max-w-xl mx-auto md:mx-0">
              {slide.subtitle}
            </p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 sm:gap-3">
              <Link
                href={slide.href}
                className="bg-[#0F4C3A] text-white px-6 sm:px-7 min-h-11 py-2.5 sm:py-3 rounded-full font-bold text-sm sm:text-base hover:bg-[#0D3F31] transition-colors inline-flex items-center gap-2 shadow-sm"
              >
                <ShoppingCart size={18} />
                <span>{slide.buttonText}</span>
              </Link>
              <Link
                href={storeHref("/about")}
                className="bg-white/90 text-[#0F4C3A] px-5 sm:px-6 min-h-11 py-2.5 sm:py-3 rounded-full font-bold text-sm hover:bg-white transition-colors inline-flex items-center"
              >
                تعرف على المتجر
              </Link>
            </div>
            {/* Mobile pagination dots */}
            <div className="flex md:hidden items-center justify-center gap-1 mt-5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`شريحة ${idx + 1}`}
                  onClick={() => setCurrentSlide(idx)}
                  className="p-2 flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`h-2 rounded-full transition-all block ${
                      idx === currentSlide ? "w-6 bg-[#0F4C3A]" : "w-2 bg-gray-400/60"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Visual Card (hidden on phones so products stay above the fold) */}
          <div className="hidden md:flex z-20 w-full md:w-2/5 items-center justify-center">
            <div className="w-64 h-64 rounded-3xl bg-white/90 backdrop-blur-sm border border-white shadow-xl flex flex-col items-center justify-center p-6 text-center">
              {heroLogoSrc ? (
                <img
                  src={heroLogoSrc}
                  alt={storeName}
                  className="w-24 h-24 rounded-2xl object-contain bg-white p-1.5 mb-4 border border-gray-100"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#ECFDF5] text-[#0F4C3A] flex items-center justify-center mb-4">
                  <SlideIcon size={40} />
                </div>
              )}
              <div className="font-black text-gray-900 text-lg truncate max-w-full">{storeName}</div>
              {store?.store_name_en && (
                <div className="text-[11px] font-medium text-gray-500 truncate max-w-full" dir="ltr">
                  {store.store_name_en}
                </div>
              )}
              <div className="text-xs text-gray-500 mt-1">
                {products.length > 0
                  ? `${products.length} منتج جاهز للطلب`
                  : "تحديث فوري للمخزون والأسعار"}
              </div>
              <div className="flex items-center gap-1 mt-4">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`شريحة ${idx + 1}`}
                    onClick={() => setCurrentSlide(idx)}
                    className="p-1.5 flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`h-2 rounded-full transition-all block ${
                        idx === currentSlide ? "w-6 bg-[#0F4C3A]" : "w-2 bg-gray-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scroll Down Curve */}
      <div className="hidden sm:flex absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[98%] z-30 flex-col items-center">
        <svg width="240" height="48" viewBox="0 0 280 56" fill="none" xmlns="http://www.w3.org/2000/svg" className="block">
          <path d="M0 0 C 70 0, 100 56, 140 56 C 180 56, 210 0, 280 0 Z" fill="#e5f4e2" />
        </svg>
        <button
          type="button"
          aria-label="التمرير للأسفل"
          onClick={() => window.scrollBy({ top: 500, behavior: "smooth" })}
          className="absolute top-1.5 w-10 h-10 bg-[#0F4C3A] text-white rounded-full flex items-center justify-center shadow-md hover:bg-[#0D3F31] transition-colors cursor-pointer border-4 border-white"
        >
          <ChevronsDown size={20} />
        </button>
      </div>
    </section>
  );
}

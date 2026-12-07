"use client";

import Link from "next/link";
import { ArrowLeft, Sparkles, Tag } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

const CARD_TONES = ["bg-[#f4f1ea]", "bg-[#ECFDF5]", "bg-[#eff6ff]", "bg-[#fff8e1]"];

export default function PromoBanners() {
  const { promotions, categories, storeHref } = useStorefront();

  if (promotions.length > 0) {
    return (
      <section className="my-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {promotions.slice(0, 4).map((promo, idx) => (
            <Link
              key={promo.id}
              href={storeHref("/shop")}
              className={`${CARD_TONES[idx % CARD_TONES.length]} rounded-2xl p-6 flex items-center justify-between overflow-hidden relative group`}
            >
              <div className="z-10">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F4C3A] mb-2">
                  <Sparkles size={13} />
                  عرض نشط
                </span>
                <h4 className="font-bold text-lg text-gray-900 leading-snug mb-3">{promo.name}</h4>
                <span className="inline-flex items-center gap-1.5 bg-[#0F4C3A] text-white px-4 py-1.5 rounded-full text-xs font-bold group-hover:bg-[#0D3F31] transition-colors">
                  تسوق الآن
                  <ArrowLeft size={13} />
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-white/80 text-[#0F4C3A] flex items-center justify-center shrink-0">
                <Tag size={22} />
              </div>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  if (categories.length === 0) {
    return null;
  }

  return (
    <section className="my-10">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {categories.slice(0, 4).map((cat, idx) => (
          <Link
            key={cat.id}
            href={storeHref(`/shop?category=${encodeURIComponent(cat.name)}`)}
            className={`${CARD_TONES[idx % CARD_TONES.length]} rounded-2xl p-6 flex items-center justify-between overflow-hidden relative group`}
          >
            <div className="z-10">
              <h4 className="font-bold text-lg text-gray-900 leading-snug mb-3">{cat.name}</h4>
              <span className="inline-flex items-center gap-1.5 bg-[#0F4C3A] text-white px-4 py-1.5 rounded-full text-xs font-bold group-hover:bg-[#0D3F31] transition-colors">
                تصفح القسم
                <ArrowLeft size={13} />
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/80 text-[#0F4C3A] flex items-center justify-center shrink-0">
              <Tag size={22} />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

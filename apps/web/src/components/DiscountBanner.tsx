"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck, Truck } from "lucide-react";
import { useStorefront } from "@/components/storefront/StorefrontProvider";

export default function DiscountBanner() {
  const { storeHref } = useStorefront();

  return (
    <section className="my-12 grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-[#0F4C3A] rounded-2xl p-7 sm:p-8 flex items-center justify-between text-white relative overflow-hidden">
        <div className="z-10 max-w-md">
          <p className="text-emerald-200 text-xs font-bold mb-2">طلب إلكتروني مباشر</p>
          <h3 className="text-2xl font-bold mb-3">اطلب منتجاتك وتابعها من حسابك</h3>
          <p className="text-white/80 text-sm mb-5">
            تجهيز سريع للطلبات مع إمكانية اختيار الدفع عند الاستلام أو التحويل البنكي.
          </p>
          <Link
            href={storeHref("/shop")}
            className="bg-white text-[#0F4C3A] px-5 py-2.5 rounded-full text-sm font-bold inline-flex items-center gap-2 hover:bg-gray-100 transition-colors"
          >
            <span>ابدأ التسوق</span>
            <ArrowLeft size={15} />
          </Link>
        </div>
        <div className="hidden sm:flex w-16 h-16 rounded-2xl bg-white/10 items-center justify-center shrink-0">
          <Truck size={32} />
        </div>
      </div>

      <div className="bg-[#0D3F31] rounded-2xl p-7 sm:p-8 flex items-center justify-between text-white relative overflow-hidden">
        <div className="z-10 max-w-md">
          <p className="text-emerald-200 text-xs font-bold mb-2">شفافية وضمان</p>
          <h3 className="text-2xl font-bold mb-3">سياسة استرجاع واستبدال واضحة</h3>
          <p className="text-white/80 text-sm mb-5">
            مراجعة سهلة لفاتورتك وحالة الطلبات في أي وقت من صفحة الطلبات.
          </p>
          <Link
            href={storeHref("/returns")}
            className="bg-white text-[#0D3F31] px-5 py-2.5 rounded-full text-sm font-bold inline-flex items-center gap-2 hover:bg-gray-100 transition-colors"
          >
            <span>سياسة الإرجاع</span>
            <ArrowLeft size={15} />
          </Link>
        </div>
        <div className="hidden sm:flex w-16 h-16 rounded-2xl bg-white/10 items-center justify-center shrink-0">
          <ShieldCheck size={32} />
        </div>
      </div>
    </section>
  );
}

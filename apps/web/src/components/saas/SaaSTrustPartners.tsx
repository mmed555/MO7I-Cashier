"use client";

import { ShieldCheck, Award, Lock, CheckCircle } from "lucide-react";

export default function SaaSTrustPartners() {
  const partners = [
    { name: "هيئة الزكاة والضريبة والجمارك (ZATCA)", badge: "الفاتورة الإلكترونية المرحلة 2" },
    { name: "مصلحة الضرائب المصرية (ETA)", badge: "معتمد للفواتير الضريبية" },
    { name: "مدى (Mada)", badge: "دفع سريع متكامل" },
    { name: "ميزة (Meeza)", badge: "بوابات الدفع الوطنية" },
    { name: "Paymob", badge: "دفع إلكتروني مباشر" },
    { name: "Stripe", badge: "اشتراكات وفواتير دولية" },
    { name: "Apple Pay & Cards", badge: "دفع لا تلامسي NFC" },
  ];

  return (
    <section className="py-12 bg-white dark:bg-slate-900 border-y border-slate-200/80 dark:border-slate-800 transition-colors">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="text-xs uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">
            الامتثال الحكومي والأمان المالي المعتمد
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-200 mt-1">
            موثوق من أكثر من <span className="text-emerald-600 dark:text-emerald-400 font-black">2,500+</span> متجر ونقطة بيع في الشرق الأوسط
          </h3>
        </div>

        {/* Partners & Payment Gateways Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-center justify-center">
          {partners.map((partner, idx) => (
            <div
              key={idx}
              className="bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50/50 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/60 rounded-xl p-3 text-center transition-all group"
            >
              <div className="flex items-center justify-center mb-1 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 group-hover:scale-110 transition-transform" />
              </div>
              <div className="font-extrabold text-xs text-slate-800 dark:text-slate-200 line-clamp-1">
                {partner.name}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                {partner.badge}
              </div>
            </div>
          ))}
        </div>

        {/* Trust Badges Bar */}
        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap justify-center items-center gap-6 text-xs text-slate-600 dark:text-slate-400 font-semibold">
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-600" /> تشفير بيانات 256-bit SSL بنكي
          </span>
          <span className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600" /> خوادم عالية التوافر بنسبة 99.98%
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> نسخ احتياطي سحابي تلقائي كل ساعة
          </span>
        </div>
      </div>
    </section>
  );
}

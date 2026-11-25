"use client";

import { useState } from "react";
import { ArrowLeft, Check, ShieldCheck, Sparkles } from "lucide-react";

export default function SaaSPricing() {
  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [currency, setCurrency] = useState<"SAR" | "EGP">("SAR");

  const plans = [
    {
      name: "باقة البداية (Starter)",
      badge: "للمتاجر الناشئة ونقطة بيع واحدة",
      description: "المثالية للمحلات الصغيرة ومنافذ البيع الفردية التي تبحث عن كاشير سريع وموثوق.",
      priceSAR: billingCycle === "annual" ? "82" : "99",
      priceEGP: billingCycle === "annual" ? "165" : "199",
      popular: false,
      features: [
        "1 نقطة بيع كاشير (سطح مكتب أو ويب)",
        "فرع واحد ومستودع مخزون واحد",
        "حتى 1,000 صنف وباركود",
        "فواتير مبيعات غير محدودة",
        "فوترة إلكترونية معتمدة مع QR Code",
        "عمل أوفلاين كامل مع حفظ محلي",
        "تقارير المبيعات اليومية وإغلاق الوردية",
        "دعم فني عبر التذاكر والبريد",
      ],
      ctaText: "ابدأ تجربة مجانية (14 يوماً)",
    },
    {
      name: "باقة النمو الاحترافية (Pro)",
      badge: "الأكثر طلباً للشركات والمتاجر",
      description: "حل شامل للمتاجر المتوسعة والمطاعم والسوبرماركت متعددة الفروع والمخازن.",
      priceSAR: billingCycle === "annual" ? "199" : "249",
      priceEGP: billingCycle === "annual" ? "399" : "499",
      popular: true,
      features: [
        "حتى 3 نقاط بيع كاشير متزامنة",
        "حتى 3 فروع ومستودعات مع التحويلات",
        "منتجات وباركود غير محدود",
        "مساعد الذكاء الاصطناعي Nova AI",
        "شاشة المطبخ KDS + تطبيق المناديب",
        "إدارة الصلاحية وباركود الموازين",
        "شجرة حسابات وقيود يومية و P&L آلي",
        "برامج ولاء العملاء والكوبونات",
        "دعم فني مباشر عبر الواتساب 24/7",
      ],
      ctaText: "ابدأ بباقة النمو مجاناً",
    },
    {
      name: "باقة المؤسسات (Enterprise)",
      badge: "للسلاسل الكبرى والشركات",
      description: "بنية تحتية متطورة تدعم الفروع غير المحدودة والربط عبر API وتخصيص كامل للهوية.",
      priceSAR: billingCycle === "annual" ? "415" : "499",
      priceEGP: billingCycle === "annual" ? "830" : "999",
      popular: false,
      features: [
        "نقاط بيع كاشير غير محدودة",
        "فروع ومستودعات غير محدودة",
        "خادم مخصص ونطاق خاص (yourbrand.com)",
        "واجهات برمجية API للربط الخارجي",
        "أدوار وصلاحيات مخصصة لكل موظف",
        "نسخ احتياطي ومزامنة متعددة الخوادم",
        "مدير حساب تقني مخصص للتدريب",
        "اتفاقية مستوى خدمة SLA 99.99%",
      ],
      ctaText: "تواصل مع فريق المبيعات",
    },
  ];

  return (
    <section id="pricing" className="py-20 lg:py-28 bg-white text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-12">
          <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            باقات اشتراك شفافة
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950">
            اختر الباقة المناسبة{" "}
            <span className="text-emerald-600">وابدأ خلال دقائق</span>
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            جميع الباقات تشمل تجربة مجانية لمدة 14 يوماً دون بطاقة ائتمانية، مع إمكانية الترقية أو الإلغاء في أي وقت.
          </p>

          {/* Controls: Billing Cycle + Currency */}
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
            <div className="bg-[#F4F6F5] border border-slate-200/80 p-1 rounded-2xl flex items-center">
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                  billingCycle === "annual"
                    ? "bg-slate-950 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <span>دفع سنوي</span>
                <span className="text-[10px] bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-full font-extrabold">
                  وفر 20%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  billingCycle === "monthly"
                    ? "bg-slate-950 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                دفع شهري
              </button>
            </div>

            <div className="bg-[#F4F6F5] border border-slate-200/80 p-1 rounded-2xl flex items-center text-xs font-bold">
              <button
                type="button"
                onClick={() => setCurrency("SAR")}
                className={`px-3.5 py-2 rounded-xl transition-all ${
                  currency === "SAR"
                    ? "bg-white text-emerald-700 shadow-xs border border-slate-200/70"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                ريال سعودي (SAR)
              </button>
              <button
                type="button"
                onClick={() => setCurrency("EGP")}
                className={`px-3.5 py-2 rounded-xl transition-all ${
                  currency === "EGP"
                    ? "bg-white text-emerald-700 shadow-xs border border-slate-200/70"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                جنيه مصري (EGP)
              </button>
            </div>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch max-w-6xl mx-auto">
          {plans.map((plan, idx) => {
            const price = currency === "SAR" ? plan.priceSAR : plan.priceEGP;
            const currencySymbol = currency === "SAR" ? "ر.س" : "ج.م";

            return (
              <div
                key={idx}
                className={`rounded-3xl p-7 sm:p-8 flex flex-col justify-between relative transition-all ${
                  plan.popular
                    ? "bg-gradient-to-b from-[#07150F] to-[#050A08] text-white border border-emerald-500/45 shadow-[0_24px_64px_rgba(16,185,129,0.20)]"
                    : "bg-[#F8FAFB] text-slate-950 border border-slate-200/90"
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3.5 right-6 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-black shadow-md">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>الأكثر مبيعاً</span>
                  </div>
                )}

                <div>
                  <div className="mb-5">
                    <h3 className={`text-xl font-black ${plan.popular ? "text-white" : "text-slate-950"}`}>
                      {plan.name}
                    </h3>
                    <p className={`text-xs mt-1 font-bold ${plan.popular ? "text-emerald-400" : "text-emerald-700"}`}>
                      {plan.badge}
                    </p>
                    <p className={`text-xs mt-2.5 leading-relaxed ${plan.popular ? "text-zinc-300" : "text-slate-600"}`}>
                      {plan.description}
                    </p>
                  </div>

                  {/* Price */}
                  <div className={`py-5 border-y mb-6 ${plan.popular ? "border-white/10" : "border-slate-200/80"}`}>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-black tracking-tight">{price}</span>
                      <span className={`text-xs font-bold ${plan.popular ? "text-zinc-400" : "text-slate-500"}`}>
                        {currencySymbol} / شهرياً
                      </span>
                    </div>
                    <div className={`text-[11px] mt-1 ${plan.popular ? "text-zinc-400" : "text-slate-500"}`}>
                      {billingCycle === "annual" ? "فوترة سنوية بخصم شهرين مجاناً" : "تجديد شهري مرن بدون التزام"}
                    </div>
                  </div>

                  {/* Features */}
                  <div className="space-y-3 mb-8">
                    {plan.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-start gap-2.5 text-xs sm:text-sm font-medium">
                        <span
                          className={`p-0.5 rounded-full shrink-0 mt-0.5 ${
                            plan.popular
                              ? "bg-emerald-500/20 text-emerald-400"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                        <span className={plan.popular ? "text-zinc-200" : "text-slate-700"}>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* CTA */}
                <a
                  href="/admin"
                  className={`w-full py-3.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                    plan.popular
                      ? "bg-white hover:bg-emerald-50 text-slate-950 shadow-lg"
                      : "bg-slate-950 hover:bg-slate-800 text-white"
                  }`}
                >
                  <span>{plan.ctaText}</span>
                  <ArrowLeft className="w-4 h-4" />
                </a>
              </div>
            );
          })}
        </div>

        <div className="mt-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2 font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>ضمان استرداد كامل خلال 14 يوماً إذا لم يناسب النظام متجرك.</span>
        </div>
      </div>
    </section>
  );
}

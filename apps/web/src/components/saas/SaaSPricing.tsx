"use client";

import { useState } from "react";
import Link from "next/link";
import { 
  Check, 
  Sparkles, 
  ArrowLeft, 
  ShieldCheck, 
  HelpCircle,
  Zap
} from "lucide-react";

export default function SaaSPricing() {
  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [currency, setCurrency] = useState<"SAR" | "EGP">("SAR");

  const plans = [
    {
      name: "باقة البداية (Starter)",
      badge: "للمتاجر الناشئة ونقطة بيع واحدة",
      description: "المثالية للمحلات الصغيرة ومنافذ البيع الفردية التي تبحث عن نقطة بيع سريعة وموثوقة.",
      priceSAR: billingCycle === "annual" ? "82" : "99",
      priceEGP: billingCycle === "annual" ? "165" : "199",
      originalPriceSAR: "99",
      originalPriceEGP: "199",
      popular: false,
      features: [
        "1 نقطة بيع كاشير (سطح مكتب أو ويب)",
        "فرع واحد ومستودع مخزون واحد",
        "عدد منتجات وباركود حتى 1,000 صنف",
        "فواتير مبيعات غير محدودة",
        "فوترة إلكترونية معتمدة مع QR Code",
        "عمل أوفلاين كامل مع حفظ محلي",
        "تقارير المبيعات اليومية وإغلاق الوردية",
        "دعم فني عبر البريد وتذاكر المساعدة",
      ],
      ctaText: "ابدأ تجربة مجانية (14 يوماً)",
      ctaVariant: "outline",
    },
    {
      name: "باقة النمو الاحترافية (Pro)",
      badge: "الأكثر طلباً وتفضيلاً للشركات",
      description: "حل شامل للمتاجر المتوسعة والمطاعم والسوبرماركت التي تحتاج فروعاً ومخازن متعددة.",
      priceSAR: billingCycle === "annual" ? "199" : "249",
      priceEGP: billingCycle === "annual" ? "399" : "499",
      originalPriceSAR: "249",
      originalPriceEGP: "499",
      popular: true,
      features: [
        "حتى 3 نقاط بيع كاشير متزامنة",
        "حتى 3 فروع ومستودعات مع التحويلات",
        "منتجات وباركود غير محدود",
        "مساعد الذكاء الاصطناعي Nova AI للتنبؤ بالنواقص",
        "شاشة المطبخ KDS + تطبيق الموبايل للمناديب",
        "إدارة تواريخ الصلاحية وباركود الموازين",
        "شجرة حسابات وقيود يومية وP&L آلي",
        "برامج ولاء العملاء والكوبونات الترويجية",
        "دعم فني مباشر عبر الواتساب والهاتف 24/7",
      ],
      ctaText: "اختر باقة النمو (تجربة مجانية)",
      ctaVariant: "primary",
    },
    {
      name: "باقة المؤسسات (Enterprise)",
      badge: "للسلاسل الكبرى والشركات",
      description: "بنية تحتية متطورة تدعم الفروع غير المحدودة والربط عبر API وتخصيص كامل للهوية.",
      priceSAR: billingCycle === "annual" ? "415" : "499",
      priceEGP: billingCycle === "annual" ? "830" : "999",
      originalPriceSAR: "499",
      originalPriceEGP: "999",
      popular: false,
      features: [
        "نقاط بيع كاشير غير محدودة",
        "فروع ومستودعات غير محدودة في أي دولة",
        "خادم سحابي مخصص ونطاق خاص (yourbrand.com)",
        "واجهات برمجية API للربط مع شركات الشحن والتوصيل",
        "أدوار وصلاحيات مخصصة لكل موظف ومدير",
        "نسخ احتياطي فوري ومزامنة بين خوادم متعددة",
        "مدير حساب تقني مخصص لتدريب فريقك",
        "اتفاقية مستوى خدمة SLA بنسبة 99.99%",
      ],
      ctaText: "تواصل مع فريق المبيعات",
      ctaVariant: "outline",
    },
  ];

  return (
    <section id="pricing" className="py-20 lg:py-28 bg-white dark:bg-slate-900 transition-colors">
      <div className="container mx-auto px-4 lg:px-8">
        {/* Heading */}
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
            <span>باقات اشتراك شفافة بدون رسوم خفية</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            استثمر في راحة بالك ونمو أرباح متجرك
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium">
            جميع الباقات تشمل تجربة مجانية لمدة 14 يوماً مع إمكانية الترقية أو الإلغاء في أي وقت بنقرة واحدة.
          </p>

          {/* Controls: Billing Cycle + Currency */}
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-center gap-4">
            {/* Billing Cycle Toggle */}
            <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl flex items-center shadow-inner">
              <button
                onClick={() => setBillingCycle("annual")}
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${
                  billingCycle === "annual"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <span>دفع سنوي</span>
                <span className="text-[10px] bg-emerald-500 text-white px-2 py-0.5 rounded-full font-extrabold">
                  وفّر شهرين مجاناً (20%)
                </span>
              </button>
              <button
                onClick={() => setBillingCycle("monthly")}
                className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  billingCycle === "monthly"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                دفع شهري
              </button>
            </div>

            {/* Currency Selector */}
            <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl flex items-center shadow-inner text-xs font-bold">
              <button
                onClick={() => setCurrency("SAR")}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  currency === "SAR"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                🇸🇦 ريال سعودي (SAR)
              </button>
              <button
                onClick={() => setCurrency("EGP")}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  currency === "EGP"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                🇪🇬 جنيه مصري (EGP)
              </button>
            </div>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch max-w-6xl mx-auto">
          {plans.map((plan, idx) => {
            const price = currency === "SAR" ? plan.priceSAR : plan.priceEGP;
            const currencySymbol = currency === "SAR" ? "ر.س" : "ج.م";

            return (
              <div
                key={idx}
                className={`rounded-3xl p-8 flex flex-col justify-between transition-all duration-300 relative ${
                  plan.popular
                    ? "bg-slate-900 text-white shadow-2xl ring-2 ring-emerald-500 scale-105 z-10"
                    : "bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700/80 shadow-sm hover:shadow-lg"
                }`}
              >
                {/* Popular Pill */}
                {plan.popular && (
                  <div className="absolute -top-4 right-1/2 translate-x-1/2 px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold shadow-md flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>الخيار الأكثر انتشاراً بين المتاجر</span>
                  </div>
                )}

                <div>
                  <div className="mb-4">
                    <h3 className={`text-2xl font-black ${plan.popular ? "text-white" : "text-slate-900 dark:text-white"}`}>
                      {plan.name}
                    </h3>
                    <p className={`text-xs mt-1 font-semibold ${plan.popular ? "text-emerald-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                      {plan.badge}
                    </p>
                    <p className={`text-xs mt-2 leading-relaxed ${plan.popular ? "text-slate-300" : "text-slate-600 dark:text-slate-400"}`}>
                      {plan.description}
                    </p>
                  </div>

                  {/* Price Tag */}
                  <div className="py-6 border-y border-slate-200/40 dark:border-slate-700/50 mb-6">
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-black tracking-tight">
                        {price}
                      </span>
                      <span className="text-sm font-bold text-slate-400">
                        {currencySymbol} / شهرياً
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-1">
                      {billingCycle === "annual" ? "تُدفع سنوياً مع شهرين مجاناً" : "تجديد شهري مرن، إلغاء في أي وقت"}
                    </span>
                  </div>

                  {/* Features List */}
                  <div className="space-y-3 mb-8">
                    <span className={`text-xs font-extrabold uppercase tracking-wider block ${plan.popular ? "text-slate-300" : "text-slate-500 dark:text-slate-400"}`}>
                      ما تشمله هذه الباقة:
                    </span>
                    {plan.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold">
                        <div className={`p-0.5 rounded-full shrink-0 mt-0.5 ${plan.popular ? "bg-emerald-500/20 text-emerald-400" : "bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400"}`}>
                          <Check className="w-3.5 h-3.5" />
                        </div>
                        <span className={plan.popular ? "text-slate-200" : "text-slate-700 dark:text-slate-300"}>
                          {feat}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Card CTA */}
                <div>
                  <a
                    href="/admin"
                    className={`w-full py-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all shadow-sm ${
                      plan.popular
                        ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/30 hover:scale-[1.02]"
                        : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white"
                    }`}
                  >
                    <span>{plan.ctaText}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Money-back Guarantee Footnote */}
        <div className="mt-12 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2 font-semibold">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>ضمان استرجاع الأموال بنسبة 100% خلال أول 14 يوماً إذا لم تناسب المنظومة متجرك لأي سبب.</span>
        </div>
      </div>
    </section>
  );
}

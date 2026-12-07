"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, ShieldCheck, Sparkles } from "lucide-react";
import { API_BASE } from "@/lib/api";
import {
  BorderBeam,
  FloatingParticles,
  MotionReveal,
  ShimmerButton,
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
} from "./motion-primitives";

type PublicPlanApi = {
  id: number;
  slug?: string | null;
  name: string;
  description?: string | null;
  monthly_price: number;
  yearly_price: number;
  currency: string;
  trial_days?: number;
  features?: Record<string, boolean> | string[];
  limits?: Record<string, number | null>;
};

type PlanCard = {
  id: number;
  slug: string;
  name: string;
  badge: string;
  description: string;
  popular: boolean;
  features: string[];
  ctaText: string;
  monthlyPrice: number;
  yearlyPrice: number;
  apiCurrency: string;
};

function registerHref(plan: PlanCard, billingCycle: "annual" | "monthly"): string {
  if (plan.slug === "enterprise") return "/contact";
  const cycle = billingCycle === "annual" ? "yearly" : "monthly";
  return `/register?plan=${encodeURIComponent(plan.slug)}&cycle=${cycle}`;
}

const EGP_PER_SAR = 2;

const PLAN_MARKETING: Record<
  string,
  {
    displayName: string;
    badge: string;
    description: string;
    features: string[];
    ctaText: string;
    popular?: boolean;
  }
> = {
  starter: {
    displayName: "الباقة الأساسية",
    badge: "للمتاجر الناشئة ونقطة بيع واحدة",
    description:
      "المثالية للمحلات الصغيرة ومنافذ البيع الفردية التي تبحث عن كاشير سريع وموثوق.",
    features: [
      "1 نقطة بيع كاشير (سطح مكتب أو ويب)",
      "فرع واحد ومستودع مخزون واحد",
      "حتى 1,000 صنف وباركود",
      "فواتير مبيعات غير محدودة",
      "فوترة إلكترونية معتمدة مع رمز استجابة سريع",
      "عمل بدون إنترنت كامل مع حفظ محلي آمن",
      "تقارير المبيعات اليومية وإغلاق الوردية",
      "دعم فني عبر التذاكر والبريد الإلكتروني",
    ],
    ctaText: "ابدأ تجربة مجانية (14 يوماً)",
  },
  growth: {
    displayName: "باقة النمو",
    badge: "الأكثر طلباً للشركات والمتاجر",
    description:
      "حل شامل للمتاجر المتوسعة والمطاعم والسوبرماركت متعددة الفروع والمخازن.",
    popular: true,
    features: [
      "حتى 3 نقاط بيع كاشير متزامنة",
      "حتى 3 فروع ومستودعات مع التحويلات",
      "منتجات وباركود غير محدود",
      "المساعد الذكي نوفا لتحليل المبيعات والنواقص",
      "شاشة تحضير المطبخ + تطبيق المناديب",
      "إدارة الصلاحية وباركود الموازين",
      "شجرة حسابات وقيود يومية وتقارير الأرباح والخسائر الآلية",
      "برامج ولاء العملاء والكوبونات",
      "دعم فني مباشر عبر الواتساب 24/7",
    ],
    ctaText: "ابدأ بباقة النمو مجاناً",
  },
  enterprise: {
    displayName: "باقة الشركات",
    badge: "للسلاسل الكبرى والشركات",
    description:
      "بنية تحتية متطورة تدعم الفروع غير المحدودة والربط البرمجي الخارجي وتخصيص كامل للهوية.",
    features: [
      "نقاط بيع كاشير غير محدودة",
      "فروع ومستودعات غير محدودة",
      "خادم مخصص ونطاق خاص (yourbrand.com)",
      "ربط برمجي خارجي مع الأنظمة والمتاجر الأخرى",
      "أدوار وصلاحيات مخصصة لكل موظف",
      "نسخ احتياطي ومزامنة متعددة الخوادم",
      "مدير حساب تقني مخصص للتدريب",
      "ضمان توافر الخدمة بنسبة 99.99%",
    ],
    ctaText: "تواصل مع فريق المبيعات",
  },
};

function mapApiPlanToCard(apiPlan: PublicPlanApi): PlanCard {
  const slugKey = (apiPlan.slug || apiPlan.name || "").toLowerCase();
  const marketing = PLAN_MARKETING[slugKey];

  return {
    id: apiPlan.id,
    slug: slugKey || `plan-${apiPlan.id}`,
    name: marketing?.displayName || apiPlan.name,
    badge: marketing?.badge ?? "باقة اشتراك",
    description: apiPlan.description?.trim() || marketing?.description || "",
    popular: marketing?.popular ?? false,
    features: marketing?.features ?? [],
    ctaText: marketing?.ctaText ?? "ابدأ الآن",
    monthlyPrice: apiPlan.monthly_price,
    yearlyPrice: apiPlan.yearly_price,
    apiCurrency: apiPlan.currency || "SAR",
  };
}

export default function SaaSPricing() {
  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [currency, setCurrency] = useState<"SAR" | "EGP">("SAR");
  const [apiPlans, setApiPlans] = useState<PlanCard[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadPlans() {
      try {
        const res = await fetch(`${API_BASE}/public/plans`, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const body = (await res.json()) as { data?: PublicPlanApi[] };
        const mapped = (body.data ?? []).map(mapApiPlanToCard);
        if (!cancelled) {
          setApiPlans(mapped);
        }
      } catch {
        if (!cancelled) {
          setApiPlans([]);
        }
      } finally {
        if (!cancelled) {
          setPlansLoading(false);
        }
      }
    }

    void loadPlans();

    return () => {
      cancelled = true;
    };
  }, []);

  const plans = useMemo(() => apiPlans, [apiPlans]);

  const formatDisplayPrice = (plan: PlanCard): string => {
    const sarAmount =
      billingCycle === "annual"
        ? plan.yearlyPrice > 0
          ? plan.yearlyPrice / 12
          : plan.monthlyPrice
        : plan.monthlyPrice;
    const amount = currency === "EGP" ? Math.round(sarAmount * EGP_PER_SAR) : Math.round(sarAmount);
    return amount > 0 ? String(amount) : "—";
  };

  return (
    <section id="pricing" className="py-20 lg:py-28 bg-white text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <MotionReveal>
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-12">
            <span className="inline-block text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 rounded-full">
              باقات اشتراك شفافة
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950">
              اختر الباقة المناسبة{" "}
              <span className="text-primary inline-block ms-1">وابدأ خلال دقائق</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              جميع الباقات تشمل تجربة مجانية لمدة 14 يوماً دون بطاقة ائتمانية، مع إمكانية الترقية أو الإلغاء في أي وقت.
            </p>

            {/* Controls: Origin UI Spring Billing Cycle + Currency Switches */}
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <div className="bg-[#F4F6F5] border border-slate-200/80 p-1 rounded-2xl flex items-center">
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={`relative px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 ${
                    billingCycle === "annual"
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {billingCycle === "annual" && (
                    <motion.span
                      layoutId="billing-cycle-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-slate-950 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">دفع سنوي</span>
                  <span className="relative z-10 text-[10px] bg-[#22C55E] text-slate-950 px-2 py-0.5 rounded-full font-extrabold">
                    وفر 16%
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`relative px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                    billingCycle === "monthly"
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {billingCycle === "monthly" && (
                    <motion.span
                      layoutId="billing-cycle-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-slate-950 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">دفع شهري</span>
                </button>
              </div>

              <div className="bg-[#F4F6F5] border border-slate-200/80 p-1 rounded-2xl flex items-center text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setCurrency("SAR")}
                  className={`relative px-3.5 py-2 rounded-xl transition-colors ${
                    currency === "SAR"
                      ? "text-[#0A3A2C]"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {currency === "SAR" && (
                    <motion.span
                      layoutId="currency-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-white border border-slate-200/70 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">ريال سعودي (SAR)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("EGP")}
                  className={`relative px-3.5 py-2 rounded-xl transition-colors ${
                    currency === "EGP"
                      ? "text-[#0A3A2C]"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {currency === "EGP" && (
                    <motion.span
                      layoutId="currency-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-white border border-slate-200/70 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">جنيه مصري (EGP)</span>
                </button>
              </div>
            </div>
          </div>
        </MotionReveal>

        {/* Pricing Cards */}
        {plansLoading && (
          <p className="text-center text-sm text-slate-500 mb-6">جاري تحميل الباقات...</p>
        )}
        {!plansLoading && plans.length === 0 && (
          <p className="text-center text-sm text-slate-500 mb-6">لا تتوفر باقات للعرض حالياً.</p>
        )}
        <StaggerContainer className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch max-w-6xl mx-auto">
          {plans.map((plan) => {
            const price = formatDisplayPrice(plan);
            const currencySymbol = currency === "SAR" ? "ر.س" : "ج.م";

            if (plan.popular) {
              return (
                <StaggerItem key={plan.id} className="relative">
                  {/* Floating Popular Badge outside overflow-hidden card */}
                  <motion.div
                    animate={{ y: [0, -3, 0] }}
                    transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -top-3.5 right-6 z-30 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#4ADE80] text-slate-950 text-xs font-black shadow-[0_6px_20px_rgba(16,185,129,0.45)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>الأكثر مبيعاً</span>
                  </motion.div>

                  <motion.div
                    whileHover={{ y: -6 }}
                    transition={{ type: "spring", stiffness: 300, damping: 24 }}
                    className="relative h-full rounded-3xl p-7 sm:p-8 flex flex-col justify-between bg-gradient-to-b from-[#0F4C3A] to-[#0A2218] text-white border border-[#22C55E]/45 shadow-[0_24px_64px_rgba(34,197,94,0.22)] overflow-hidden"
                  >
                    <BorderBeam durationSec={5} borderWidth={2} />
                    <FloatingParticles className="opacity-50" />

                    <div className="relative z-10">
                      <div className="mb-5">
                        <h3 className="text-xl font-black text-white">{plan.name}</h3>
                        <p className="text-xs mt-1 font-bold text-[#22C55E]">{plan.badge}</p>
                        <p className="text-xs mt-2.5 leading-relaxed text-zinc-300">
                          {plan.description}
                        </p>
                      </div>

                      <div className="py-5 border-y border-white/10 mb-6">
                        <div className="flex items-baseline gap-2">
                          <AnimatePresence mode="wait">
                            <motion.span
                              key={`${price}-${currency}`}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -10 }}
                              transition={{ duration: 0.2 }}
                              className="text-4xl sm:text-5xl font-black tracking-tight tabular-nums"
                            >
                              {price}
                            </motion.span>
                          </AnimatePresence>
                          <span className="text-xs font-bold text-zinc-400">
                            {currencySymbol} / شهرياً
                          </span>
                        </div>
                        <div className="text-[11px] mt-1 text-zinc-400">
                          {billingCycle === "annual"
                            ? "فوترة سنوية بخصم شهرين مجاناً"
                            : "تجديد شهري مرن بدون التزام"}
                        </div>
                      </div>

                      <div className="space-y-3 mb-8">
                        {plan.features.map((feat, fIdx) => (
                          <div key={fIdx} className="flex items-start gap-2.5 text-xs sm:text-sm font-medium">
                            <span className="p-0.5 rounded-full shrink-0 mt-0.5 bg-[#22C55E]/20 text-[#22C55E]">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-zinc-200">{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="relative z-10">
                      <ShimmerButton
                        href={registerHref(plan, billingCycle)}
                        variant="light"
                        className="w-full py-3.5 text-sm"
                      >
                        <span>{plan.ctaText}</span>
                        <ArrowLeft className="w-4 h-4" />
                      </ShimmerButton>
                    </div>
                  </motion.div>
                </StaggerItem>
              );
            }

            return (
              <StaggerItem key={plan.id}>
                <SpotlightCard className="h-full rounded-3xl p-7 sm:p-8 bg-[#F8FAFB] text-slate-950 border border-slate-200/90 hover:border-[#86EFAC]/80 shadow-xs hover:shadow-xl transition-all">
                  <div>
                    <div className="mb-5">
                      <h3 className="text-xl font-black text-slate-950">{plan.name}</h3>
                      <p className="text-xs mt-1 font-bold text-[#0A3A2C]">{plan.badge}</p>
                      <p className="text-xs mt-2.5 leading-relaxed text-slate-600">
                        {plan.description}
                      </p>
                    </div>

                    <div className="py-5 border-y border-slate-200/80 mb-6">
                      <div className="flex items-baseline gap-2">
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={`${price}-${currency}`}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            className="text-4xl sm:text-5xl font-black tracking-tight tabular-nums"
                          >
                            {price}
                          </motion.span>
                        </AnimatePresence>
                        <span className="text-xs font-bold text-slate-500">
                          {currencySymbol} / شهرياً
                        </span>
                      </div>
                      <div className="text-[11px] mt-1 text-slate-500">
                        {billingCycle === "annual"
                          ? "فوترة سنوية بخصم شهرين مجاناً"
                          : "تجديد شهري مرن بدون التزام"}
                      </div>
                    </div>

                    <div className="space-y-3 mb-8">
                      {plan.features.map((feat, fIdx) => (
                        <div key={fIdx} className="flex items-start gap-2.5 text-xs sm:text-sm font-medium">
                          <span className="p-0.5 rounded-full shrink-0 mt-0.5 bg-[#DCFCE7] text-[#0A3A2C]">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-slate-700">{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <ShimmerButton
                    href={registerHref(plan, billingCycle)}
                    variant="dark"
                    className="w-full py-3.5 text-sm"
                  >
                    <span>{plan.ctaText}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </ShimmerButton>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </StaggerContainer>

        <div className="mt-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2 font-medium">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <span>ضمان استرداد كامل خلال 14 يوماً إذا لم يناسب النظام متجرك.</span>
        </div>
      </div>
    </section>
  );
}

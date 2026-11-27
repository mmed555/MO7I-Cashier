"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  CreditCard,
  Printer,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Wrench,
} from "lucide-react";
import {
  BackgroundBeams,
  BorderBeam,
  FloatingParticles,
  MotionReveal,
  NumberTicker,
  ShimmerButton,
  SpotlightCard,
  TiltCard3D,
  UiverseLiveDot,
} from "./motion-primitives";

export default function SaaSIndustrySolutions() {
  const [selectedIdx, setSelectedIdx] = useState(0);

  const industries = [
    {
      icon: Coffee,
      tag: "المطاعم والكافيهات",
      title: "إدارة الصالة، الطاولات، وشاشة المطبخ KDS",
      desc: "تسريع استقبال الطلبات في ساعات الذروة مع إرسال فوري للمطبخ، تقسيم الفواتير، وإدارة الإضافات والمكونات.",
      features: [
        "خريطة طاولات تفاعلية وحجوزات الصالة",
        "شاشة مطبخ KDS لتقليل أخطاء التحضير",
        "إضافات ومكونات الأصناف (Modifiers)",
        "طباعة مستقلة لكل قسم (باريستا / مطبخ)",
      ],
      previewTitle: "شاشة تحضير المطبخ KDS · طلب #204",
      previewItems: [
        { label: "طاولة 6 · صالة داخلية", status: "قيد التحضير (03:12)" },
        { label: "2 × فلات وايت + حليب شوفان", status: "الباريستا" },
        { label: "1 × كلوب ساندوتش مشوي", status: "المطبخ الساخن" },
      ],
    },
    {
      icon: ShoppingCart,
      tag: "السوبرماركت والبقالة",
      title: "مسح باركود فوري، موازين، وتنبيهات الصلاحية",
      desc: "واجهة كاشير مصممة لصفوف المحاسبة المزدحمة مع تحويل آلي للوحدات (كرتونة/حبة) ودعم كامل لباركود الميزان.",
      features: [
        "دعم باركود الموازين الإلكترونية للأوزان",
        "تحويل الوحدات التلقائي (كرتونة / علبة / حبة)",
        "تنبيهات الأصناف القريبة من انتهاء الصلاحية",
        "جرد سريع للمستودعات بقارئ الباركود اللاسلكي",
      ],
      previewTitle: "كاشير السوبرماركت · قراءة الميزان والوحدات",
      previewItems: [
        { label: "جبن رومي بلدي (0.650 كجم)", status: "باركود ميزان ✓" },
        { label: "مياه معدنية (كرتونة 24 عبوة)", status: "خصم آلي من المخزون" },
        { label: "منتجات تنتهي خلال 15 يوماً", status: "تنبيه وقائي" },
      ],
    },
    {
      icon: Shirt,
      tag: "الملابس والتجزئة",
      title: "مصفوفة المقاسات والألوان وبرامج الولاء",
      desc: "تحكم كامل في الموديلات والمتغيرات، طباعة ملصقات الباركود والأسعار، واستبدال مرن مع نقاط ولاء العملاء.",
      features: [
        "مصفوفة المقاسات والألوان لكل منتج (Variants)",
        "طباعة ملصقات الباركود بمقاسات متعددة",
        "برامج نقاط الولاء واسترداد الكوبونات",
        "توحيد المخزون بين الفروع والمتجر الإلكتروني",
      ],
      previewTitle: "إدارة المتغيرات والملصقات · فرع التجزئة",
      previewItems: [
        { label: "قميص كتان · أزرق (M / L / XL)", status: "متوفر 48 قطعة" },
        { label: "ملصقات باركود جاهزة للطباعة", status: "Zebra / Xprinter" },
        { label: "نقاط العميل: 1,450 نقطة", status: "خصم متاح 50 ر.س" },
      ],
    },
    {
      icon: Wrench,
      tag: "مراكز الصيانة والخدمات",
      title: "استلام الأجهزة، تتبع QR، وإشعارات الواتساب",
      desc: "تنظيم كامل لتذاكر الصيانة منذ استلام الجهاز وحتى تسليمه مع ربط قطع الغيار وسندات الضمان.",
      features: [
        "تذكرة صيانة برقم تتبع ورمز QR للعميل",
        "ربط قطع الغيار المستهلكة بأجر الفني",
        "تحديثات حالة الجهاز عبر WhatsApp",
        "أرشفة شروط وسندات الضمان لكل فاتورة",
      ],
      previewTitle: "تذكرة صيانة #SRV-891 · تتبع حي",
      previewItems: [
        { label: "iPhone 15 Pro · استبدال شاشة", status: "تم الفحص" },
        { label: "قطع الغيار المربوطة: 1 شاشة أصلية", status: "مخصومة من المستودع" },
        { label: "إشعار العميل بالجاهزية", status: "WhatsApp جاهز" },
      ],
    },
  ];

  const current = industries[selectedIdx];

  return (
    <>
      {/* 1. Interactive Industry Switcher */}
      <section id="solutions" className="py-20 lg:py-28 bg-white text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="text-center max-w-3xl mx-auto space-y-3 mb-10">
              <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                حلول لكل نشاط تجاري
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
                مصمم خصيصاً ليناسب <span className="text-emerald-600">طبيعة مجالك</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                اختر نشاطك التجاري لتشاهد كيف يتكيف MUQTARIN-Cashier مع تفاصيل عملك اليومية دون أي تعقيد.
              </p>
            </div>
          </MotionReveal>

          {/* Interactive Sector Filter Pills with Origin UI layoutId */}
          <div className="flex flex-wrap justify-center gap-2.5 mb-10">
            {industries.map((ind, idx) => {
              const Icon = ind.icon;
              const active = idx === selectedIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`relative inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                    active
                      ? "text-white"
                      : "bg-[#F8FAFB] text-slate-700 border border-slate-200/80 hover:border-emerald-300"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="industry-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-slate-950 shadow-md"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 ${
                      active ? "text-emerald-400" : "text-emerald-600"
                    }`}
                  />
                  <span className="relative z-10">{ind.tag}</span>
                </button>
              );
            })}
          </div>

          {/* Dynamic Industry Preview Card with AnimatePresence */}
          <div className="rounded-3xl bg-[#F8FAFB] border border-slate-200/80 p-6 sm:p-10 shadow-xs">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedIdx}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-full">
                    <span>{current.tag}</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-950 leading-snug">
                    {current.title}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {current.desc}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {current.features.map((feat, fIdx) => (
                      <motion.div
                        key={fIdx}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: fIdx * 0.06, duration: 0.25 }}
                        className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-slate-700"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-lg space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs font-extrabold text-slate-900">
                      <span>{current.previewTitle}</span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        <UiverseLiveDot colorClass="bg-emerald-500" />
                        <span>نشط الآن</span>
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {current.previewItems.map((item, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.08, duration: 0.25 }}
                          className="flex items-center justify-between gap-3 bg-[#F8FAFB] border border-slate-200/70 rounded-xl px-4 py-3 text-xs sm:text-sm"
                        >
                          <span className="font-bold text-slate-800">{item.label}</span>
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg shrink-0">
                            {item.status}
                          </span>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* 2. Ecosystem & Hardware / Payments Integration Split */}
      <section className="py-16 lg:py-24 bg-[#F8FAFC] border-y border-slate-200/70 text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <MotionReveal>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                التكاملات والعتاد
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
                متجرك متصل بكل ما تحتاجه لتبيع وتطبع وتحصّل
              </h2>
            </div>
          </MotionReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <MotionReveal delay={0.05}>
              <SpotlightCard className="h-full bg-white rounded-3xl border border-slate-200/80 hover:border-emerald-300/80 p-7 shadow-xs hover:shadow-xl transition-all">
                <div className="space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <Printer className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-950">تحكم مباشر بعتاد الكاشير</h3>
                      <p className="text-xs text-slate-500">اتصال مباشر بدون تعريفات متصفح بطيئة</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs font-bold text-slate-700">
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      طابعات حرارية 80mm / 58mm
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      فتح درج النقدية التلقائي
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      قوارئ الباركود USB &amp; Wireless
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      موازين التجزئة والملصقات
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </MotionReveal>

            <MotionReveal delay={0.12}>
              <SpotlightCard className="h-full bg-white rounded-3xl border border-slate-200/80 hover:border-emerald-300/80 p-7 shadow-xs hover:shadow-xl transition-all">
                <div className="space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-950">
                        بوابات الدفع والفاتورة الضريبية
                      </h3>
                      <p className="text-xs text-slate-500">امتثال كامل لمتطلبات ZATCA و ETA</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs font-bold text-slate-700">
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      ZATCA المرحلة 1 و 2 (QR TLV)
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      الضرائب المصرية ETA
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      مدى، ميزة، و Apple Pay
                    </div>
                    <div className="bg-[#F8FAFB] border border-slate-200/70 rounded-xl p-3">
                      بوابات Paymob و Stripe
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </MotionReveal>
          </div>

          {/* 3. Rounded Dark Mobile App Banner with BorderBeam + TiltCard3D + ShimmerButton */}
          <MotionReveal delay={0.1}>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#06110D] via-[#050A08] to-[#0A2218] text-white p-8 lg:p-12 border border-emerald-500/25 shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <BorderBeam durationSec={7} />
              <BackgroundBeams className="opacity-35" />
              <FloatingParticles />

              <div className="relative z-10 lg:col-span-7 space-y-5">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 rounded-full">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>تطبيق الموبايل والويب</span>
                </span>
                <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight">
                  أدِر مبيعاتك ومناديبك من هاتفك أينما كنت
                </h3>
                <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
                  تابع تقارير الفروع، اعتمد أوامر الشراء، ومكّن مناديب التوصيل وطاقم الصالة من إصدار الفواتير عبر تطبيق Android و iOS السريع.
                </p>
                <div className="flex flex-wrap gap-4 text-xs sm:text-sm font-semibold text-emerald-300">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>تنبيهات مبيعات لحظية</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تسوية عهدة المناديب بضغطة</span>
                  </span>
                </div>
                <div className="pt-2">
                  <ShimmerButton href="#pricing" variant="light" className="px-6 py-3.5 text-sm">
                    <span>فعّل حسابك الآن</span>
                    <ArrowLeft className="w-4 h-4" />
                  </ShimmerButton>
                </div>
              </div>

              <div className="relative z-10 lg:col-span-5 flex justify-center lg:justify-end">
                <TiltCard3D className="w-full max-w-xs">
                  <div className="w-full rounded-2xl bg-white/[0.06] border border-white/15 p-5 space-y-3 backdrop-blur-md shadow-2xl">
                    <div className="flex items-center justify-between text-xs text-zinc-300">
                      <span>ملخص الفروع اليوم</span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                        <UiverseLiveDot />
                        <span>مباشر</span>
                      </span>
                    </div>
                    <div className="text-3xl font-black text-white">
                      <NumberTicker value={42890} /> <span className="text-sm font-bold">ر.س</span>
                    </div>
                    <div className="space-y-2 pt-2 border-t border-white/10 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">فرع الرياض الرئيسي</span>
                        <span className="font-bold text-emerald-400">21,400 ر.س</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">فرع جدة التحلية</span>
                        <span className="font-bold text-emerald-400">14,290 ر.س</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">تطبيق التوصيل والمناديب</span>
                        <span className="font-bold text-emerald-400">7,200 ر.س</span>
                      </div>
                    </div>
                  </div>
                </TiltCard3D>
              </div>
            </div>
          </MotionReveal>
        </div>
      </section>
    </>
  );
}

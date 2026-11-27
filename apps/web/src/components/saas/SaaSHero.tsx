"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Printer,
  ShieldCheck,
  Sparkles,
  WifiOff,
  Zap,
  Play,
} from "lucide-react";
import {
  AnimatedShinyBadge,
  BackgroundBeams,
  BorderBeam,
  FlipWords,
  FloatingParticles,
  NumberTicker,
  ShimmerButton,
  TiltCard3D,
  UiverseLiveDot,
} from "./motion-primitives";

export default function SaaSHero() {
  const tickerItems = [
    "يعمل أوفلاين 100%",
    "طابعات حرارية 80mm و 58mm",
    "فتح درج النقدية آلياً",
    "فاتورة إلكترونية ZATCA و ETA",
    "شاشة المطبخ KDS",
    "مساعد Nova AI الذكي",
    "تخزين SQLite مشفر",
    "تطبيق المناديب والمتجر",
    "قراءة باركود الموازين",
    "إدارة الفروع والمخازن",
  ];

  const dynamicWords = ["متجرك", "مطعمك", "صيدليتك", "فروعك"];

  return (
    <section className="relative overflow-hidden bg-[#0A2E23] text-white">
      {/* Aceternity UI Background Beams + Magic UI Ambient Particles */}
      <BackgroundBeams />
      <FloatingParticles />

      {/* Controlled emerald spotlight behind visual stage */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 55% at 22% 40%, rgba(16, 185, 129, 0.22) 0%, rgba(6, 78, 59, 0.08) 45%, transparent 75%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Right Side (RTL): Editorial Headline & Conversion CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-7 text-right"
          >
            <AnimatedShinyBadge>
              الجيل الجديد من أنظمة الكاشير والـ ERP · إصدار 2026
            </AnimatedShinyBadge>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-black tracking-tight leading-[1.25] text-white">
              أدِر <FlipWords words={dynamicWords} /> ومبيعاتك،{" "}
              <span className="bg-gradient-to-l from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">
                وابدأ البيع خلال دقائق
              </span>
            </h1>

            <p className="text-base sm:text-lg text-zinc-300/90 leading-relaxed max-w-xl font-normal">
              منظومة MUQTARIN-Cashier / مقترن كاشير تجمع كاشير سطح المكتب فائق السرعة (Tauri &amp; Rust) مع لوحة الويب السحابية، الفاتورة الإلكترونية المعتمدة، ومساعد الذكاء الاصطناعي Nova، وتعمل بكفاءة كاملة حتى عند انقطاع الإنترنت.
            </p>

            {/* Primary Shimmer Button + Secondary Uiverse Glow CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <ShimmerButton
                href="#pricing"
                variant="light"
                className="px-7 py-4 text-sm sm:text-base"
              >
                <span>ابدأ تجربتك المجانية (14 يوماً)</span>
                <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              </ShimmerButton>

              <motion.a
                href="#platforms"
                whileHover={{ y: -2, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 25 }}
                className="group inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-white/[0.06] hover:bg-emerald-500/15 border border-white/15 hover:border-emerald-400/45 text-white font-bold text-sm sm:text-base transition-colors"
              >
                <span className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Play className="w-3 h-3 text-emerald-400 fill-emerald-400" />
                </span>
                <span>تصفّح شاشات النظام</span>
              </motion.a>
            </div>

            {/* Trust Micro-Checks */}
            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-zinc-400 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>بدون بطاقة ائتمانية</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>معتمد لـ ZATCA و ETA</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>إعداد فوري في 60 ثانية</span>
              </span>
            </div>
          </motion.div>

          {/* Left Side (RTL): Aceternity 3D Tilt + Magic UI BorderBeam POS Stage */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative"
          >
            {/* Floating #1 Badge with independent gentle levitation */}
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
              className="hidden sm:flex absolute -top-5 -right-3 z-30 items-center gap-2.5 rounded-2xl bg-[#0C1813]/95 border border-emerald-500/40 px-4 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.6)] backdrop-blur-md"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-400 font-black text-base">
                #1
              </div>
              <div>
                <div className="text-xs font-bold text-white">أسرع كاشير هجين</div>
                <div className="text-[11px] text-emerald-300/90" dir="ltr">
                  &lt; 50MB RAM · Rust Core
                </div>
              </div>
            </motion.div>

            <TiltCard3D>
              {/* Main Dark Glass Terminal Card with BorderBeam + Uiverse Scanner Sweep */}
              <div className="relative z-10 rounded-3xl bg-gradient-to-b from-[#0E1A15] to-[#080F0C] border border-white/12 p-4 sm:p-5 shadow-[0_30px_90px_rgba(0,0,0,0.65)] overflow-hidden">
                <BorderBeam durationSec={6} borderWidth={1.5} />

                {/* Subtle scanner beam sweeping inside terminal */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-emerald-500/10 to-transparent animate-scan-line"
                />

                {/* Terminal Chrome Header */}
                <div className="relative flex items-center justify-between pb-3.5 mb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <UiverseLiveDot />
                    <span className="text-xs font-bold text-zinc-200">
                      محطة البيع الرئيسية · فرع الرياض
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                    <WifiOff className="w-3 h-3" />
                    <span>جاهز أوفلاين</span>
                  </span>
                </div>

                {/* Split Mini POS Screen */}
                <div className="relative grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  {/* Active Receipt */}
                  <div className="sm:col-span-7 rounded-2xl bg-black/45 border border-white/[0.08] p-3.5 flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">فاتورة #1084</span>
                      <span className="text-emerald-400 font-mono" dir="ltr">
                        ZATCA TLV ✓
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <motion.div
                        initial={{ opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.35, duration: 0.45 }}
                        className="flex items-center justify-between bg-white/[0.04] hover:bg-white/[0.07] transition-colors rounded-xl px-3 py-2"
                      >
                        <div>
                          <div className="font-semibold text-zinc-100">قهوة مختصة كولومبي</div>
                          <div className="text-[11px] text-zinc-400">1 × 45.00 ر.س</div>
                        </div>
                        <span className="font-bold text-emerald-400">45.00</span>
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.5, duration: 0.45 }}
                        className="flex items-center justify-between bg-white/[0.04] hover:bg-white/[0.07] transition-colors rounded-xl px-3 py-2"
                      >
                        <div>
                          <div className="font-semibold text-zinc-100">كرواسون زبدة فرنسي</div>
                          <div className="text-[11px] text-zinc-400">2 × 18.00 ر.س</div>
                        </div>
                        <span className="font-bold text-emerald-400">36.00</span>
                      </motion.div>
                    </div>

                    <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between text-sm font-extrabold">
                        <span className="text-zinc-300">الإجمالي شامل الضريبة</span>
                        <span className="text-emerald-400 text-base">93.15 ر.س</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <motion.div
                          whileHover={{ scale: 1.03 }}
                          className="rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs py-2 text-center flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(16,185,129,0.4)] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>دفع + طباعة</span>
                        </motion.div>
                        <div className="rounded-lg bg-white/[0.08] text-zinc-200 font-semibold text-xs py-2 text-center">
                          مدى / بطاقة
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Live Branch & AI Cards */}
                  <div className="sm:col-span-5 flex flex-col gap-3">
                    <div className="rounded-2xl bg-emerald-950/50 border border-emerald-500/25 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold">
                        <span>مبيعات اليوم</span>
                        <Zap className="w-3.5 h-3.5 animate-pulse" />
                      </div>
                      <div className="text-xl font-black text-white">
                        <NumberTicker value={18450} /> <span className="text-xs font-bold">ر.س</span>
                      </div>
                      <div className="text-[11px] text-emerald-300/90">+14.8% مقارنة بالأمس</div>
                    </div>

                    <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>تنبيه Nova AI</span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">
                        ارتفاع الطلب المسائي على المخبوزات بنسبة 35%. يُنصح برفع توريد الغد.
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-white/[0.06]">
                        <span className="inline-flex items-center gap-1">
                          <Cpu className="w-3 h-3 text-emerald-400" />
                          <span>درج النقدية متصل</span>
                        </span>
                        <span className="text-emerald-400 font-mono">0ms</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </TiltCard3D>

            {/* Bottom-left Floating Compliance Chip */}
            <motion.div
              animate={{ y: [0, 6, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
              className="hidden sm:flex absolute -bottom-4 -left-2 z-30 items-center gap-2 rounded-xl bg-[#0D1612]/95 border border-emerald-500/30 px-3.5 py-2 shadow-xl backdrop-blur-md text-xs"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-zinc-200 font-semibold">
                طابور المزامنة: <strong className="text-emerald-400">0 معلق</strong>
              </span>
            </motion.div>
          </motion.div>
        </div>

        {/* Bottom 4-Stat KPI Strip with Magic UI NumberTicker */}
        <div className="mt-16 pt-10 border-t border-white/[0.08] grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
          <div className="space-y-1">
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              <NumberTicker value={2500} prefix="+" />
            </div>
            <div className="text-xs sm:text-sm text-zinc-400 font-medium">
              متجر ونقطة بيع نشطة
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-emerald-400">
              <NumberTicker value={99.98} decimals={2} suffix="%" />
            </div>
            <div className="text-xs sm:text-sm text-zinc-400 font-medium">
              توافر الخوادم السحابية
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              <NumberTicker value={1.8} decimals={1} suffix="ms" />
            </div>
            <div className="text-xs sm:text-sm text-zinc-400 font-medium">
              سرعة معالجة الفاتورة محلياً
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-emerald-400" dir="ltr">
              #1
            </div>
            <div className="text-xs sm:text-sm text-zinc-400 font-medium">
              منظومة كاشير هجينة في المنطقة
            </div>
          </div>
        </div>
      </div>

      {/* Dual-Motion Marquee Feature Ticker Strip (Magic UI Marquee) */}
      <div className="bg-[#030705] border-y border-white/[0.07] py-3.5 overflow-hidden select-none">
        <div className="animate-saas-marquee gap-4 items-center" dir="ltr">
          {[...tickerItems, ...tickerItems].map((label, idx) => (
            <span
              key={idx}
              dir="rtl"
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.04] hover:bg-emerald-500/15 border border-white/[0.08] hover:border-emerald-400/35 text-xs font-semibold text-zinc-300 hover:text-white whitespace-nowrap transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
